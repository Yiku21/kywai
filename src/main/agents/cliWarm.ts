// Los agentes de catálogo encendidos en kywai cloud para que contesten sin arrancar de cero. Desde el 27 dic 2026 (el equipo) ya
// no se quedan todos encendidos para siempre: los CLI_WARM_KEEP usados más recientemente, sí; los demás se apagan tras
// CLI_WARM_HIBERNATE_MS sin usarse y se vuelven a encender en su siguiente encargo (ese va de cero). Cada uno parado
// ocupa unos 250 MB de los 2 GB del espacio. Dos maneras, según lo que ofrece cada programa (catálogo, `warm`):
//   - acp: el programa se queda abierto con Agent Client Protocol y cada encargo es una sesión dentro de él. Es la misma
//     clase que usa Gemini (geminiWarm.ts). Copilot, Cursor, Goose, Kimi, Qwen Code, Auggie, Junie, OpenHands, Kiro,
//     Qoder, Droid, OpenClaw y Grok Build lo traen; Mistral Vibe con su «vibe-acp» y los de Claude Code con otro modelo
//     (DeepSeek, Kimi, GLM, Strata) con el adaptador «claude-agent-acp» (8 dic 2026: «todos»).
//   - serve: el programa deja un servidor local (OpenCode, NVIDIA, Kilo: `serve`) y cada encargo es el `run` de
//     siempre enganchado a él con --attach: no vuelve a cargar proveedores, modelos ni extensiones.
// Si algo falla (sin sesión, programa caído, sin memoria libre), ese encargo va como siempre, de cero, y el programa
// se vuelve a encender solo para el siguiente. Los programas sin ninguna de las dos cosas no pueden quedarse
// encendidos: cada encargo los lanza de cero.
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createServer, connect } from 'node:net'
import { homedir } from 'node:os'
import type { AgentAccess, AgentConfig, CliAgentSpec } from '@shared/types'
import { AcpProcess, acpUpdateToLine, containerFreeBytes, permissionChoice, RECONCILE_MS } from './geminiWarm'
import { killTree } from './spawn'
import { redactSecrets } from './secretScope'
import type { JsonlParser, RunAgentResult } from './types'

export interface CliWarmLaunch {
  command: string
  /** Entorno COMPLETO con el que se lanzaría (process.env + el del agente + su clave). */
  env: Record<string, string | undefined>
  warm: NonNullable<CliAgentSpec['warm']>
}

/** Memoria que tiene que quedar libre para encender uno (Copilot y OpenCode son Node: ~250 MB parados). */
export const CLI_WARM_MIN_FREE_BYTES = 350 * 1024 ** 2
/** Lo que ocupa uno recién encendido: se descuenta al encender varios a la vez, que aún no lo han pedido. */
const CLI_WARM_BYTES = 250 * 1024 ** 2
/** Los usados más recientemente que nunca se apagan por falta de uso. */
export const CLI_WARM_KEEP = 3
/** Sin un encargo durante este rato, los demás se apagan. */
export const CLI_WARM_HIBERNATE_MS = 30 * 60_000
const RESTART_BACKOFF_MS = 60_000
const SERVE_START_MS = 45_000
const SESSION_TIMEOUT_MS = 60_000
/** Sin salida durante tanto tiempo: se da por colgado. */
const IDLE_TIMEOUT_MS = 20 * 60 * 1000

/** Huella del lanzamiento: si cambia la clave, el entorno o la forma de encender, hace falta otro programa (solo hashes). */
export function cliWarmSignature(l: CliWarmLaunch): string {
  const env = Object.entries(l.env)
    .filter(([k, v]) => v !== undefined && !/^(PWD|OLDPWD|SHLVL|_)$/.test(k))
    .sort(([a], [b]) => a.localeCompare(b))
  return createHash('sha256').update(JSON.stringify({ c: l.command, w: l.warm, env })).digest('hex').slice(0, 16)
}

const fill = (args: string[], vars: Record<string, string>): string[] => args.map((a) => a.replace(/\{(port|cwd)\}/g, (_m, k: string) => vars[k] ?? ''))

/** Un puerto libre en 127.0.0.1. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => (port ? resolve(port) : reject(new Error('sin puerto'))))
    })
  })
}

/** ¿Acepta conexiones el puerto? */
function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = connect({ port, host: '127.0.0.1' })
    const done = (ok: boolean): void => {
      s.destroy()
      resolve(ok)
    }
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
    s.setTimeout(1000, () => done(false))
  })
}

/** Un servidor local encendido (`opencode serve`, `kilo serve`). */
export class ServeProcess {
  readonly signature: string
  private child: ChildProcess | null = null
  alive = true
  port = 0
  readonly password = randomBytes(18).toString('base64url')
  readonly ready: Promise<boolean>
  private onExit: Array<() => void> = []

  constructor(
    readonly launch: CliWarmLaunch & { warm: { kind: 'serve' } },
    spawnFn: typeof spawn = spawn
  ) {
    this.signature = cliWarmSignature(launch)
    this.ready = this.start(spawnFn).catch(() => {
      this.stop()
      return false
    })
  }

  private async start(spawnFn: typeof spawn): Promise<boolean> {
    this.port = await freePort()
    const env: NodeJS.ProcessEnv = { ...this.launch.env, NO_COLOR: '1', ...(this.launch.warm.passwordEnv ? { [this.launch.warm.passwordEnv]: this.password } : {}) }
    for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k]
    const child = spawnFn(this.launch.command, fill(this.launch.warm.args, { port: String(this.port) }), {
      cwd: homedir(),
      env,
      stdio: ['ignore', 'ignore', 'ignore'],
      windowsHide: true,
      detached: process.platform !== 'win32'
    })
    this.child = child
    const died = (): void => {
      if (!this.alive) return
      this.alive = false
      for (const fn of this.onExit) fn()
    }
    child.on('error', died)
    child.on('exit', died)
    const until = Date.now() + SERVE_START_MS
    while (this.alive && Date.now() < until) {
      if (await listening(this.port)) return true
      await new Promise((r) => setTimeout(r, 250))
    }
    throw new Error('el servidor no arrancó')
  }

  /** Lo que se añade al `run` de siempre para engancharse a este servidor, y su contraseña en el entorno. */
  attach(cwd: string): { args: string[]; env: Record<string, string> } {
    return {
      args: fill(this.launch.warm.attach, { port: String(this.port), cwd }),
      env: this.launch.warm.passwordEnv ? { [this.launch.warm.passwordEnv]: this.password } : {}
    }
  }

  whenExit(fn: () => void): void {
    if (!this.alive) fn()
    else this.onExit.push(fn)
  }

  stop(): void {
    const c = this.child
    this.alive = false
    if (!c) return
    killTree(c, 'SIGTERM', 2000)
  }
}

type WarmProc = { kind: 'acp'; p: AcpProcess } | { kind: 'serve'; p: ServeProcess }

const procs = new Map<string, WarmProc>()
const lastFail = new Map<string, number>()
/** Cuándo se usó cada agente por última vez y cuántos encargos tiene ahora mismo por su programa encendido. */
const usage = new Map<string, { last: number; busy: number }>()

function usageOf(agentId: string, now: number): { last: number; busy: number } {
  let u = usage.get(agentId)
  if (!u) usage.set(agentId, (u = { last: now, busy: 0 }))
  return u
}

/** Apunta un encargo; devuelve cómo decir que terminó (vale llamarlo más de una vez). */
function beginUse(agentId: string): () => void {
  const u = usageOf(agentId, Date.now())
  u.last = Date.now()
  u.busy++
  let done = false
  return () => {
    if (done) return
    done = true
    u.busy--
    u.last = Date.now()
  }
}

const inUse = (agentId: string): boolean => (usage.get(agentId)?.busy ?? 0) > 0

/** Los que apagó kywai mientras arrancaban: no es un fallo del programa. */
const turnedOff = new WeakSet<WarmProc>()

/** Apaga el programa sin olvidar cuándo se usó. */
function turnOff(agentId: string): void {
  const w = procs.get(agentId)
  procs.delete(agentId)
  if (w) turnedOff.add(w)
  w?.p.stop()
}

/** Falta memoria para el que se acaba de pedir: se apaga el que lleva más sin usarse, y en la siguiente vigilancia cabe. */
function makeRoomFor(agentId: string): void {
  const idle = [...procs.keys()].filter((id) => id !== agentId && !inUse(id))
  const oldest = idle.sort((a, b) => (usage.get(a)?.last ?? 0) - (usage.get(b)?.last ?? 0))[0]
  if (oldest) turnOff(oldest)
}

const lacksMemory = (reserved = 0): boolean => {
  const free = freeBytes()
  return free !== null && free - reserved < CLI_WARM_MIN_FREE_BYTES
}
let spawnImpl: typeof spawn = spawn
let freeBytes: () => number | null = () => containerFreeBytes()

/** Solo para las pruebas. */
export function __setCliWarmBackendsForTests(b: { spawn?: typeof spawn; free?: () => number | null }): void {
  if (b.spawn) spawnImpl = b.spawn
  if (b.free) freeBytes = b.free
}

export function cliWarmCount(): number {
  return [...procs.values()].filter((w) => w.p.alive).length
}

/** El programa encendido de este agente con este lanzamiento; lo enciende si no lo hay y cabe. */
export function cliWarmFor(agentId: string, launch: CliWarmLaunch, now = Date.now(), reserved = 0): WarmProc | null {
  const sig = cliWarmSignature(launch)
  const cur = procs.get(agentId)
  if (cur?.p.alive && cur.p.signature === sig) return cur
  if (cur) {
    cur.p.stop()
    procs.delete(agentId)
  }
  if (now - (lastFail.get(agentId) ?? 0) < RESTART_BACKOFF_MS || lacksMemory(reserved)) return null
  const w: WarmProc =
    launch.warm.kind === 'acp'
      ? { kind: 'acp', p: new AcpProcess({ command: launch.warm.command ?? launch.command, env: launch.env, mcpNames: [] }, spawnImpl, { args: launch.warm.args, signature: sig }) }
      : { kind: 'serve', p: new ServeProcess(launch as CliWarmLaunch & { warm: { kind: 'serve' } }, spawnImpl) }
  procs.set(agentId, w)
  void w.p.ready.then((ok) => {
    if (!ok && !turnedOff.has(w)) lastFail.set(agentId, Date.now())
  })
  w.p.whenExit(() => {
    if (procs.get(agentId) === w) procs.delete(agentId)
  })
  return w
}

/** El programa encendido para un encargo de verdad; si no cabe, hace sitio para el siguiente. */
function warmForRun(agentId: string, launch: CliWarmLaunch): WarmProc | null {
  const w = cliWarmFor(agentId, launch)
  if (!w && lacksMemory()) makeRoomFor(agentId)
  return w
}

/**
 * Servidor (serve) listo de este agente para engancharse, o null (va de cero y se deja encendiendo uno). Mientras no se
 * llame a `release`, ese servidor no se apaga: el encargo cuelga de él.
 */
export async function serveAttachFor(agentId: string, launch: CliWarmLaunch, cwd: string): Promise<{ args: string[]; env: Record<string, string>; release: () => void } | null> {
  const release = beginUse(agentId)
  const w = warmForRun(agentId, launch)
  // Si aún está arrancando, este encargo no lo espera.
  const ready = w?.kind === 'serve' && (await Promise.race([w.p.ready, new Promise<boolean>((r) => setTimeout(() => r(false), 50))]))
  if (ready && w.p.alive) return { ...w.p.attach(cwd), release }
  release()
  return null
}

export interface AcpWarmRun {
  prompt: string
  cwd: string
  mode: 'plan' | 'work'
  access: AgentAccess
  /** '' = el que elija el programa. */
  model: string
  signal: AbortSignal
  /** El analizador de siempre del agente (generic.ts): recibe el texto de la respuesta como si fuera su salida. */
  parser: JsonlParser
  /** Servidores MCP de esta sesión (las herramientas de kywai, cliMcp.ts). */
  mcpServers?: Array<{ name: string; command: string; args: string[]; env: Array<{ name: string; value: string }> }>
  /** Plazo para que la sesión atienda `session/cancel` antes de parar el proceso entero (5 s por defecto). */
  cancelTimeoutMs?: number
}

/** Un encargo por el programa ACP encendido; null si no se llegó a mandar nada (va de cero). */
export async function tryAcpWarmRun(agentId: string, launch: CliWarmLaunch, r: AcpWarmRun): Promise<RunAgentResult | null> {
  const release = beginUse(agentId)
  const w = warmForRun(agentId, launch)
  if (!w || w.kind !== 'acp' || w.p.busy) {
    release()
    return null
  }
  const proc = w.p
  proc.busy = true
  try {
    if (!(await Promise.race([proc.ready, new Promise<boolean>((res) => setTimeout(() => res(false), 50))])) || !proc.alive) return null
    if (r.signal.aborted) return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
    let sessionId: string
    try {
      const s = await proc.request('session/new', { cwd: r.cwd, mcpServers: r.mcpServers ?? [] }, SESSION_TIMEOUT_MS)
      if (typeof s.sessionId !== 'string') return null
      sessionId = s.sessionId
      if (r.signal.aborted) {
        if (proc.alive) proc.request('session/close', { sessionId }, 5000).catch(() => undefined)
        return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
      }
      if (r.model) await proc.request('session/set_model', { sessionId, modelId: r.model }, SESSION_TIMEOUT_MS)
      if (r.signal.aborted) {
        if (proc.alive) proc.request('session/close', { sessionId }, 5000).catch(() => undefined)
        return r.parser.finish({ code: null, stderrTail: '', cancelled: true })
      }
    } catch {
      // Sin sesión, modelo que no conoce… El de siempre da el aviso bueno (o usa el modelo bien), y este se reinicia
      // (no antes de un minuto: sin sesión volvería a fallar igual).
      lastFail.set(agentId, Date.now())
      proc.stop()
      return null
    }
    return await new Promise<RunAgentResult>((resolve) => {
      let done = false
      let cancelled = false
      let timedOut = false
      let idle: NodeJS.Timeout | undefined
      let abortTimer: NodeJS.Timeout | undefined
      const feed = (text: string): void => {
        try {
          r.parser.chunk?.(text)
        } catch (e) {
          console.error('[cowork] parser error', e)
        }
      }
      const resetIdle = (): void => {
        if (idle) clearTimeout(idle)
        idle = setTimeout(() => {
          timedOut = true
          proc.notify('session/cancel', { sessionId })
          setTimeout(() => {
            if (done) return
            proc.stop()
            finish(null)
          }, 10_000).unref?.()
        }, IDLE_TIMEOUT_MS)
      }
      const finish = (error: string | null): void => {
        if (done) return
        done = true
        if (idle) clearTimeout(idle)
        if (abortTimer) clearTimeout(abortTimer)
        r.signal.removeEventListener('abort', onAbort)
        proc.detach(sessionId)
        if (proc.alive) proc.request('session/close', { sessionId }, 10_000).catch(() => undefined)
        if (error) feed(`\n${error}\n`)
        resolve(r.parser.finish({ code: error || !proc.alive ? 1 : 0, stderrTail: redactSecrets(error ? proc.stderr : ''), cancelled, timedOut }))
      }
      const onAbort = (): void => {
        if (done || cancelled) return
        cancelled = true
        proc.notify('session/cancel', { sessionId })
        abortTimer = setTimeout(() => {
          if (done) return
          proc.stop()
          finish(null)
        }, r.cancelTimeoutMs ?? 5000)
        abortTimer.unref?.()
      }
      if (r.signal.aborted) onAbort()
      else r.signal.addEventListener('abort', onAbort, { once: true })
      proc.attach(sessionId, {
        update: (u) => {
          resetIdle()
          if (u.sessionUpdate === 'agent_message_chunk') {
            const c = u.content as { type?: string; text?: string } | undefined
            if (c?.type === 'text' && c.text) feed(c.text)
            return
          }
          // Lo que hace mientras tanto (archivos, comandos, razonamiento): es lo que se ve en «En vivo».
          const step = acpUpdateToLine(u)
          if (!step) return
          try {
            r.parser.step?.(step)
          } catch (e) {
            console.error('[cowork] parser error', e)
          }
        },
        permission: (p) => {
          const tool = (p.toolCall ?? {}) as Record<string, unknown>
          const options = Array.isArray(p.options) ? (p.options as Array<{ optionId: string; kind: string }>) : []
          return { outcome: permissionChoice(r.mode, r.access, typeof tool.kind === 'string' ? tool.kind : 'other', options) }
        }
      })
      resetIdle()
      proc
        .request('session/prompt', { sessionId, prompt: [{ type: 'text', text: r.prompt }] })
        .then((res) => finish(res.stopReason === 'end_turn' || res.stopReason === 'cancelled' ? null : `Paró: ${String(res.stopReason ?? 'sin motivo')}`))
        .catch((e: Error) => finish(e.message))
    })
  } finally {
    proc.busy = false
    release()
  }
}

export function stopCliWarm(agentId: string): void {
  turnOff(agentId)
  usage.delete(agentId)
}

/**
 * Deja encendido el programa de cada agente de catálogo conectado que lo permite, empezando por los usados hace menos;
 * apaga el de los quitados y el de los que llevan mucho sin usarse.
 */
export function reconcileCliWarm(agents: Array<Pick<AgentConfig, 'id' | 'provider' | 'enabled' | 'cli'>>, launchFor: (agentId: string) => CliWarmLaunch | null, now = Date.now()): void {
  const wanted = agents.filter((a) => a.provider === 'cli' && a.enabled && a.cli?.warm).map((a) => a.id)
  for (const id of new Set([...procs.keys(), ...usage.keys()])) if (!wanted.includes(id)) stopCliWarm(id)
  const byUse = wanted.map((id) => ({ id, ...usageOf(id, now) })).sort((a, b) => b.last - a.last)
  let reserved = 0
  for (const [i, { id, last }] of byUse.entries()) {
    if (inUse(id)) continue
    if (i >= CLI_WARM_KEEP && now - last >= CLI_WARM_HIBERNATE_MS) {
      turnOff(id)
      continue
    }
    const cur = procs.get(id)
    let launch: CliWarmLaunch | null = null
    try {
      launch = launchFor(id)
    } catch {
      launch = null
    }
    if (!launch) turnOff(id)
    else if (cliWarmFor(id, launch, Date.now(), reserved) && procs.get(id) !== cur) reserved += CLI_WARM_BYTES
  }
}

let timer: NodeJS.Timeout | null = null

/** kywai cloud: arranca la vigilancia (cada 30 s y ya). Devuelve cómo pararla (y apaga todos). */
export function keepCliWarm(tick: () => void, cloud = process.env.KYWAI_CLOUD === '1'): () => void {
  if (!cloud) return () => undefined
  const safe = (): void => {
    try {
      tick()
    } catch (e) {
      console.error('[cli] no se pudo encender un agente', e)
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
    for (const id of [...procs.keys()]) stopCliWarm(id)
  }
}
