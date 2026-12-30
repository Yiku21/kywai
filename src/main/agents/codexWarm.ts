// Codex siempre encendido en kywai cloud (3 y 4 dic 2026): «todos los CLI se quedan encendidos en el espacio de
// cada usuario hasta que lo quite». Hasta ahora cada mensaje lanzaba `codex exec` de cero: arrancar el programa, leer
// la configuración, entrar en OpenAI y abrir la conexión antes de mandar nada (en la prueba de agentes del equipo, 18 s
// para decir «OK»). Aquí cada Codex conectado tiene UN `codex app-server` abierto (el modo para editores: JSON-RPC por
// stdin/stdout, una línea por mensaje) y cada encargo es un hilo nuevo dentro de él.
//
// Lo que llega del programa se traduce a las mismas líneas que escribe `codex exec --json`, así el analizador de
// siempre (codex.ts) entiende las dos cosas. Cualquier cosa rara (sesión caducada, programa caído) vuelve a
// `codex exec` para ESE encargo, y el programa se vuelve a encender solo para el siguiente.
//
// Medido el 4 dic 2026 con Codex 0.169.0: initialize en ~0,1 s, abrir un hilo ~40 ms, empezar el turno ~10 ms.
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import type { AgentAccess, AgentConfig, Effort } from '@shared/types'
import { containerFreeBytes, RECONCILE_MS } from './geminiWarm'
import { killTree, STALL_NOTICE, STALL_NOTICE_MS } from './spawn'
import { redactSecrets } from './secretScope'
import type { JsonlParser, ProcessOutcome, RunAgentResult } from './types'

export interface CodexLaunch {
  command: string
  /** Entorno COMPLETO con el que se lanzaría (process.env + cuenta, ya sin las variables quitadas). */
  env: Record<string, string | undefined>
}

export interface CodexWarmRun {
  prompt: string
  cwd: string
  mode: 'plan' | 'work'
  access: AgentAccess
  /** '' = el que elija Codex. */
  model: string
  effort?: Effort
  signal: AbortSignal
  parser: JsonlParser
  onStall?: (text: string) => void
  /** Plazo para que el turno atienda `turn/interrupt` antes de parar el proceso entero (5 s por defecto). */
  cancelTimeoutMs?: number
}

/** Sin salida durante tanto tiempo: se da por colgado (igual que `codex exec`, ver spawn.ts). */
const IDLE_TIMEOUT_MS = 20 * 60 * 1000
const START_TIMEOUT_MS = 60_000
const REQUEST_TIMEOUT_MS = 60_000
/** Codex es un programa nativo: parado ocupa poco (~80 MB medido el 3 dic), con margen. */
export const CODEX_WARM_MIN_FREE_BYTES = 200 * 1024 ** 2
const RESTART_BACKOFF_MS = 60_000

/** Variables que deciden con qué cuenta entra Codex: si cambian, hace falta otro programa. */
const ENV_KEY_RE = /^(CODEX_|OPENAI_|HOME$|XDG_CONFIG_HOME$|HTTPS?_PROXY$|NO_PROXY$)/i
/** Sesión caducada o clave mala: el de siempre da el aviso bueno y este se vuelve a encender. */
const AUTH_FAIL_RE = /\b401\b|unauthorized|not logged in|login|token.*(expired|invalid)|refresh token/i

export function codexWarmSignature(l: CodexLaunch): string {
  const env = Object.entries(l.env)
    .filter(([k, v]) => v !== undefined && ENV_KEY_RE.test(k))
    .sort(([a], [b]) => a.localeCompare(b))
  return createHash('sha256').update(JSON.stringify({ c: l.command, env })).digest('hex').slice(0, 16)
}

/** El mismo entorno protegido que `codex exec` (ver codexArgs). */
export function codexSandbox(mode: 'plan' | 'work', access: AgentAccess, cloud = process.env.KYWAI_CLOUD === '1'): 'read-only' | 'workspace-write' | 'danger-full-access' {
  // kywai Cloud: sin caja de Codex. bwrap no arranca dentro del contenedor y los agentes tienen todos los permisos en
  // el espacio del usuario (14 dic 2026; ver codexSandboxLevelNow en codex.ts).
  if (cloud && process.platform === 'linux') return 'danger-full-access'
  return mode === 'plan' ? 'read-only' : access === 'full' ? 'danger-full-access' : 'workspace-write'
}

const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Un elemento del hilo (formato del app-server) como lo escribe `codex exec --json`; null si no interesa. */
export function codexItemToExec(item: Record<string, unknown>, phase: 'started' | 'completed'): Record<string, unknown> | null {
  const id = str(item.id)
  switch (item.type) {
    case 'agentMessage':
      return phase === 'completed' ? { type: 'item.completed', item: { id, type: 'agent_message', text: str(item.text) } } : null
    case 'reasoning': {
      const parts = [...(Array.isArray(item.summary) ? item.summary : []), ...(Array.isArray(item.content) ? item.content : [])].filter((s) => typeof s === 'string')
      return phase === 'completed' && parts.length ? { type: 'item.completed', item: { id, type: 'reasoning', text: parts.join('\n') } } : null
    }
    case 'commandExecution':
      return {
        type: `item.${phase}`,
        item: {
          id,
          type: 'command_execution',
          command: str(item.command),
          aggregated_output: str(item.aggregatedOutput),
          exit_code: typeof item.exitCode === 'number' ? item.exitCode : null,
          status: phase === 'completed' ? (item.status === 'failed' ? 'failed' : 'completed') : 'in_progress'
        }
      }
    default:
      return null
  }
}

interface Pending {
  resolve: (v: Record<string, unknown>) => void
  reject: (e: Error) => void
  timer?: NodeJS.Timeout
}

/** Un `codex app-server` encendido. */
export class CodexProcess {
  readonly signature: string
  private child: ChildProcess
  private buf = ''
  private nextId = 1
  private pending = new Map<number, Pending>()
  private threads = new Map<string, (method: string, params: Record<string, unknown>) => void>()
  private stderrTail = ''
  alive = true
  busy = false
  readonly ready: Promise<boolean>
  private onExit: Array<() => void> = []

  constructor(launch: CodexLaunch, spawnFn: typeof spawn = spawn) {
    this.signature = codexWarmSignature(launch)
    const env: NodeJS.ProcessEnv = { ...launch.env, NO_COLOR: '1' }
    for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k]
    this.child = spawnFn(launch.command, ['app-server'], {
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
        p.reject(new Error('Codex se cerró'))
      }
      this.pending.clear()
      for (const h of this.threads.values()) h('process/closed', {})
      for (const fn of this.onExit) fn()
    }
    this.child.on('error', died)
    this.child.on('exit', died)
    this.ready = this.request('initialize', { clientInfo: { name: 'kywai', version: '1' } }, START_TIMEOUT_MS)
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
      this.child.stdin?.write(JSON.stringify(msg) + '\n')
    } catch {
      /* se cerró: lo dice «exit» */
    }
  }

  request(method: string, params: Record<string, unknown>, timeoutMs = 0): Promise<Record<string, unknown>> {
    if (!this.alive) return Promise.reject(new Error('Codex no está encendido'))
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const p: Pending = { resolve, reject }
      if (timeoutMs > 0) {
        p.timer = setTimeout(() => {
          this.pending.delete(id)
          reject(new Error(`Codex no contestó a ${method}`))
        }, timeoutMs)
      }
      this.pending.set(id, p)
      this.send({ id, method, params })
    })
  }

  attach(threadId: string, h: (method: string, params: Record<string, unknown>) => void): void {
    this.threads.set(threadId, h)
  }

  detach(threadId: string): void {
    this.threads.delete(threadId)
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
    if (typeof msg.id === 'number' && !msg.method) {
      const p = this.pending.get(msg.id)
      if (!p) return
      this.pending.delete(msg.id)
      if (p.timer) clearTimeout(p.timer)
      const err = obj(msg.error)
      if (err) p.reject(new Error(str(err.message) || 'Error de Codex'))
      else p.resolve(obj(msg.result) ?? {})
      return
    }
    const params = obj(msg.params) ?? {}
    const method = str(msg.method)
    // Peticiones del programa (aprobar un comando, pedir datos al usuario…): con «never» no deberían llegar; si llega
    // una, se rechaza para que el turno siga en vez de quedarse esperando.
    if (msg.id !== undefined && method) {
      if (/requestApproval$|Approval$/.test(method)) this.send({ id: msg.id, result: { decision: 'decline' } })
      else this.send({ id: msg.id, error: { code: -32601, message: 'Método no disponible' } })
      return
    }
    const threadId = str(params.threadId) || str(obj(params.thread)?.id)
    const h = threadId ? this.threads.get(threadId) : undefined
    if (h) h(method, params)
  }

  stop(): void {
    if (!this.alive) return
    killTree(this.child, 'SIGTERM', 2000)
  }
}

/** Hace un encargo en un Codex encendido. null si no se llegó a mandar nada o la sesión caducó (va con `codex exec`). */
export async function runOnCodexWarm(proc: CodexProcess, r: CodexWarmRun): Promise<RunAgentResult | null> {
  if (!(await proc.ready) || !proc.alive) return null
  if (r.signal.aborted) return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
  let threadId: string
  try {
    const res = await proc.request(
      'thread/start',
      { cwd: r.cwd, sandbox: codexSandbox(r.mode, r.access), approvalPolicy: 'never', ...(r.model ? { model: r.model } : {}) },
      REQUEST_TIMEOUT_MS
    )
    threadId = str(obj(res.thread)?.id)
    if (!threadId) return null
    if (r.signal.aborted) {
      if (proc.alive) proc.request('thread/unsubscribe', { threadId }, 5000).catch(() => undefined)
      return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
    }
  } catch {
    proc.stop()
    return null
  }

  return new Promise<RunAgentResult | null>((resolve) => {
    let done = false
    let cancelled = false
    let timedOut = false
    let turnId = ''
    let usage: Record<string, unknown> | undefined
    let idleTimer: NodeJS.Timeout | undefined
    let stallTimer: NodeJS.Timeout | undefined
    let abortTimer: NodeJS.Timeout | undefined
    const feed = (line: Record<string, unknown>): void => {
      try {
        r.parser.line(line)
      } catch (e) {
        console.error('[cowork] parser error', e)
      }
    }
    const resetIdle = (): void => {
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        timedOut = true
        if (turnId) proc.request('turn/interrupt', { threadId, turnId }, 10_000).catch(() => undefined)
        setTimeout(() => {
          if (done) return
          proc.stop()
          finish()
        }, 10_000).unref?.()
      }, IDLE_TIMEOUT_MS)
      if (stallTimer) clearTimeout(stallTimer)
      if (r.onStall) stallTimer = setTimeout(() => r.onStall?.(STALL_NOTICE), STALL_NOTICE_MS)
    }
    const cleanup = (): void => {
      done = true
      if (idleTimer) clearTimeout(idleTimer)
      if (stallTimer) clearTimeout(stallTimer)
      if (abortTimer) clearTimeout(abortTimer)
      r.signal.removeEventListener('abort', onAbort)
      proc.detach(threadId)
      // El hilo queda guardado (se puede retomar), pero el programa deja de tenerlo en memoria.
      if (proc.alive) proc.request('thread/unsubscribe', { threadId }, 10_000).catch(() => undefined)
    }
    const finish = (): void => {
      if (done) return
      cleanup()
      const outcome: ProcessOutcome = { code: proc.alive ? 0 : 1, stderrTail: redactSecrets(proc.stderr), cancelled, timedOut }
      resolve(r.parser.finish(outcome))
    }
    const onAbort = (): void => {
      if (done || cancelled) return
      cancelled = true
      if (turnId) proc.request('turn/interrupt', { threadId, turnId }, 5000).catch(() => undefined)
      abortTimer = setTimeout(() => {
        if (done) return
        proc.stop()
        finish()
      }, r.cancelTimeoutMs ?? 5000)
      abortTimer.unref?.()
    }
    if (r.signal.aborted) onAbort()
    else r.signal.addEventListener('abort', onAbort, { once: true })
    proc.attach(threadId, (method, params) => {
      if (done) return
      resetIdle()
      if (method === 'item/started' || method === 'item/completed') {
        const item = obj(params.item)
        const line = item ? codexItemToExec(item, method === 'item/started' ? 'started' : 'completed') : null
        if (line) feed(line)
      } else if (method === 'error') {
        const e = obj(params.error)
        const m = [str(e?.message), str(e?.additionalDetails)].filter(Boolean).join(': ')
        if (m) feed({ type: 'error', message: m })
      } else if (method === 'warning') {
        if (str(params.message)) feed({ type: 'item.completed', item: { id: '', type: 'error', message: str(params.message) } })
      } else if (method === 'thread/tokenUsage/updated') {
        usage = obj(obj(params.tokenUsage)?.total)
      } else if (method === 'turn/completed') {
        const turn = obj(params.turn)
        const failed = turn?.status === 'failed'
        const msg = str(obj(turn?.error)?.message)
        if (failed && AUTH_FAIL_RE.test(msg)) {
          // Sesión caducada o cuenta cambiada: este programa ya no sirve. Va con `codex exec`, que da el aviso bueno.
          cleanup()
          proc.stop()
          resolve(null)
          return
        }
        if (failed || turn?.status === 'interrupted') {
          if (!cancelled) feed({ type: 'turn.failed', error: { message: msg || 'La tarea falló' } })
        } else {
          feed({
            type: 'turn.completed',
            usage: {
              input_tokens: Number(usage?.inputTokens ?? 0),
              cached_input_tokens: Number(usage?.cachedInputTokens ?? 0),
              output_tokens: Number(usage?.outputTokens ?? 0),
              reasoning_output_tokens: Number(usage?.reasoningOutputTokens ?? 0)
            }
          })
        }
        finish()
      } else if (method === 'process/closed') {
        if (!cancelled) feed({ type: 'turn.failed', error: { message: 'Codex se cerró' } })
        finish()
      }
    })
    feed({ type: 'thread.started', thread_id: threadId })
    resetIdle()
    proc
      .request('turn/start', { threadId, input: [{ type: 'text', text: r.prompt, text_elements: [] }], ...(r.effort ? { effort: r.effort } : {}) }, REQUEST_TIMEOUT_MS)
      .then((res) => {
        turnId = str(obj(res.turn)?.id)
        if (cancelled && turnId) proc.request('turn/interrupt', { threadId, turnId }, 5000).catch(() => undefined)
      })
      .catch((e: Error) => {
        if (done) return
        feed({ type: 'turn.failed', error: { message: e.message } })
        finish()
      })
  })
}

const procs = new Map<string, CodexProcess>()
const lastFail = new Map<string, number>()
let spawnImpl: typeof spawn = spawn
let freeBytes: () => number | null = () => containerFreeBytes()

/** Solo para las pruebas. */
export function __setCodexWarmBackendsForTests(b: { spawn?: typeof spawn; free?: () => number | null }): void {
  if (b.spawn) spawnImpl = b.spawn
  if (b.free) freeBytes = b.free
}

export function codexWarmCount(): number {
  return [...procs.values()].filter((p) => p.alive).length
}

export function codexWarmFor(agentId: string, launch: CodexLaunch, now = Date.now()): CodexProcess | null {
  const sig = codexWarmSignature(launch)
  const cur = procs.get(agentId)
  if (cur?.alive && cur.signature === sig) return cur
  if (cur) {
    cur.stop()
    procs.delete(agentId)
  }
  const free = freeBytes()
  if (now - (lastFail.get(agentId) ?? 0) < RESTART_BACKOFF_MS || (free !== null && free < CODEX_WARM_MIN_FREE_BYTES)) return null
  const p = new CodexProcess(launch, spawnImpl)
  procs.set(agentId, p)
  void p.ready.then((ok) => {
    if (!ok) lastFail.set(agentId, Date.now())
  })
  p.whenExit(() => {
    if (procs.get(agentId) === p) procs.delete(agentId)
  })
  return p
}

/** Un encargo de Codex por su programa encendido, o null (va con `codex exec` y queda uno encendido para el siguiente). */
export async function tryCodexWarmRun(agentId: string, launch: CodexLaunch, r: CodexWarmRun): Promise<RunAgentResult | null> {
  const proc = codexWarmFor(agentId, launch)
  if (!proc || proc.busy) return null
  proc.busy = true
  try {
    return await runOnCodexWarm(proc, r)
  } finally {
    proc.busy = false
  }
}

export function stopCodexWarm(agentId: string): void {
  const p = procs.get(agentId)
  procs.delete(agentId)
  p?.stop()
}

/** Deja encendido un Codex por cada agente Codex conectado y apaga los de los que ya no están. */
export function reconcileCodexWarm(agents: Array<Pick<AgentConfig, 'id' | 'provider' | 'enabled'>>, launchFor: (agentId: string) => CodexLaunch | null): void {
  const wanted = new Set(agents.filter((a) => a.provider === 'codex' && a.enabled).map((a) => a.id))
  for (const id of [...procs.keys()]) if (!wanted.has(id)) stopCodexWarm(id)
  for (const id of wanted) {
    if (procs.get(id)?.busy) continue
    let launch: CodexLaunch | null = null
    try {
      launch = launchFor(id)
    } catch {
      launch = null
    }
    if (launch) codexWarmFor(id, launch)
    else stopCodexWarm(id)
  }
}

let timer: NodeJS.Timeout | null = null

/** kywai cloud: arranca la vigilancia (cada 30 s y ya). Devuelve cómo pararla (y apaga todos). */
export function keepCodexWarm(tick: () => void, cloud = process.env.KYWAI_CLOUD === '1'): () => void {
  if (!cloud) return () => undefined
  const safe = (): void => {
    try {
      tick()
    } catch (e) {
      console.error('[codex] no se pudo encender Codex', e)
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
    for (const id of [...procs.keys()]) stopCodexWarm(id)
  }
}
