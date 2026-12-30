/**
 * Vídeo flotante de la música: el reproductor oficial de YouTube sale del panel a una ventanita propia, siempre
 * encima, que se mueve y cambia de tamaño. En la app de escritorio y el cliente la interfaz la abre con
 * window.open(about:blank, FLOATING_VIDEO_NAME) y el proceso principal le da la forma (sin marco, siempre encima,
 * en todos los escritorios); la interfaz pone dentro el reproductor, como en el panel.
 */

/** Nombre de la ventana: así la reconoce el proceso principal. */
export const FLOATING_VIDEO_NAME = 'kywai-video-flotante'

/** Tamaño de partida del vídeo (16:9) y mínimo de la ventana. */
export const FLOATING_VIDEO_SIZE = { width: 480, height: 270, minWidth: 256, minHeight: 144 }

/** Alto de la barra de arriba de la ventana (botones y asa para moverla): la ventana es 16:9 más esta barra. */
export const FLOATING_BAR = 28

/** La ventana que pide la interfaz es la del vídeo flotante (y no un enlace o un chat suelto). */
export function isFloatingVideoOpen(url: string, frameName: string): boolean {
  return frameName === FLOATING_VIDEO_NAME && (url === '' || url === 'about:blank')
}

export interface FloatingBounds {
  x: number
  y: number
  width: number
  height: number
}

/** Sitio guardado razonable (números finitos y un tamaño mínimo), o null. */
export function cleanBounds(raw: unknown): FloatingBounds | null {
  if (!raw || typeof raw !== 'object') return null
  const b = raw as Record<string, unknown>
  const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)
  const x = n(b.x)
  const y = n(b.y)
  const width = n(b.width)
  const height = n(b.height)
  if (x === null || y === null || width === null || height === null) return null
  if (width < FLOATING_VIDEO_SIZE.minWidth || height < FLOATING_VIDEO_SIZE.minHeight || width > 4000 || height > 3000) return null
  return { x, y, width, height }
}

/** Características de window.open para la ventana: el sitio y tamaño recordados o el de partida (y el sistema elige dónde). */
export function floatingFeatures(saved: FloatingBounds | null): string {
  if (saved) return `popup,width=${saved.width},height=${saved.height},left=${saved.x},top=${saved.y}`
  return `popup,width=${FLOATING_VIDEO_SIZE.width},height=${FLOATING_VIDEO_SIZE.height + FLOATING_BAR}`
}
