import { StuckWatch, type StuckVerdict } from './stuckWatch'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { request } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { LocalModel, TokenUsage } from '@shared/types'
import { ThinkSplitter } from './ollama'
import { clip, num, obj, str } from './spawn'
import type { AgentErrorKind, RunAgentOptions, RunAgentResult } from './types'
import { extraToolDefinitions, runTool, toolDefinitions, type ToolContext, type ToolImage } from './localTools'
import { tr } from '@shared/i18n'
import { runLocalAlterZero, usesLocalAlterZero, withBridgeRelay, type BridgeFetch } from './localAlterZero'
import { pickDraftModel } from '@shared/speculative'

// KYWAI_LMSTUDIO_URL solo lo usan las pruebas: en un equipo con LM Studio abierto, el puerto 1234 ya está ocupado.
export const LMSTUDIO_URL = process.env.KYWAI_LMSTUDIO_URL || 'http://127.0.0.1:1234'
export const LMSTUDIO_OFFLINE = 'Servidor de LM Studio apagado: pulsa «Encender LM Studio» o enciéndelo en LM Studio (Developer → Start server)'

/** Ruta del CLI `lms` (lo instala LM Studio en ~/.lmstudio/bin). */
export function lmsPath(): string | null {
  const exe = process.platform === 'win32' ? 'lms.exe' : 'lms'
  const p = join(homedir(), '.lmstudio', 'bin', exe)
  return existsSync(p) ? p : null
}

function lms(args: string[], timeoutMs = 20_000): Promise<string> {
  const bin = lmsPath()
  if (!bin) return Promise.reject(new Error(tr('LM Studio no está instalado')))
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(clip(stderr || err.message, 300)))
      else resolve(stdout)
    })
  })
}

/** Modelos de lenguaje descargados en LM Studio (no necesita el servidor encendido). */
export async function lmsListModels(): Promise<LocalModel[]> {
  const out = await lms(['ls', '--json'])
  const arr = JSON.parse(out) as unknown[]
  return arr
    .map((m) => obj(m))
    .filter((m): m is Record<string, unknown> => !!m && m.type !== 'embedding')
    .map((m) => ({
      id: str(m.modelKey) || str(m.path),
      label: str(m.displayName) || str(m.modelKey),
      sizeBytes: num(m.sizeBytes) || undefined,
      params: str(m.paramsString) || undefined,
      quantization: str(obj(m.quantization)?.name) || undefined
    }))
    .filter((m) => !!m.id)
}

export async function lmsServerRunning(): Promise<boolean> {
  try {
    const res = await fetch(`${LMSTUDIO_URL}/v1/models`, { signal: AbortSignal.timeout(2000) })
    return res.ok
  } catch {
    return false
  }
}

export async function lmsStartServer(): Promise<void> {
  await lms(['server', 'start'], 60_000)
}

let starting: Promise<boolean> | null = null

/**
 * Enciende el servidor de LM Studio si está apagado (con su CLI `lms`). Devuelve si queda encendido. Si se piden
 * varias a la vez (varios agentes, comprobación y tarea), se hace una sola.
 */
export function ensureLmsServer(): Promise<boolean> {
  if (!starting) {
    starting = (async () => {
      if (await lmsServerRunning()) return true
      if (!lmsPath()) return false
      try {
        await lmsStartServer()
      } catch (e) {
        console.warn('[cowork] no se pudo encender el servidor de LM Studio', e)
      }
      return lmsServerRunning()
    })().finally(() => {
      starting = null
    })
  }
  return starting
}

/**
 * ¿Servidor activo y modelo descargado? (sin generar nada). Con `autoStart`, si el servidor está apagado lo
 * enciende y deja cargando el modelo en segundo plano, para que la primera tarea no espere.
 */
export async function checkLmStudio(model: string, autoStart = false): Promise<{ ok: boolean; reason?: string }> {
  if (!lmsPath()) return { ok: false, reason: tr('LM Studio no está instalado') }
  if (!model) return { ok: false, reason: tr('No hay un modelo local configurado') }
  if (autoStart && !(await lmsServerRunning()) && (await ensureLmsServer())) void ensureContext(model)
  let ids: string[] = []
  try {
    const res = await fetch(`${LMSTUDIO_URL}/v1/models`, { signal: AbortSignal.timeout(2500) })
    if (!res.ok) return { ok: false, reason: tr(LMSTUDIO_OFFLINE) }
    const j = (await res.json()) as { data?: { id?: string }[] }
    ids = (j.data ?? []).map((d) => d.id).filter((x): x is string => typeof x === 'string')
  } catch {
    return { ok: false, reason: tr(LMSTUDIO_OFFLINE) }
  }
  const base = model.split('@')[0]
  if (!ids.some((id) => id === model || id === base || id.split('@')[0] === base)) {
    return { ok: false, reason: tr('Modelo no descargado en LM Studio: {model}', { model }) }
  }
  return { ok: true }
}

/** Contexto mínimo para trabajar con herramientas (instrucciones + archivos leídos). */
const MIN_CONTEXT = 16_384
const TARGET_CONTEXT = 32_768
const MAX_STEPS = 24
/** ~4 caracteres por token: por encima de esto se resumen los resultados antiguos. */
const MAX_HISTORY_CHARS = 80_000
const contextReady = new Set<string>()

const contextLoading = new Map<string, Promise<void>>()

/** Una sola carga por modelo a la vez (la de «Encender LM Studio» y la de una tarea que llega mientras). */
function ensureContext(model: string, onActivity?: (t: string) => void): Promise<void> {
  if (contextReady.has(model)) return Promise.resolve()
  let p = contextLoading.get(model)
  if (!p) {
    p = loadWithContext(model, onActivity).finally(() => contextLoading.delete(model))
    contextLoading.set(model, p)
  } else onActivity?.(tr('Preparando el modelo local'))
  return p
}

/**
 * LM Studio carga los modelos con poco contexto por defecto (4–8 k tokens), insuficiente para
 * trabajar con archivos. Si hace falta, se recarga el modelo con 32 k.
 */
async function loadWithContext(model: string, onActivity?: (t: string) => void): Promise<void> {
  try {
    const loaded = JSON.parse(await lms(['ps', '--json'])) as Record<string, unknown>[]
    const base = model.split('@')[0]
    const inst = loaded.find((m) => str(m.identifier) === model || str(m.modelKey) === base)
    if (inst && num(inst.contextLength) >= MIN_CONTEXT) {
      contextReady.add(model)
      return
    }
    onActivity?.(tr('Preparando el modelo local'))
    if (inst) await lms(['unload', str(inst.identifier) || base], 60_000).catch(() => '')
    await lms(['load', base, '-c', String(TARGET_CONTEXT), '-y'], 240_000)
    contextReady.add(model)
  } catch (e) {
    console.warn('[cowork] no se pudo ajustar el contexto de LM Studio', e)
  }
}

const SYSTEM_PROMPT = [
  'Eres un agente de IA que trabaja dentro de la carpeta de un proyecto, en un equipo de agentes.',
  'Tienes herramientas para explorar, buscar, leer, crear y editar archivos del proyecto, y para buscar en internet y leer páginas web.',
  'Úsalas siempre que la tarea lo necesite: no inventes el contenido de archivos ni datos que puedes consultar.',
  'Las rutas son relativas a la carpeta del proyecto. Cuando termines, responde con un resumen breve de lo que hiciste.'
].join(' ')

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
  tool_call_id?: string
  /** Imágenes que acompañan al texto (la captura de la pantalla del Agente kywai con visión). */
  images?: ToolImage[]
}

/** Lo que «cuesta» una imagen en caracteres, para el cálculo de lo que cabe (~1 500 tokens a 3 caracteres por token). */
const IMAGE_CHARS = 4500
const OLD_IMAGE = '[captura anterior quitada para ahorrar memoria: la última es la que vale]'

/** Los mensajes como los quiere el servidor: los que llevan imagen, con el contenido en partes (texto + image_url). */
export function wireMessages(messages: ChatMsg[]): Record<string, unknown>[] {
  return messages.map(({ images, ...m }) =>
    images?.length
      ? { ...m, content: [{ type: 'text', text: m.content ?? '' }, ...images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mimeType};base64,${i.data}` } }))] }
      : m
  )
}

/** Añade la captura nueva y quita las anteriores: solo la última pantalla sirve, y cada imagen gasta mucho contexto. */
export function pushScreenshot(messages: ChatMsg[], image: ToolImage, text: string): void {
  for (const m of messages) {
    if (m.images?.length) {
      delete m.images
      m.content = OLD_IMAGE
    }
  }
  messages.push({ role: 'user', content: text, images: [image] })
}

/** Resume los resultados de herramientas más antiguos si la conversación crece demasiado. */
function prune(messages: ChatMsg[], max = MAX_HISTORY_CHARS): void {
  let total = messages.reduce((n, m) => n + (m.content?.length ?? 0), 0)
  for (let i = 2; i < messages.length - 4 && total > max; i++) {
    const m = messages[i]
    if (m.role === 'tool' && m.content && m.content.length > 300) {
      total -= m.content.length - 120
      m.content = `${m.content.slice(0, 100)}… [resultado anterior recortado para ahorrar memoria]`
    }
  }
}

/** Unos 3 caracteres por token: el código y el JSON gastan más tokens que la prosa. */
const CHARS_PER_TOKEN = 3
const CUT_NOTE = '… [recortado para que quepa en la memoria del modelo] …'
const OLD_ARGS = JSON.stringify({ nota: 'argumentos antiguos quitados para ahorrar memoria' })
const sizeOf = (m: ChatMsg): number => (m.content?.length ?? 0) + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0) + (m.images?.length ?? 0) * IMAGE_CHARS + 16

/** El principio y el final de un texto largo, con una marca en medio. */
function middleOut(text: string, keep: number): string {
  if (text.length <= keep) return text
  const room = Math.max(200, keep - CUT_NOTE.length)
  const head = Math.round(room * 0.6)
  return `${text.slice(0, head)}${CUT_NOTE}${text.slice(text.length - (room - head))}`
}

/** El servidor dice que la petición no cabe: «request (16664 tokens) exceeds the available context size (16384 tokens)». */
export function contextOverflow(message: string): { sent: number; fits: number } | null {
  const m = /request \((\d+) tokens\) exceeds the available context size \((\d+) tokens\)/i.exec(message)
  return m ? { sent: Number(m[1]), fits: Number(m[2]) } : null
}

/**
 * Hace que la petición quepa en el contexto del modelo (los modelos con poco contexto: el Agente kywai da 16 k por
 * conversación). Deja sitio para la respuesta y para las herramientas, y recorta por orden: primero los resultados y
 * los argumentos de herramientas antiguos; si no basta, lo más largo que quede (la tarea o el último archivo leído)
 * por el medio, conservando el principio y el final. El mensaje de sistema no se toca. Devuelve si recortó algo.
 */
export function fitToContext(messages: ChatMsg[], toolsChars: number, capacity: number, charsPerToken = CHARS_PER_TOKEN): boolean {
  const reply = Math.max(1024, Math.round(capacity / 8))
  const budget = Math.floor((capacity - reply) * charsPerToken) - toolsChars
  let total = messages.reduce((n, m) => n + sizeOf(m), 0)
  if (total <= budget) return false
  let changed = false
  const last = messages.length - 1
  for (let i = 1; i < last && total > budget; i++) {
    const m = messages[i]
    if (m.role === 'tool' && m.content && m.content.length > 300) {
      const short = `${m.content.slice(0, 100)}… [resultado anterior recortado para ahorrar memoria]`
      total -= m.content.length - short.length
      m.content = short
      changed = true
    } else if (m.role === 'assistant' && m.tool_calls) {
      for (const call of m.tool_calls) {
        if (call.function.arguments.length <= 600) continue
        total -= call.function.arguments.length - OLD_ARGS.length
        call.function.arguments = OLD_ARGS
        changed = true
      }
    }
  }
  while (total > budget) {
    const big = messages.filter((m) => m.role !== 'system' && (m.content?.length ?? 0) > 1500).sort((a, b) => b.content!.length - a.content!.length)[0]
    if (!big?.content) break
    const before = big.content.length
    big.content = middleOut(big.content, Math.max(1500, before - (total - budget)))
    if (big.content.length >= before) break
    total -= before - big.content.length
    changed = true
  }
  return changed
}

export interface PostResult {
  ok: boolean
  status: number
  statusText: string
  text: string
}

/**
 * POST sin límite de tiempo. `fetch` (undici) corta a los 5 minutos si no llegan las cabeceras, y un modelo local que
 * razona mucho tarda más en contestar sin streaming: eso se tomaba por «servidor apagado». Se para con `signal`.
 */
export function postJson(url: string, body: string, signal: AbortSignal): Promise<PostResult> {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }, signal }, (res) => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (c: string) => (text += c))
      res.on('end', () => {
        const status = res.statusCode ?? 0
        resolve({ ok: status >= 200 && status < 300, status, statusText: res.statusMessage ?? '', text })
      })
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(body)
  })
}

/**
 * Temperatura: usando el ordenador (herramientas con capturas), baja, para que haga lo pedido y no se invente pasos
 * (17 dic 2026: en «Manos libres» pidió una pestaña nueva y se fue a los ajustes). Charlando, más suelta.
 */
export function computerTemperature(opts: { direct?: boolean; localTools?: { vision?: boolean } }): number {
  if (opts.localTools?.vision) return 0.2
  return opts.direct ? 0.7 : 0.3
}

/**
 * Razonamiento («think») apagado salvo que se encienda en la tarjeta del agente: se pide a la plantilla del modelo
 * (Qwen y similares) con enable_thinking. Si el LM Studio instalado no lo aplica, el modelo razona igual y la
 * respuesta sigue saliendo (el razonamiento va aparte).
 */
export function thinkingFields(agent: { thinking?: boolean }): Record<string, unknown> {
  const on = agent.thinking === true
  return { chat_template_kwargs: { enable_thinking: on }, enable_thinking: on }
}

/**
 * Un servidor local con la API de OpenAI y herramientas (LM Studio, Colibri…): lo que cambia entre ellos. El bucle de
 * trabajo (herramientas, razonamiento, recortes) es el mismo para todos.
 */
export interface OpenAiLocalBackend {
  /** Nombre visible en los errores («LM Studio», «Colibri»). */
  name: string
  /** Dirección base, sin «/v1». */
  url: () => string
  /** Enciende el servidor si hace falta; devuelve si queda encendido. */
  ensureServer: () => Promise<boolean>
  /** Mensaje (ya traducido) de servidor apagado. */
  offline: () => string
  /** Prepara el modelo antes de la primera llamada (p. ej. cargarlo con más contexto). */
  prepare?: (model: string, onActivity: (t: string) => void) => Promise<void>
  /** Identificador que hay que mandar como «model» (Colibri sirve uno solo, con su propio nombre). */
  resolveModel?: (model: string) => Promise<string>
  /** Contexto del modelo, para la barra de uso. */
  contextCapacity: () => number
  /** El servidor se quejó del contexto: volver a prepararlo la próxima vez. */
  onContextError?: (model: string) => void
  /** Otra forma de hacer el POST (el puente con el equipo que presta sus modelos); sin ella, postJson a url(). */
  post?: (path: string, body: string, signal: AbortSignal) => Promise<PostResult>
  /** «Turbo local»: el modelo borrador para la decodificación especulativa (null: sin turbo). */
  draft?: (model: string) => Promise<string | null>
  /** El servidor no aceptó el borrador: no volver a mandarlo con ese modelo. */
  onDraftError?: (model: string) => void
  /** Una instrucción que va siempre, también en un mensaje directo (p. ej. en qué idioma contestar). */
  alwaysSystem?: string
  /** Las respuestas rápidas (`quick`) van sin herramientas: una sola respuesta. */
  quickWithoutTools?: boolean
  /** Tope de caracteres de la conversación antes de recortar resultados antiguos (contextos pequeños). */
  historyChars?: () => number
  /** El contexto es pequeño y exacto (contextCapacity): cada petición se recorta para que quepa, y si aun así el servidor dice que no cabe, se recorta más y se repite. */
  fitContext?: boolean
  /** Un error del servidor con significado propio (sin créditos, tope por minuto…); null: el trato de siempre. */
  explain?: (status: number, message: string) => { errorKind: AgentErrorKind; errorMessage: string } | null
}

// ---------- «Turbo local» (decodificación especulativa, src/shared/speculative.ts) ----------
let turboOn: () => boolean = () => true
/** Lo enciende o apaga Ajustes (config.localTurbo); encendido de serie. */
export function setLocalTurboSource(fn: () => boolean): void {
  turboOn = fn
}
/** Modelos con los que LM Studio rechazó el borrador (no se insiste hasta reiniciar). */
const draftRefused = new Set<string>()
let draftCache: { at: number; ids: string[] } | null = null

async function lmsDraftFor(model: string): Promise<string | null> {
  if (!turboOn() || draftRefused.has(model) || !lmsPath()) return null
  try {
    if (!draftCache || Date.now() - draftCache.at > 5 * 60_000) draftCache = { at: Date.now(), ids: (await lmsListModels()).map((m) => m.id) }
  } catch {
    return null
  }
  return pickDraftModel(model, draftCache.ids)
}

/** ¿Ese error del servidor es por el borrador? (modelo que no existe, vocabulario distinto…). */
export function isDraftError(msg: string): boolean {
  return /draft/i.test(msg)
}

const LMSTUDIO_BACKEND: OpenAiLocalBackend = {
  name: 'LM Studio',
  url: () => LMSTUDIO_URL,
  ensureServer: ensureLmsServer,
  offline: () => tr(LMSTUDIO_OFFLINE),
  prepare: (model, onActivity) => ensureContext(model, onActivity),
  contextCapacity: () => TARGET_CONTEXT,
  onContextError: (model) => contextReady.delete(model),
  draft: lmsDraftFor,
  onDraftError: (model) => draftRefused.add(model)
}

export function runLmStudio(opts: RunAgentOptions): Promise<RunAgentResult> {
  return runLocalEngine('lmstudio', opts, LMSTUDIO_BACKEND)
}

/** LM Studio o Colibri: con terminal (Alter Zero) si está y hay acceso completo; si no, con las herramientas de kywai. */
export async function runLocalEngine(engine: 'lmstudio' | 'colibri', opts: RunAgentOptions, backend: OpenAiLocalBackend, relay?: BridgeFetch): Promise<RunAgentResult> {
  if (opts.model && usesLocalAlterZero(engine, opts) && (await backend.ensureServer())) {
    await backend.prepare?.(opts.model, (t) => opts.onActivity?.(t, 'text'))
    const model = backend.resolveModel ? await backend.resolveModel(opts.model) : opts.model
    const run = (base: string): Promise<RunAgentResult | null> => runLocalAlterZero(opts, { engine, model, context: backend.contextCapacity(), base })
    const res = opts.signal.aborted ? null : relay ? await withBridgeRelay(relay, run) : await run(backend.url())
    if (res) return res
  }
  return runOpenAiLocal(opts, backend)
}

/** Agente local con herramientas a través de la API compatible con OpenAI de un servidor de este equipo. */
export async function runOpenAiLocal(opts: RunAgentOptions, backend: OpenAiLocalBackend): Promise<RunAgentResult> {
  const usage: TokenUsage = { input: 0, output: 0 }
  if (!opts.model) return { ok: false, text: '', usage, errorKind: 'offline', errorMessage: tr('No hay un modelo local configurado') }
  // Si alguien apagó el servidor desde la última comprobación, se enciende antes de empezar.
  if (!(await backend.ensureServer())) return { ok: false, text: '', usage, errorKind: 'offline', errorMessage: backend.offline() }
  // Avisos de la app, no herramientas del modelo (si no, la tarea diría «Usó una herramienta»).
  await backend.prepare?.(opts.model, (t) => opts.onActivity?.(t, 'text'))
  if (opts.signal.aborted) return { ok: false, text: '', usage, errorKind: 'cancelled', errorMessage: 'Cancelada' }
  const model = backend.resolveModel ? await backend.resolveModel(opts.model) : opts.model
  const engine = backend.name
  // Turbo local: un modelo pequeño de la misma familia adivina y el grande confirma (misma respuesta, más rápida).
  let draft = opts.direct ? null : ((await backend.draft?.(model)) ?? null)
  if (draft) opts.onActivity?.(tr('Turbo local con {draft}', { draft }), 'text')

  /** La última captura que devolvió una herramienta en este paso (se le enseña al modelo después de los resultados). */
  const seen: { shot: ToolImage | null } = { shot: null }
  const ctx: ToolContext = {
    cwd: opts.cwd,
    canWrite: opts.mode !== 'plan',
    signal: opts.signal,
    onActivity: (t) => opts.onActivity?.(t, 'tool'),
    onProgress: (p) => opts.onProgress?.(p),
    onFile: (p) => opts.onFile?.(p),
    onTrace: opts.onTrace,
    extra: opts.localTools,
    onImage: (img) => {
      seen.shot = img
    }
  }
  // Un mensaje directo es una charla, como en el chat de LM Studio: sin herramientas (con ellas, algunos modelos
  // se ponen a buscar y acaban sin escribir nada).
  // Una respuesta rápida del Agente kywai (el triaje ⚡) tampoco las lleva: es una sola respuesta, y un solo cobro.
  // Las de más (las colab_* de la pizarra) van también en un mensaje directo: se las da kywai solo cuando hablan de la pizarra.
  const noTools = opts.quick && backend.quickWithoutTools
  let tools = noTools ? [] : [...(opts.direct ? [] : toolDefinitions(ctx.canWrite)), ...extraToolDefinitions(opts.localTools)]
  // Aviso de atasco: la misma llamada o el mismo error una y otra vez (stuckWatch.ts).
  const stuck = new StuckWatch()
  /** Lo último que razonó (por si no escribe nada más). */
  let lastReasoning = ''
  let nudged = false
  // Un mensaje directo («@Agente …») va solo, como en el chat de LM Studio: sin el mensaje de sistema del equipo.
  // Sin herramientas (la respuesta rápida del Agente kywai) tampoco: ese mensaje le dice que las tiene y que resuma lo hecho.
  const system = [opts.direct || !tools.length ? '' : SYSTEM_PROMPT, backend.alwaysSystem ?? '', tools.length ? (opts.localTools?.note ?? '') : ''].filter(Boolean).join(' ')
  const messages: ChatMsg[] = [...(system ? [{ role: 'system' as const, content: system }] : []), { role: 'user', content: opts.prompt }]
  // La pantalla ya va con el encargo («Manos libres»): una vuelta menos al modelo.
  if (tools.length && opts.localTools?.initialImage) {
    const first = await opts.localTools.initialImage().catch(() => null)
    if (first) pushScreenshot(messages, first, tr('Así está la pantalla ahora mismo.'))
  }
  opts.onActivity?.(tr('Leyendo la tarea'), 'text')

  // Contextos pequeños (fitContext): lo que cabe se calcula con ~3 caracteres por token y se afina si el servidor corrige.
  const toolsChars = tools.length ? JSON.stringify(tools).length : 0
  let charsPerToken = CHARS_PER_TOKEN
  let fits = backend.contextCapacity()
  let refits = 0
  for (let step = 0; step < MAX_STEPS; step++) {
    prune(messages, backend.historyChars?.())
    if (backend.fitContext) fitToContext(messages, toolsChars, fits, charsPerToken)
    let res: PostResult
    try {
      const payload = JSON.stringify({ model, ...(draft ? { draft_model: draft } : {}), messages: wireMessages(messages), ...(tools.length ? { tools, tool_choice: 'auto' } : {}), ...thinkingFields(opts.agent), temperature: computerTemperature(opts), stream: false })
      res = backend.post ? await backend.post('/v1/chat/completions', payload, opts.signal) : await postJson(`${backend.url()}/v1/chat/completions`, payload, opts.signal)
    } catch (e) {
      if (opts.signal.aborted) return { ok: false, text: '', usage, errorKind: 'cancelled', errorMessage: 'Cancelada' }
      // Solo «conexión rechazada» es que el servidor está apagado; lo demás es que se cortó a mitad.
      if ((e as NodeJS.ErrnoException).code === 'ECONNREFUSED') return { ok: false, text: '', usage, errorKind: 'offline', errorMessage: backend.offline() }
      return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: clip(tr('{engine} cortó la respuesta: {message}', { engine, message: (e as Error).message }), 200) }
    }
    const body = res.text
    if (!res.ok) {
      let msg = body
      try {
        msg = str(obj(obj(JSON.parse(body))?.error)?.message) || body
      } catch {
        /* texto plano */
      }
      // No cabía (el cálculo de tokens es aproximado): se afina con lo que dice el servidor, se recorta más y se repite.
      const over = backend.fitContext ? contextOverflow(msg) : null
      if (over && over.sent > 0 && refits < 3) {
        refits++
        const chars = messages.reduce((n, m) => n + sizeOf(m), 0) + toolsChars
        charsPerToken = Math.min(charsPerToken, chars / over.sent) * 0.92
        fits = Math.min(fits, over.fits)
        opts.onActivity?.(tr('Recortando la conversación para que quepa en la memoria del modelo'), 'text')
        step--
        continue
      }
      const own = backend.explain?.(res.status, msg)
      if (own) return { ok: false, text: '', usage, ...own }
      // El borrador no vale (otro vocabulario, no está…): se sigue sin turbo, en esta misma petición.
      if (draft && isDraftError(msg)) {
        backend.onDraftError?.(model)
        draft = null
        step--
        continue
      }
      if (/not found|no models? loaded|does not exist/i.test(msg)) {
        return { ok: false, text: '', usage, errorKind: 'offline', errorMessage: tr('Modelo no disponible en {engine}: {model}', { engine, model }) }
      }
      if (/context/i.test(msg)) backend.onContextError?.(model)
      return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: clip(`${engine}: ${msg || res.statusText}`, 200) }
    }
    let data: Record<string, unknown>
    try {
      data = JSON.parse(body) as Record<string, unknown>
    } catch {
      return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: tr('{engine} devolvió una respuesta no válida', { engine }) }
    }
    const u = obj(data.usage)
    if (u) {
      usage.input += num(u.prompt_tokens)
      usage.output += num(u.completion_tokens)
      opts.onUsage?.({ contextUsed: num(u.prompt_tokens) + num(u.completion_tokens), contextCapacity: backend.contextCapacity() })
    }
    const choice = obj((Array.isArray(data.choices) ? data.choices : [])[0])
    const msg = obj(choice?.message) ?? {}
    const reasoning = str(msg.reasoning_content) || str(msg.reasoning)
    if (reasoning) {
      opts.onTrace?.({ type: 'thinking', text: reasoning })
      opts.onThinking?.(reasoning)
    }
    // Si la plantilla del modelo ya abrió <think>, la respuesta trae solo el cierre: lo de antes es razonamiento.
    const rawContent = str(msg.content)
    const content = rawContent.includes('</think>') && !rawContent.includes('<think>') ? `<think>${rawContent}` : rawContent
    const calls = (Array.isArray(msg.tool_calls) ? msg.tool_calls : [])
      .map((c) => obj(c))
      .filter((c): c is Record<string, unknown> => !!c && !!obj(c.function))

    if (calls.length) {
      const toolCalls = calls.map((c, i) => ({
        id: str(c.id) || `llamada-${step}-${i}`,
        type: 'function' as const,
        function: { name: str(obj(c.function)?.name), arguments: str(obj(c.function)?.arguments) || '{}' }
      }))
      if (content.trim()) opts.onTrace?.({ type: 'text', text: content })
      messages.push({ role: 'assistant', content: content || null, tool_calls: toolCalls })
      let verdict: StuckVerdict = 'ok'
      for (const call of toolCalls) {
        if (opts.signal.aborted) return { ok: false, text: '', usage, errorKind: 'cancelled', errorMessage: 'Cancelada' }
        const result = await runTool(call.function.name, call.function.arguments, ctx, `${step}:${call.id}`)
        messages.push({ role: 'tool', tool_call_id: call.id, content: result })
        const v = stuck.record(call.function.name, call.function.arguments, result)
        if (v !== 'ok') verdict = v
      }
      // La pantalla va después de todos los resultados: un mensaje «tool» no puede llevar imagen en la API de OpenAI.
      if (seen.shot) {
        pushScreenshot(messages, seen.shot, tr('Así está la pantalla ahora (captura de la última herramienta).'))
        seen.shot = null
      }
      if (verdict === 'nudge') {
        opts.onTrace?.({ type: 'text', text: tr('El modelo repite lo mismo sin avanzar: se le pide que cambie de enfoque') })
        opts.onActivity?.(tr('Atascado: probando otro enfoque'), 'text')
        messages.push({ role: 'user', content: tr('Llevas varias veces haciendo lo mismo (o chocando con el mismo error) sin avanzar. Para y cambia de enfoque: prueba otra herramienta, otro archivo u otra forma de hacerlo. No repitas la misma llamada.') })
      } else if (verdict === 'stop') {
        opts.onTrace?.({ type: 'text', text: tr('El modelo sigue atascado: se le pide que pare y cuente lo que tiene') })
        tools = []
        messages.push({ role: 'user', content: tr('Sigues atascado. No uses más herramientas: escribe ya lo que has hecho, lo que falta y en qué te atascaste.') })
      }
      continue
    }

    const splitter = new ThinkSplitter()
    const [visible, think] = splitter.push(content)
    if (think) {
      opts.onTrace?.({ type: 'thinking', text: think })
      opts.onThinking?.(think)
    }
    const text = (visible || splitter.visible).trim()
    if (reasoning || think) lastReasoning = (think || reasoning).trim()
    // Solo razonó (o nada): en un mensaje directo se le pide una vez que escriba la respuesta y, si tampoco,
    // se enseña lo que razonó o se dice claramente que no respondió.
    if (!text && opts.direct) {
      if (!nudged && step < MAX_STEPS - 1) {
        nudged = true
        opts.onTrace?.({ type: 'text', text: tr('El modelo no escribió nada: se le pide la respuesta') })
        messages.push({ role: 'assistant', content: content || '' }, { role: 'user', content: tr('Escribe ahora tu respuesta.') })
        continue
      }
      if (lastReasoning) {
        const fallback = `${tr('El modelo no escribió ninguna respuesta; esto es lo que razonó:')}\n\n${lastReasoning}`
        opts.onText?.(fallback)
        return { ok: true, text: fallback, usage, model }
      }
      return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: tr('El modelo local terminó sin escribir ninguna respuesta (ni texto ni razonamiento).'), model }
    }
    if (text) {
      opts.onTrace?.({ type: 'text', text })
      opts.onActivity?.('Redactando', 'text')
      opts.onText?.(text)
    }
    return { ok: true, text, usage, model }
  }
  return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: tr('El modelo local no terminó tras {MAX_STEPS} pasos', { MAX_STEPS }) }
}
