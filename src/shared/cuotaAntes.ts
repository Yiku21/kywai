/**
 * Mover el trabajo ANTES de que se acabe la cuota (24 dic 2026; idea de Friday). El reparto ya mira la cuota al planear,
 * pero entre el plan y el arranque pueden pasar horas: una tarea larga empezaba con un 3 % y se cortaba a medias, y el
 * relevo tenía que rehacer parte. Esto se mira justo al empezar.
 */

/** Si se renueva en menos de esto, no compensa cambiar de agente. */
export const RENEWS_SOON_MS = 15 * 60_000

export interface QuotaLeft {
  /** Lo que queda (0 a 100); null si no se sabe. */
  pct: number | null
  unlimited?: boolean
  resetsAt?: number | null
}

/** ¿Va tan justo que la tarea podría cortarse a medias? Sin medida no se supone nada. */
export function wontLast(q: QuotaLeft | undefined, alert: number, easy: boolean, now = Date.now()): boolean {
  if (!q || q.unlimited || q.pct == null || easy) return false
  if (q.pct > alert) return false
  return !(q.resetsAt && q.resetsAt > now && q.resetsAt - now < RENEWS_SOON_MS)
}

/** ¿El otro tiene cuota medida de sobra para que el cambio merezca la pena? */
export function hasRoom(q: QuotaLeft | undefined, warn: number): boolean {
  return !!q && (q.unlimited === true || (q.pct != null && q.pct > warn + 10))
}
