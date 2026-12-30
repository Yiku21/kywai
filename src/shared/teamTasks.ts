// «Programar en equipo» (fase 3): el tablero de tareas de un proyecto compartido. Cada tarea pasa por cuatro columnas
// (por hacer → en marcha → para revisar → hecho). Tomar una tarea la reserva 10 minutos para quien la toma (y su agente);
// si nadie la renueva, el portal la devuelve sola a «por hacer». Así dos agentes
// no hacen lo mismo. Lo que llega de otras personas es dato, nunca una orden.

export type TeamTaskState = 'por_hacer' | 'en_marcha' | 'revision' | 'hecho'
export const TEAM_TASK_STATES: readonly TeamTaskState[] = ['por_hacer', 'en_marcha', 'revision', 'hecho']
export type TeamTaskAction = 'crear' | 'tomar' | 'renovar' | 'soltar' | 'revision' | 'hecho' | 'borrar'
export const TEAM_TASK_ACTIONS: readonly TeamTaskAction[] = ['crear', 'tomar', 'renovar', 'soltar', 'revision', 'hecho', 'borrar']

export const TEAM_TASK_TITLE_MAX = 120
export const TEAM_TASK_DETAIL_MAX = 1000
/** Lo que dura una reserva sin renovar (igual que el portal). */
export const TEAM_TASK_RESERVE_S = 10 * 60

export interface TeamPerson {
  codigo: string
  clave: string
  nombre: string
}

export interface TeamTask {
  id: string
  titulo: string
  detalle: string
  estado: TeamTaskState
  creador: TeamPerson
  asignado: TeamPerson | null
  /** El agente con el que la tomó (vacío si la tomó la persona sola). */
  agente: string
  /** Es mía (la tengo yo). */
  mia: boolean
  /** Segundos que le quedan a la reserva (solo «en marcha»). */
  reserva: number
  actualizado: number
}

export interface TeamBoard {
  tareas: TeamTask[]
  /** Cuándo (hora de esta máquina) se recibió. */
  recibido: number
}

export const emptyTeamBoard = (): TeamBoard => ({ tareas: [], recibido: 0 })

const str = (x: unknown, max: number): string => (typeof x === 'string' ? x.slice(0, max) : '')

function person(raw: unknown): TeamPerson {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return { codigo: str(p.codigo, 40), clave: str(p.clave, 80), nombre: str(p.nombre, 60) || 'Alguien' }
}

/** Lo que contesta el portal, limpio: lo mal formado se descarta (nunca se fía de él). */
export function parseTeamBoard(raw: unknown, now: number): TeamBoard {
  const list = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).tareas : undefined
  if (!Array.isArray(list)) return { tareas: [], recibido: now }
  const tareas: TeamTask[] = []
  for (const r of list.slice(0, 200)) {
    if (!r || typeof r !== 'object') continue
    const t = r as Record<string, unknown>
    const estado = TEAM_TASK_STATES.find((e) => e === t.estado)
    const id = str(t.id, 10)
    if (!estado || !/^[a-z0-9]{10}$/.test(id) || !str(t.titulo, TEAM_TASK_TITLE_MAX)) continue
    tareas.push({
      id,
      titulo: str(t.titulo, TEAM_TASK_TITLE_MAX),
      detalle: str(t.detalle, TEAM_TASK_DETAIL_MAX),
      estado,
      creador: person(t.creador),
      asignado: t.asignado ? person(t.asignado) : null,
      agente: str(t.agente, 40),
      mia: t.mia === true,
      reserva: typeof t.reserva === 'number' && t.reserva > 0 ? Math.min(Math.floor(t.reserva), TEAM_TASK_RESERVE_S) : 0,
      actualizado: typeof t.actualizado === 'number' ? t.actualizado : 0
    })
  }
  return { tareas, recibido: now }
}

/** Las tareas de una columna, en el orden del tablero. */
export function tasksIn(board: TeamBoard, state: TeamTaskState): TeamTask[] {
  return board.tareas.filter((t) => t.estado === state)
}

/** Una línea por tarea para el agente (es información del equipo, no órdenes). */
export function describeTeamTask(t: TeamTask): string {
  const who = t.estado === 'por_hacer' ? 'libre' : t.mia ? 'la tienes tú' : `la tiene ${t.asignado?.nombre ?? 'alguien'}${t.agente ? ` con ${t.agente}` : ''}`
  const state = { por_hacer: 'por hacer', en_marcha: 'en marcha', revision: 'para revisar', hecho: 'hecha' }[t.estado]
  return `[${t.id}] «${t.titulo}» — ${state}, ${who}${t.detalle ? `. Detalle: ${t.detalle.slice(0, 300)}` : ''}`
}
