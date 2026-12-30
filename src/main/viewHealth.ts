/**
 * Las vistas del equipo en el registro de salud.
 *
 * El espacio en 3D y en 2D (y la ventana) se dibujan en la interfaz, no aquí: es ella la que sabe si abrieron o si
 * fallaron, y lo cuenta con `reportView` (lib/viewHealth.ts del renderer). Aquí solo se valida y se apunta en
 * healthLog.ts con la función `view`, para que «Salud» de kywai cloud enseñe también cómo van las vistas.
 *
 * Solo datos: qué vista, si abrió y la clase de fallo. Lo que llega de fuera no se cree: una vista desconocida no se
 * apunta, el motivo se recorta a una línea y el mismo aviso repetido (varias ventanas o dispositivos a la vez, una
 * interfaz con un fallo en bucle) cuenta una sola vez cada diez minutos.
 */
import { recordHealth } from './healthLog'

const VIEWS: Record<string, string> = { '3d': '3D', '2d': '2D', app: 'ventana' }
const SAME_MS = 10 * 60_000
const WHY_MAX = 160
const last = new Map<string, number>()

/** Apunta cómo fue una vista. Devuelve si se apuntó (false: dato no válido o repetido hace poco). */
export function recordView(view: unknown, ok: unknown, why?: unknown, now = Date.now()): boolean {
  if (typeof view !== 'string' || !Object.hasOwn(VIEWS, view) || typeof ok !== 'boolean') return false
  const reason = ok || typeof why !== 'string' ? '' : why.replace(/\s+/g, ' ').trim().slice(0, WHY_MAX)
  const key = `${view}|${ok}|${reason}`
  if (now - (last.get(key) ?? -Infinity) < SAME_MS) return false
  last.set(key, now)
  for (const [k, at] of last) if (now - at >= SAME_MS) last.delete(k)
  recordHealth('view', ok, { how: VIEWS[view], at: now, ...(reason ? { why: reason } : ok ? {} : { why: 'falló al dibujar' }) })
  return true
}

/** Solo para las pruebas. */
export function __resetViewHealthForChecks(): void {
  last.clear()
}
