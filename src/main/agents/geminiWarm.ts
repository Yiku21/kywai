// Gemini siempre encendido en kywai cloud (3 dic 2026): «que se quede encendido desde que el usuario conecta al
// agente y se cierre si lo desconecta». Hasta ahora cada mensaje lanzaba `gemini -p` de cero: Node tiene que cargar
// Gemini CLI entero (un archivo de 20 MB), leer sus ajustes y entrar en Google antes de mandar nada, y eso se repetía
// en cada «hola». Aquí cada Gemini conectado tiene UN programa `gemini --acp` que se queda abierto (el modo para
// editores, Agent Client Protocol: JSON-RPC por stdin/stdout) y cada encargo es una sesión nueva dentro de él.
//
// Medido el 3 dic 2026 con Gemini CLI 0.71.1: ~220 MB de memoria parado (sin el segundo proceso que Gemini abre para
// cambiar su límite de memoria: GEMINI_CLI_NO_RELAUNCH). Si el espacio no tiene memoria libre, no se enciende y el
// encargo va como siempre (`gemini -p`). Cualquier cosa rara (sesión caducada, programa caído, extensiones distintas)
// también vuelve a lo de siempre para ESE encargo, y el programa se vuelve a encender solo para el siguiente.
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import type { AgentAccess, AgentConfig } from '@shared/types'
import { killTree, STALL_NOTICE, STALL_NOTICE_MS } from './spawn'
import { redactSecrets } from './secretScope'
import type { JsonlParser, ProcessOutcome, RunAgentResult } from './types'

/** Lo que hace falta para lanzar (o reconocer) el programa de un Gemini: el mismo entorno que tendría `gemini -p`. */
export interface WarmLaunch {
  command: string
  /** Entorno COMPLETO con el que se lanzaría (process.env + cuenta + secretos, ya sin las variables quitadas). */
  env: Record<string, string | undefined>
  /** Servidores de Extensiones permitidos (los de kywai). Van en la línea de comandos: si cambian, otro programa. */
  mcpNames: string[]
}

export interface WarmRun {
  prompt: string
  cwd: string
  mode: 'plan' | 'work'
  access: AgentAccess
  /** '' = el que elija Gemini CLI. */
  model: string
  signal: AbortSignal
  parser: JsonlParser
  onStall?: (text: string) => void
  /** Plazo para que la sesión atienda `session/cancel` antes de parar el proceso entero (5 s por defecto). */
  cancelTimeoutMs?: number
}

/** Sin salida durante tanto tiempo: se da por colgado (igual que `gemini -p`, ver spawn.ts). */
const IDLE_TIMEOUT_MS = 20 * 60 * 1000
/** Lo que puede tardar en arrancar y contestar a «initialize» en un espacio con 2 CPU y frío. */
const START_TIMEOUT_MS = 60_000
/** Abrir una sesión: lee los ajustes y GEMINI.md de la carpeta y entra en Google. */
const SESSION_TIMEOUT_MS = 60_000
/** Memoria que tiene que quedar libre en el espacio para encender uno (lo que ocupa parado, con margen). */
export const WARM_MIN_FREE_BYTES = 350 * 1024 ** 2
/** Tope de memoria de Node para el programa: sin el relanzamiento de Gemini CLI no lo pone nadie. */
const HEAP_MB = 768
/** Si se cae nada más encender, no se reintenta en cada mensaje: espera esto. */
const RESTART_BACKOFF_MS = 60_000
/** Cada cuánto se mira si hay Gemini nuevos que encender o quitados que apagar. */
export const RECONCILE_MS = 30_000

/** Variables del entorno que deciden con qué cuenta y clave entra Gemini: si cambian, hace falta otro programa. */
const ENV_KEY_RE = /^(GEMINI_|GOOGLE_|CLOUDSDK_|HOME$|XDG_CONFIG_HOME$|HTTPS?_PROXY$|NO_PROXY$)/i

/** Huella del lanzamiento (sin guardar ningún secreto: solo su hash). */
export function warmSignature(l: WarmLaunch): string {
  const env = Object.entries(l.env)
    .filter(([k, v]) => v !== undefined && ENV_KEY_RE.test(k))
    .sort(([a], [b]) => a.localeCompare(b))
  const names = [...new Set(l.mcpNames)].sort()
  return createHash('sha256').update(JSON.stringify({ c: l.command, env, names })).digest('hex').slice(0, 16)
}

/** Argumentos del programa encendido: los mismos que `gemini -p` salvo el encargo, que va por sesión. */
export function warmArgs(mcpNames: string[]): string[] {
  const names = mcpNames.filter((n) => /^[a-z][a-z0-9_-]{0,30}$/.test(n))
  return ['--acp', '--skip-trust', '--approval-mode', 'auto_edit', '--allowed-mcp-server-names', names.length ? names.join(',') : 'none']
}

/** Modo de la sesión en ACP: el mismo permiso que `--approval-mode` de `gemini -p` (ver geminiArgs). */
export function acpMode(mode: 'plan' | 'work', access: AgentAccess): 'plan' | 'autoEdit' | 'yolo' {
  return mode === 'plan' ? 'plan' : access === 'full' ? 'yolo' : 'autoEdit'
}

/**
 * Gemini pide permiso para una herramienta. Igual que `gemini -p`, que no puede preguntar: en «plan» nada; trabajando
 * con permiso total, todo; con la carpeta del proyecto, todo menos ejecutar comandos (lo que `-p` con auto_edit no deja).
 */
export function permissionChoice(
  mode: 'plan' | 'work',
  access: AgentAccess,
  toolKind: string,
  options: Array<{ optionId: string; kind: string }>
): { outcome: 'selected'; optionId: string } | { outcome: 'cancelled' } {
  const allow = mode !== 'plan' && (access === 'full' || toolKind !== 'execute')
  const pick = allow ? options.find((o) => o.kind === 'allow_once') ?? options.find((o) => o.kind.startsWith('allow')) : options.find((o) => o.kind.startsWith('reject'))
  return pick ? { outcome: 'selected', optionId: pick.optionId } : { outcome: 'cancelled' }
}

/** Nombre de herramienta de Gemini CLI para el tipo que da ACP (para las mismas actividades que con `gemini -p`). */
const KIND_TOOL: Record<string, string> = {
  read: 'read_file',
  edit: 'replace',
  delete: 'replace',
  move: 'replace',
  search: 'grep_search',
  execute: 'run_shell_command',
  fetch: 'web_fetch',
  think: 'update_topic'
}

function contentText(content: unknown): string {
  if (!Array.isArray(content)) return ''
  const out: string[] = []
  for (const c of content as Array<Record<string, unknown>>) {
    const inner = c?.content as Record<string, unknown> | undefined
    if (c?.type === 'content' && typeof inner?.text === 'string') out.push(inner.text)
    else if (c?.type === 'diff' && typeof c.path === 'string') out.push(`(${c.path})`)
  }
  return out.join('\n')
}

/**
 * Una actualización de sesión de ACP como la línea de `gemini -p -o stream-json` que diría lo mismo: así el parser de
 * siempre (createGeminiParser) cuenta el texto, las herramientas, los archivos y los fallos igual con los dos.
 */
export function acpUpdateToLine(u: Record<string, unknown>): Record<string, unknown> | null {
  const content = u.content as Record<string, unknown> | undefined
  switch (u.sessionUpdate) {
    case 'agent_message_chunk':
      return typeof content?.text === 'string' ? { type: 'message', role: 'assistant', content: content.text, delta: true } : null
    case 'agent_thought_chunk':
      return typeof content?.text === 'string' ? { type: 'thought', content: content.text, delta: true } : null
    case 'tool_call': {
      const id = typeof u.toolCallId === 'string' ? u.toolCallId : ''
      const kind = typeof u.kind === 'string' ? u.kind : 'other'
      const loc = Array.isArray(u.locations) ? (u.locations[0] as { path?: unknown } | undefined) : undefined
      const path = typeof loc?.path === 'string' ? loc.path : undefined
      const name = KIND_TOOL[kind] ?? (typeof u.title === 'string' ? u.title : 'tool')
      const params: Record<string, unknown> = { ...(path ? { file_path: path } : {}), ...(kind === 'execute' && typeof u.title === 'string' ? { command: u.title } : {}) }
      // Una herramienta que ya llega terminada (al cargar una sesión antigua) no se cuenta como nueva.
      if (u.status === 'completed' || u.status === 'failed') return null
      return { type: 'tool_use', tool_id: id, tool_name: name, parameters: params }
    }
    case 'tool_call_update': {
      if (u.status !== 'completed' && u.status !== 'failed') return null
      const id = typeof u.toolCallId === 'string' ? u.toolCallId : ''
      const text = contentText(u.content)
      return u.status === 'failed'
        ? { type: 'tool_result', tool_id: id, status: 'error', error: { message: text || 'falló' } }
        : { type: 'tool_result', tool_id: id, status: 'success', output: text }
    }
    default:
      return null
  }
}

/** La respuesta final de «session/prompt» como la línea «result» de stream-json. */
export function acpResultLine(res: Record<string, unknown> | null, error: string | null): Record<string, unknown> {
  if (error) return { type: 'result', status: 'error', error: { message: error } }
  const usage = (res?.usage ?? {}) as Record<string, unknown>
  const stats = {
    input_tokens: typeof usage.inputTokens === 'number' ? usage.inputTokens : 0,
    output_tokens: typeof usage.outputTokens === 'number' ? usage.outputTokens : 0,
    cached: typeof usage.cachedReadTokens === 'number' ? usage.cachedReadTokens : 0
  }
  const reason = res?.stopReason
  if (reason === 'end_turn') return { type: 'result', status: 'success', stats }
  if (reason === 'max_tokens') return { type: 'result', status: 'error', error: { message: 'La conversación no cabe en el contexto del modelo' }, stats }
  if (reason === 'max_turn_requests') return { type: 'result', status: 'error', error: { message: 'Gemini se metió en un bucle y se paró' }, stats }
  return { type: 'result', status: 'error', error: { message: `Gemini paró (${String(reason ?? 'sin motivo')})` }, stats }
}

/** Memoria libre en el contenedor (cgroup v2), o null si no se sabe (fuera de un contenedor con límite). */
export function containerFreeBytes(read: (p: string) => string = (p) => readFileSync(p, 'utf8')): number | null {
  try {
    const max = read('/sys/fs/cgroup/memory.max').trim()
    if (!/^\d+$/.test(max)) return null
    const current = Number(read('/sys/fs/cgroup/memory.current').trim())
    // La caché de archivos se puede liberar: no cuenta como ocupada.
    let reclaimable = 0
    try {
      const m = /^inactive_file (\d+)$/m.exec(read('/sys/fs/cgroup/memory.stat'))
      if (m) reclaimable = Number(m[1])
    } catch {
      /* sin desglose */
    }
    return Number(max) - (current - reclaimable)
  } catch {
    return null
  }
}

interface Pending {
  resolve: (v: Record<string, unknown>) => void
  reject: (e: Error) => void
  timer?: NodeJS.Timeout
}

type Handler = { update: (u: Record<string, unknown>) => void; permission: (p: Record<string, unknown>) => Record<string, unknown> }

/** Un `gemini --acp` encendido. */
export class AcpProcess {
  readonly signature: string
  private child: ChildProcess
  private buf = ''
  private nextId = 1
  private pending = new Map<number, Pending>()
  private sessions = new Map<string, Handler>()
  private stderrTail = ''
  alive = true
  /** Un encargo usándolo ahora (uno a la vez: Gemini CLI comparte estado entre sesiones del mismo programa). */
  busy = false
  readonly ready: Promise<boolean>
  private onExit: Array<() => void> = []

  /** `other`: otro programa con ACP (Copilot, Qwen…, ver cliWarm.ts) con sus argumentos y su huella. */
  constructor(launch: WarmLaunch, spawnFn: typeof spawn = spawn, other?: { args: string[]; signature: string }) {
    this.signature = other?.signature ?? warmSignature(launch)
    const env: NodeJS.ProcessEnv = other ? { ...launch.env, NO_COLOR: '1', FORCE_COLOR: '0' } : { ...launch.env, GEMINI_CLI_NO_RELAUNCH: 'true', NO_COLOR: '1', FORCE_COLOR: '0' }
    if (!other) env.NODE_OPTIONS = [env.NODE_OPTIONS, `--max-old-space-size=${HEAP_MB}`].filter(Boolean).join(' ')
    for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k]
    this.child = spawnFn(launch.command, other?.args ?? warmArgs(launch.mcpNames), {
      cwd: homedir(),
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32'
    })
    this.child.stdout?.setEncoding('utf8')
    this.child.stdout?.on('data', (chunk: string) => this.onData(chunk))
    this.child.stderr?.setEncoding('utf8')
    this.child.stderr?.on('data', (chunk: string) => {
      this.stderrTail = (this.stderrTail + chunk).slice(-4096)
    })
    this.child.stdin?.on('error', () => undefined)
    const died = (): void => {
      if (!this.alive) return
      this.alive = false
      for (const p of this.pending.values()) {
        if (p.timer) clearTimeout(p.timer)
        p.reject(new Error('Gemini se cerró'))
      }
      this.pending.clear()
      for (const fn of this.onExit) fn()
    }
    this.child.on('error', died)
    this.child.on('exit', died)
    this.ready = this.request('initialize', { protocolVersion: 1, clientCapabilities: {} }, START_TIMEOUT_MS)
      .then(() => true)
      .catch(() => {
        this.stop()
        return false
      })
  }

  get stderr(): string {
    return this.stderrTail
  }

  whenExit(fn: () => void): void {
    if (!this.alive) fn()
    else this.onExit.push(fn)
  }

  private send(msg: Record<string, unknown>): void {
    if (!this.alive) return
    try {
      this.child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
    } catch {
      /* se cerró: lo dice «exit» */
    }
  }

  request(method: string, params: Record<string, unknown>, timeoutMs = 0): Promise<Record<string, unknown>> {
    if (!this.alive) return Promise.reject(new Error('Gemini no está encendido'))
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const p: Pending = { resolve, reject }
      if (timeoutMs > 0) {
        p.timer = setTimeout(() => {
          this.pending.delete(id)
          reject(new Error(`Gemini no contestó a ${method}`))
        }, timeoutMs)
      }
      this.pending.set(id, p)
      this.send({ id, method, params })
    })
  }

  notify(method: string, params: Record<string, unknown>): void {
    this.send({ method, params })
  }

  attach(sessionId: string, h: Handler): void {
    this.sessions.set(sessionId, h)
  }

  detach(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  private onData(chunk: string): void {
    this.buf += chunk
    let nl: number
    while ((nl = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, nl).trim()
      this.buf = this.buf.slice(nl + 1)
      if (!line.startsWith('{')) continue
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(line) as Record<string, unknown>
      } catch {
        continue
      }
      this.onMessage(msg)
    }
  }

  private onMessage(msg: Record<string, unknown>): void {
    const params = (msg.params ?? {}) as Record<string, unknown>
    // Respuesta a una petición nuestra.
    if (typeof msg.id === 'number' && !msg.method) {
      const p = this.pending.get(msg.id)
      if (!p) return
      this.pending.delete(msg.id)
      if (p.timer) clearTimeout(p.timer)
      const err = msg.error as { message?: unknown; data?: unknown } | undefined
      if (err) {
        const detail = typeof err.data === 'string' ? err.data : err.data ? JSON.stringify(err.data) : ''
        p.reject(new Error([typeof err.message === 'string' ? err.message : 'Error de Gemini', detail].filter(Boolean).join(': ')))
      } else p.resolve((msg.result ?? {}) as Record<string, unknown>)
      return
    }
    const h = typeof params.sessionId === 'string' ? this.sessions.get(params.sessionId) : undefined
    if (msg.method === 'session/update') {
      const u = params.update as Record<string, unknown> | undefined
      if (h && u) h.update(u)
      return
    }
    if (msg.method === 'session/request_permission' && msg.id !== undefined) {
      const result = h ? h.permission(params) : { outcome: { outcome: 'cancelled' } }
      this.send({ id: msg.id, result })
      return
    }
    // Cualquier otra petición del programa (leer/escribir archivos por el editor…): no la damos, que use las suyas.
    if (msg.id !== undefined && typeof msg.method === 'string') this.send({ id: msg.id, error: { code: -32601, message: 'Método no disponible' } })
  }

  stop(): void {
    if (!this.alive) return
    killTree(this.child, 'SIGTERM', 2000)
  }
}

/** Hace un encargo en un programa encendido. null si no se llegó a mandar nada (entonces va con `gemini -p`). */
export async function runOnWarm(proc: AcpProcess, r: WarmRun): Promise<RunAgentResult | null> {
  if (!(await proc.ready) || !proc.alive) return null
  if (r.signal.aborted) return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
  let sessionId: string
  try {
    const s = await proc.request('session/new', { cwd: r.cwd, mcpServers: [] }, SESSION_TIMEOUT_MS)
    if (typeof s.sessionId !== 'string') return null
    sessionId = s.sessionId
    if (r.signal.aborted) {
      if (proc.alive) proc.request('session/close', { sessionId }, 5000).catch(() => undefined)
      return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
    }
    const mode = acpMode(r.mode, r.access)
    if (mode !== 'autoEdit') await proc.request('session/set_mode', { sessionId, modeId: mode }, SESSION_TIMEOUT_MS)
    if (r.model) await proc.request('session/set_model', { sessionId, modelId: r.model }, SESSION_TIMEOUT_MS)
    if (r.signal.aborted) {
      if (proc.alive) proc.request('session/close', { sessionId }, 5000).catch(() => undefined)
      return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
    }
  } catch {
    // Sesión de Google caducada, clave cambiada… El de siempre da el aviso bueno, y este se vuelve a encender.
    proc.stop()
    return null
  }

  return new Promise<RunAgentResult>((resolve) => {
    let done = false
    let cancelled = false
    let timedOut = false
    let idleTimer: NodeJS.Timeout | undefined
    let stallTimer: NodeJS.Timeout | undefined
    let abortTimer: NodeJS.Timeout | undefined
    const resetIdle = (): void => {
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        timedOut = true
        proc.notify('session/cancel', { sessionId })
        setTimeout(() => {
          if (done) return
          proc.stop()
          finish(null, null)
        }, 10_000).unref?.()
      }, IDLE_TIMEOUT_MS)
      if (stallTimer) clearTimeout(stallTimer)
      if (r.onStall) stallTimer = setTimeout(() => r.onStall?.(STALL_NOTICE), STALL_NOTICE_MS)
    }
    const feed = (line: Record<string, unknown>): void => {
      try {
        r.parser.line(line)
      } catch (e) {
        console.error('[cowork] parser error', e)
      }
    }
    const finish = (res: Record<string, unknown> | null, error: string | null): void => {
      if (done) return
      done = true
      if (idleTimer) clearTimeout(idleTimer)
      if (stallTimer) clearTimeout(stallTimer)
      if (abortTimer) clearTimeout(abortTimer)
      r.signal.removeEventListener('abort', onAbort)
      proc.detach(sessionId)
      // La sesión ya no hace falta: se cierra para que no se quede ocupando memoria.
      if (proc.alive) proc.request('session/close', { sessionId }, 10_000).catch(() => undefined)
      if (!cancelled) feed(acpResultLine(res, error ?? (timedOut ? null : res ? null : 'Gemini se cerró')))
      const outcome: ProcessOutcome = { code: proc.alive ? 0 : 1, stderrTail: redactSecrets(cancelled || error ? proc.stderr : ''), cancelled, timedOut }
      resolve(r.parser.finish(outcome))
    }
    const onAbort = (): void => {
      if (done || cancelled) return
      cancelled = true
      proc.notify('session/cancel', { sessionId })
      // Si el programa ignora session/cancel tras el plazo, se para el árbol entero para no dejar trabajo vivo.
      abortTimer = setTimeout(() => {
        if (done) return
        proc.stop()
        finish(null, null)
      }, r.cancelTimeoutMs ?? 5000)
      abortTimer.unref?.()
    }
    if (r.signal.aborted) onAbort()
    else r.signal.addEventListener('abort', onAbort, { once: true })
    proc.attach(sessionId, {
      update: (u) => {
        resetIdle()
        const line = acpUpdateToLine(u)
        if (line) feed(line)
      },
      permission: (p) => {
        const tool = (p.toolCall ?? {}) as Record<string, unknown>
        const options = Array.isArray(p.options) ? (p.options as Array<{ optionId: string; kind: string }>) : []
        return { outcome: permissionChoice(r.mode, r.access, typeof tool.kind === 'string' ? tool.kind : 'other', options) }
      }
    })
    feed({ type: 'init', model: r.model || undefined })
    resetIdle()
    proc
      .request('session/prompt', { sessionId, prompt: [{ type: 'text', text: r.prompt }] })
      .then((res) => finish(res, null))
      .catch((e: Error) => finish(null, e.message))
  })
}

/** Los Gemini encendidos, uno por agente conectado. */
const procs = new Map<string, AcpProcess>()
/** Servidores de Extensiones con los que pidió trabajar cada agente la última vez (para encenderlo ya con ellos). */
const lastNames = new Map<string, string[]>()
const lastFail = new Map<string, number>()

let spawnImpl: typeof spawn = spawn
let freeBytes: () => number | null = () => containerFreeBytes()
/** Solo para las pruebas. */
export function __setWarmBackendsForTests(b: { spawn?: typeof spawn; free?: () => number | null }): void {
  if (b.spawn) spawnImpl = b.spawn
  if (b.free) freeBytes = b.free
}

export function warmCount(): number {
  return [...procs.values()].filter((p) => p.alive).length
}

/** ¿Hay sitio en la memoria del espacio para otro? */
function roomForOne(): boolean {
  const free = freeBytes()
  return free === null || free >= WARM_MIN_FREE_BYTES
}

/** El programa encendido de este agente con este lanzamiento; lo enciende si no lo hay y cabe. */
export function warmFor(agentId: string, launch: WarmLaunch, now = Date.now()): AcpProcess | null {
  const sig = warmSignature(launch)
  const cur = procs.get(agentId)
  if (cur?.alive && cur.signature === sig) return cur
  // Otro lanzamiento (clave nueva, otras extensiones) o caído: fuera el de antes.
  if (cur) {
    cur.stop()
    procs.delete(agentId)
  }
  if (now - (lastFail.get(agentId) ?? 0) < RESTART_BACKOFF_MS || !roomForOne()) return null
  const p = new AcpProcess(launch, spawnImpl)
  procs.set(agentId, p)
  void p.ready.then((ok) => {
    if (!ok) lastFail.set(agentId, Date.now())
  })
  p.whenExit(() => {
    if (procs.get(agentId) === p) procs.delete(agentId)
  })
  return p
}

/**
 * Un encargo de Gemini: si este agente tiene su programa encendido con el mismo lanzamiento y libre, va por él; si no,
 * null (va con `gemini -p`) y se deja encendido uno para el siguiente con lo que este pidió.
 */
export async function tryWarmRun(agentId: string, launch: WarmLaunch, r: WarmRun): Promise<RunAgentResult | null> {
  lastNames.set(agentId, launch.mcpNames)
  const proc = warmFor(agentId, launch)
  if (!proc || proc.busy) return null
  proc.busy = true
  try {
    return await runOnWarm(proc, r)
  } finally {
    proc.busy = false
  }
}

/** Apaga el programa de un agente (lo has quitado de tus agentes o lo has apagado). */
export function stopWarm(agentId: string): void {
  const p = procs.get(agentId)
  procs.delete(agentId)
  lastNames.delete(agentId)
  p?.stop()
}

/**
 * Deja encendido un programa por cada Gemini conectado y apaga los de los que ya no están. `launchFor` da el lanzamiento
 * de cada agente (su cuenta, su clave) o null si aún no puede entrar (sin clave ni sesión): ese no se enciende.
 */
export function reconcileWarm(agents: Array<Pick<AgentConfig, 'id' | 'provider' | 'enabled'>>, launchFor: (agentId: string, mcpNames: string[]) => WarmLaunch | null): void {
  const wanted = new Set(agents.filter((a) => a.provider === 'gemini' && a.enabled).map((a) => a.id))
  for (const id of [...procs.keys()]) if (!wanted.has(id)) stopWarm(id)
  for (const id of wanted) {
    const cur = procs.get(id)
    if (cur?.busy) continue
    let launch: WarmLaunch | null = null
    try {
      launch = launchFor(id, lastNames.get(id) ?? [])
    } catch {
      launch = null
    }
    if (launch) warmFor(id, launch)
    else stopWarm(id)
  }
}

let timer: NodeJS.Timeout | null = null

/** kywai cloud: arranca la vigilancia (cada 30 s y ya). Devuelve cómo pararla (y apaga todos). */
export function keepGeminiWarm(tick: () => void, cloud = process.env.KYWAI_CLOUD === '1'): () => void {
  if (!cloud) return () => undefined
  const safe = (): void => {
    try {
      tick()
    } catch (e) {
      console.error('[gemini] no se pudo encender Gemini', e)
    }
  }
  safe()
  if (!timer) {
    timer = setInterval(safe, RECONCILE_MS)
    timer.unref?.()
  }
  return () => {
    if (timer) clearInterval(timer)
    timer = null
    for (const id of [...procs.keys()]) stopWarm(id)
  }
}
