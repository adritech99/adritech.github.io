/* ═══════════════════════════════════════════════════════════
   DATOS DEL CATÁLOGO DE PROGRAMAS
   Array global consumido por js/catalogo-proyectos.js
   (contenedor con data-catalogo="programas").
   Mismo formato que data/proyectos-catalogo.js:
   href, titulo, descripcion, imagen y etiquetas opcionales.
   ═══════════════════════════════════════════════════════════ */

const PROGRAMAS_CATALOGO = [
  {
    href: "ADRITECH_UNINSTALLER.html",
    titulo: "AdriTech Uninstaller",
    descripcion: "Desinstalador avanzado para Windows: lista programas, apps de Microsoft Store y componentes del sistema, y elimina restos en disco, registro y servicios.",
    imagen: "img/programas/AdriTech_Uninstaller.svg",
    imagen_og: "img/programas/AdriTech_Uninstaller_og.png",
    etiquetas: ["Python", "PySide6", "psutil", "Windows"]
  },
  {
    href: "ADRITECH_PULSO.html",
    titulo: "AdriTech Pulso",
    descripcion: "Identifica canciones (una o una carpeta entera), escribe título, artista, álbum, año y género en el archivo e incrusta la carátula del disco.",
    imagen: "img/programas/AdriTech_Pulso.svg",
    imagen_og: "img/programas/AdriTech_Pulso_og.png",
    etiquetas: ["Python", "Audio", "Metadatos", "Windows"]
  }
];
