// Diagnóstico paso a paso («Probar» de un agente y «Probar paso a paso» de Reportar un problema). En vez de un
// «no responde» a secas, dice en qué paso se atasca: su programa, la conexión a internet, la cuenta o la clave, o la
// respuesta. Se para en el primer paso que falla (los siguientes quedan «sin probar»). El informe que se copia o se
// envía pasa por maskSecrets: nunca lleva claves, tokens ni contraseñas. Idea de AnyModelBot (src/diagnostics.ts).
import type { AgentConfig, AgentDiagnosis, DiagStep, DiagStepId } from '@shared/types'
import { tr } from '@shared/i18n'
import { maskSecrets } from './memoryGuard'

export interface ProbeOutcome {
  ok: boolean
  reply?: string
  error?: string
  /** El tipo de fallo que da el agente (agents/types.ts AgentErrorKind). */
  kind?: string
}

export interface DiagDeps {
  /** null si su programa está; si no, el motivo (checkAgentPresence). */
  presence: (agent: AgentConfig) => Promise<string | null>
  /** ¿Hay internet? (una petición corta a la web de kywai). */
  online: () => Promise<boolean>
  /** El mensaje corto de prueba al agente. */
  probe: (agent: AgentConfig) => Promise<ProbeOutcome>
  isLocal: (agent: AgentConfig) => boolean
}

export function stepLabel(id: DiagStepId): string {
  return { program: tr('Su programa'), internet: tr('Conexión a internet'), account: tr('Cuenta o clave'), reply: tr('Responde') }[id]
}

const ORDER: DiagStepId[] = ['program', 'internet', 'account', 'reply']

/** Paso donde se atasca, según el tipo de fallo de la prueba. */
export function stepForFailure(kind: string | undefined): DiagStepId {
  if (kind === 'missing') return 'program'
  if (kind === 'offline') return 'internet'
  if (kind === 'auth' || kind === 'quota') return 'account'
  return 'reply'
}

function stepHint(id: DiagStepId, ownAccount = false): string {
  // «Otra cuenta»: su sesión es suya, no la del programa de siempre; se inicia en el paso «Conéctalo» de su ventana.
  if (id === 'account' && ownAccount) return tr('Entra con la cuenta de este agente en el paso «Conéctalo» de su ventana. La de tu agente de siempre no cambia.')
  return {
    program: tr('Instala su programa o vuelve a conectarlo en Ajustes → Agentes.'),
    internet: tr('Revisa la conexión a internet (o la VPN) y vuelve a probar.'),
    account: tr('Vuelve a entrar con su cuenta o pega otra vez la clave; si es por saldo o límite, espera o recarga.'),
    reply: tr('Prueba con otro modelo o vuelve a probar en un momento.')
  }[id]
}

/** Construye la lista de pasos: los de antes del fallo en verde, el del fallo en rojo y el resto sin probar. */
function stepsUpTo(failed: DiagStepId | null, skipInternet: boolean, detail?: string, reply?: string, ownAccount = false): DiagStep[] {
  const stop = failed ? ORDER.indexOf(failed) : ORDER.length
  return ORDER.map((id, i): DiagStep => {
    if (id === 'internet' && skipInternet) return { id, label: stepLabel(id), ok: null, detail: tr('No hace falta: funciona en este equipo') }
    if (i < stop) return { id, label: stepLabel(id), ok: true, ...(id === 'reply' && reply ? { detail: `«${reply}»` } : {}) }
    if (i === stop) return { id, label: stepLabel(id), ok: false, detail: maskSecrets(detail ?? '').text.slice(0, 400), hint: stepHint(id, ownAccount) }
    return { id, label: stepLabel(id), ok: null }
  })
}

export async function diagnoseAgent(agent: AgentConfig, d: DiagDeps): Promise<AgentDiagnosis> {
  const local = d.isLocal(agent)
  const base = { agentId: agent.id, name: agent.name }
  const missing = await d.presence(agent).catch((e: unknown) => (e instanceof Error ? e.message : String(e)))
  if (missing) return { ...base, ok: false, stuckAt: 'program', steps: stepsUpTo('program', local, missing) }
  if (!local && !(await d.online().catch(() => false)))
    return { ...base, ok: false, stuckAt: 'internet', steps: stepsUpTo('internet', false, tr('No se llega a internet desde este equipo.')) }
  const r = await d.probe(agent).catch((e: unknown): ProbeOutcome => ({ ok: false, error: e instanceof Error ? e.message : String(e) }))
  if (r.ok) return { ...base, ok: true, steps: stepsUpTo(null, local, undefined, r.reply) }
  let at = stepForFailure(r.kind)
  if (at === 'internet' && local) at = 'reply'
  // Una «otra cuenta» sin sesión: Claude Code dice «Not logged in» y el motor lo repite tal cual; se cuenta en claro.
  const own = at === 'account' && r.kind === 'auth' && !!agent.accountId
  return { ...base, ok: false, stuckAt: at, steps: stepsUpTo(at, local, own ? tr('La sesión de esta cuenta no está iniciada o caducó.') : r.error, undefined, own) }
}

/** El informe en texto para copiar o enviar: sin claves (maskSecrets) y sin el texto de los chats. */
export function diagnosisReport(head: string[], list: AgentDiagnosis[]): string {
  const mark = (s: DiagStep): string => (s.ok === true ? '✓' : s.ok === false ? '✗' : '·')
  const lines = [...head, '']
  for (const a of list) {
    lines.push(`${a.ok ? '✓' : '✗'} ${a.name}`)
    for (const s of a.steps) lines.push(`  ${mark(s)} ${s.label}${s.detail ? `: ${s.detail}` : ''}`)
  }
  return maskSecrets(lines.join('\n')).text.slice(0, 8000)
}

/** Varias pruebas a la vez, pero no todas: como mucho `n` agentes al mismo tiempo. */
export async function diagnoseAll(agents: AgentConfig[], d: DiagDeps, n = 4): Promise<AgentDiagnosis[]> {
  const out: AgentDiagnosis[] = new Array(agents.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < agents.length) {
      const i = next++
      out[i] = await diagnoseAgent(agents[i], d)
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, agents.length) }, worker))
  return out
}
