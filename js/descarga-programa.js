/* ==========================================================================
   DESCARGA DE PROGRAMAS — Botón de descarga siempre en la última versión
   Cada tarjeta con data-programa="CARPETA" lee Programas/CARPETA/version.json
   (lo genera compilar.bat de cada programa) y apunta al .exe más reciente.
   Si aún no hay versión publicada, la tarjeta muestra "Próximamente".

   Uso en el HTML:
     <a class="tarjeta-descarga" data-programa="AdriTech_Uninstaller" href="#">
       ...
       <small data-version>Cargando versión...</small>
     </a>
   ========================================================================== */

(function() {

  function marcarNoDisponible(tarjeta, detalle) {
    tarjeta.removeAttribute("href");
    tarjeta.style.opacity = "0.55";
    tarjeta.style.cursor = "default";
    if (detalle) detalle.textContent = "Próximamente";
  }

  async function prepararTarjeta(tarjeta) {
    const carpeta = tarjeta.dataset.programa;
    const detalle = tarjeta.querySelector("[data-version]");
    const textoExtra = detalle ? (detalle.dataset.version || "") : "";

    try {
      const respuesta = await fetch(`Programas/${carpeta}/version.json`, { cache: "no-store" });
      if (!respuesta.ok) throw new Error(respuesta.status);
      const datos = await respuesta.json();
      if (!datos.version || !datos.url) throw new Error("version.json incompleto");

      // Ruta relativa: funciona igual en la web y al probar la página en local
      const archivo = datos.url.split("/").pop();
      tarjeta.href = `Programas/${carpeta}/${archivo}`;
      tarjeta.setAttribute("download", "");
      if (detalle) {
        detalle.textContent = `Versión ${datos.version}${textoExtra ? " · " + textoExtra : ""}`;
      }
    } catch (error) {
      marcarNoDisponible(tarjeta, detalle);
    }
  }

  function iniciarDescargasProgramas() {
    document.querySelectorAll(".tarjeta-descarga[data-programa]").forEach(prepararTarjeta);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciarDescargasProgramas);
  } else {
    iniciarDescargasProgramas();
  }
})();
