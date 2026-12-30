/** Tipos mínimos de blobatar 2.7.0 (`blobatar/blob`, MIT): solo lo que usa kywai. */
export interface BlobatarOptions {
  /** Ancho y alto del SVG (sin él, lo decide el CSS). */
  size?: number
  /** Fondo detrás de la cara: ninguno (false), círculo, cuadrado o «squircle». */
  background?: false | 'circle' | 'square' | 'squircle'
  /** Texto accesible (<title>). */
  title?: string
  /** Tono OKLCH (0–360) de la cara; sin él sale del texto. */
  hue?: number
}
/** SVG de la cara que corresponde a `name`: el mismo texto da siempre la misma cara. */
export function blobatar(name: string, options?: BlobatarOptions): string
