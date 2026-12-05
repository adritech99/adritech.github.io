/* ==========================================================================
   VISOR 3D — Three.js con rotación libre (360° en todos los ejes)
   Sustituye a model-viewer. Al arrastrar se gira el propio modelo (trackball),
   así que no hay polos ni límites de inclinación. Incluye iluminación de
   entorno, sombra de contacto en el suelo, giro automático, zoom y el cubo
   de vistas (.cubo-vistas) sincronizado con la orientación del modelo.

   Uso en HTML:
     <div class="visor-3d" data-src="ruta/Modelo_3D.glb"
          data-cubo-tipo="pcb" data-cubo-offset-theta="0"
          data-cubo-inclinacion="75" data-auto-giro></div>
   ========================================================================== */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';

/* --- Parámetros generales --- */

const FOV_BASE = 30;              // Campo de visión vertical (como model-viewer)
const INCLINACION_CAMARA = 75;    // Elevación fija de la cámara (orbita inicial 0deg 75deg)
const MARGEN_ENCUADRE = 1.05;     // 105 % de la distancia ideal (como model-viewer)
const SENSIBILIDAD_GIRO = 0.008;  // Radianes por píxel arrastrado
const AUTO_GIRO_GRADOS_S = 30;    // Velocidad del giro automático
const AUTO_GIRO_RETARDO = 3000;   // ms sin interacción antes de reanudar el giro automático
const ZOOM_MIN = 0.35;            // Acercamiento máximo (fracción de la distancia base)
const ZOOM_MAX = 1.6;             // Alejamiento máximo
const DURACION_VISTA = 600;       // ms de la animación al pulsar el cubo
const AMORTIGUACION_INERCIA = 120; // ms (constante de tiempo de la inercia)

const EJE_X = new THREE.Vector3(1, 0, 0);
const EJE_Y = new THREE.Vector3(0, 1, 0);
const gradARad = THREE.MathUtils.degToRad;

const quatEje = (eje, grados) => new THREE.Quaternion().setFromAxisAngle(eje, gradARad(grados));
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* --- Vistas predefinidas (theta = azimut, phi = ángulo desde arriba) ---
   Derecha = lado derecho del modelo visto de frente (+X), como en Inventor. */

function vistasGenerico() {
  return {
    frontal:    { theta: 0,   phi: 90 },
    posterior:  { theta: 180, phi: 90 },
    superior:   { theta: 0,   phi: 0 },
    inferior:   { theta: 0,   phi: 180 },
    izquierda:  { theta: 270, phi: 90 },
    derecha:    { theta: 90,  phi: 90 },
    isometrica: { theta: 45,  phi: 55 }
  };
}

function vistasPCB(inclinacion) {
  return {
    frontal:    { theta: 0,   phi: inclinacion },
    posterior:  { theta: 180, phi: inclinacion },
    superior:   { theta: 0,   phi: 0 },
    inferior:   { theta: 0,   phi: 180 },
    izquierda:  { theta: 270, phi: inclinacion },
    derecha:    { theta: 90,  phi: inclinacion },
    isometrica: { theta: 35,  phi: inclinacion - 15 }
  };
}

function obtenerCalibracion(datos) {
  const tipo = datos.cuboTipo || 'generico';
  const inclinacion = parseFloat(datos.cuboInclinacion || '75');
  return {
    vistas: tipo === 'pcb' ? vistasPCB(inclinacion) : vistasGenerico(),
    offsetTheta: parseFloat(datos.cuboOffsetTheta || '0')
  };
}

// Rotación del modelo que equivale a mirar desde (theta, phi) con la cámara fija
function orientacionParaVista(theta, phi) {
  return quatEje(EJE_X, INCLINACION_CAMARA - phi).multiply(quatEje(EJE_Y, -theta));
}

/* ==========================================================================
   Clase del visor
   ========================================================================== */

class Visor3D {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.calibracion = obtenerCalibracion(contenedor.dataset);
    this.autoGiro = contenedor.hasAttribute('data-auto-giro');
    this.intensidadSombra = parseFloat(contenedor.dataset.sombra || '1');

    this.zoom = 1;
    this.zoomObjetivo = 1;
    this.radio = 1;
    this.distanciaBase = 1;
    this.sucio = true;
    this.visible = true;
    this.cargado = false;
    this.animacion = null;
    this.punteros = new Map();
    this.distanciaPinza = 0;
    this.ultimaInteraccion = performance.now();
    this.ultimoMovimiento = 0;
    this.velocidadAngular = 0;           // rad/ms
    this.ejeInercia = new THREE.Vector3();
    this.cajaTmp = new THREE.Box3();
    this.matrizTmp = new THREE.Matrix4();
    this.qOffset = quatEje(EJE_Y, this.calibracion.offsetTheta);
    this.qCamaraInv = quatEje(EJE_X, 90 - INCLINACION_CAMARA);

    this.crearEscena();
    this.conectarEventos();
    this.conectarCubo();
    this.cargarModelo(contenedor.dataset.src);

    this.tAnterior = performance.now();
    this.bucle = this.bucle.bind(this);
    requestAnimationFrame(this.bucle);
  }

  /* --- Escena, cámara e iluminación --- */

  crearEscena() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = parseFloat(this.contenedor.dataset.exposicion || '1');
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'visor-3d-canvas';
    this.contenedor.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.escena = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camara = new THREE.PerspectiveCamera(FOV_BASE, 1, 0.01, 1000);
    this.pivote = new THREE.Group();   // Gira con el ratón; el modelo va centrado dentro
    this.escena.add(this.pivote);

    this.ajustarTamano();
  }

  /* --- Carga del modelo GLB --- */

  cargarModelo(src) {
    if (!src) return;
    const url = new URL(src, document.baseURI).href; // Codifica espacios de la ruta
    new GLTFLoader().load(
      url,
      (gltf) => {
        const modelo = gltf.scene;
        const caja = new THREE.Box3().setFromObject(modelo);
        const centro = caja.getCenter(new THREE.Vector3());
        modelo.position.sub(centro);     // Centra el modelo en el punto de giro
        this.pivote.add(modelo);

        this.radio = caja.getBoundingSphere(new THREE.Sphere()).radius || 1;
        this.crearSombra();
        this.ajustarTamano();
        this.cargado = true;
        this.sucio = true;
        this.contenedor.classList.add('visor-3d-cargado');
      },
      undefined,
      (error) => console.error('No se pudo cargar el modelo 3D:', src, error)
    );
  }

  /* --- Sombra de contacto (suelo bajo el modelo) --- */

  crearSombra() {
    const tam = this.radio * 3;
    const alturaCamara = this.radio * 2.5;

    this.grupoSombra = new THREE.Group();
    this.escena.add(this.grupoSombra);

    this.rtSombra = new THREE.WebGLRenderTarget(512, 512);
    this.rtSombra.texture.generateMipmaps = false;
    this.rtDesenfoque = new THREE.WebGLRenderTarget(512, 512);
    this.rtDesenfoque.texture.generateMipmaps = false;

    const geometria = new THREE.PlaneGeometry(tam, tam).rotateX(Math.PI / 2);
    this.planoSombra = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({
      map: this.rtSombra.texture,
      opacity: limitar(this.intensidadSombra, 0, 1) * 0.85,
      transparent: true,
      depthWrite: false
    }));
    this.planoSombra.renderOrder = 1;
    this.planoSombra.scale.y = -1;
    this.grupoSombra.add(this.planoSombra);

    this.planoDesenfoque = new THREE.Mesh(geometria);
    this.planoDesenfoque.visible = false;
    this.grupoSombra.add(this.planoDesenfoque);

    this.camaraSombra = new THREE.OrthographicCamera(-tam / 2, tam / 2, tam / 2, -tam / 2, 0, alturaCamara);
    this.camaraSombra.rotation.x = Math.PI / 2; // Mira hacia arriba desde el suelo
    this.grupoSombra.add(this.camaraSombra);

    const materialProfundidad = new THREE.MeshDepthMaterial();
    materialProfundidad.onBeforeCompile = (shader) => {
      shader.uniforms.oscuridad = { value: 1 };
      shader.fragmentShader = `uniform float oscuridad;\n${shader.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * oscuridad );'
      )}`;
    };
    materialProfundidad.depthTest = false;
    materialProfundidad.depthWrite = false;
    this.materialProfundidad = materialProfundidad;

    this.desenfoqueH = new THREE.ShaderMaterial(HorizontalBlurShader);
    this.desenfoqueH.depthTest = false;
    this.desenfoqueV = new THREE.ShaderMaterial(VerticalBlurShader);
    this.desenfoqueV.depthTest = false;
  }

  desenfocarSombra(cantidad) {
    this.planoDesenfoque.visible = true;

    this.planoDesenfoque.material = this.desenfoqueH;
    this.desenfoqueH.uniforms.tDiffuse.value = this.rtSombra.texture;
    this.desenfoqueH.uniforms.h.value = cantidad / 256;
    this.renderer.setRenderTarget(this.rtDesenfoque);
    this.renderer.render(this.planoDesenfoque, this.camaraSombra);

    this.planoDesenfoque.material = this.desenfoqueV;
    this.desenfoqueV.uniforms.tDiffuse.value = this.rtDesenfoque.texture;
    this.desenfoqueV.uniforms.v.value = cantidad / 256;
    this.renderer.setRenderTarget(this.rtSombra);
    this.renderer.render(this.planoDesenfoque, this.camaraSombra);

    this.planoDesenfoque.visible = false;
  }

  renderizarSombra() {
    if (!this.grupoSombra || this.intensidadSombra <= 0) return;

    // Coloca el suelo justo bajo el punto más bajo del modelo girado
    this.cajaTmp.setFromObject(this.pivote);
    this.grupoSombra.position.y = this.cajaTmp.min.y - this.radio * 0.002;
    this.escena.updateMatrixWorld();

    this.planoSombra.visible = false;
    this.escena.overrideMaterial = this.materialProfundidad;
    this.renderer.setRenderTarget(this.rtSombra);
    this.renderer.clear();
    this.renderer.render(this.escena, this.camaraSombra);
    this.escena.overrideMaterial = null;

    this.desenfocarSombra(3.5);
    this.desenfocarSombra(3.5 * 0.4);

    this.renderer.setRenderTarget(null);
    this.planoSombra.visible = true;
  }

  /* --- Encuadre y cámara --- */

  ajustarTamano() {
    const ancho = Math.max(1, this.contenedor.clientWidth);
    const alto = Math.max(1, this.contenedor.clientHeight);
    this.renderer.setSize(ancho, alto, false);

    this.camara.aspect = ancho / alto;
    // En pantallas estrechas abre el FOV vertical para que el modelo quepa a lo ancho
    const tanBase = Math.tan(gradARad(FOV_BASE / 2));
    this.camara.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanBase * Math.max(1, 1 / this.camara.aspect)));
    this.distanciaBase = MARGEN_ENCUADRE * this.radio / Math.sin(gradARad(FOV_BASE / 2));
    this.colocarCamara();
    this.sucio = true;
  }

  colocarCamara() {
    const distancia = this.distanciaBase * this.zoom;
    const phi = gradARad(INCLINACION_CAMARA);
    this.camara.position.set(0, distancia * Math.cos(phi), distancia * Math.sin(phi));
    this.camara.lookAt(0, 0, 0);
    this.camara.near = Math.max(this.radio * 0.01, distancia - this.radio * 4);
    this.camara.far = distancia + this.radio * 4;
    this.camara.updateProjectionMatrix();
  }

  /* --- Interacción: arrastrar para girar, rueda/pinza para zoom --- */

  conectarEventos() {
    const lienzo = this.renderer.domElement;

    lienzo.addEventListener('pointerdown', (e) => {
      try { lienzo.setPointerCapture(e.pointerId); } catch { /* Sin captura, el arrastre sigue funcionando */ }
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.animacion = null;
      this.velocidadAngular = 0;
      this.ultimaInteraccion = performance.now();
      this.ultimoMovimiento = performance.now();
      if (this.punteros.size === 2) this.distanciaPinza = this.distanciaEntrePunteros();
      this.contenedor.classList.add('visor-3d-arrastrando');
    });

    lienzo.addEventListener('pointermove', (e) => {
      const anterior = this.punteros.get(e.pointerId);
      if (!anterior) return;
      const ahora = performance.now();
      const dx = e.clientX - anterior.x;
      const dy = e.clientY - anterior.y;
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.punteros.size === 1) {
        this.girar(dx, dy, ahora - this.ultimoMovimiento);
      } else if (this.punteros.size === 2) {
        const nueva = this.distanciaEntrePunteros();
        if (nueva > 0 && this.distanciaPinza > 0) {
          this.zoomObjetivo = limitar(this.zoomObjetivo * (this.distanciaPinza / nueva), ZOOM_MIN, ZOOM_MAX);
        }
        this.distanciaPinza = nueva;
      }
      this.ultimoMovimiento = ahora;
      this.ultimaInteraccion = ahora;
    });

    const soltar = (e) => {
      if (!this.punteros.delete(e.pointerId)) return;
      // Si el último movimiento fue hace rato, no hay inercia
      if (performance.now() - this.ultimoMovimiento > 60) this.velocidadAngular = 0;
      if (this.punteros.size === 0) this.contenedor.classList.remove('visor-3d-arrastrando');
      this.ultimaInteraccion = performance.now();
    };
    lienzo.addEventListener('pointerup', soltar);
    lienzo.addEventListener('pointercancel', soltar);

    lienzo.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomObjetivo = limitar(this.zoomObjetivo * Math.exp(e.deltaY * 0.0015), ZOOM_MIN, ZOOM_MAX);
      this.ultimaInteraccion = performance.now();
    }, { passive: false });

    new ResizeObserver(() => this.ajustarTamano()).observe(this.contenedor);

    new IntersectionObserver((entradas) => {
      this.visible = entradas[0].isIntersecting;
      if (this.visible) this.sucio = true;
    }).observe(this.contenedor);
  }

  distanciaEntrePunteros() {
    const [a, b] = [...this.punteros.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // Gira el modelo alrededor del eje de pantalla perpendicular al arrastre
  girar(dx, dy, dt) {
    const angulo = Math.hypot(dx, dy) * SENSIBILIDAD_GIRO;
    if (angulo === 0) return;
    const eje = new THREE.Vector3(dy, dx, 0).normalize().applyQuaternion(this.camara.quaternion);
    this.pivote.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(eje, angulo));
    this.ejeInercia.copy(eje);
    this.velocidadAngular = angulo / Math.max(dt, 8);
    this.sucio = true;
  }

  /* --- Cubo de vistas --- */

  conectarCubo() {
    const panel = this.contenedor.closest('.visor-3d-wrapper')?.querySelector('.cubo-vistas');
    this.cubo3d = panel?.querySelector('.cubo-vistas-cubo') || null;
    if (!panel) return;

    panel.querySelectorAll('[data-vista]').forEach((boton) => {
      boton.addEventListener('click', (e) => {
        e.stopPropagation();
        this.irAVista(boton.dataset.vista);
      });
    });
  }

  irAVista(nombre) {
    const angulos = this.calibracion.vistas[nombre];
    if (!angulos) return;
    this.autoGiro = false;        // Al elegir una vista se detiene el giro automático
    this.velocidadAngular = 0;
    this.animacion = {
      desde: this.pivote.quaternion.clone(),
      hasta: orientacionParaVista(angulos.theta + this.calibracion.offsetTheta, angulos.phi),
      inicio: performance.now()
    };
  }

  // Orienta el cubo CSS igual que el modelo visto desde la cámara
  sincronizarCubo() {
    if (!this.cubo3d) return;
    const q = this.qCamaraInv.clone().multiply(this.pivote.quaternion).multiply(this.qOffset);
    const e = this.matrizTmp.makeRotationFromQuaternion(q).elements.slice();
    // Three.js tiene el eje Y hacia arriba y CSS hacia abajo: se invierte Y
    e[1] = -e[1]; e[4] = -e[4]; e[6] = -e[6]; e[9] = -e[9];
    this.cubo3d.style.transition = 'none';
    this.cubo3d.style.transform = `matrix3d(${e.map((v) => v.toFixed(6)).join(',')})`;
  }

  /* --- Bucle de animación --- */

  actualizar(ahora, dt) {
    if (this.animacion) {
      const t = limitar((ahora - this.animacion.inicio) / DURACION_VISTA, 0, 1);
      this.pivote.quaternion.slerpQuaternions(this.animacion.desde, this.animacion.hasta, suavizar(t));
      if (t >= 1) this.animacion = null;
      this.sucio = true;
    } else if (this.punteros.size === 0 && this.velocidadAngular > 1e-5) {
      // Inercia tras soltar el ratón
      this.pivote.quaternion.premultiply(
        new THREE.Quaternion().setFromAxisAngle(this.ejeInercia, this.velocidadAngular * dt)
      );
      this.velocidadAngular *= Math.exp(-dt / AMORTIGUACION_INERCIA);
      this.sucio = true;
    } else if (this.autoGiro && this.punteros.size === 0 &&
               ahora - this.ultimaInteraccion > AUTO_GIRO_RETARDO) {
      // Giro automático tipo plato giratorio sobre el eje vertical del modelo
      this.pivote.quaternion.multiply(quatEje(EJE_Y, AUTO_GIRO_GRADOS_S * dt / 1000));
      this.sucio = true;
    }

    if (Math.abs(this.zoomObjetivo - this.zoom) > 1e-4) {
      this.zoom += (this.zoomObjetivo - this.zoom) * Math.min(1, dt / 80);
      this.colocarCamara();
      this.sucio = true;
    }
  }

  bucle(ahora) {
    requestAnimationFrame(this.bucle);
    const dt = Math.min(ahora - this.tAnterior, 100);
    this.tAnterior = ahora;
    if (!this.visible || !this.cargado) return;

    this.actualizar(ahora, dt);
    if (!this.sucio) return;

    this.renderizarSombra();
    this.renderer.render(this.escena, this.camara);
    this.sincronizarCubo();
    this.sucio = false;
  }
}

/* --- Arranque --- */

document.querySelectorAll('.visor-3d').forEach((contenedor) => {
  try {
    new Visor3D(contenedor);
  } catch (error) {
    console.error('No se pudo iniciar el visor 3D:', error);
  }
});
