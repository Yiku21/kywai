// Red de seguridad de las vistas del equipo (el espacio en 3D y en 2D) y de la ventana.
//
// Las vistas pasan las mismas comprobaciones que el resto de kywai:
//  - Si el 3D no puede abrirse (el equipo no tiene tarjeta gráfica disponible, el sistema la desactivó, se pierde el
//    lienzo una y otra vez) o falla al dibujar, kywai enseña el 2D y lo dice, en vez de dejar la ventana en blanco.
//    Lo elegido no cambia: la próxima vez se vuelve a intentar el 3D.
//  - Cómo fue cada vista queda en el registro de salud del equipo (`reportView`), que lee «Salud» de kywai cloud.
//    Solo datos: la vista, si abrió y la clase de fallo; nunca nada de lo que escribió la persona.
import { create } from 'zustand'
import { api } from '@/lib/api'
import { showSpaceModeForNow, spaceModeForced } from '@/lib/spaceMode'

/** `app` es la ventana entera (la red de seguridad de main.tsx). */
export type ViewName = '3d' | '2d' | 'app'

/** Por qué se está viendo el 2D con el 3D elegido: el equipo no pudo abrirlo, o falló en marcha. */
export type ViewNotice = 'sin-webgl' | 'fallo-3d'

export const useViewNotice = create<{ notice: ViewNotice | null }>(() => ({ notice: spaceModeForced() ? 'sin-webgl' : null }))

/** Lo que ya se apuntó en esta sesión: cada resultado distinto, una sola vez. */
const sent = new Set<string>()

/** Solo para las pruebas. */
export function __resetViewHealthForChecks(): void {
  sent.clear()
  useViewNotice.setState({ notice: null })
}

/** Apunta en el registro de salud del equipo cómo fue una vista. Nunca lanza ni espera. */
export function reportView(view: ViewName, ok: boolean, why?: string): void {
  const key = `${view}|${ok}|${why ?? ''}`
  if (sent.has(key)) return
  sent.add(key)
  try {
    void Promise.resolve(api?.reportView?.(view, ok, why)).catch(() => undefined)
  } catch {
    /* un servidor anterior no lo conoce: no pasa nada */
  }
}

/**
 * La clase de un fallo, sin nada que pueda haber escrito la persona: el tipo de error y su mensaje sin lo que va entre
 * comillas (ahí es donde un error cita datos) y en una línea.
 */
export function viewWhy(error: unknown): string {
  const name = error instanceof Error && error.name && error.name !== 'Error' ? error.name : ''
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  if (/webgl/i.test(raw) && /context|contexto/i.test(raw)) return 'no se pudo crear el lienzo 3D (WebGL)'
  const line = raw
    .split('\n')[0]
    .replace(/"[^"]*"|'[^']*'|`[^`]*`|«[^»]*»|“[^”]*”/g, '«…»')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
  return [name, line].filter(Boolean).join(': ') || 'error al dibujar'
}

/** El 3D abrió y dibuja. */
export function view3dOk(): void {
  reportView('3d', true)
  if (useViewNotice.getState().notice) useViewNotice.setState({ notice: null })
}

/** El 3D falló: se enseña el 2D hasta cerrar la app (lo elegido no cambia), se avisa y se apunta. */
export function view3dFailed(why: string): void {
  reportView('3d', false, why)
  useViewNotice.setState({ notice: 'fallo-3d' })
  showSpaceModeForNow('2d')
}

/** Cierra el aviso (la persona ya lo leyó o eligió quedarse en 2D). */
export function dismissViewNotice(): void {
  useViewNotice.setState({ notice: null })
}

/** Cuántas veces puede perderse el lienzo del 3D en `LOST_WINDOW_MS` antes de dejar de recrearlo. */
export const LOST_MAX = 3
export const LOST_WINDOW_MS = 2 * 60_000

/**
 * ¿Se perdió el lienzo del 3D demasiadas veces seguidas? Una pérdida suelta (el sistema reinició la tarjeta gráfica)
 * se arregla creando otro lienzo; si se repite, recrearlo sin fin solo deja la pantalla parpadeando en negro.
 */
export function lostTooOften(times: readonly number[], now: number): boolean {
  return times.filter((t) => now - t < LOST_WINDOW_MS).length >= LOST_MAX
}
