import { agentEnv } from './frontera'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentAccess, AgentConfig, Effort, TokenUsage } from '@shared/types'
import { accountOf } from '@shared/accounts'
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
  STALL_NOTICE,
  stderrSummary,
  str,
  todoProgress,
  type CliRun
} from './spawn'
import type { JsonlParser, ParserCallbacks, ProcessOutcome, RunAgentOptions, RunAgentResult } from './types'
import { geminiToolTrace, resultText } from './traceText'
import { tr } from '@shared/i18n'
import { withAccount } from './accounts'
import { currentSecretEnv } from './secretScope'
import { tryWarmRun, type WarmLaunch } from './geminiWarm'

export const GEMINI_AUTH_MESSAGE =
  'Gemini CLI no está autenticado: revisa tu API key (GEMINI_API_KEY) o ejecuta `gemini` para iniciar sesión'

/**
 * Clave de API de Google AI Studio. Las de antes empiezan por «AIza»; desde junio de 2026 AI Studio solo crea
 * claves «AQ.…», que llevan un punto. Se admiten las dos (sin espacios ni nada que pueda romper el archivo .env).
 */
export const GEMINI_KEY_RE = /^[\w.-]{20,300}$/

export function isGeminiKey(key: string): boolean {
  return GEMINI_KEY_RE.test(key)
}

/**
 * Aviso de silencio para Gemini cuando entra con la sesión de Google: ese acceso dejó de ser gratis en junio de 2026
 * y Gemini CLI se queda «pensando» sin fin (sin error ni salida). Lo que lo arregla es una clave de API.
 */
export const GEMINI_LOGIN_STALL_NOTICE =
  'Gemini lleva 3 min sin dar señales con tu sesión de Google, que suele quedarse colgada: pon una clave de API de Google AI Studio (⚙ → Ajustes → Configurar agentes → Sesiones)'

/** Método de acceso elegido en ~/.gemini/settings.json («oauth-personal», «gemini-api-key», «vertex-ai»…). */
export function geminiAuthType(home = homedir()): string | undefined {
  try {
    const s = JSON.parse(readFileSync(join(home, '.gemini', 'settings.json'), 'utf8')) as Record<string, unknown>
    const auth = (s?.security as { auth?: { selectedType?: unknown } } | undefined)?.auth?.selectedType
    const type = auth ?? s?.selectedAuthType
    return typeof type === 'string' ? type : undefined
  } catch {
    return undefined
  }
}

/**
 * En kywai Cloud, si Gemini va con la clave de Google AI Studio, ~/.gemini/settings.json tiene que decirlo: si quedó en
 * «oauth-personal» (un inicio de sesión con Google empezado y no terminado, o una sesión antigua), Gemini CLI ignora la
 * clave y falla como «no autenticado» aunque la clave sea buena. Se corrige antes de cada ejecución con clave.
 */
export function useGeminiKeyAuth(home = homedir()): boolean {
  if (geminiAuthType(home) === 'gemini-api-key') return false
  const dir = join(home, '.gemini')
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as Record<string, unknown>
  } catch {
    // Sin ajustes todavía: se crean.
  }
  const security = (settings.security ?? {}) as Record<string, unknown>
  const auth = (security.auth ?? {}) as Record<string, unknown>
  settings.security = { ...security, auth: { ...auth, selectedType: 'gemini-api-key' } }
  delete settings.selectedAuthType
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(settings, null, 2))
    return true
  } catch {
    return false
  }
}

/**
 * El modelo con el que va Gemini con una clave de Google AI Studio cuando el agente no tiene uno fijado («Auto»): con
 * «Auto», Gemini CLI elige Gemini 3.1 Pro, y la clave gratis no tiene cuota para Pro (25 nov 2026: «limit: 0»).
 */
export const GEMINI_KEY_MODEL = 'gemini-3.8-flash'

/** Google dice que la clave no tiene ninguna cuota para ese modelo: su nivel (el gratis) no lo incluye. */
export const GEMINI_ZERO_QUOTA_RE = /\blimit:\s*0\b/i

/** ¿Gemini entra con una clave de API (la de AI Studio) y no con una cuenta de Google? */
export function geminiUsesKey(env: Record<string, string | undefined> = { ...process.env, ...currentSecretEnv() }, authType = geminiAuthType()): boolean {
  return !!env.GEMINI_API_KEY?.trim() || authType === 'gemini-api-key'
}

/** El modelo que se le pasa a Gemini CLI: el del agente o, con clave y sin modelo fijado, uno Flash (no «Auto» → Pro). */
export function geminiRunModel(model: string, usesKey: boolean): string {
  const m = model.trim()
  return !m || m.toLowerCase() === 'auto' ? (usesKey ? GEMINI_KEY_MODEL : '') : m
}

/** Razonamiento de Gemini 3 por esfuerzo: «high» (o sin indicar) es lo que Gemini CLI ya usa, así que no hace falta alias. */
const THINKING: Partial<Record<Effort, string>> = { low: 'LOW', medium: 'MEDIUM' }

/**
 * Gemini CLI no tiene opción para el razonamiento: lo fija por modelo y con todos los Gemini 3 es «HIGH» (comprobado en
 * Gemini CLI 0.71.1, «chat-base-3»). Para pensar menos, kywai pone en ~/.gemini/settings.json un alias del modelo con
 * otro nivel («kywai-low-gemini-3.8-flash») y se lanza con él; Gemini lo resuelve al modelo de verdad (lo cobra y lo
 * informa con su nombre). Solo con Gemini 3 (los 2.5 piensan con otro ajuste) y si se puede escribir el archivo.
 */
export function geminiThinkingModel(model: string, effort: Effort | undefined, home = homedir()): string {
  const level = effort ? THINKING[effort] : undefined
  const m = safeModel(model)
  if (!level || !m || !/^gemini-3[\w.-]*$/.test(m)) return model
  const alias = `kywai-${effort}-${m}`
  const dir = join(home, '.gemini')
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as Record<string, unknown>
  } catch {
    // Sin ajustes todavía: se crean.
  }
  const configs = (settings.modelConfigs ?? {}) as Record<string, unknown>
  const aliases = (configs.customAliases ?? {}) as Record<string, unknown>
  const want = { extends: 'chat-base-3', modelConfig: { model: m, generateContentConfig: { thinkingConfig: { thinkingLevel: level } } } }
  if (JSON.stringify(aliases[alias]) === JSON.stringify(want)) return alias
  settings.modelConfigs = { ...configs, customAliases: { ...aliases, [alias]: want } }
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(settings, null, 2))
    return alias
  } catch {
    return model
  }
}

/** Google no acepta la clave (no válida, caducada, suspendida o borrada en AI Studio). */
export const GEMINI_BAD_KEY_RE = /API[ _]?key not valid|API_KEY_INVALID|API key expired|API_KEY_EXPIRED|key (was|has been) (deleted|revoked|suspended)|CONSUMER_SUSPENDED/i

/** Qué decir cuando Gemini no entra: en la nube, dónde se pone la clave allí; en el ordenador, en Ajustes. */
function geminiAuthHelp(badKey: boolean): string {
  const cloud = process.env.KYWAI_CLOUD === '1'
  if (badKey) {
    return cloud
      ? tr('Google no acepta tu clave de Google AI Studio (no es válida o ha caducado). Crea otra gratis en aistudio.google.com/apikey y ponla en Gemini con «Poner la clave» (Mis agentes) o «Cuenta y clave» (en la app).')
      : tr('Google no acepta tu clave de Google AI Studio (no es válida o ha caducado). Crea otra gratis en aistudio.google.com/apikey y ponla en ⚙ → Ajustes → Configurar agentes → Sesiones.')
  }
  return cloud
    ? tr('Gemini no tiene una clave que funcione en tu espacio. Pon tu clave gratis de Google AI Studio con «Poner la clave» (Mis agentes) o «Cuenta y clave» (en la app).')
    : tr(GEMINI_AUTH_MESSAGE)
}

/** El aviso de silencio que toca: el de la sesión de Google si Gemini entra así, y si no el de siempre. */
export function geminiStallNotice(text: string, authType = geminiAuthType()): string {
  return text === STALL_NOTICE && authType === 'oauth-personal' ? GEMINI_LOGIN_STALL_NOTICE : text
}

/** `-p` is appended to stdin; the real prompt goes through stdin. Fixed ASCII text only. */
export const GEMINI_P_TEXT = 'Follow the instructions above.'

export function geminiArgs(model: string, mode: 'plan' | 'work', access: AgentAccess = 'project', mcpNames: string[] = []): string[] {
  const approval = mode === 'plan' ? 'plan' : access === 'full' ? 'yolo' : 'auto_edit'
  const args = ['-p', GEMINI_P_TEXT, '-o', 'stream-json', '--skip-trust', '--approval-mode', approval]
  const m = safeModel(model)
  if (m) args.push('-m', m)
  // Same policy as Claude's --strict-mcp-config: none of the user's own Gemini servers in automated runs, only the
  // ones turned on for Gemini in kywai (Ajustes › Extensiones: they come from kywai's «kywai» Gemini extension).
  const names = mcpNames.filter((n) => /^[a-z][a-z0-9_-]{0,30}$/.test(n))
  args.push('--allowed-mcp-server-names', names.length ? names.join(',') : 'none')
  return args
}

export function geminiToolActivity(name: string, params: Record<string, unknown> | null): string {
  const file = params?.file_path ?? params?.absolute_path ?? params?.path
  switch (name) {
    case 'read_file':
    case 'read_many_files':
      return name === 'read_many_files' ? tr('Leyendo archivos') : tr('Leyendo {baseName}', { baseName: baseName(file) })
    case 'write_file':
      return `Creando ${baseName(file)}`
    case 'replace':
    case 'edit':
    case 'smart_edit':
      return `Editando ${baseName(file)}`
    case 'glob':
    case 'list_directory':
    case 'search_file_content':
    case 'grep':
    case 'grep_search':
      return tr('Buscando archivos')
    case 'run_shell_command':
      return tr('Ejecutando un comando')
    case 'google_web_search':
    case 'web_search':
      return tr('Buscando en la web')
    case 'web_fetch':
      return tr('Consultando una web')
    case 'write_todos':
      return tr('Organizando las tareas')
    case 'update_topic':
      return tr('Organizando el trabajo')
    default:
      return `Usando ${name || 'una herramienta'}`
  }
}

export function createGeminiParser(cb: ParserCallbacks, cliName = 'Gemini'): JsonlParser {
  let text = ''
  let sawInit = false
  let result: Record<string, unknown> | null = null
  let model: string | undefined
  const errors: string[] = []

  return {
    line(o) {
      const type = str(o.type)
      switch (type) {
        case 'init':
          sawInit = true
          // El alias de razonamiento de kywai («kywai-low-gemini-3.8-flash») se informa con el nombre del modelo de verdad.
          if (str(o.model)) model = str(o.model).replace(/^kywai-(low|medium)-/, '')
          return
        case 'message': {
          if (str(o.role) !== 'assistant') return
          const c = typeof o.content === 'string' ? o.content : ''
          if (!c) return
          if (o.delta === true) text += c
          else text = c
          cb.onTrace?.({ type: 'text', text: c, delta: o.delta === true })
          cb.onDraft?.(c)
          cb.onText?.(c)
          cb.onActivity?.('Redactando', 'text')
          return
        }
        case 'thought':
        case 'thinking': {
          const t = str(o.content) || str(o.subject) || str(o.text)
          if (t.trim()) cb.onTrace?.({ type: 'thinking', text: t, delta: o.delta === true })
          cb.onThinking?.(t)
          return
        }
        case 'tool_use': {
          const name = str(o.tool_name) || str(o.name)
          const params = obj(o.parameters) ?? obj(o.args) ?? obj(o.input)
          cb.onTrace?.({ type: 'tool', id: str(o.tool_id) || str(o.id) || undefined, ...geminiToolTrace(name, params) })
          cb.onActivity?.(geminiToolActivity(name, params), 'tool')
          if (name === 'write_todos') {
            const p = todoProgress(params?.todos, (t) => str(t.status) === 'completed')
            if (p != null) cb.onProgress?.(p)
          } else if (['write_file', 'replace', 'edit', 'smart_edit'].includes(name)) {
            const f = str(params?.file_path) || str(params?.absolute_path) || str(params?.path)
            if (f) cb.onFile?.(f)
          }
          return
        }
        case 'tool_result': {
          const id = str(o.tool_id) || str(o.id)
          const err = str(obj(o.error)?.message) || (typeof o.error === 'string' ? o.error : '')
          if (id) cb.onTrace?.({ type: 'result', id, ok: str(o.status) !== 'error' && !err, output: err || resultText(o.output) })
          return
        }
        case 'error': {
          const m = str(o.message) || str(obj(o.error)?.message)
          if (m) errors.push(m)
          return
        }
        case 'result': {
          result = o
          const err = obj(o.error)
          if (err && str(err.message)) errors.push(str(err.message))
          return
        }
      }
    },

    ended: () => !!result,

    finish(outcome: ProcessOutcome): RunAgentResult {
      const stats = result ? obj(result.stats) : null
      const usage: TokenUsage = {
        input: num(stats?.input_tokens),
        output: num(stats?.output_tokens),
        cached: num(stats?.cached)
      }
      if (outcome.cancelled) {
        return { ok: false, text, usage, model, errorKind: 'cancelled', errorMessage: 'Cancelada', stderrTail: outcome.stderrTail }
      }
      if (!sawInit && !result && looksMissing(outcome)) {
        return { ok: false, text: '', usage, errorKind: 'missing', errorMessage: tr('No se encontró el CLI de {cliName}', { cliName }) }
      }
      const status = result ? str(result.status) : ''
      if (status === 'success') return { ok: true, text: text.trim(), usage, model }

      const errText = [...errors.slice(-3), stderrSummary(outcome.stderrTail)].filter(Boolean).join(' ')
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
      // «limit: 0»: no es que se acabara, es que la clave no tiene cuota para ese modelo (la gratis y Gemini Pro). Va como
      // modelo no disponible para que la tarea se repita con el modelo de siempre (Flash) en vez de darse por perdida.
      if (cliName === 'Gemini' && QUOTA_RE.test(errText) && GEMINI_ZERO_QUOTA_RE.test(errText)) {
        return {
          ok: false,
          text,
          usage,
          model,
          errorKind: 'quota',
          modelUnavailable: true,
          errorMessage: tr('Tu clave de Google AI Studio no tiene cuota para {model} (el nivel gratis no lo incluye): usa un modelo Flash', { model: model ?? tr('ese modelo') })
        }
      }
      if (QUOTA_RE.test(errText)) {
        return { ok: false, text, usage, model, errorKind: 'quota', errorMessage: tr('{cliName} alcanzó su límite de uso', { cliName }) }
      }
      if (cliName === 'Gemini' && GEMINI_BAD_KEY_RE.test(errText)) {
        return { ok: false, text, usage, model, errorKind: 'auth', errorMessage: geminiAuthHelp(true) }
      }
      // La cuenta de Google no entra en el plan gratuito (o pide un proyecto de Google Cloud): con traza ilegible.
      if (/IneligibleOrProjectId|GOOGLE_CLOUD_PROJECT|not eligible/i.test(errText)) {
        return {
          ok: false,
          text,
          usage,
          model,
          errorKind: 'auth',
          errorMessage: process.env.KYWAI_CLOUD === '1'
            ? geminiAuthHelp(false)
            : tr('Google ya no deja entrar en Gemini CLI con cuentas personales, aunque tengas Google AI Pro: tu Pro se usa con el agente Antigravity CLI (Añadir agente). Para Gemini, pon una clave gratis de Google AI Studio (⚙ → Ajustes → Configurar agentes → Sesiones)')
        }
      }
      if (AUTH_RE.test(errText)) {
        return {
          ok: false,
          text,
          usage,
          model,
          errorKind: 'auth',
          errorMessage: cliName === 'Gemini' ? geminiAuthHelp(false) : tr('{cliName} no está autenticado: ejecuta `qwen` en una terminal e inicia sesión', { cliName })
        }
      }
      if (outcome.timedOut) {
        return { ok: false, text, usage, model, errorKind: 'failed', errorMessage: tr('El CLI dejó de responder (sin salida durante 20 min)') }
      }
      return {
        ok: false,
        text,
        usage,
        model,
        errorKind: 'failed',
        errorMessage: errText ? clip(errText, 200) : outcome.spawnError ? tr('No se pudo lanzar: {clip}', { clip: clip(outcome.spawnError.message, 180) }) : tr('{cliName} terminó con un error (código {v2})', { cliName, v2: outcome.code ?? '?' })
      }
    }
  }
}

/** Arranque (hasta la primera línea del programa) y primera palabra de la respuesta: para saber dónde se va el tiempo. */
function timedParser(parser: JsonlParser, started: number, warm: () => boolean): JsonlParser {
  let readyMs: number | undefined
  let firstTextMs: number | undefined
  return {
    ...parser,
    line(o) {
      const at = Date.now() - started
      if (readyMs === undefined) readyMs = at
      if (firstTextMs === undefined && str(o.type) === 'message' && str(o.role) === 'assistant') firstTextMs = at
      parser.line(o)
    },
    finish(outcome) {
      const res = parser.finish(outcome)
      return { ...res, timing: { warm: warm(), startupMs: readyMs, firstTextMs, totalMs: Date.now() - started } }
    }
  }
}

/**
 * Aplica la cuenta del agente y, solo para el Gemini principal (no «otra cuenta»), pasa su propia clave
 * `GEMINI_API_KEY` si venía en `process.env` y no la dio ya un secreto del encargo o la cuenta. Ningún otro agente
 * hereda `GEMINI_API_KEY` (frontera.ts).
 */
export function geminiWithEnv<T extends Pick<CliRun, 'env' | 'unsetEnv'>>(
  agent: Pick<AgentConfig, 'provider' | 'accountId'>,
  run: T,
  hostEnv: NodeJS.ProcessEnv = process.env,
  secrets: Record<string, string> = currentSecretEnv()
): T {
  const out = withAccount(agent, run)
  if (!accountOf(agent)) {
    const key = hostEnv.GEMINI_API_KEY?.trim()
    if (key && !secrets.GEMINI_API_KEY && !out.env?.GEMINI_API_KEY && !out.unsetEnv?.includes('GEMINI_API_KEY')) {
      return { ...out, env: { ...(out.env ?? {}), GEMINI_API_KEY: key } }
    }
  }
  return out
}

/** El entorno con el que se lanzaría Gemini (el mismo que construye runCli). */
function launchEnv(run: Pick<CliRun, 'env' | 'unsetEnv'>): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...agentEnv(), ...currentSecretEnv(), ...run.env }
  for (const k of run.unsetEnv ?? []) delete env[k]
  return env
}

/**
 * kywai cloud: el lanzamiento del programa de Gemini que se queda encendido para este agente (geminiWarm.ts), o null si
 * aún no puede entrar (sin clave ni sesión de Google).
 */
export function geminiWarmLaunch(agent: AgentConfig, mcpNames: string[]): WarmLaunch | null {
  const run = geminiWithEnv<Pick<CliRun, 'env' | 'unsetEnv'>>(agent, {})
  const env = launchEnv(run)
  const authType = geminiAuthType(env.GEMINI_CLI_HOME || homedir())
  if (!geminiUsesKey(env, authType) && authType !== 'oauth-personal') return null
  return { command: 'gemini', env, mcpNames }
}

export async function runGemini(opts: RunAgentOptions): Promise<RunAgentResult> {
  const started = Date.now()
  let warm = false
  const parser = timedParser(createGeminiParser(opts), started, () => warm)
  // «Otra cuenta»: se lanza con su propia carpeta de sesión; el de siempre, tal cual (ver accounts.ts).
  const run = geminiWithEnv<CliRun>(opts.agent, {
    command: 'gemini',
    args: [],
    cwd: opts.cwd,
    ...(opts.extraMcp && Object.keys(opts.extraMcp.env).length ? { env: opts.extraMcp.env } : {}),
    stdin: opts.prompt,
    signal: opts.signal,
    parser,
    onStall: (text: string) => opts.onActivity?.(geminiStallNotice(text), 'tool')
  })
  // ¿Entra con clave? Con el entorno y los ajustes con los que de verdad se lanza (los de su cuenta, si es otra).
  const env = launchEnv(run)
  const usesKey = geminiUsesKey(env, geminiAuthType(env.GEMINI_CLI_HOME || homedir()))
  const model = geminiThinkingModel(geminiRunModel(opts.model, usesKey), opts.effort, env.GEMINI_CLI_HOME || homedir())
  // kywai cloud: por el Gemini que se queda encendido (sin esperar a que arranque). No con secretos del proyecto ni con
  // variables propias de una extensión: esas van en el entorno del programa, y el encendido es uno para todo.
  const names = opts.extraMcp?.names ?? []
  if (process.env.KYWAI_CLOUD === '1' && !Object.keys(currentSecretEnv()).length && !(opts.extraMcp && Object.keys(opts.extraMcp.env).length)) {
    const res = await tryWarmRun(opts.agent.id, { command: 'gemini', env, mcpNames: names }, {
      prompt: opts.prompt,
      cwd: opts.cwd,
      mode: opts.mode,
      access: opts.access ?? 'project',
      model: safeModel(model) ?? '',
      signal: opts.signal,
      parser: { line: (o) => { warm = true; parser.line(o) }, finish: (o) => parser.finish(o) },
      onStall: run.onStall
    })
    if (res) return res
    warm = false
  }
  return runCli({ ...run, args: geminiArgs(model, opts.mode, opts.access, names) })
}
