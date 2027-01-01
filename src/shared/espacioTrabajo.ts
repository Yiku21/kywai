/**
 * Panel «Espacio de trabajo» del chat (15 dic 2026, el equipo eligió la maqueta A2): sustituye a la fila de pestañas de
 * arriba (Tareas, Tablero, Resultados, Archivos, Memoria, Rutinas, Secretos). Cada proyecto usa unas sí y otras no,
 * así que el panel se arma con lo que hay: una sección sale cuando los agentes ya tienen algo en ella, cuando la
 * persona la fijó con «Añadir al panel» o cuando está abierta. El resto espera en «Añadir al panel».
 *
 * Lógica pura (sin React) para que la prueba la fije.
 */

export type SeccionTrabajo = 'files' | 'memory' | 'team' | 'tasks' | 'board' | 'results' | 'routines' | 'secrets' | 'mods'

/** «Entorno»: lo del proyecto en sí. Archivos siempre está: todo proyecto tiene su carpeta. */
export const SECCIONES_ENTORNO: readonly SeccionTrabajo[] = ['files', 'memory', 'team']
/** «Lo que van haciendo»: lo que crean los agentes al trabajar. */
export const SECCIONES_TRABAJO: readonly SeccionTrabajo[] = ['tasks', 'results', 'board', 'routines', 'secrets', 'mods']

/** Cuántas cosas hay en cada sección (las que no se saben cuentan 0). */
export type CuentasTrabajo = Partial<Record<SeccionTrabajo, number>>

export interface PanelTrabajo {
  entorno: SeccionTrabajo[]
  trabajo: SeccionTrabajo[]
  /** Las que aún no se usan en este proyecto: van en «Añadir al panel». */
  sinUsar: SeccionTrabajo[]
}

/** Secciones que salen solas en cuanto tienen algo. Equipo, Tablero y Secretos solo salen si la persona los fija. */
const SALEN_SOLAS: ReadonlySet<SeccionTrabajo> = new Set<SeccionTrabajo>(['memory', 'tasks', 'results', 'routines', 'mods'])

export function panelTrabajo(cuentas: CuentasTrabajo, fijadas: readonly string[], abierta?: string | null): PanelTrabajo {
  const fija = new Set(fijadas)
  const sale = (id: SeccionTrabajo): boolean =>
    id === 'files' || id === abierta || fija.has(id) || (SALEN_SOLAS.has(id) && (cuentas[id] ?? 0) > 0)
  // Mods solo existe si algún mod encendido trae paneles: sin ellos tampoco se ofrece.
  const existe = (id: SeccionTrabajo): boolean => id !== 'mods' || (cuentas.mods ?? 0) > 0 || id === abierta
  const entorno = SECCIONES_ENTORNO.filter((id) => existe(id) && sale(id))
  const trabajo = SECCIONES_TRABAJO.filter((id) => existe(id) && sale(id))
  const sinUsar = [...SECCIONES_ENTORNO, ...SECCIONES_TRABAJO].filter((id) => existe(id) && !sale(id))
  return { entorno, trabajo, sinUsar }
}

/** Fijar o quitar una sección del panel (sin repetir y sin perder el orden de las demás). */
export function alternarFijada(fijadas: readonly string[], id: SeccionTrabajo): string[] {
  return fijadas.includes(id) ? fijadas.filter((x) => x !== id) : [...fijadas, id]
}
