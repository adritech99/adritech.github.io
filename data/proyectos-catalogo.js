/* ═══════════════════════════════════════════════════════════
   DATOS DEL CATÁLOGO DE PROYECTOS
   Array global consumido por js/catalogo-proyectos.js.
   Cada entrada define enlace, título, descripción, imagen
   y etiquetas opcionales para el grid de proyectos.

   Al subir el sitio (_sync/iniciar.bat), las meta og:* y twitter:*
   de cada .html se generan automáticamente desde aquí.
   ═══════════════════════════════════════════════════════════ */

const PROYECTOS_CATALOGO = [
  {
    href: "PCB_ADC_3304_RASPBERRY_PI.html",
    titulo: "PCB ADC 3304 – Raspberry Pi",
    descripcion: "Diseño de PCB para interfaz entre el conversor analógico-digital MCP3304 y Raspberry Pi. Captura de señales con alta resolución y comunicación SPI.",
    imagen: "img/proyectos/PCB_ADC_3304_RASPBERRY_PI/ADC3304_RASPBERRY_PI_4.webp",
    etiquetas: ["Raspberry Pi", "MCP3304", "SPI", "PCB", "Python", "ADC", "Pantalla OLED", "SSD1306", "THT", "ATX"]
  },
  {
    href: "BASE_DE_DATOS_LABVIEW.html",
    titulo: "Base de datos / LabVIEW",
    descripcion: "Registro de temperaturas con LabVIEW, sensor LM35 y ATmega2560 por RS232, almacenadas con fecha y hora en una base de datos Microsoft Access.",
    imagen: "img/proyectos/BASE_DE_DATOS_LABVIEW/Medidas.webp",
    etiquetas: ["LabVIEW", "Access", "RS232"]
  },
  {
    href: "AUTOMATIZACION_DE_CINTA_TRANSPORTADORA.html",
    titulo: "Automatización cinta transportadora",
    descripcion: "Cinta transportadora controlada por voz con reconocimiento facial y de objetos mediante inteligencia artificial, Raspberry Pi, Python y Node-RED.",
    imagen: "img/proyectos/AUTOMATIZACION_DE_CINTA_TRANSPORTADORA/Cinta_automatizada.webp",
    etiquetas: ["IA", "Raspberry Pi", "Node-RED"]
  },
  {
    href: "DESHUMIDIFICADOR_DIY.html",
    titulo: "Deshumidificador DIY",
    descripcion: "Reconstrucción integral de un deshumidificador mediante una electrónica propia basada en ESP32, incorporando control inteligente, pantalla táctil TFT, firmware personalizado y nuevas funciones de seguridad y monitorización.",
    imagen: "img/proyectos/DESHUMIDIFICADOR DIY/Tarjeta_proyecto_deshumidificador_og.jpg",
    etiquetas: ["ESP32", "PCB", "Pantalla TFT", "ILI9341", "SHT45", "SSR", "MOSFECT", "Proteus", "EEZ Studio", "PlatformIO", "SMD", "THT"]
  }
];
