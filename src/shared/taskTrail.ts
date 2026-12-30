/**
 * Rastro de archivos de una tarea: los últimos que el agente creó o editó, con cuántas veces y cuándo fue la última.
 * Es lo que enseña la tarjeta «en vivo» (chat y lista de tareas, Órbita y iPhone): «src/pagos.ts ×3 · hace 12 s».
 * Sale de los avisos de archivo que el agente ya da; no cuesta nada del modelo.
 */
export interface TrailFile {
  path: string
  /** Veces que lo tocó en esta tarea. */
  n: number
  /** Cuándo (hora del servidor) fue la última vez. */
  at: number
}

/** Cuántos archivos se guardan (los más recientes primero). */
export const TRAIL_MAX = 8

/** Apunta que `path` se acaba de tocar: sube al principio y suma una vez. No modifica la lista que recibe. */
export function bumpTrail(trail: readonly TrailFile[] | undefined, path: string, now: number): TrailFile[] {
  const rest = (trail ?? []).filter((f) => f.path !== path)
  const before = (trail ?? []).find((f) => f.path === path)
  return [{ path, n: (before?.n ?? 0) + 1, at: now }, ...rest].slice(0, TRAIL_MAX)
}
