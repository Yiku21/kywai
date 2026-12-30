/**
 * Ancho del panel de la derecha del chat (Espacio de trabajo con sus hilos): se ensancha o estrecha arrastrando su borde
 * izquierdo (27 dic 2026: «el panel de los hilos es fijo»). Dos anchos guardados: el de la lista y el de un hilo
 * abierto dentro, que pide más sitio para leer y escribir.
 */
export const PANEL_WIDTH = { list: 300, hilo: 420 } as const
export const PANEL_MIN = 240
export const PANEL_MAX = 900
/** El panel nunca se come más de esta parte de la ventana: el chat tiene que seguir viéndose. */
export const PANEL_MAX_SHARE = 0.7

/** El ancho que vale: entre el mínimo y el máximo, y sin pasar de la parte de la ventana que le toca. */
export function clampPanelWidth(width: number, windowWidth: number): number {
  const max = Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.floor(windowWidth * PANEL_MAX_SHARE)))
  if (!Number.isFinite(width)) return PANEL_MIN
  return Math.round(Math.min(max, Math.max(PANEL_MIN, width)))
}

/** Lo guardado, si es un número que se puede usar; si no, el de siempre. */
export function readPanelWidth(raw: string | null, fallback: number): number {
  const n = raw == null ? NaN : Number(raw)
  return Number.isFinite(n) && n > 0 ? n : fallback
}
