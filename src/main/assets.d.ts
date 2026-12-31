// Importar un archivo con «?asset» da su ruta en disco (src/compilar/nucleo.config.ts lo copia junto al motor al compilar).
declare module '*?asset' {
  const path: string
  export default path
}

/** El texto de un archivo, metido en el programa al compilar (de serie en Vite). */
declare module '*?raw' {
  const texto: string
  export default texto
}
