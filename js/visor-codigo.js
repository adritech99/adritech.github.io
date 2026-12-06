/* ═══════════════════════════════════════════════════════════
   VISOR DE CÓDIGO — Carga y resaltado estilo VS Code
   Lee archivos .py y .cpp (u otros) vía fetch, aplica Prism y
   personaliza tokens con clases propias (vsc-control, vsc-type, etc.).
   ═══════════════════════════════════════════════════════════ */

const PRISM_COMPONENTES = 'https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/components';

const PALABRAS_CONTROL_CPP = ['if', 'else', 'while', 'for', 'return', 'switch', 'case', 'break'];
const PALABRAS_CONTROL_PYTHON = [
    'if', 'elif', 'else', 'while', 'for', 'return', 'import', 'from', 'as',
    'with', 'try', 'except', 'finally', 'raise', 'pass', 'break', 'continue', 'in',
    'yield', 'async', 'await', 'assert', 'del'
];
// Palabras de Python con color propio (como en VS Code)
const PYTHON_DEFINICION = ['def', 'class', 'lambda'];        // Cian en cursiva
const PYTHON_GLOBAL = ['global', 'nonlocal'];                // Rosa
const PYTHON_LOGICOS = ['and', 'or', 'not', 'is'];           // Morado
// Tipos integrados (pistacho subrayado); el resto de builtins (print, abs, len...) son funciones
const PYTHON_TIPOS_INTEGRADOS = ['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'bytes',
    'bytearray', 'object', 'type', 'range', 'frozenset', 'complex'];
const MODIFICADORES_CPP = ['const', 'static', 'constexpr'];
const TIPOS_CPP = ['int', 'byte', 'bool', 'float', 'void', 'char', 'long', 'uint8_t', 'uint16_t', 'uint32_t'];

const TIPOS_PISTACHO = [
    'TFT_eSPI',
    'XPT2046_Touchscreen',
    'SensirionI2cSht4x',
    'Calib',
    'P',
    'TS_Point',
    'lv_color_t',
    'lv_disp_draw_buf_t',
    'lv_disp_drv_t',
    'lv_area_t',
    'lv_indev_drv_t',
    'lv_indev_data_t',
    'SemaphoreHandle_t',
    'TaskHandle_t',
    'TickType_t'
];

/** Detecta el lenguaje Prism según la extensión del archivo. */
function inferirLenguajeDesdeRuta(ruta) {
    const extension = ruta.split('.').pop().toLowerCase();

    if (extension === 'py') return 'python';
    if (['cpp', 'cc', 'cxx', 'h', 'hpp', 'hxx', 'c'].includes(extension)) return 'cpp';

    return 'cpp';
}

/** Carga un script de Prism solo si hace falta. */
function cargarScriptPrism(url) {
    if (document.querySelector(`script[src="${url}"]`)) {
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`No se pudo cargar ${url}`));
        document.head.appendChild(script);
    });
}

/** Asegura que Prism tenga el gramático del lenguaje pedido. */
async function asegurarPrismLenguaje(lenguaje) {
    if (!window.Prism) return;

    if (lenguaje === 'python' && !Prism.languages.python) {
        await cargarScriptPrism(`${PRISM_COMPONENTES}/prism-python.min.js`);
    }

    // Prism solo marca como función el nombre tras "def"; aquí también las llamadas
    // (cv2.VideoCapture(), sleep(), r.listen()...). Va tras keyword/builtin para no pisarlos.
    if (lenguaje === 'python' && !Prism.languages.python['llamada-funcion']) {
        Prism.languages.insertBefore('python', 'boolean', {
            'llamada-funcion': {
                pattern: /\b[A-Za-z_]\w*(?=\s*\()/,
                alias: 'function'
            }
        });
    }

    if (lenguaje === 'cpp') {
        if (!Prism.languages.c) {
            await cargarScriptPrism(`${PRISM_COMPONENTES}/prism-c.min.js`);
        }
        if (!Prism.languages.cpp) {
            await cargarScriptPrism(`${PRISM_COMPONENTES}/prism-cpp.min.js`);
        }

        Prism.languages.cpp['custom-types'] = {
            pattern: /\b(?:SemaphoreHandle_t|TaskHandle_t)\b/,
            alias: 'class-name'
        };
    }
}

/** Envuelve tipos Pistacho en <span class="token vsc-pistacho">. */
function resaltarTiposPistacho(codeElement) {
    const patron = new RegExp(`\\b(${TIPOS_PISTACHO.join('|')})\\b`, 'g');
    const walker = document.createTreeWalker(codeElement, NodeFilter.SHOW_TEXT);
    const nodos = [];

    while (walker.nextNode()) {
        const nodo = walker.currentNode;
        if (!patron.test(nodo.textContent)) continue;
        if (nodo.parentElement.closest('.token')) continue;
        nodos.push(nodo);
        patron.lastIndex = 0;
    }

    nodos.forEach(nodo => {
        const fragmento = document.createDocumentFragment();
        const partes = nodo.textContent.split(patron);

        partes.forEach(parte => {
            if (TIPOS_PISTACHO.includes(parte)) {
                const span = document.createElement('span');
                span.className = 'token vsc-pistacho';
                span.textContent = parte;
                fragmento.appendChild(span);
            } else if (parte) {
                fragmento.appendChild(document.createTextNode(parte));
            }
        });

        nodo.parentNode.replaceChild(fragmento, nodo);
    });
}

/* --- Coloreado semántico de Python (módulos, clases y funciones) --- */

/**
 * Nombres de las líneas import / from ... import ...
 *  - uso:   lo que se usa luego en el código (primer módulo, alias, nombres importados)
 *  - todos: además las partes intermedias (paho.mqtt.client), solo coloreadas en la propia línea import
 */
function nombresImportadosPython(texto) {
    const uso = new Set();
    const todos = new Set();
    const palabrasClave = new Set(['as', 'import', 'from']);
    texto.split('\n').forEach(linea => {
        const m = linea.replace(/#.*$/, '').match(/^\s*(?:from\s+([\w.]+)\s+)?import\s+(.+)$/);
        if (!m) return;
        const elementos = [];
        if (m[1]) elementos.push(m[1]);
        m[2].split(',').forEach(e => elementos.push(e.trim()));
        elementos.forEach(el => {
            const [ruta, alias] = el.split(/\s+as\s+/);
            const partes = (ruta.match(/[A-Za-z_]\w*/g) || []).filter(n => !palabrasClave.has(n));
            partes.forEach(n => todos.add(n));
            if (partes.length) uso.add(partes[0]);                                // Primer módulo (paho)
            if (alias) { uso.add(alias.trim()); todos.add(alias.trim()); }        // Alias (mqtt, np)
            else if (m[1] && partes.length) uso.add(partes[partes.length - 1]);   // from x import y → y
        });
    });
    return { uso, todos };
}

/** Envuelve en un span los nombres de texto plano: en líneas import los de "todos"; en el resto los de "uso". */
function resaltarNombresPlanos(codeElement, nombres, clasePorNombre) {
    const { uso, todos } = nombres;
    if (!todos.size) return;
    const patronUso = uso.size ? new RegExp(`(?<![.\\w])(${[...uso].join('|')})\\b`) : null;
    const patronTodos = new RegExp(`\\b(${[...todos].join('|')})\\b`);
    const texto = codeElement.textContent;
    const walker = document.createTreeWalker(codeElement, NodeFilter.SHOW_TEXT);
    const nodos = [];
    let pos = 0;
    while (walker.nextNode()) {
        const nodo = walker.currentNode;
        const inicio = pos;
        pos += nodo.textContent.length;
        if (nodo.parentElement.closest('.token')) continue;   // No tocar comentarios, textos, etc.
        const desdeLinea = texto.lastIndexOf('\n', inicio - 1) + 1;
        const finLinea = texto.indexOf('\n', inicio);
        const linea = texto.slice(desdeLinea, finLinea === -1 ? texto.length : finLinea);
        const esImport = /^\s*(?:from\s+[\w.]+\s+)?import\s/.test(linea);
        const patron = esImport ? patronTodos : patronUso;
        if (patron && patron.test(nodo.textContent)) nodos.push({ nodo, patron: new RegExp(patron.source, 'g'), esImport });
    }
    nodos.forEach(({ nodo, patron, esImport }) => {
        const conjunto = esImport ? todos : uso;
        const fragmento = document.createDocumentFragment();
        nodo.textContent.split(patron).forEach(parte => {
            if (conjunto.has(parte)) {
                const span = document.createElement('span');
                span.className = `token ${clasePorNombre(parte)}`;
                span.textContent = parte;
                fragmento.appendChild(span);
            } else if (parte) {
                fragmento.appendChild(document.createTextNode(parte));
            }
        });
        nodo.parentNode.replaceChild(fragmento, nodo);
    });
}

/** Parámetros de cada def (en todo su cuerpo) y argumentos con nombre (lang=, duration=...) → naranja cursiva. */
function resaltarParametrosPython(codeElement) {
    const texto = codeElement.textContent;
    const lineas = texto.split('\n');

    // Desplazamiento inicial de cada línea y búsqueda de la línea de un desplazamiento
    const inicioLinea = [];
    let acumulado = 0;
    lineas.forEach(l => { inicioLinea.push(acumulado); acumulado += l.length + 1; });
    const lineaDe = (desp) => {
        let lo = 0, hi = inicioLinea.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (inicioLinea[mid] <= desp) lo = mid; else hi = mid - 1;
        }
        return lo;
    };

    // Ámbitos: líneas del cuerpo de cada def y sus parámetros
    const ambitos = [];
    lineas.forEach((linea, i) => {
        const m = linea.match(/^(\s*)def\s+\w+\s*\((.*)\)\s*(?:->.*)?:/);
        if (!m) return;
        const nombres = new Set(m[2].split(',')
            .map(p => p.trim().split(/[=:]/)[0].replace(/^\*+/, '').trim())
            .filter(n => /^[A-Za-z_]\w*$/.test(n)));
        if (!nombres.size) return;
        let fin = i;
        for (let j = i + 1; j < lineas.length; j++) {
            if (!lineas[j].trim() || /^\s*#/.test(lineas[j])) continue;   // Ignora vacías y comentarios
            if (lineas[j].match(/^\s*/)[0].length <= m[1].length) break;
            fin = j;
        }
        ambitos.push({ desde: i, hasta: fin, nombres });
    });

    // Desplazamiento de cada nodo de texto y zonas ignoradas (textos y comentarios)
    const nodos = [];
    const ignorar = new Uint8Array(texto.length);
    const walker = document.createTreeWalker(codeElement, NodeFilter.SHOW_TEXT);
    let pos = 0;
    while (walker.nextNode()) {
        const nodo = walker.currentNode;
        const largo = nodo.textContent.length;
        const enToken = nodo.parentElement.closest('.token');
        if (enToken && nodo.parentElement.closest('.token.string, .token.comment, .token.triple-quoted-string')) {
            ignorar.fill(1, pos, pos + largo);
        }
        if (!enToken) nodos.push({ nodo, inicio: pos });
        pos += largo;
    }

    // Profundidad de paréntesis en cada posición (fuera de textos y comentarios)
    const profundidad = new Int16Array(texto.length);
    let nivel = 0;
    for (let i = 0; i < texto.length; i++) {
        profundidad[i] = nivel;
        if (ignorar[i]) continue;
        if (texto[i] === '(') nivel++;
        else if (texto[i] === ')') nivel = Math.max(0, nivel - 1);
    }

    const esArgumentoConNombre = (desde, hasta) => {
        if (profundidad[desde] <= 0) return false;
        let q = hasta;
        while (q < texto.length && /[ \t]/.test(texto[q])) q++;
        if (texto[q] !== '=' || texto[q + 1] === '=') return false;
        let b = desde - 1;
        while (b >= 0 && /\s/.test(texto[b])) b--;
        return texto[b] === '(' || texto[b] === ',';
    };

    nodos.forEach(({ nodo, inicio }) => {
        const contenido = nodo.textContent;
        const patron = /[A-Za-z_]\w*/g;
        let partes = [];
        let ultimo = 0;
        let m;
        while ((m = patron.exec(contenido)) !== null) {
            const abs = inicio + m.index;
            if (texto[abs - 1] === '.') continue;                        // Atributo, no variable
            const linea = lineaDe(abs);
            const esParametro = ambitos.some(a => linea >= a.desde && linea <= a.hasta && a.nombres.has(m[0]));
            if (!esParametro && !esArgumentoConNombre(abs, abs + m[0].length)) continue;
            partes.push(contenido.slice(ultimo, m.index));
            partes.push(m[0]);
            ultimo = m.index + m[0].length;
        }
        if (!partes.length) return;
        partes.push(contenido.slice(ultimo));
        const fragmento = document.createDocumentFragment();
        partes.forEach((parte, idx) => {
            if (idx % 2 === 1) {
                const span = document.createElement('span');
                span.className = 'token vsc-param';
                span.textContent = parte;
                fragmento.appendChild(span);
            } else if (parte) {
                fragmento.appendChild(document.createTextNode(parte));
            }
        });
        nodo.parentNode.replaceChild(fragmento, nodo);
    });
}

function aplicarColoresPython(codeElement) {
    const texto = codeElement.textContent;
    const nombres = nombresImportadosPython(texto);
    const importados = nombres.todos;
    const esClase = n => /^[A-Z]/.test(n) || (importados.has(n) && /[A-Z]/.test(n)); // Client, Process, gTTS...
    const seLlamaComoFuncion = n => new RegExp(`(?<![.\\w])${n}\\s*\\(`).test(texto);

    // Palabras clave con color propio
    codeElement.querySelectorAll('.token.keyword').forEach(token => {
        const palabra = token.textContent.trim();
        if (PYTHON_DEFINICION.includes(palabra)) token.classList.add('vsc-def');          // def, class: cian cursiva
        else if (PYTHON_GLOBAL.includes(palabra)) token.className = 'token vsc-rosa-custom'; // global: rosa
        else if (PYTHON_LOGICOS.includes(palabra)) token.className = 'token vsc-logico';     // and, or, not: morado
        else if (palabra === 'print') token.className = 'token function';                    // print(): naranja
    });

    // Funciones integradas: tipos (int, float, str...) en pistacho; el resto (abs, len...) en naranja
    codeElement.querySelectorAll('.token.builtin').forEach(token => {
        const esMetodo = (token.previousSibling?.textContent || '').trim().endsWith('.');   // cap.set(...)
        token.className = (!esMetodo && PYTHON_TIPOS_INTEGRADOS.includes(token.textContent.trim()))
            ? 'token vsc-pistacho'
            : 'token function';
    });

    // Llamadas a clases (Client(), Process(), gTTS()...) → pistacho
    codeElement.querySelectorAll('.token.function').forEach(token => {
        const antes = token.previousSibling?.textContent || '';
        if (esClase(token.textContent) && !/\bdef\s+$/.test(antes)) {
            token.className = 'token vsc-pistacho';
        }
    });

    // Módulos, alias y clases importados → pistacho; funciones importadas (sleep) → naranja
    resaltarNombresPlanos(codeElement, nombres, nombre =>
        (!esClase(nombre) && seLlamaComoFuncion(nombre)) ? 'function' : 'vsc-pistacho');

    // Nombres de funciones definidas con def (también al pasarlas como valor: target=mi_funcion)
    const funcionesDef = new Set((texto.match(/^[ 	]*def[ 	]+[A-Za-z_]\w*/gm) || [])
        .map(l => l.trim().split(/\s+/)[1]));
    resaltarNombresPlanos(codeElement, { uso: funcionesDef, todos: funcionesDef }, () => 'function');

    resaltarParametrosPython(codeElement);

    // Módulos, alias y clases (pistacho) van subrayados, como en el editor
    codeElement.querySelectorAll('.token.vsc-pistacho').forEach(t => t.classList.add('vsc-subrayado'));

}

/** Aplica colores VS Code según el lenguaje del archivo. */
function aplicarEstiloTokens(codeElement, lenguaje) {
    const palabrasControl = lenguaje === 'python' ? PALABRAS_CONTROL_PYTHON : PALABRAS_CONTROL_CPP;

    codeElement.querySelectorAll('.token').forEach(token => {
        const word = token.textContent.trim();

        if (palabrasControl.includes(word)) {
            token.className = 'token vsc-control';
        }

        if (lenguaje === 'cpp' && MODIFICADORES_CPP.includes(word)) {
            token.className = 'token vsc-rosa-custom';
        }

        if (lenguaje === 'cpp' && TIPOS_CPP.includes(word)) {
            token.className = 'token vsc-type';
        }
    });

    if (lenguaje === 'cpp') {
        resaltarTiposPistacho(codeElement);
    }

    if (lenguaje === 'python') {
        aplicarColoresPython(codeElement);
    }
}

/** Inicializa todos los contenedores con atributo data-ruta. */
async function inicializarVisoresCodigo() {
    const visores = document.querySelectorAll('[data-ruta]');

    for (const visor of visores) {
        const ruta = visor.getAttribute('data-ruta');
        const lenguaje = visor.getAttribute('data-lenguaje') || inferirLenguajeDesdeRuta(ruta);

        visor.innerHTML = `
        <div class="vsc-header">
            <div class="vsc-dots">
                <span class="dot red"></span>
                <span class="dot yellow"></span>
                <span class="dot green"></span>
            </div>
        </div>
        <pre class="line-numbers"><code class="language-${lenguaje}">Cargando código...</code></pre>
        `;

        const codeElement = visor.querySelector('code');

        try {
            const respuesta = await fetch(ruta);
            if (!respuesta.ok) throw new Error('404');

            const texto = await respuesta.text();
            codeElement.textContent = texto;

            if (window.Prism) {
                await asegurarPrismLenguaje(lenguaje);
                Prism.highlightElement(codeElement);

                setTimeout(() => aplicarEstiloTokens(codeElement, lenguaje), 50);
            }
        } catch (err) {
            codeElement.textContent = `Error: No se pudo cargar el archivo en ${ruta}`;
        }
    }
}

document.addEventListener('DOMContentLoaded', inicializarVisoresCodigo);
