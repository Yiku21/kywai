// Avisar antes de que caduque la sesión de un agente (30 dic 2026, idea vista en Agently).
//
// Sin esto te enterabas al fallar una tarea. Solo se avisa cuando se sabe la fecha:
// - Claude Code la dice en `claude auth status --json` (`loginExpiresAt`, desde su versión 2.1.318). Usarlo no la mueve:
//   solo entrar otra vez. Puede acabar hasta 3 días antes de esa fecha.
// - En kywai Cloud, Claude entra con un token de `claude setup-token`, que vale un año desde que se crea.
// Codex, Gemini y los demás no dicen cuándo caducan: con ellos no se avisa en vez de inventar una fecha.
//
// Se mira dos veces al día y nada más: preguntar a menudo no sirve de nada y podría estorbar a Claude Code al renovarse.
import type { AgentConfig } from '@shared/types'
import { tl, tr } from '@shared/i18n'
import { CLOUD_PORTAL } from './clientConfig'
import { addInbox, listInbox, onInboxAction, resolveInboxWhere } from './inbox'

const DAY = 24 * 3_600_000
/** Lo que puede adelantarse el final respecto a la fecha que da Claude Code. */
const EARLY_MS = 3 * DAY
export const TOKEN_LIFE_MS = 365 * DAY
/** Se avisa una vez al llegar a cada uno de estos días, no a diario. */
const STAGES = [1, 3, 7]
const CHECK_MS = 12 * 3_600_000
const FIRST_CHECK_MS = 3 * 60_000

/** Cuándo acaba la sesión según `claude auth status --json`, contando lo que puede adelantarse; null si no lo dice. */
export function endOfLogin(out: string): number | null {
  try {
    const j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as { loggedIn?: unknown; loginExpiresAt?: unknown }
    const at = j.loggedIn === true && typeof j.loginExpiresAt === 'string' ? Date.parse(j.loginExpiresAt) : NaN
    return Number.isFinite(at) ? at - EARLY_MS : null
  } catch {
    return null
  }
}

/** Días enteros que quedan seguros (0: hoy o ya). */
export const daysLeft = (end: number, now: number): number => Math.max(0, Math.floor((end - now) / DAY))

const prefixOf = (agentId: string): string => `sesion-caduca:${agentId}:`

/** Pone, cambia o retira el aviso de un agente. `end` null: no se sabe, no se toca nada. */
export function noteLoginEnd(agent: Pick<AgentConfig, 'id' | 'name'>, end: number | null, now = Date.now(), cloud = process.env.KYWAI_CLOUD === '1'): void {
  if (end === null) return
  const prefix = prefixOf(agent.id)
  const left = daysLeft(end, now)
  const stage = STAGES.find((s) => left <= s)
  // La fecha va en la clave: si entras otra vez cambia, y el aviso de la anterior se retira.
  const key = stage === undefined ? '' : `${prefix}${new Date(end).toISOString().slice(0, 10)}:${stage}`
  resolveInboxWhere((i) => !!i.key?.startsWith(prefix) && i.key !== key, key ? tr('Hay un aviso más reciente de lo mismo') : tr('Sesión renovada'))
  // Ya se avisó en este tramo (abierto, cerrado o descartado): no se repite.
  if (!key || listInbox(1000).some((i) => i.key === key)) return
  addInbox({
    kind: 'reminder',
    key,
    agentId: agent.id,
    title:
      left > 1
        ? tl('La sesión de {name} caduca en unos {n} días', { name: agent.name, n: left })
        : tl('La sesión de {name} puede caducar hoy o mañana', { name: agent.name }),
    detail: tl('Entra otra vez con tu cuenta antes de esa fecha y no se parará a mitad de una tarea. Se tarda un momento y no se pierde nada.'),
    actions: [
      cloud ? { id: 'sesion-cuenta', label: tl('Iniciar sesión'), url: `${CLOUD_PORTAL}/cuenta/agentes` } : { id: 'sesion-renovar', label: tl('Iniciar sesión') },
      { id: 'dismiss', label: tl('Entendido') }
    ]
  })
}

export interface LoginEndDeps {
  agents: () => AgentConfig[]
  /** El final de la sesión de este agente, o null si no se sabe. */
  endOf: (agent: AgentConfig) => Promise<number | null>
  /** Abre su inicio de sesión en este equipo. */
  login: (agent: AgentConfig) => Promise<void>
  paused: () => boolean
}

export async function checkLoginEnds(d: LoginEndDeps): Promise<void> {
  for (const agent of d.agents()) {
    if (agent.provider !== 'claude' || agent.enabled === false || agent.isSubagent) continue
    try {
      noteLoginEnd(agent, await d.endOf(agent))
    } catch (e) {
      console.warn('[cowork] no se pudo mirar cuándo caduca la sesión', agent.id, e instanceof Error ? e.message : e)
    }
  }
}

/** Mira las sesiones al poco de arrancar y dos veces al día. Devuelve cómo dejar de mirar. */
export function startLoginEndWatch(d: LoginEndDeps): () => void {
  onInboxAction('sesion-renovar', async (item) => {
    const agent = d.agents().find((a) => a.id === item.agentId)
    if (!agent) throw new Error(tr('Ese agente ya no está en tu equipo'))
    await d.login(agent)
    return tr('Se ha abierto una terminal en el equipo donde corre kywai: termina ahí el inicio de sesión de {name}.', { name: agent.name })
  })
  const look = (): void => {
    if (!d.paused()) void checkLoginEnds(d)
  }
  const first = setTimeout(look, FIRST_CHECK_MS)
  const timer = setInterval(look, CHECK_MS)
  first.unref?.()
  timer.unref?.()
  return () => {
    clearTimeout(first)
    clearInterval(timer)
  }
}
