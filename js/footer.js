/* ==========================================================================
   FOOTER — Carga dinámica del pie de página
   Obtiene el HTML del footer desde un archivo externo e inyecta el año actual.
   ========================================================================== */

// Código de la cuenta de GoatCounter (https://CODIGO.goatcounter.com). Vacío = contador desactivado
const GOATCOUNTER_CODIGO = "";

// Ruta con la que se cuenta la página ("/index.html" y "/" son la misma)
const rutaPagina = location.pathname.replace(/\/index\.html$/, "/");

// Registra la visita de la página actual
if (GOATCOUNTER_CODIGO) {
  window.goatcounter = { path: rutaPagina };
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://gc.zgo.at/count.js";
  script.dataset.goatcounter = `https://${GOATCOUNTER_CODIGO}.goatcounter.com/count`;
  document.head.appendChild(script);
}

// Muestra en el pie las visitas de la página actual (si falla, no muestra nada)
function mostrarVisitas() {
  const spanVisitas = document.getElementById("visitas");
  if (!GOATCOUNTER_CODIGO || !spanVisitas) return;

  fetch(`https://${GOATCOUNTER_CODIGO}.goatcounter.com/counter/${encodeURIComponent(rutaPagina)}.json`)
    .then(response => response.ok ? response.json() : null)
    .then(datos => {
      if (datos) spanVisitas.textContent = ` · ${datos.count} visitas`;
    })
    .catch(() => {});
}

// Solicita el contenido de footer.html y lo inserta en el contenedor de la página
fetch("footer.html")
  .then(response => response.text()) // Convierte la respuesta HTTP en texto HTML
  .then(data => {
    // Inserta el HTML recibido dentro del elemento reservado para el footer
    document.getElementById("footer-container").innerHTML = data;

    // Actualiza el año de copyright con el año en curso, si existe el span correspondiente
    const yearSpan = document.getElementById("year");
    if (yearSpan) {
      yearSpan.textContent = new Date().getFullYear(); // Año actual del sistema
    }

    mostrarVisitas();
  });
