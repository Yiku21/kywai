import { withKywaiSoul } from '@shared/almaKywai'
import type { AgentConfig, ProviderKind } from '@shared/types'
import { runClaude } from './claude'
import { runCodex } from './codex'
import { runGemini, useGeminiKeyAuth } from './gemini'
import { checkOllama, runOllamaAgent } from './ollama'
import { localHasAlterZero, lookForAlterZero, noteLocalTerminal } from './localAlterZero'
import { checkLmStudio, runLmStudio } from './lmstudio'
import { checkColibri, colibriUsesTools, runColibri } from './colibri'
import { checkKywai, KYWAI_OFFLINE, kywaiUsesAlterZero, runKywai } from './kywai'
import { checkBridged, runBridged } from './bridged'
import { bridgeActive } from '../deviceBridge'
import { runHermes } from './hermes'
import { runMuse } from './muse'
import { runQwen } from './qwen'
import { runGeneric, savedAgentKey } from './generic'
import { hermesKeyEnv } from '../hermesEndpoint'
import { commandExists } from './spawn'
import { runWithReserve } from './providerReserve'
import { createSecretStreamRedactor, redactLiveText, redactSecrets, secretScope, type SecretStreamRedactor } from './secretScope'
import type { RunAgentOptions, RunAgentResult, TraceUpdate } from './types'
import { tr } from '@shared/i18n'
import { isLocalEngine } from '@shared/localEngines'
import { accountOf } from '@shared/accounts'

export type { RunAgentOptions, RunAgentResult, RateLimitInfo, AgentErrorKind } from './types'

const CLI: Record<Exclude<ProviderKind, 'ollama' | 'lmstudio' | 'colibri' | 'kywai' | 'cli'>, { command: string; label: string }> = {
  claude: { command: 'claude', label: 'Claude Code' },
  codex: { command: 'codex', label: 'Codex' },
  gemini: { command: 'gemini', label: 'Gemini' },
  qwen: { command: 'qwen', label: 'Qwen Code' },
  hermes: { command: 'hermes', label: 'Hermes Agent' },
  muse: { command: 'muse', label: 'Muse Code' }
}

/** Providers that can only produce text (no file tools). */
export function isTextOnly(provider: ProviderKind): boolean {
  // LM Studio y Colibri tienen herramientas propias (localTools); Ollama, por ahora, solo texto.
  // Con Alter Zero en el equipo y un modelo que sabe usar herramientas, Ollama también trabaja con archivos.
  return provider === 'ollama' && !localHasAlterZero('ollama')
}

/**
 * Agentes que reciben el navegador de kywai en sus tareas (aceptan servidores MCP): Claude, Codex, Gemini y Hermes.
 * Los modelos locales y los CLI genéricos no: una tarea que lo necesite va a otro.
 */
export function hasKywaiBrowser(provider: ProviderKind): boolean {
  // Hermes no: su gateway solo admite los servidores de ~/.hermes y rechaza la sesión entera si le llega «kywai-navegador».
  // El Agente kywai, cuando trabaja con Alter Zero (kywaiAlterZero.ts).
  return provider === 'claude' || provider === 'codex' || provider === 'gemini' || (provider === 'kywai' && kywaiUsesAlterZero())
}

/** Proveedores que se ejecutan en este equipo (se re-comprueban a menudo). */
export function isLocalProvider(provider: ProviderKind): boolean {
  return isLocalEngine(provider)
}

/**
 * Modelos abiertos que trabajan con las herramientas de kywai y sin terminal: los de tu equipo (Ollama, LM Studio,
 * Colibri) y el modelo propio de kywai (Agente kywai). Son menos capaces que Claude o Codex: no se llevan lo difícil,
 * no verifican el trabajo de otros ni dirigen una película.
 */
export function isOpenModel(provider: ProviderKind): boolean {
  return isLocalEngine(provider) || provider === 'kywai'
}

/** Proveedores cuyo CLI no informa de los tokens que gasta. */
export function reportsNoTokens(provider: ProviderKind): boolean {
  return provider === 'hermes' || provider === 'muse' || provider === 'cli'
}

/** Unos 4 caracteres por token (texto en español o inglés y código). */
const CHARS_PER_TOKEN = 4

/**
 * Si el CLI no dijo sus tokens, se estiman por la longitud del encargo y de la respuesta (para poder estimar su coste).
 * Es un mínimo: no incluye lo que el agente leyó, pensó o pidió por dentro.
 */
export function withEstimatedUsage(provider: ProviderKind, prompt: string, res: RunAgentResult): RunAgentResult {
  if (!reportsNoTokens(provider) || res.usage.input > 0 || res.usage.output > 0) return res
  const input = Math.ceil(prompt.length / CHARS_PER_TOKEN)
  const output = Math.ceil((res.text ?? '').length / CHARS_PER_TOKEN)
  return { ...res, usage: { ...res.usage, input, output, cached: 0, estimated: true } }
}

let cloudCredentials: (agent: AgentConfig) => Record<string, string> = () => ({})

export function setCloudCredentials(resolve: typeof cloudCredentials): void {
  cloudCredentials = resolve
}

/**
 * Hermes con la clave que se pegó en «Configura Hermes» (OpenRouter, OmniRoute u otra dirección): va en la variable
 * de su proveedor. En la nube se guarda como «cloud:<id>»; en el equipo servidor, con el id del agente.
 */
export function hermesSecrets(agent: AgentConfig, keyOf: (id: string) => string | null = savedAgentKey): Record<string, string> {
  if (agent.provider !== 'hermes') return {}
  const env = hermesKeyEnv(agent.modelProvider)
  const own = agent.parentId ?? agent.id
  const key = env ? (keyOf('cloud:' + own) ?? keyOf(own)) : null
  return env && key ? { [env]: key } : {}
}

/**
 * Un especialista de la bienvenida (shared/especialistas.ts) trabaja con las credenciales de su motor: sus claves y su
 * reserva se guardaron con el id de ese agente, no con el suyo. Su nombre (lo que se ve) se queda.
 */
export function asEngine(opts: RunAgentOptions): RunAgentOptions {
  const engine = opts.agent.specialty?.engine
  return engine ? { ...opts, agent: { ...opts.agent, id: engine } } : opts
}

export async function runAgent(input: RunAgentOptions): Promise<RunAgentResult> {
  // El alma de kywai va delante de todo encargo, a quien coordina y a cada agente (almaKywai.ts).
  // Como siempre es la misma, cuenta como parte fija del encargo (fixedChars).
  const prompt = withKywaiSoul(input.prompt)
  const opts = asEngine({ ...input, prompt, fixedChars: (input.fixedChars ?? 0) + prompt.length - input.prompt.length })
  const res = await runWithReserve(opts, (o, reserveSecrets) => {
    // La clave de la reserva va la última: a cada proveedor le llega solo la suya.
    const secrets = { ...cloudCredentials(o.agent), ...hermesSecrets(o.agent), ...o.secrets, ...reserveSecrets }
    // En la nube, Gemini con su clave: que sus ajustes no le hagan buscar una sesión de Google (ver useGeminiKeyAuth).
    if (process.env.KYWAI_CLOUD === '1' && o.agent.provider === 'gemini' && !o.agent.accountId && secrets.GEMINI_API_KEY) useGeminiKeyAuth()
    const run = async (): Promise<RunAgentResult> => {
      const { opts: safeOpts, flush } = withRedaction(o)
      try {
        const raw = await runAgentRaw(withAccountQuota(safeOpts))
        flush()
        return redactResult(raw)
      } catch (e) {
        flush()
        throw e
      }
    }
    // Siempre se abre un secretScope propio (incluso vacío) para que ningún agente herede claves de un encargo padre.
    return secretScope.run(secrets, run)
  })
  return withEstimatedUsage(opts.agent.provider, opts.prompt, res)
}

/**
 * Todo lo que devuelve un agente (borradores en directo, pasos, actividad, texto, error) pasa por redacción con
 * memoria entre fragmentos: si imprime un secreto partido en varios trozos, nunca se escapa ni durante la transmisión
 * ni en el resultado final.
 */
function withRedaction(opts: RunAgentOptions): { opts: RunAgentOptions; flush: () => void } {
  const r = redactSecrets
  const { onActivity, onThinking, onText, onDraft, onTrace } = opts
  const draftStream = onDraft ? createSecretStreamRedactor() : null
  const textStream = onText ? createSecretStreamRedactor() : null
  const thinkingStream = onThinking ? createSecretStreamRedactor() : null
  let activeTraceDelta: { type: 'text' | 'thinking'; id?: string; stream: SecretStreamRedactor } | null = null
  const pendingSnapshots = new Map<string, { type: 'text' | 'thinking'; id?: string; raw: string; emitted: string }>()

  const flushTraceDelta = (): void => {
    if (!activeTraceDelta || !onTrace) return
    const cur = activeTraceDelta
    activeTraceDelta = null
    const rest = cur.stream.flush()
    if (rest) onTrace({ type: cur.type, text: rest, delta: true, ...(cur.id !== undefined ? { id: cur.id } : {}) })
  }

  const flushSnapshots = (): void => {
    if (!pendingSnapshots.size || !onTrace) return
    for (const snap of pendingSnapshots.values()) {
      const full = r(snap.raw)
      if (full && full !== snap.emitted) onTrace({ type: snap.type, text: full, ...(snap.id !== undefined ? { id: snap.id } : {}) })
    }
    pendingSnapshots.clear()
  }

  const emitTrace = (u: TraceUpdate): void => {
    if (!onTrace) return
    if ((u.type === 'text' || u.type === 'thinking') && u.delta === true) {
      if (activeTraceDelta && (activeTraceDelta.type !== u.type || activeTraceDelta.id !== u.id)) flushTraceDelta()
      if (!activeTraceDelta) activeTraceDelta = { type: u.type, id: u.id, stream: createSecretStreamRedactor() }
      const out = activeTraceDelta.stream.push(u.text)
      if (out) onTrace({ ...u, text: out })
      return
    }
    flushTraceDelta()
    switch (u.type) {
      case 'thinking':
      case 'text': {
        if (u.id !== undefined) {
          // Instantánea en vivo que se sobrescribe (p. ej. generic.ts salida-N): retener prefijos parciales hasta el cierre.
          const live = redactLiveText(u.text)
          const key = `${u.type}:${u.id}`
          if (live !== r(u.text)) pendingSnapshots.set(key, { type: u.type, id: u.id, raw: u.text, emitted: live })
          else pendingSnapshots.delete(key)
          if (live) onTrace({ ...u, text: live })
          return
        }
        onTrace({ ...u, text: r(u.text) })
        return
      }
      case 'note':
        onTrace({ ...u, text: r(u.text) })
        return
      case 'tool':
        onTrace({ ...u, title: r(u.title), ...(u.body !== undefined ? { body: r(u.body) } : {}) })
        return
      case 'result':
        onTrace(u.output !== undefined ? { ...u, output: r(u.output) } : u)
        return
    }
  }

  const flush = (): void => {
    flushTraceDelta()
    flushSnapshots()
    if (draftStream && onDraft) {
      const rest = draftStream.flush()
      if (rest) onDraft(rest)
    }
    if (textStream && onText) {
      const rest = textStream.flush()
      if (rest) onText(rest)
    }
    if (thinkingStream && onThinking) {
      const rest = thinkingStream.flush()
      if (rest) onThinking(rest)
    }
  }

  return {
    opts: {
      ...opts,
      ...(onActivity ? { onActivity: (text, kind) => onActivity(redactLiveText(text), kind) } : {}),
      ...(onThinking
        ? {
            onThinking: (text) => {
              const out = thinkingStream!.push(text)
              if (out) onThinking(out)
            }
          }
        : {}),
      ...(onText
        ? {
            onText: (text) => {
              const out = textStream!.push(text)
              if (out) onText(out)
            }
          }
        : {}),
      ...(onDraft
        ? {
            onDraft: (delta) => {
              const out = draftStream!.push(delta)
              if (out) onDraft(out)
            }
          }
        : {}),
      ...(onTrace ? { onTrace: emitTrace } : {})
    },
    flush
  }
}

function redactResult(res: RunAgentResult): RunAgentResult {
  const text = redactSecrets(res.text ?? '')
  const errorMessage = res.errorMessage !== undefined ? redactSecrets(res.errorMessage) : undefined
  const cause = res.cause !== undefined ? redactSecrets(res.cause) : undefined
  const stderrTail = res.stderrTail !== undefined ? redactSecrets(res.stderrTail) : undefined
  const ruleNotices = res.ruleNotices !== undefined ? redactSecrets(res.ruleNotices) : undefined
  const toolBlocked = res.toolBlocked !== undefined ? redactSecrets(res.toolBlocked) : undefined
  if (
    text === res.text &&
    errorMessage === res.errorMessage &&
    cause === res.cause &&
    stderrTail === res.stderrTail &&
    ruleNotices === res.ruleNotices &&
    toolBlocked === res.toolBlocked
  ) {
    return res
  }
  return {
    ...res,
    text,
    ...(errorMessage !== undefined ? { errorMessage } : {}),
    ...(cause !== undefined ? { cause } : {}),
    ...(stderrTail !== undefined ? { stderrTail } : {}),
    ...(ruleNotices !== undefined ? { ruleNotices } : {}),
    ...(toolBlocked !== undefined ? { toolBlocked } : {})
  }
}

/** La cuota que informa una «otra cuenta» es la suya: se marca con su grupo para no pisar la de siempre. */
function withAccountQuota(opts: RunAgentOptions): RunAgentOptions {
  const on = opts.onRateLimit
  const group = opts.agent.quotaGroupId
  if (!on || !group || !accountOf(opts.agent)) return opts
  return { ...opts, onRateLimit: (info) => on({ ...info, quotaGroupId: group }) }
}

function runAgentRaw(opts: RunAgentOptions): Promise<RunAgentResult> {
  // En kywai cloud el modelo local corre en el equipo de la persona, por el puente.
  if (bridgeActive() && isLocalEngine(opts.agent.provider)) return runBridged(opts, opts.agent.provider)
  switch (opts.agent.provider) {
    case 'claude':
      return runClaude(opts)
    case 'codex':
      return runCodex(opts)
    case 'gemini':
      return runGemini(opts)
    case 'qwen':
      return runQwen(opts)
    case 'ollama':
      return runOllamaAgent(opts)
    case 'lmstudio':
      return runLmStudio(opts)
    case 'colibri':
      return runColibri(opts)
    case 'kywai':
      return runKywai(opts)
    case 'hermes':
      return runHermes(opts)
    case 'muse':
      return runMuse(opts)
    case 'cli':
      return runGeneric(opts)
    default:
      return Promise.resolve({
        ok: false,
        text: '',
        usage: { input: 0, output: 0 },
        errorKind: 'missing',
        errorMessage: tr('Proveedor desconocido: {String}', { String: String(opts.agent.provider) })
      })
  }
}

const cliCache = new Map<string, Promise<boolean>>()

/** Presence check without any paid call. Returns null if usable, or the offline reason. */
export async function checkAgentPresence(agent: AgentConfig, fresh = false): Promise<string | null> {
  if (bridgeActive() && isLocalEngine(agent.provider)) {
    const reason = checkBridged(agent.provider, agent.model)
    if (!reason) await lookForAlterZero()
    return reason
  }
  if (agent.provider === 'ollama') {
    const r = await checkOllama(agent.model)
    return r.ok ? null : (r.reason ?? tr('Ollama no disponible'))
  }
  if (agent.provider === 'lmstudio') {
    // Comprobación pedida (arranque, «Encender LM Studio», ⟳): si el servidor está apagado, se enciende.
    const [r] = await Promise.all([checkLmStudio(agent.model, fresh), lookForAlterZero()])
    return r.ok ? null : (r.reason ?? tr('LM Studio no disponible'))
  }
  if (agent.provider === 'colibri') {
    // Igual que LM Studio: en una comprobación pedida, si está apagado se enciende (tarda en cargar el modelo).
    const [r] = await Promise.all([checkColibri(agent.model, fresh), lookForAlterZero()])
    if (!colibriUsesTools()) noteLocalTerminal('colibri', false)
    return r.ok ? null : (r.reason ?? tr('Colibri no disponible'))
  }
  if (agent.provider === 'kywai') {
    // El modelo propio de kywai: lo dice el portal de Mi cuenta (sin gastar créditos).
    const r = await checkKywai(fresh)
    return r.ok ? null : (r.reason ?? tr(KYWAI_OFFLINE))
  }
  // Agente de catálogo: su programa es el que dice su ficha.
  const cli = agent.provider === 'cli' ? (agent.cli ? { command: agent.cli.command, label: agent.name } : undefined) : CLI[agent.provider]
  if (!cli) return agent.provider === 'cli' ? tr('{name} no tiene configurado cómo lanzarlo', { name: agent.name }) : tr('Proveedor desconocido: {String}', { String: String(agent.provider) })
  if (fresh) cliCache.delete(cli.command)
  let p = cliCache.get(cli.command)
  if (!p) {
    p = commandExists(cli.command)
    cliCache.set(cli.command, p)
  }
  return (await p) ? null : tr('No se encontró el CLI de {label}', { label: cli.label })
}
