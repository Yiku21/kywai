import type { AgentAccess, TokenUsage } from '@shared/types'
import {
  AUTH_RE,
  MODEL_UNAVAILABLE_RE,
  QUOTA_RE,
  baseName,
  clip,
  looksMissing,
  num,
  obj,
  runCli,
  safeModel,
  stderrSummary,
  str,
  todoProgress
} from './spawn'
import type {
  Effort,
  JsonlParser,
  ParserCallbacks,
  ProcessOutcome,
  RateLimitInfo,
  RateLimitWindow,
  McpServerLaunch,
  RunAgentOptions,
  RunAgentResult
} from './types'
import { claudeToolTrace, resultText } from './traceText'
import { locale, tr } from '@shared/i18n'
import { withAccount } from './accounts'
import { randomBytes } from 'node:crypto'
import { claudeFenceSettingsFile, claudeSqueezeSettingsFile, hasSkillSettings, takeSqueezeTotals } from '../outputSqueeze'
import { rulesWantAsk, takeRuleNotices } from '../reglasComandos'
import { claudeCodeVersionCached, claudeOverrides, readClaudeSettings } from '../quotaProbe'
import { currentSecretEnv } from './secretScope'
import { agentEnv } from './frontera'
import { splitFixed } from './encargoFijo'

export const CLAUDE_AUTH_MESSAGE = 'Sesión de Claude expirada: abre una terminal, ejecuta `claude` e inicia sesión'

/** Un identificador de sesión del CLI: solo lo que es seguro poner en la línea de comandos. */
export const SESSION_ID_RE = /^[0-9a-zA-Z_-]{8,80}$/

/** Nombre de un servidor MCP: lo que vale como clave en la configuración y en el nombre de sus herramientas. */
export const MCP_NAME_RE = /^[a-z][a-z0-9_-]{0,30}$/

/**
 * Lo que usa Claude para planificar, contestar o revisar: mirar archivos, buscar, comandos de solo leer y la web. Las demás
 * (subagentes, habilidades, listas de pasos…) no las necesita y su explicación va sin caché en cada llamada: con ellas, un
 * «hola» escribía unos 20.000 tokens y así unos 3.000 (medido el 27 dic 2026). Lo de kywai (MCP) va aparte y no cambia.
 */
export const PLAN_TOOLS = ['Read', 'Glob', 'Grep', 'Bash', ...(process.platform === 'win32' ? ['PowerShell'] : []), 'WebSearch', 'WebFetch'].join(',')

/**
 * El «modo plan» de Claude Code es lo que le impide tocar nada mientras decide, planifica o revisa, pero también le pide
 * escribir un plan suyo y esperar un sí. A veces ganaba esa orden: «el plan está listo, cambia de modo», kywai lo daba por
 * respuesta y nadie hacía el trabajo (carrera del 29 dic 2026: 3 de 4 encargos). Va lo último, tras el mensaje, y sin
 * nombrar las opciones del encargo: nombrarlas inclinaba lo que elegía.
 */
export const PLAN_MODE_NOTE = '(Nota de kywai: el «modo plan» de tu programa está puesto solo para que no cambies archivos en este paso. No es un encargo de escribir un plan suyo ni hay que salir de él: aplica tus reglas y responde en el formato que piden.)'

/** Lo que recibe Claude: el encargo tal cual y, si va en «modo plan», la nota al final. */
export function claudeInput(prompt: string, mode: 'plan' | 'work'): string {
  return mode === 'plan' ? `${prompt.trimEnd()}\n\n${PLAN_MODE_NOTE}` : prompt
}

export function claudeArgs(model: string, mode: 'plan' | 'work', access: AgentAccess = 'project', effort?: Effort, resume?: string, mcp?: McpServerLaunch, settingsFile?: string, rulesAsk = false, fixedFile?: string, leanTools = false): string[] {
  const args = ['-p', '--output-format', 'stream-json', '--verbose']
  if (resume && SESSION_ID_RE.test(resume)) args.push('--resume', resume)
  const m = safeModel(model)
  if (m) args.push('--model', m)
  if (effort) args.push('--effort', effort)
  args.push('--permission-mode', mode === 'plan' ? 'plan' : access === 'full' ? 'bypassPermissions' : 'acceptEdits')
  args.push('--strict-mcp-config')
  // «Preguntarme antes»: lo que no tiene permitido se lo pregunta a kywai (que te lo pregunta a ti) en vez de denegarse.
  // También cuando una regla de comandos pregunta (reglasComandos.ts): sin la herramienta, «preguntar» sería «denegar».
  // Con otro acceso, kywai solo te pregunta lo de las reglas; lo demás se deniega como siempre (coworkMcp, pedir_permiso).
  if (mode === 'work' && (access === 'ask' || rulesAsk) && mcp && MCP_NAME_RE.test(mcp.name) && mcp.configFile) args.push('--permission-prompt-tool', `mcp__${mcp.name}__pedir_permiso`)
  // El servidor de kywai y los que el usuario encendió para Claude en Ajustes › Extensiones (nunca los de su propia
  // configuración de Claude), con sus herramientas permitidas sin preguntar.
  // La configuración va en un archivo: por la consola solo pasan argumentos de texto sencillo (sin comillas ni llaves).
  if (mcp && MCP_NAME_RE.test(mcp.name) && mcp.configFile) {
    args.push('--mcp-config', mcp.configFile.replace(/\\/g, '/'))
    const names = [mcp.name, ...(mcp.extraNames ?? []).filter((n) => MCP_NAME_RE.test(n) && n !== mcp.name)]
    args.push('--allowedTools', names.map((n) => `mcp__${n}`).join(','))
  }
  // Las sesiones de trabajo se guardan para poder retomarlas en una continuación o una corrección (el CLI
  // las limpia solo a los 30 días). Planificar y verificar son de un solo uso: no dejan rastro.
  if (mode !== 'work') args.push('--no-session-persistence')
  // Salidas recortadas y aviso de bucle (outputSqueeze.ts): dos ganchos en un archivo de ajustes que se SUMA a los del
  // usuario. Al planificar y revisar, solo la frontera de la carpeta de datos (agents/frontera.ts): también lee archivos.
  if (settingsFile) args.push('--settings', settingsFile.replace(/\\/g, '/'))
  // Lo que no cambia de un encargo a otro, como instrucciones: Claude lo reutiliza de su caché (encargoFijo.ts).
  if (fixedFile) args.push('--append-system-prompt-file', fixedFile)
  if (mode === 'plan' && leanTools) args.push('--tools', PLAN_TOOLS)
  // Al planificar, el texto llega también a trozos según se escribe: el plan se ve en directo.
  if (mode === 'plan') args.push('--include-partial-messages')
  return args
}

export function claudeToolActivity(name: string, input: Record<string, unknown> | null): string {
  const file = input?.file_path ?? input?.notebook_path ?? input?.path
  switch (name) {
    case 'Read':
      return `Leyendo ${baseName(file)}`
    case 'Write':
      return `Creando ${baseName(file)}`
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return `Editando ${baseName(file)}`
    case 'Glob':
    case 'Grep':
    case 'LS':
      return tr('Buscando archivos')
    case 'WebSearch':
      return tr('Buscando en la web')
    case 'WebFetch':
      return tr('Consultando una web')
    case 'Bash':
    case 'PowerShell':
      return tr('Ejecutando un comando')
    case 'Task':
    case 'Agent':
      return tr('Delegando una subtarea')
    case 'TodoWrite':
      return tr('Organizando las tareas')
    case 'ExitPlanMode':
      return tr('Presentando el plan')
    default:
      return `Usando ${name || 'una herramienta'}`
  }
}

function toPct(u: unknown): number | null {
  if (typeof u !== 'number' || !Number.isFinite(u)) return null
  const pct = u <= 1 ? u * 100 : u
  return Math.max(0, Math.min(100, pct))
}

function toMs(t: unknown): number | null {
  if (typeof t === 'number' && Number.isFinite(t) && t > 0) return t < 1e12 ? t * 1000 : t
  if (typeof t === 'string' && t) {
    const n = Date.parse(t)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** `{"type":"rate_limit_event","rate_limit_info":{status,resetsAt,rateLimitType,unifiedWindows:{five_hour:{utilization,resetsAt},...}}}` */
export function parseClaudeRateLimit(o: Record<string, unknown>): RateLimitInfo | null {
  const info = obj(o.rate_limit_info) ?? obj(o.rateLimitInfo) ?? obj(o.rate_limit) ?? o
  const windows: RateLimitWindow[] = []
  const unified = obj(info.unifiedWindows) ?? obj(info.unified_windows)
  if (unified) {
    for (const [name, w] of Object.entries(unified)) {
      const wo = obj(w)
      if (!wo) continue
      windows.push({ name, usedPct: toPct(wo.utilization), resetsAt: toMs(wo.resetsAt ?? wo.resets_at) })
    }
  } else if (info.utilization != null) {
    windows.push({
      name: str(info.rateLimitType) || str(info.rate_limit_type) || 'window',
      usedPct: toPct(info.utilization),
      resetsAt: toMs(info.resetsAt ?? info.resets_at)
    })
  }
  const status = str(info.status) || undefined
  if (!windows.length && !status) return null
  return {
    provider: 'claude',
    status,
    windows,
    resetsAt: toMs(info.resetsAt ?? info.resets_at),
    receivedAt: Date.now()
  }
}

function resetText(ms: number | null | undefined): string {
  if (!ms) return ''
  const d = new Date(ms)
  const sameDay = new Date().toDateString() === d.toDateString()
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  return sameDay ? tr(' (se renueva a las {time})', { time }) : tr(' (se renueva el {v1} a las {time})', { v1: d.toLocaleDateString(locale()), time })
}

/**
 * Con una clave que Anthropic (o DeepSeek, Kimi, GLM…) rechaza, Claude Code reintenta el 401 diez veces con esperas cada
 * vez más largas (más de un minuto) y la prueba acababa en «No respondió a tiempo». Tras unos pocos 401 seguidos se para:
 * los primeros se le dejan por si renueva su sesión.
 */
export const CLAUDE_AUTH_RETRIES = 3

/** Los avisos de Claude Code de que un gancho (o un complemento) no dejó enviar el encargo. */
const HOOK_BLOCK_RE = /block|drop/i
const HOOK_DROPPED_RE = /^\s*Prompt (?:dropped by a hook|not submitted)\s*:?\s*([\s\S]*)$/i

export function createClaudeParser(cb: ParserCallbacks, onAuthRetries?: () => void): JsonlParser {
  let authRetries = 0
  // El último reintento que dio Claude Code (código HTTP y motivo): es lo que de verdad pasó cuando la sesión «expira».
  let lastRetry = ''
  let lastText = ''
  let syntheticText = ''
  let synthetic = false
  let exitPlanText = ''
  let result: Record<string, unknown> | null = null
  let lastContext = 0
  let model: string | undefined
  let rateRejected = false
  let rateResets: number | null = null
  let sessionId: string | undefined
  // Un gancho o complemento de la persona paró el encargo antes de llegar al modelo: el motivo que dio.
  let hookBlocked: string | null = null
  const sumUsage: TokenUsage = { input: 0, output: 0, cached: 0 }

  return {
    line(o) {
      const type = str(o.type)
      if (SESSION_ID_RE.test(str(o.session_id))) sessionId = str(o.session_id)
      if (type === 'system') {
        if (str(o.subtype) === 'init' && str(o.model)) model = str(o.model)
        const submit = obj(o.prompt_submit_outcome)
        if (submit && HOOK_BLOCK_RE.test(str(submit.kind))) hookBlocked = str(submit.reason)
        if (str(o.subtype) === 'api_retry') {
          const rejected = num(o.error_status) === 401 || str(o.error) === 'authentication_failed'
          if (rejected) lastRetry = `la API respondió ${num(o.error_status) || '401'}${str(o.error) ? ` (${str(o.error)})` : ''}`
          authRetries = rejected ? authRetries + 1 : 0
          if (rejected && authRetries === CLAUDE_AUTH_RETRIES) onAuthRetries?.()
        }
        return
      }
      if (type.includes('rate_limit')) {
        const info = parseClaudeRateLimit(o)
        if (info) {
          if (info.status === 'rejected') {
            rateRejected = true
            rateResets = info.resetsAt ?? info.windows.find((w) => w.resetsAt)?.resetsAt ?? null
          }
          cb.onRateLimit?.(info)
        }
        return
      }
      if (type === 'stream_event') {
        // Trozos del texto mientras se escribe (--include-partial-messages); el mensaje entero llega después igual.
        const ev = obj(o.event)
        const delta = ev && str(ev.type) === 'content_block_delta' ? obj(ev.delta) : null
        if (delta && str(delta.type) === 'text_delta' && !o.parent_tool_use_id) cb.onDraft?.(str(delta.text))
        return
      }
      if (type === 'assistant') {
        const msg = obj(o.message)
        if (!msg) return
        const msgModel = str(msg.model)
        const isSynthetic = msgModel === '<synthetic>' || o.isApiErrorMessage === true || o.error != null
        if (isSynthetic) synthetic = true
        const content = Array.isArray(msg.content) ? msg.content : []
        for (const raw of content) {
          const block = obj(raw)
          if (!block) continue
          const bt = str(block.type)
          if (bt === 'text') {
            const t = str(block.text)
            if (isSynthetic) {
              syntheticText += (syntheticText ? '\n' : '') + t
            } else if (t.trim()) {
              lastText = t
              cb.onTrace?.({ type: 'text', text: t })
              cb.onText?.(t)
              cb.onActivity?.('Redactando', 'text')
            }
          } else if (bt === 'thinking' || bt === 'redacted_thinking') {
            const th = str(block.thinking)
            if (th.trim()) cb.onTrace?.({ type: 'thinking', text: th })
            cb.onThinking?.(th)
          } else if (bt === 'tool_use' || bt === 'server_tool_use') {
            const name = str(block.name)
            const input = obj(block.input)
            cb.onTrace?.({ type: 'tool', id: str(block.id) || undefined, ...claudeToolTrace(name, input) })
            cb.onActivity?.(claudeToolActivity(name, input), 'tool')
            if (name === 'TodoWrite') {
              const p = todoProgress(input?.todos, (t) => str(t.status) === 'completed')
              if (p != null) cb.onProgress?.(p)
            } else if (name === 'ExitPlanMode') {
              exitPlanText = str(input?.plan)
            } else if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(name)) {
              const f = str(input?.file_path) || str(input?.notebook_path)
              if (f) cb.onFile?.(f)
            }
          }
        }
        const usage = obj(msg.usage)
        if (usage && !isSynthetic) {
          lastContext =
            num(usage.input_tokens) + num(usage.cache_read_input_tokens) + num(usage.cache_creation_input_tokens)
          if (lastContext > 0) cb.onUsage?.({ contextUsed: lastContext })
          sumUsage.input += lastContext
          sumUsage.output += num(usage.output_tokens)
          sumUsage.cached = (sumUsage.cached ?? 0) + num(usage.cache_read_input_tokens)
        }
        return
      }
      if (type === 'user') {
        // Resultados de las herramientas (salida de un comando, archivo leído, error…).
        const content = obj(o.message)?.content
        for (const raw of Array.isArray(content) ? content : []) {
          const block = obj(raw)
          if (!block || str(block.type) !== 'tool_result') continue
          const id = str(block.tool_use_id)
          if (id) cb.onTrace?.({ type: 'result', id, ok: block.is_error !== true, output: resultText(block.content) })
        }
        return
      }
      if (type === 'result' || ('result' in o && 'subtype' in o && 'session_id' in o)) {
        result = o
        const mu = obj(o.modelUsage)
        if (mu) {
          let capacity = 0
          for (const v of Object.values(mu)) capacity = Math.max(capacity, num(obj(v)?.contextWindow))
          if (capacity > 0) cb.onUsage?.({ contextUsed: lastContext || undefined, contextCapacity: capacity })
        }
      }
    },

    finish(outcome: ProcessOutcome): RunAgentResult {
      const r = finishInner(outcome)
      return sessionId ? { ...r, sessionId } : r
    }
  }

  function finishInner(outcome: ProcessOutcome): RunAgentResult {
      const usage: TokenUsage = { ...sumUsage }
      const ru = result ? obj(result.usage) : null
      if (ru) {
        const cacheRead = num(ru.cache_read_input_tokens)
        usage.input = num(ru.input_tokens) + num(ru.cache_creation_input_tokens) + cacheRead
        usage.output = num(ru.output_tokens)
        usage.cached = cacheRead
      }
      // Lo que costó a precios de API (lo calcula Claude Code; también lo da con suscripción).
      if (result && typeof result.total_cost_usd === 'number' && Number.isFinite(result.total_cost_usd) && result.total_cost_usd >= 0) {
        usage.costUsd = result.total_cost_usd
      }
      if (authRetries >= CLAUDE_AUTH_RETRIES && !result) {
        const said = stderrSummary(outcome.stderrTail)
        return { ok: false, text: lastText, usage, model, errorKind: 'auth', errorMessage: tr(CLAUDE_AUTH_MESSAGE), cause: clip([lastRetry, said].filter(Boolean).join(': '), 220) }
      }
      if (outcome.cancelled) {
        return { ok: false, text: lastText, usage, errorKind: 'cancelled', errorMessage: 'Cancelada', model, stderrTail: outcome.stderrTail }
      }
      if (!result && looksMissing(outcome)) {
        return { ok: false, text: '', usage, errorKind: 'missing', errorMessage: tr('No se encontró el CLI de Claude') }
      }

      let text = result ? str(result.result) : ''
      if (!text && !synthetic) text = lastText
      if (exitPlanText && !text.includes('{')) text = text ? `${text}\n\n${exitPlanText}` : exitPlanText

      const terminal = result ? str(result.terminal_reason) : ''
      const apiStatus = result ? num(result.api_error_status) : 0
      const isError =
        !result ||
        (synthetic && terminal !== 'completed') ||
        result.is_error === true ||
        (str(result.subtype) !== '' && str(result.subtype) !== 'success') ||
        terminal === 'api_error'

      // Claude Code lo da por bueno («success», 0 turnos): sin esto la tarea salía «Terminada» sin que nadie la hiciera
      // (PC del equipo, 29 dic 2026: su complemento creyó que el encargo llevaba una clave).
      const dropped = !isError && num(result?.num_turns) === 0 ? HOOK_DROPPED_RE.exec(text) : null
      if (hookBlocked !== null || dropped) {
        const why = clip((hookBlocked || dropped?.[1] || '').replace(/\s+/g, ' ').trim(), 160)
        return { ok: false, text: '', usage, model, errorKind: 'failed', errorMessage: tr('Un complemento o gancho de tu Claude Code no dejó pasar el encargo: {why}', { why: why || '?' }) }
      }

      if (!isError) return { ok: true, text, usage, model }

      const errors = result && Array.isArray(result.errors) ? result.errors.map((e) => String(e)).join(' ') : ''
      const errText = [syntheticText, result ? str(result.result) : '', errors, stderrSummary(outcome.stderrTail)]
        .filter(Boolean)
        .join(' ')

      if (rateRejected || apiStatus === 429) {
        return { ok: false, text, usage, model, errorKind: 'quota', errorMessage: tr('Claude alcanzó su límite de uso{resetText}', { resetText: resetText(rateResets) }) }
      }
      if (apiStatus === 401 || apiStatus === 403 || AUTH_RE.test(errText)) {
        const cause = [apiStatus ? `la API respondió ${apiStatus}` : '', errText].filter(Boolean).join(': ')
        return { ok: false, text, usage, model, errorKind: 'auth', errorMessage: tr(CLAUDE_AUTH_MESSAGE), ...(cause ? { cause: clip(cause, 220) } : {}) }
      }
      if (QUOTA_RE.test(errText)) {
        return { ok: false, text, usage, model, errorKind: 'quota', errorMessage: tr('Claude alcanzó su límite de uso{resetText}', { resetText: resetText(rateResets) }) }
      }
      if (MODEL_UNAVAILABLE_RE.test(errText)) {
        return {
          ok: false,
          text,
          usage,
          model,
          errorKind: 'failed',
          modelUnavailable: true,
          errorMessage: tr('El modelo no está disponible: {clip}', { clip: clip(errText, 160) })
        }
      }
      if (outcome.timedOut) {
        return { ok: false, text, usage, model, errorKind: 'failed', errorMessage: tr('El CLI dejó de responder (sin salida durante 20 min)') }
      }
      const msg = errText
        ? clip(errText, 200)
        : result && str(result.subtype) === 'error_max_turns'
          ? tr('Se alcanzó el máximo de turnos')
          : outcome.spawnError ? tr('No se pudo lanzar: {clip}', { clip: clip(outcome.spawnError.message, 180) }) : tr('Claude terminó con un error (código {v1})', { v1: outcome.code ?? '?' })
      return { ok: false, text, usage, model, errorKind: 'failed', errorMessage: msg }
  }
}

/** Variables que Claude Code lee ANTES que la sesión de tu cuenta: si valen algo, la sesión ni se mira. */
const LOGIN_OVERRIDES = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN'] as const

/**
 * Las variables de ese tipo que kywai NO puso: vienen del entorno del equipo (Windows las guarda por usuario o por
 * máquina y un programa ya abierto no se entera de que las quitaste). Una clave vieja ahí hacía que las órdenes de kywai
 * acabaran en «Sesión de Claude expirada» (26 nov 2026) aunque `claude` en una terminal nueva entrara bien.
 */
export function strayLoginVars(env: Record<string, string | undefined> = process.env, own: Record<string, string> = currentSecretEnv()): string[] {
  return LOGIN_OVERRIDES.filter((n) => !!env[n] && !(n in own))
}

/** Por qué dijo «sesión expirada»: lo que Claude Code respondió de verdad y lo que en este equipo lo desvía de tu cuenta. */
export function authCause(cause: string | undefined, stray: readonly string[], settingsJson: string | null = readClaudeSettings(), env: Record<string, string | undefined> = process.env): string {
  const parts: string[] = []
  if (cause) parts.push(cause)
  const ov = claudeOverrides(settingsJson, env)
  if (ov.server) parts.push(`Claude Code pasa por ${ov.server}`)
  const names = ov.names.filter((n) => n !== 'ANTHROPIC_BASE_URL')
  if (names.length) parts.push(`este equipo tiene ${names.join(', ')}`)
  if (stray.length && !names.length) parts.push(`este equipo tiene ${stray.join(', ')}`)
  return parts.join(' · ')
}

/** Este Claude Code no conoce las opciones de ahorro (es de una versión vieja): se le llama como antes, con todo. */
let oldClaude = false
const SAVING_FAILED_RE = /unknown option|system prompt file/i

export async function runClaude(opts: RunAgentOptions): Promise<RunAgentResult> {
  // Lo que recortan los ganchos de kywai en esta llamada se apunta con este nombre (para «Uso y coste»).
  // Con Claude Code 2.1.332 o posterior, también el gancho que para las órdenes de las habilidades de MCP o del proyecto.
  const squeeze = opts.mode === 'work' ? claudeSqueezeSettingsFile(hasSkillSettings() ? await claudeCodeVersionCached() : null) : ''
  const callId = squeeze ? randomBytes(8).toString('hex') : ''
  const askRules = opts.mode === 'work' && !!squeeze && rulesWantAsk()
  // La frontera de la carpeta de datos va siempre: con los ganchos o, si no están (o al planificar), sola.
  const settings = squeeze || claudeFenceSettingsFile()
  let split = oldClaude ? null : splitFixed(opts.prompt, opts.fixedChars)
  let lean = !oldClaude
  const once = (unsetEnv: string[]): Promise<RunAgentResult> => {
    // Con la clave rechazada (401 tras unos reintentos), se para sin esperar a que agote los diez.
    const rejected = new AbortController()
    // «Otra cuenta»: se lanza con su propia carpeta de sesión; el de siempre, tal cual (ver accounts.ts).
    return runCli(withAccount(opts.agent, {
      command: 'claude',
      args: claudeArgs(opts.model, opts.mode, opts.access, opts.effort, opts.resume, opts.mcp, settings, askRules, split?.file, lean),
      cwd: opts.cwd,
      stdin: claudeInput(split ? split.rest : opts.prompt, opts.mode),
      signal: AbortSignal.any([opts.signal, rejected.signal]),
      parser: createClaudeParser(opts, () => rejected.abort()),
      onStall: (text) => opts.onActivity?.(text, 'tool'),
      isWaitingUser: opts.isWaitingUser,
      ...(unsetEnv.length ? { unsetEnv } : {}),
      env: {
        // La variable manda sobre --effort: se fija también para que no gane una que el usuario tenga puesta.
        ...(opts.effort ? { CLAUDE_CODE_EFFORT_LEVEL: opts.effort } : {}),
        // Pedir permiso espera tu respuesta: que Claude no dé la herramienta por colgada (24 h). Si no, 10 min: lo que
        // tarda como mucho consultar a otro agente (consultar_agente).
        MCP_TOOL_TIMEOUT: String(opts.access === 'ask' || askRules ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000),
        ...(callId ? { KYWAI_LLAMADA: callId } : {}),
        ...(opts.owner ? { KYWAI_PROYECTO: opts.owner.projectId, KYWAI_TAREA: opts.owner.taskId } : {})
      }
    }))
  }
  const launchBase = agentEnv()
  const stray = opts.agent.accountId ? [] : strayLoginVars(launchBase)
  let res = await once([])
  const refused = `${res.errorMessage ?? ''} ${res.stderrTail ?? ''}`
  if (!res.ok && (split || (lean && opts.mode === 'plan')) && !opts.signal.aborted && SAVING_FAILED_RE.test(refused)) {
    if (/unknown option/i.test(refused)) oldClaude = true
    split = null
    lean = !oldClaude
    res = await once([])
  }
  if (res.errorKind === 'auth' && stray.length && !opts.signal.aborted) {
    // Una clave o un token del entorno del equipo que Anthropic rechaza tapa la sesión de tu cuenta: se vuelve a
    // intentar sin ellos, con la sesión que sí tienes iniciada en `claude`.
    opts.onActivity?.(tr('Claude rechazó {names} del entorno de este equipo: pruebo con tu sesión de Claude', { names: stray.join(', ') }), 'tool')
    console.warn('[cowork] Claude rechazó', stray.join(', '), 'del entorno: se reintenta con la sesión de la cuenta')
    res = await once([...stray])
  }
  const saved = callId ? takeSqueezeTotals(callId) : null
  if (saved) res.usage = { ...res.usage, trimmedTokens: saved.trimmedTokens, loops: saved.loops }
  const notices = callId ? takeRuleNotices(callId) : ''
  if (notices) res.ruleNotices = notices
  if (res.errorKind === 'auth') {
    // No esconder la causa tras el texto genérico (los «sesión expirada» de /video eran otra cosa).
    const why = authCause(res.cause, stray, readClaudeSettings(), { ...launchBase, ...currentSecretEnv() })
    if (why) res.errorMessage = `${res.errorMessage ?? tr(CLAUDE_AUTH_MESSAGE)} · ${tr('Lo que respondió Claude Code: {cause}', { cause: why })}`
  }
  return res
}
