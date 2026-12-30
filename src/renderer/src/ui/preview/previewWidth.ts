/**
 * Ancho de la vista previa de archivos elegido a mano (arrastrando su divisor con el chat). Se guarda en este equipo;
 * null = ancho automático (App.module.css).
 */
const KEY = 'ai-cowork.previewWidth'

/** Lo mínimo que puede medir la vista previa (cabe su cabecera con «⋯», ampliar y cerrar) y lo que se le deja al chat. */
export const PREVIEW_MIN = 320
export const PREVIEW_CHAT_MIN = 300

/** Ajusta un ancho pedido al sitio disponible (chat + vista previa): nunca menos que PREVIEW_MIN ni tanto que el chat baje de PREVIEW_CHAT_MIN. */
export function clampPreviewWidth(width: number, available: number): number {
  const max = Math.max(PREVIEW_MIN, available - PREVIEW_CHAT_MIN)
  return Math.round(Math.min(Math.max(width, PREVIEW_MIN), max))
}

export function readPreviewWidth(): number | null {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isFinite(n) && n >= PREVIEW_MIN ? n : null
  } catch {
    return null
  }
}

export function savePreviewWidth(width: number | null): void {
  try {
    if (width == null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, String(Math.round(width)))
  } catch {
    // Sin almacenamiento (ventana privada…): el ancho dura hasta cerrar.
  }
}
