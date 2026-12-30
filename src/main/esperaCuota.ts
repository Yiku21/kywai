// Seguir donde se quedó cuando se acaba la cuota (idea de Hermes Agent 1.0, 15 dic 2026). Si un agente se queda sin
// cuota a mitad de una tarea y no hay otro libre que la siga, la tarea ya no muere: espera a que su cuota se renueve y
// el mismo agente la sigue en la misma sesión (lo que leyó e hizo) y en la misma carpeta. Solo si la espera es
// razonable (hasta MAX_ESPERA_MS) y como mucho MAX_ESPERAS veces seguidas; si no, falla como antes y decides tú.
import type { QuotaInfo } from '@shared/types'

/** Lo más que se espera a que vuelva la cuota (Hermes usa 6 h para su auto_resume). */
export const MAX_ESPERA_MS = 6 * 60 * 60_000
/** Veces seguidas que una misma tarea espera su cuota. */
export const MAX_ESPERAS = 3
/** Sin hora de renovación conocida: se vuelve a probar a los 15 min (lo mismo que descansa un agente sin cuota). */
export const ESPERA_SIN_HORA_MS = 15 * 60_000
/** Margen tras la hora de renovación, para no llegar un segundo antes. */
export const MARGEN_MS = 30_000

/** Cuándo se renueva la cuota de ese grupo, si se sabe y es futura. */
export function renuevaCuota(quotas: QuotaInfo[], groupId: string | undefined, now: number): number | null {
  if (!groupId) return null
  const q = quotas.find((x) => x.id === groupId)
  const at = q?.resetsAt
  return typeof at === 'number' && at > now ? at : null
}

/** Cuándo vuelve a probar la tarea, o null si no merece la pena esperar (demasiado lejos o ya esperó bastante). */
export function planEsperaCuota(o: { now: number; resetsAt: number | null; esperas: number }): number | null {
  if (o.esperas >= MAX_ESPERAS) return null
  const at = (o.resetsAt ?? o.now + ESPERA_SIN_HORA_MS) + MARGEN_MS
  return at - o.now <= MAX_ESPERA_MS ? at : null
}

/**
 * Descansos de un agente sin cuota cuando no se sabe cuándo se renueva: 15 min la primera vez y luego cada vez más.
 * Con solo 15 min fijos, un agente con la cuota del día agotada volvía a recibir trabajo cada cuarto de hora y fallaba
 * otra vez (26 dic 2026: Gemini sin cuota 4 veces en tres horas en el mismo espacio).
 */
export const DESCANSOS_SIN_CUOTA_MS = [15 * 60_000, 60 * 60_000, 3 * 60 * 60_000, 6 * 60 * 60_000]

/** Cuánto se aparta a un agente que se quedó sin cuota (seguidas: las veces anteriores sin acabar bien entre medias). */
export function descansoSinCuota(o: { now: number; resetsAt: number | null; seguidas: number }): number {
  if (o.resetsAt != null && o.resetsAt > o.now) return Math.min(o.resetsAt - o.now + MARGEN_MS, 24 * 60 * 60_000)
  return DESCANSOS_SIN_CUOTA_MS[Math.min(Math.max(0, o.seguidas), DESCANSOS_SIN_CUOTA_MS.length - 1)]
}
