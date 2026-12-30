import { agentEnv as kywaiFreeEnv } from './frontera'
import { currentSecretEnv } from './secretScope'
// Agentes de catálogo: cualquier programa de terminal que atienda un encargo y devuelva texto (Aider, OpenCode,
// Copilot CLI, Goose…). Se lanza con la sesión que el usuario ya tiene en él (su suscripción), en la carpeta del
// proyecto y sin que el texto del encargo pase por la línea de órdenes: entra por stdin o por un archivo.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentConfig, CliAgentSpec, Effort } from '@shared/types'
import { archivosQueNoCaben } from './aiderArchivos'
import { acpServers, cliMcpSpec, ponerPropio, prepareCliMcp } from './cliMcp'
import { serveAttachFor, tryAcpWarmRun, type CliWarmLaunch } from './cliWarm'
import { createGeminiParser } from './gemini'
import { liveSteps, UNKNOWN_OPTION_RE } from './pasosEnVivo'
import { AUTH_RE, QUOTA_RE, clip, looksMissing, runCli, safeModel, stderrSummary } from './spawn'
import { EMPTY_USAGE, type JsonlParser, type ParserCallbacks, type RunAgentOptions, type RunAgentResult } from './types'
import { tr } from '@shared/i18n'

/** De dónde sale la clave de API de un agente (la app la pone al arrancar; en las pruebas no hay ninguna). */
let keyOf: (agentId: string) => string | null = () => null

const NO_PROVIDER_RE = /UnknownError|Unexpected server error|model not found|ProviderModelNotFound/i

export function setAgentKeyResolver(fn: (agentId: string) => string | null): void {
  keyOf = fn
}

/** La clave guardada (cifrada) con ese nombre, o null. */
export function savedAgentKey(id: string): string | null {
  return keyOf(id)
}

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g

/** Carpeta de registros de OpenCode (y de NVIDIA, que es OpenCode): uno por ejecución, escrito en cada paso. */
export function openCodeLogDir(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  return join(env.XDG_DATA_HOME || join(home, '.local', 'share'), 'opencode', 'log')
}

/**
 * Dónde deja rastro un programa mientras trabaja sin escribir nada en pantalla. OpenCode (y NVIDIA, que es OpenCode):
 * con sus subagentes puede pasar 20 min sin sacar una línea, pero escribe su registro en cada paso (25 nov 2026: una
 * tarea de NVIDIA que iba bien se cortó como «dejó de responder»). Cada ejecución de OpenCode abre su propio archivo de
 * registro al arrancar: se mira solo el que aparece después de lanzar esta (no el de otro OpenCode que trabaje a la vez).
 * Si aparecen varios a la vez y no se sabe cuál es, se mira la carpeta entera (con el tope de QUIET_WORK_MAX_MS).
 */
export function cliActivityPaths(command: string, logDir = openCodeLogDir()): (() => string[]) | undefined {
  if (command !== 'opencode') return undefined
  const list = (): string[] => {
    try {
      return readdirSync(logDir)
    } catch {
      return []
    }
  }
  const before = new Set(list())
  let mine: string | null = null
  return () => {
    if (!mine) {
      const fresh = list().filter((n) => !before.has(n))
      if (fresh.length !== 1) return fresh.length ? [logDir] : []
      mine = join(logDir, fresh[0])
    }
    return [mine]
  }
}

/** Sustituye los marcadores de una plantilla de argumentos. */
export function expandArgs(template: string[], vars: Record<string, string>): string[] {
  return template.map((a) => a.replace(/\{(prompt|promptFile|model|effort)\}/g, (_m, k: string) => vars[k] ?? ''))
}

/** Los argumentos de una consulta: base + (solo lectura al planificar, o aprobar todo con acceso completo) + modelo + esfuerzo. */
export function genericArgs(
  spec: CliAgentSpec,
  opts: { mode: 'plan' | 'work'; access?: 'full' | 'project' | 'ask'; model: string; effort?: Effort },
  vars: { prompt: string; promptFile: string }
): string[] {
  const template = [...spec.args]
  if (opts.mode === 'plan') template.push(...(spec.planArgs ?? []))
  // Trabajando: con acceso completo, lo suyo (si lo tiene); si no, los argumentos de trabajo.
  else if (opts.access === 'full' && spec.fullAccessArgs) template.push(...spec.fullAccessArgs)
  else template.push(...(spec.workArgs ?? []))
  const model = safeModel(opts.model)
  if (model && spec.modelArgs?.length) template.push(...spec.modelArgs)
  const effort = opts.effort ? (spec.effortValues ? spec.effortValues[opts.effort] : opts.effort) : undefined
  if (effort && spec.effortArgs?.length) template.push(...spec.effortArgs)
  return expandArgs(template, { ...vars, model: model ?? '', effort: effort ?? '' }).filter((a) => a !== '')
}

function safeRegExp(source: string | undefined): RegExp | null {
  if (!source) return null
  try {
    return new RegExp(source, 'i')
  } catch {
    return null
  }
}

/**
 * El programa se quedó esperando a que alguien inicie sesión en el navegador (Aider sin clave abre el de OpenRouter y
 * espera 5 minutos; Amp sin clave empieza su código de dispositivo). Sin pantalla nadie lo hará: se para en ese
 * momento y se dice que falta conectarlo, en vez de esperar hasta «No respondió a tiempo».
 */
export const LOGIN_WAIT_RE =
  /waiting (?:up to [^\n]{1,30} )?for you to (?:finish|complete)[^\n]{0,40}browser|waiting for (?:confirmation|authori[sz]ation|you to log ?in) in the browser|no api key found\. starting login flow|open this url in your browser to (?:connect|log ?in|sign ?in|authenticate)/i

/**
 * Lo que dicen los programas cuando falta iniciar sesión o poner su clave (comprobado con cada uno, nov. de 2026):
 * Goose, Grok Build, Cursor, Kimi Code, Qwen Code, Kilo, Junie, Qoder, Crush… Cuenta además de su `authPattern`.
 */
export const NOT_CONNECTED_RE =
  /not signed in|no providers? configured|authentication required|no auth type (?:is )?selected|no model configured|need to sign in|sign in to (?:use|continue)|not logged in|please (?:log ?in|sign ?in|authenticate)|no api key found|cannot find authorization|authentication fails|invalid[ _]api[ _]key|incorrect api key|api key (?:is )?(?:invalid|not valid)|\bHTTP 401\b|\b401 unauthorized\b|unauthorized: |run [`'"]?[\w-]+ (?:auth )?login\b|use \/login/i

/**
 * Algunos programas terminan con 0 aunque el modelo no haya respondido (Aider con un error de LiteLLM, Junie sin
 * sesión): el final de su salida lo dice. Solo se mira el final, que es donde queda el error.
 */
const EXIT_ZERO_AUTH_RE = /litellm\.(?:AuthenticationError|PermissionDeniedError)|"type": ?"authentication_error"|Authentication Fails|Cannot find authorization|Please authenticate before running|invalid[ _]api[ _]key|incorrect api key/i
const EXIT_ZERO_QUOTA_RE = /litellm\.RateLimitError|Insufficient Balance|insufficient_quota|exceeded your current quota|add more credits/i
/**
 * El modelo ya no existe en su proveedor (26 dic 2026, espacio de una usuaria: el modelo gratuito de NVIDIA por
 * OpenRouter desapareció y Aider y NVIDIA daban «404 … Function '…': Not found for account» en cada tarea; Aider salía
 * con 0 y la tarea quedaba como hecha). No se arregla solo: hay que elegir otro modelo al conectarlo.
 */
export const MODEL_GONE_RE = /litellm\.NotFoundError|Function '[^']{1,80}': Not found for account|\bNo endpoints found for\b|["']code["']\s*:\s*["']model_not_found["']|The model [`'"][^`'"]{1,80}[`'"] does not exist/i
/** Lo que se aparta a un agente cuyo modelo ya no existe: no vuelve a probarse en toda la jornada. */
export const MODEL_GONE_BLOCK_MS = 6 * 60 * 60_000

/**
 * Sin saldo y reintentando: Aider (LiteLLM) trata el «402 Insufficient Balance» de DeepSeek o xAI como un fallo pasajero
 * y reintenta con esperas cada vez más largas hasta el tope de la consulta. Se para en cuanto lo dice.
 */
const RETRYING_NO_BALANCE_RE = /(?:insufficient (?:balance|credits|funds)|payment required|exceeded your current quota)[\s\S]{0,400}retrying in \d/i

/**
 * La petición no cabe en el modelo (29 dic 2026: Aider abrió solo medio repositorio, mandó 1.181.423 tokens, el modelo la
 * rechazó y salió con 0; la tarea contaba como hecha y gastó dos correcciones sin haber tocado nada).
 */
const TOO_BIG_RE = /ContextWindowExceeded|context[_ ](?:length|window)|maximum (?:context|prompt)|(?:prompt|input|request)[^\n]{0,40} too (?:long|large)|exceeds?[^\n]{0,60}tokens?|\b\d[\d,.]{5,} tokens\b/i
/** Aider termina así cuando el proveedor rechaza la petición: su error a principio de línea y nada detrás que sea respuesta. */
const REJECTED_RE = /^litellm\.(?:ContextWindowExceededError|BadRequestError)\b/gm

/** Por qué no respondió aunque saliera con 0 (o null si la respuesta es buena). */
export function exitZeroFailure(text: string): 'auth' | 'quota' | 'model' | 'big' | 'rejected' | null {
  // Aider parte las líneas largas («Authentication\nFails»): se mira con los espacios juntados.
  const tail = text.trim().slice(-900).replace(/\s+/g, ' ')
  if (!tail) return null
  if (EXIT_ZERO_AUTH_RE.test(tail)) return 'auth'
  if (EXIT_ZERO_QUOTA_RE.test(tail)) return 'quota'
  if (MODEL_GONE_RE.test(tail)) return 'model'
  // El error trae a veces la respuesta entera del proveedor: se busca algo más atrás, pero solo a principio de línea.
  const end = text.trim().slice(-3000)
  const at = [...end.matchAll(REJECTED_RE)].pop()?.index
  if (at !== undefined) return TOO_BIG_RE.test(end.slice(at).replace(/\s+/g, ' ')) ? 'big' : 'rejected'
  return null
}

/** Lo que abrió no cabe en su modelo: repetirlo con el mismo agente daría lo mismo, así que lo sigue otro. */
export function tooBigResult(name: string, text: string): RunAgentResult {
  return { ok: false, text, usage: { ...EMPTY_USAGE }, errorKind: 'failed', tooBig: true, errorMessage: tr('El encargo y los archivos que abrió {name} no caben en su modelo (demasiado largo)', { name }) }
}

/** Fallo de un agente cuyo modelo ya no existe: se aparta horas y se explica qué hacer (ver MODEL_GONE_RE). */
export function modelGoneResult(name: string, text: string): RunAgentResult {
  return {
    ok: false,
    text,
    usage: { ...EMPTY_USAGE },
    errorKind: 'auth',
    modelUnavailable: true,
    blockForMs: MODEL_GONE_BLOCK_MS,
    errorMessage: tr('El modelo de {name} ya no existe en su proveedor (error 404): elige otro al conectarlo', { name })
  }
}

/**
 * Lo que suele decir un modelo sin saldo o sin cupo (OpenHands Cloud: «Budget has been exceeded»; OpenRouter, DeepSeek y
 * NVIDIA: «402 Insufficient credits/Balance»). Va antes que «sin sesión»: en el mismo error suele salir «api key».
 */
const NO_BALANCE_RE = /budget has been exceeded|exceeded (your|the) budget|insufficient (credits|balance|funds)|payment required|\b402\b|insufficient_quota|exceeded your current quota|credit balance is too low/i

/**
 * Lo que dicen los programas cuando aún no se ha entrado, además del patrón propio de cada uno (que no lo recoge todo):
 * Cursor «Authentication required. Please run 'agent login'», Grok «Not signed in», Qwen Code «No auth type is
 * selected», Kimi «No model configured. Run `kimi` and use /login», Copilot «run the '/login' command», Auggie «No API
 * key found». Comprobado con sus programas reales sin haber entrado (23 nov 2026).
 */
const NOT_SIGNED_IN_RE = /not (?:signed|logged) in|authentication required|no auth type is selected|no model configured|use \/login|run the '\/login' command|please run '[\w-]+ login'|no api key found/i


/**
 * Los objetos JSON que empiezan al principio de una línea, ocupen una línea o varias: OpenHands 1.16 da un evento por
 * línea y la 1.14 (la de su instalador oficial, la que hay en los espacios) los da con sangría tras «--JSON Event--».
 */
export function jsonObjects(out: string): Array<Record<string, unknown>> {
  const found: Array<Record<string, unknown>> = []
  let start = -1
  let depth = 0
  let inString = false
  let escaped = false
  let lineStart = true
  for (let i = 0; i < out.length; i++) {
    const c = out[i]
    if (start < 0) {
      if (c === '{' && lineStart) { start = i; depth = 1; inString = false; escaped = false }
      else if (c === '\n') lineStart = true
      else if (c !== ' ' && c !== '\t' && c !== '\r') lineStart = false
      continue
    }
    if (inString) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) {
      try {
        const value: unknown = JSON.parse(out.slice(start, i + 1))
        if (value && typeof value === 'object' && !Array.isArray(value)) found.push(value as Record<string, unknown>)
      } catch {
        // No era JSON: se sigue buscando después de esa llave.
        i = start
      }
      start = -1
      lineStart = false
    }
  }
  return found
}

/**
 * OpenHands con «--headless --json»: sus eventos en JSON. La respuesta es el mensaje con el que termina (su
 * herramienta «finish») o, si no la usa, su último mensaje; un fallo del modelo llega como ConversationErrorEvent.
 */
export function openHandsReply(out: string): { text: string; error?: string } {
  let text = ''
  let error = ''
  for (const ev of jsonObjects(out)) {
    if (ev.kind === 'ConversationErrorEvent') {
      error = String(ev.detail ?? ev.code ?? 'error')
      continue
    }
    if (ev.source !== 'agent') continue
    const action = ev.action as { kind?: unknown; message?: unknown } | undefined
    if (action?.kind === 'FinishAction' && typeof action.message === 'string' && action.message.trim()) {
      text = action.message
      continue
    }
    const msg = ev.llm_message as { role?: unknown; content?: unknown } | undefined
    if (ev.kind === 'MessageEvent' && msg?.role === 'assistant') {
      const parts = Array.isArray(msg.content) ? (msg.content as Array<{ type?: unknown; text?: unknown }>) : typeof msg.content === 'string' ? [{ type: 'text', text: msg.content }] : []
      const said = parts.filter((p) => p?.type === 'text' && typeof p.text === 'string').map((p) => p.text as string).join('\n').trim()
      if (said) text = said
    }
  }
  return { text: text.trim(), ...(error ? { error } : {}) }
}

const LIVE_TEXT_MAX = 8000

export function createGenericParser(spec: CliAgentSpec, name: string, cb: ParserCallbacks, onLoginWait?: () => void): JsonlParser {
  let out = ''
  let lastActivity = 0
  let stopped: 'auth' | 'quota' | null = null
  // Lo que escribe se enseña según llega, no al terminar. Cada tramo entre dos pasos (herramientas) es una entrada suya.
  let segment = 0
  let segmentStart = 0
  let steps: JsonlParser | null = null
  const showText = (whole = true): void => {
    const full = out.slice(segmentStart).trim()
    // Mientras escribe, de un texto muy largo se enseña el final (lo que va diciendo ahora).
    const text = whole || full.length <= LIVE_TEXT_MAX ? full : `…\n${full.slice(-LIVE_TEXT_MAX)}`
    if (text) cb.onTrace?.({ type: 'text', id: `salida-${segment}`, text })
  }
  const auth = safeRegExp(spec.authPattern)
  const quota = safeRegExp(spec.quotaPattern)
  const notConnected = (all: string): boolean => (auth ? auth.test(all) : AUTH_RE.test(all)) || NOT_CONNECTED_RE.test(all) || NOT_SIGNED_IN_RE.test(all)
  const notConnectedResult = (text: string): RunAgentResult => ({
    ok: false, text, usage: { ...EMPTY_USAGE }, errorKind: 'auth',
    errorMessage: tr('{name} todavía no está conectado a tu cuenta: falta iniciar sesión o poner su clave', { name })
  })
  return {
    // La salida entera, tal cual (con sus saltos de línea y sangrías): es el resultado.
    chunk(text) {
      out += text.replace(ANSI, '')
      // Se queda esperando un inicio de sesión en el navegador, o reintentando sin saldo: se para ya (solo al
      // principio, que es cuando pasa).
      if (!stopped && onLoginWait && out.length < 8000) {
        const flat = out.replace(/\s+/g, ' ')
        stopped = LOGIN_WAIT_RE.test(flat) ? 'auth' : RETRYING_NO_BALANCE_RE.test(flat) ? 'quota' : null
        if (stopped) onLoginWait()
      }
      const now = Date.now()
      if (now - lastActivity > 1500) {
        lastActivity = now
        // Con salida en JSON, las líneas de eventos no se enseñan como actividad.
        const last = out.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !(spec.output && /^(?:[{}[\]"]|--JSON Event--)/.test(l))).pop()
        if (last) cb.onActivity?.(clip(last, 90), 'text')
      }
      if (!spec.output) showText(false)
    },
    line() {},
    step(o) {
      if (out.length > segmentStart) {
        segment++
        segmentStart = out.length
      }
      steps ??= createGeminiParser(cb)
      steps.line(o)
    },
    finish(outcome): RunAgentResult {
      const usage = { ...EMPTY_USAGE }
      if (spec.output === 'openhands' && !outcome.cancelled && !outcome.spawnError && !looksMissing(outcome)) {
        const reply = openHandsReply(out)
        if (reply.text && !reply.error) {
          cb.onTrace?.({ type: 'text', text: reply.text })
          return { ok: true, text: reply.text, usage }
        }
        const why = reply.error ?? ''
        const all = `${why}\n${out}\n${outcome.stderrTail}`
        if (QUOTA_RE.test(why) || NO_BALANCE_RE.test(why)) {
          return { ok: false, text: '', usage, errorKind: 'quota', errorMessage: tr('{name} alcanzó su límite de uso', { name }) }
        }
        // Sin modelo configurado (no se inició sesión o la cuenta no dejó uno) o con la clave rechazada.
        if (/requires existing settings/i.test(all) || (auth ? auth.test(why) : AUTH_RE.test(why))) {
          return { ok: false, text: '', usage, errorKind: 'auth', errorMessage: tr('{name} todavía no está conectado a tu cuenta: falta iniciar sesión o poner su clave', { name }) }
        }
        if (outcome.timedOut) return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: tr('{name} dejó de responder', { name }) }
        const said = why || stderrSummary(outcome.stderrTail)
        return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: clip(`${name}: ${said || 'no devolvió respuesta'}`, 220) }
      }
      const text = out.trim()
      showText()
      if (stopped === 'auth') return notConnectedResult(text)
      if (stopped === 'quota') return { ok: false, text, usage, errorKind: 'quota', errorMessage: tr('{name} alcanzó su límite de uso', { name }) }
      if (outcome.cancelled) return { ok: false, text, usage, errorKind: 'cancelled', errorMessage: 'Cancelada', stderrTail: outcome.stderrTail }
      if (outcome.spawnError || looksMissing(outcome)) {
        return { ok: false, text, usage, errorKind: 'missing', errorMessage: `No se encontró ${name} (comando \`${spec.command}\`)` }
      }
      const all = `${text}\n${outcome.stderrTail}`
      if (outcome.code !== 0 || !text) {
        if (NO_BALANCE_RE.test(all)) {
          return { ok: false, text, usage, errorKind: 'quota', errorMessage: tr('{name} alcanzó su límite de uso', { name }) }
        }
        if (notConnected(all)) return notConnectedResult(text)
        // Solo lo último que dijo y su stderr: en el resto de la salida puede haber leído código que nombra estos errores.
        if (MODEL_GONE_RE.test(`${text.slice(-900)}\n${outcome.stderrTail}`)) return { ...modelGoneResult(name, text), usage }
        if (quota ? quota.test(all) : QUOTA_RE.test(all)) {
          return { ok: false, text, usage, errorKind: 'quota', errorMessage: tr('{name} alcanzó su límite de uso', { name }) }
        }
        if (outcome.timedOut) {
          return { ok: false, text, usage, errorKind: 'failed', errorMessage: tr('{name} dejó de responder', { name }) }
        }
        return {
          ok: false,
          text,
          usage,
          errorKind: 'failed',
          errorMessage: clip(`${name}: ${stderrSummary(outcome.stderrTail) || (text ? 'terminó con error' : 'no devolvió respuesta')}`, 220)
        }
      }
      // Salió con 0, pero lo último que dijo es un error de su modelo (sin sesión, clave rechazada o sin saldo).
      const silent = exitZeroFailure(text)
      if (silent === 'auth') return notConnectedResult(text)
      if (silent === 'quota') return { ok: false, text, usage, errorKind: 'quota', errorMessage: tr('{name} alcanzó su límite de uso', { name }) }
      if (silent === 'model') return { ...modelGoneResult(name, text), usage }
      if (silent === 'big') return { ...tooBigResult(name, text), usage }
      if (silent === 'rejected') return { ok: false, text, usage, errorKind: 'failed', errorMessage: tr('El proveedor del modelo de {name} rechazó la petición', { name }) }
      return { ok: true, text, usage }
    }
  }
}

/** Un arranque más lento que esto se dice en el registro de la tarea (y en «En vivo»). */
const SLOW_START_MS = 10_000

/**
 * Para los que cuentan sus pasos (`spec.live`): los pasos salen en directo y la respuesta final, junto con sus errores,
 * pasa por el analizador de siempre. `outdated()`: esta versión del programa no conoce esas opciones.
 */
export function createLiveParser(spec: CliAgentSpec, name: string, cb: ParserCallbacks, onLoginWait?: () => void): JsonlParser & { outdated(): boolean } {
  const started = Date.now()
  const steps = liveSteps(spec.live!.format, cb)
  // Lo que no son eventos (avisos, «inicia sesión en el navegador»…) lo mira el de siempre, sin enseñarlo como respuesta.
  const loose = createGenericParser({ ...spec, output: undefined }, name, { onActivity: cb.onActivity }, onLoginWait)
  let events = 0
  let looseText = ''
  let startupMs: number | undefined
  let outdated = false
  const raw = (line: string): void => {
    looseText += `${line}\n`
    loose.chunk!(`${line}\n`)
  }
  return {
    raw,
    line(o) {
      if (startupMs === undefined) {
        startupMs = Date.now() - started
        if (startupMs >= SLOW_START_MS) cb.onTrace?.({ type: 'note', text: tr('{name} tardó {s} s en arrancar', { name, s: Math.round(startupMs / 1000) }) })
      }
      if (steps.event(o)) events++
      else raw(JSON.stringify(o))
    },
    outdated: () => outdated,
    ended: () => steps.ended?.() ?? false,
    finish(outcome) {
      const timing = { warm: false, startupMs, totalMs: Date.now() - started }
      const reply = steps.reply()
      if (!events || (!reply.text && !reply.error)) {
        outdated = !events && !outcome.cancelled && outcome.code !== 0 && UNKNOWN_OPTION_RE.test(`${looseText}\n${outcome.stderrTail}`)
        return { ...loose.finish(outcome), timing }
      }
      const final = createGenericParser({ ...spec, output: undefined }, name, {})
      if (reply.text) final.chunk!(reply.text)
      // Un error a mitad del que se recuperó no cuenta: manda cómo terminó el programa.
      const failed = !!reply.error && (outcome.code !== 0 || !reply.text || spec.live!.format !== 'opencode')
      return { ...final.finish(failed ? { ...outcome, code: outcome.code || 1, stderrTail: `${outcome.stderrTail}\n${reply.error}` } : outcome), timing, ...(reply.usage ? { usage: reply.usage } : {}), ...(reply.sessionId ? { sessionId: reply.sessionId } : {}) }
    }
  }
}

/** kywai cloud: con qué se enciende el programa de un agente de catálogo que puede quedarse encendido, o null. */
export function cliWarmLaunch(agent: Pick<AgentConfig, 'id' | 'cli'>): CliWarmLaunch | null {
  const spec = agent.cli
  if (!spec?.warm) return null
  const key = spec.apiKey ? keyOf(agent.id) : undefined
  // Con clave obligatoria y sin ella guardada, no puede entrar: no se enciende.
  if (spec.apiKey && !key && !process.env[spec.apiKey.env]) return null
  return { command: spec.command, env: { ...kywaiFreeEnv(), ...(spec.env ?? {}), ...(key ? { [spec.apiKey!.env]: key } : {}) }, warm: spec.warm }
}

const UNSUPPORTED_EFFORT_RE = /(?:unsupported|invalid|not supported|unknown|not allowed)[^\n]{0,80}(?:reasoning|effort|thinking|variant)|(?:reasoning|effort|thinking|variant)[^\n]{0,80}(?:unsupported|not supported|invalid|not allowed)/i

/** ¿El fallo dice que el modelo no admite el nivel de razonamiento pedido? */
export function unsupportedEffort(message: string | undefined): boolean {
  return UNSUPPORTED_EFFORT_RE.test(message ?? '')
}

export async function runGeneric(opts: RunAgentOptions): Promise<RunAgentResult> {
  const spec = opts.agent.cli
  if (!spec) {
    return { ok: false, text: '', usage: { ...EMPTY_USAGE }, errorKind: 'missing', errorMessage: tr('{name} no tiene configurado cómo lanzarlo', { name: opts.agent.name }) }
  }
  const name = opts.agent.name
  let promptFile = ''
  let quitarEncargo: (() => void) | null = null
  let promptDir = ''
  let quitarIgnorados: (() => void) | null = null
  let extraArgs: string[] = []
  // Las herramientas de kywai, por donde las lea este programa (cliMcp.ts), mientras dura la tarea.
  const mcpSpec = opts.fileMcp && Object.keys(opts.fileMcp).length ? cliMcpSpec(opts.agent) : null
  const mcpRun = mcpSpec && opts.fileMcp ? prepareCliMcp(mcpSpec, opts.cwd, opts.fileMcp) : null
  let attach: Awaited<ReturnType<typeof serveAttachFor>> = null
  try {
    if (spec.promptVia !== 'stdin') {
      // El archivo va dentro de la carpeta de trabajo (donde el agente tiene permiso para leer).
      promptDir = join(opts.cwd, '.ai-cowork', 'encargos')
      mkdirSync(promptDir, { recursive: true })
      promptFile = join(promptDir, `${randomUUID()}.md`)
      // Aider abre solo cada archivo que nombra el encargo: los que no le caben se le apartan (aiderArchivos.ts).
      const big = spec.command === 'aider' ? await archivosQueNoCaben(opts.cwd, opts.prompt) : null
      quitarEncargo = ponerPropio(promptFile, big ? `${opts.prompt}\n\n${big.aviso}` : opts.prompt)
      if (big) {
        const ignore = promptFile.replace(/\.md$/, '.ignore')
        quitarIgnorados = ponerPropio(ignore, big.ignorados)
        extraArgs = ['--aiderignore', ignore.replace(/\\/g, '/')]
        opts.onTrace?.({ type: 'note', text: tr('{n} archivos muy grandes se quedan fuera de lo que abre {name}, para que el encargo quepa en su modelo', { n: big.cuantos, name }) })
      }
    }
    const file = promptFile.replace(/\\/g, '/')
    const instruction = `Read the file ${file} and carry out exactly the instructions in it. It is your complete task. Reply with the final result.`
    opts.onActivity?.(opts.mode === 'plan' ? tr('Planificando el trabajo') : tr('Trabajando'), 'tool')
    const key = spec.apiKey ? currentSecretEnv()[spec.apiKey.env] || keyOf(opts.agent.id) : undefined
    // Si se queda esperando un inicio de sesión en el navegador, se para sin esperar al tope de la consulta.
    const loginWait = new AbortController()
    const model = spec.modelEnv ? safeModel(opts.model) : null
    const agentEnv: Record<string, string> = { ...(mcpRun?.env ?? {}), ...(spec.env ?? {}), ...(spec.modelEnv && model ? { [spec.modelEnv]: model } : {}), ...(spec.apiKey && key ? { [spec.apiKey.env]: key } : {}) }
    // kywai cloud: por su programa siempre encendido (cliWarm.ts), si lo tiene. Sin secretos del proyecto: esos van
    // en el entorno de cada encargo y el encendido es uno para todo.
    if (process.env.KYWAI_CLOUD === '1' && spec.warm && !Object.keys(currentSecretEnv()).length) {
      const warmLaunch: CliWarmLaunch = { command: spec.command, env: { ...kywaiFreeEnv(), ...agentEnv }, warm: spec.warm }
      if (spec.warm.kind === 'acp') {
        const res = await tryAcpWarmRun(opts.agent.id, warmLaunch, {
          prompt: opts.prompt,
          cwd: opts.cwd,
          mode: opts.mode,
          access: opts.access ?? 'project',
          model: opts.model,
          signal: opts.signal,
          ...(opts.fileMcp && mcpRun ? { mcpServers: acpServers(opts.fileMcp) } : {}),
          parser: createGenericParser(spec, name, opts)
        })
        if (res) return res
      } else attach = await serveAttachFor(opts.agent.id, warmLaunch, opts.cwd)
    }
    const launch = async (effort: Effort | undefined, live = !!spec.live): Promise<RunAgentResult> => {
      const parser: JsonlParser & { outdated?(): boolean } = live ? createLiveParser(spec, name, opts, () => loginWait.abort()) : createGenericParser(spec, name, opts, () => loginWait.abort())
      const res = await runCli({
        command: spec.command,
        args: [...genericArgs(spec, { mode: opts.mode, access: opts.access, model: opts.model, effort }, { prompt: instruction, promptFile: file }), ...extraArgs, ...(live ? spec.live!.args : []), ...(mcpRun?.args ?? []), ...(attach?.args ?? [])],
        cwd: opts.cwd,
        stdin: spec.promptVia === 'stdin' ? opts.prompt : '',
        stdinFile: spec.promptVia === 'stdin',
        signal: AbortSignal.any([opts.signal, loginWait.signal]),
        parser,
        onStall: (text) => opts.onActivity?.(text, 'tool'),
        activityPaths: cliActivityPaths(spec.command),
        // La clave de API del agente (si la tiene guardada) va solo al entorno de su programa.
        env: { ...agentEnv, ...(attach?.env ?? {}) }
      })
      // Una versión antigua que no conoce estas opciones: se lanza como antes (sin pasos y con su razonamiento de siempre).
      if (parser.outdated?.() && !opts.signal.aborted) {
        opts.onTrace?.({ type: 'note', text: tr('Esta versión de {name} no cuenta sus pasos: actualízalo para verlo trabajar en vivo', { name }) })
        return launch(undefined, false)
      }
      return res
    }
    let result = await launch(opts.effort)
    // Si el modelo elegido no admite ese nivel de razonamiento, se repite una vez con el nivel por defecto del agente.
    if (!result.ok && result.errorKind === 'failed' && opts.effort && spec.effortArgs?.length && !opts.signal.aborted && unsupportedEffort(result.errorMessage)) {
      result = await launch(undefined)
    }
    // Sin su clave, OpenCode no carga el proveedor y solo dice «UnknownError» (por dentro, «Model not found»):
    // se explica que falta la clave en vez de enseñar ese error.
    if (!result.ok && result.errorKind === 'failed' && spec.apiKey && !key && NO_PROVIDER_RE.test(result.errorMessage ?? '')) {
      return { ...result, errorKind: 'auth', errorMessage: tr('A {name} le falta su clave ({label}): ponla al conectarlo', { name, label: spec.apiKey.label }) }
    }
    // Aider pone su cabecera delante: sin quitarla no se veía que devolvía la tarea («BLOQUEADA: …»).
    const back = spec.command === 'aider' && result.ok ? result.text.search(/^BLOQUEADA\s*:/m) : -1
    if (back > 0) result = { ...result, text: result.text.slice(back) }
    return result
  } finally {
    attach?.release()
    quitarEncargo?.()
    quitarIgnorados?.()
    mcpRun?.undo()
  }
}
