// Qué pose enseña cada agente (y la cotorra) en el espacio 2D, a partir del estado real que da el motor. Es lo mismo
// que deriva la escena 3D, en sencillo: trabaja, piensa, espera a otro, te necesita, celebra al terminar, duerme.
import type { AgentActivity } from '@shared/types'
import type { MascotMood } from '@/lib/mascot'

export type Pose2D = 'reposo' | 'trabaja' | 'piensa' | 'espera' | 'te-necesita' | 'error' | 'celebra' | 'duerme'

/** Cuánto dura la celebración al terminar una tarea. */
export const CELEBRATE_MS = 4000
/** Sin hacer nada tanto tiempo, el agente se echa a dormir. */
export const SLEEP_AFTER_MS = 10 * 60_000

export interface PoseInput {
  activity: AgentActivity | undefined
  /** Tiene un aviso sin contestar (permiso, pregunta, tarea bloqueada). */
  needsYou: boolean
  /** Cuándo dejó de trabajar por última vez (ms), si lo hizo. */
  doneAt?: number
  /** Desde cuándo está sin hacer nada (ms). */
  idleSince?: number
  now: number
}

export function poseFor(p: PoseInput): Pose2D {
  if (p.activity === 'offline') return 'duerme'
  if (p.activity === 'error') return 'error'
  if (p.needsYou) return 'te-necesita'
  if (p.activity === 'working') return 'trabaja'
  if (p.activity === 'thinking') return 'piensa'
  if (p.activity === 'waiting') return 'espera'
  if (p.doneAt != null && p.now - p.doneAt < CELEBRATE_MS) return 'celebra'
  if (p.idleSince != null && p.now - p.idleSince > SLEEP_AFTER_MS) return 'duerme'
  return 'reposo'
}

/** La cotorra coordinadora: su pose según la del equipo (y la suya propia, que es la del coordinador). */
export function leaderMood(own: Pose2D, team: Pose2D[]): MascotMood {
  if (own === 'te-necesita' || own === 'error' || team.some((x) => x === 'te-necesita' || x === 'error')) return 'te-necesita'
  if (own === 'piensa') return 'piensa'
  if (own === 'trabaja' || team.some((x) => x === 'trabaja' || x === 'piensa' || x === 'espera')) return 'coordina'
  if (own === 'celebra' || team.some((x) => x === 'celebra')) return 'celebra'
  if (own === 'duerme' && team.every((x) => x === 'duerme')) return 'duerme'
  return 'reposo'
}
