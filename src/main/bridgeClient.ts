// La otra mitad del puente (deviceBridge.ts), en la app de escritorio conectada a kywai cloud: con «Prestar los modelos
// de este equipo» encendido, pregunta a su espacio si hay trabajo y lo hace contra el Ollama, LM Studio o Colibri de
// este equipo. La conexión sale siempre de aquí (no se abre ningún puerto) y solo se tocan las rutas de BRIDGE_ROUTES
// en 127.0.0.1: ni archivos, ni órdenes, ni otros equipos de la red.
import { request } from 'node:http'
import type { LocalModel } from '@shared/types'
import { BRIDGE_ENGINES, BRIDGE_ENGINE_LABEL, type BridgeEngine } from '@shared/localEngines'
import { tr } from '@shared/i18n'
import type { HardwareInfo } from '@shared/modelAdvisor'
import { bridgeAllowed, bridgeBodyAllowed, isComputerJob, isInstallJob, isOAuthJob, MAX_COMPUTER_CALL, type AnyBridgeJob, type BridgeComputerJob, type BridgeOAuthJob, type BridgeInstallJob, type BridgeEngineReport, type BridgeJob, type BridgeReply } from './deviceBridge'
import { validProgramRef } from '@shared/programCatalog'
import { oauthCallbackTarget, validOAuthState } from '@shared/omniRouteOAuth'
import { catchOAuthCallback, OAuthPortBusyError, oauthDonePage } from './oauthCatcher'

export interface BridgeClientState {
  /** El espacio ya no acepta la llave de este equipo (se quitó en Mi cuenta): hay que volver a enlazarlo. */
  rejected?: boolean
  /** El interruptor está encendido. */
  lending: boolean
  /** El espacio contestó la última consulta. */
  connected: boolean
  engines: BridgeEngineReport[]
  /** Está contestando una petición ahora mismo. */
  busy: boolean
  error?: string
  /** «Conectar kywai cloud con este PC» encendido. */
  pc?: boolean
  /** Está instalando un programa que pidió la nube (su nombre). */
  installing?: string
  /** «Ratón y teclado»: la nube puede usar este ordenador («Tu ordenador»). */
  computer?: boolean
}

/** «Tu ordenador» desde kywai cloud: una acción en la pantalla de este equipo (computerControl.ts). */
export interface BridgeComputerOptions {
  enabled: () => boolean
  run: (name: string, args: Record<string, unknown>, meta: { agentName: string; runId?: string; handsFree?: boolean }) => Promise<string | { text: string; image: { data: string; mimeType: string } }>
}

/** Programas del catálogo en este equipo (programs.ts): cuáles tiene y cómo instalar uno que pida la nube. */
export interface BridgeProgramOptions {
  /** undefined: no se cuenta cuáles tiene (solo se usa para encender o instalar los de modelos). */
  installed: () => Promise<string[] | undefined>
  install: (ref: string, log: (line: string) => void) => Promise<{ ok: boolean; message: string; url?: string }>
}

export interface BridgeClientOptions {
  /** El espacio y la llave de este dispositivo (null: no hay ninguno conectado). */
  server: () => { origin: string; token: string } | null
  enabled: () => boolean
  /** Dirección de cada motor en este equipo («http://127.0.0.1:11434»). */
  engineUrl: (engine: BridgeEngine) => string
  /** Memoria, tarjeta gráfica y disco de este equipo (para que el espacio recomiende un modelo que le vaya bien). */
  hardware?: () => Promise<HardwareInfo | undefined>
  /**
   * Segundos que lleva este equipo sin que nadie toque el teclado ni el ratón. Si prestan varios equipos de la misma
   * cuenta, el espacio usa el que tienes delante.
   */
  idleSeconds?: () => number | undefined
  /** ¿Está instalado aunque no conteste? (LM Studio con el servidor apagado: así el espacio sabe que basta encenderlo.) */
  installed?: (engine: BridgeEngine) => boolean
  /** «Conectar kywai cloud con este PC» encendido (aunque no preste los modelos): la nube puede pedir instalar programas. */
  pc?: () => boolean
  /** Instalar programas que pide la nube (con «Conectar kywai cloud con este PC» encendido). */
  programs?: BridgeProgramOptions
  /** Que la nube use el ratón, el teclado y la pantalla de este equipo (apagado si no se da). */
  computer?: BridgeComputerOptions
  /**
   * Recoger aquí la vuelta de los inicios de sesión del OmniRoute de tu espacio (oauthCatcher.ts). Si `enabled` da true,
   * también es motivo para conectarse con el espacio.
   */
  oauth?: { enabled: () => boolean; lang?: () => string }
  fetch?: typeof fetch
  onState?: (state: BridgeClientState) => void
  /** Esperas entre consultas (para las pruebas). */
  sleep?: (ms: number) => Promise<void>
}

const MAX_BODY = 4 * 1024 * 1024
const FLUSH_MS = 200
const FLUSH_BYTES = 64 * 1024
const ALIVE_MS = 20_000
/** Lo que se espera a que la persona termine de iniciar sesión. */
const OAUTH_WAIT_MS = 10 * 60_000

/** Solo el propio equipo: lo que no sea 127.0.0.1, ::1 o localhost se lleva a 127.0.0.1 con el mismo puerto. */
export function loopbackUrl(raw: string): string | null {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) u.hostname = '127.0.0.1'
  return `${u.protocol}//${u.host}`
}

function obj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Lo que tiene cada motor ahora mismo (sin generar nada). */
export async function probeEngines(engineUrl: (e: BridgeEngine) => string, doFetch: typeof fetch = fetch): Promise<BridgeEngineReport[]> {
  return Promise.all(
    BRIDGE_ENGINES.map(async (engine): Promise<BridgeEngineReport> => {
      const base = loopbackUrl(engineUrl(engine))
      if (!base) return { engine, running: false, models: [] }
      try {
        const path = engine === 'ollama' ? '/api/tags' : '/v1/models'
        const res = await doFetch(`${base}${path}`, { signal: AbortSignal.timeout(2500) })
        if (!res.ok) return { engine, running: false, models: [] }
        const j = obj(await res.json())
        const list = engine === 'ollama' ? j?.models : j?.data
        const models: LocalModel[] = (Array.isArray(list) ? list : [])
          .map((m) => obj(m))
          .filter((m): m is Record<string, unknown> => !!m)
          .filter((m) => engine !== 'lmstudio' || !/embed/i.test(str(m.id)))
          .map((m) => {
            const id = engine === 'ollama' ? str(m.name) || str(m.model) : str(m.id)
            const details = obj(m.details)
            return {
              id,
              label: id,
              ...(typeof m.size === 'number' && m.size > 0 ? { sizeBytes: m.size } : {}),
              ...(str(details?.parameter_size) ? { params: str(details?.parameter_size) } : {})
            }
          })
          .filter((m) => !!m.id)
        return { engine, running: true, models }
      } catch {
        return { engine, running: false, models: [] }
      }
    })
  )
}

/** Petición al motor de este equipo sin límite de tiempo (un modelo grande puede tardar minutos en contestar). */
function localRequest(url: string, method: string, body: string | undefined, signal: AbortSignal, onHead: (status: number) => void, onChunk: (text: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string | number> = body !== undefined ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {}
    const req = request(url, { method, headers, signal }, (res) => {
      onHead(res.statusCode ?? 502)
      res.setEncoding('utf8')
      res.on('data', (c: string) => onChunk(c))
      res.on('end', () => resolve())
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(body)
  })
}

export class BridgeClient {
  private stopped = true
  private state: BridgeClientState = { lending: false, connected: false, engines: [], busy: false }
  /** El espacio no acepta «idleSec» ni «programs» (versión anterior): no se vuelven a mandar. */
  private noIdle = false
  /** Una petición al motor a la vez: un equipo normal no da para más. */
  private slot: Promise<void> = Promise.resolve()
  private readonly doFetch: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private wake: (() => void) | null = null
  private polling: AbortController | null = null
  private again = false

  constructor(private readonly opts: BridgeClientOptions) {
    this.doFetch = opts.fetch ?? fetch
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => {
      const t = setTimeout(r, ms)
      this.wake = () => {
        clearTimeout(t)
        r()
      }
    }))
  }

  current(): BridgeClientState {
    return { ...this.state, engines: [...this.state.engines] }
  }

  private set(patch: Partial<BridgeClientState>): void {
    this.state = { ...this.state, ...patch }
    this.opts.onState?.(this.current())
  }

  start(): void {
    if (!this.stopped) return
    this.stopped = false
    void this.loop()
  }

  stop(): void {
    this.stopped = true
    this.wake?.()
  }

  /** El interruptor cambió o se conectó otro espacio: no esperar a la siguiente vuelta. */
  nudge(): void {
    this.wake?.()
  }

  /** Cambió lo que se presta: se corta la consulta en marcha (puede esperar 25 s) y se manda otra con lo de ahora. */
  refresh(): void {
    this.again = true
    this.polling?.abort()
    this.wake?.()
  }

  private async loop(): Promise<void> {
    let backoff = 5_000
    while (!this.stopped) {
      this.again = false
      const server = this.opts.server()
      const lending = this.opts.enabled()
      const pc = !!this.opts.pc?.()
      const computer = !!this.opts.computer?.enabled()
      const oauth = !!this.opts.oauth?.enabled()
      if ((!lending && !pc && !computer && !oauth) || !server) {
        if (this.state.lending !== lending || this.state.connected || !!this.state.pc !== pc || !!this.state.computer !== computer) this.set({ lending, pc, computer, connected: false, error: undefined })
        await this.sleep(5_000)
        continue
      }
      try {
        // Sin prestar los modelos: no se cuenta ningún motor, así el espacio no le pide nada a ellos.
        const [probed, hardware, programs] = await Promise.all([
          lending ? probeEngines(this.opts.engineUrl, this.doFetch) : Promise.resolve([]),
          this.opts.hardware?.().catch(() => undefined),
          this.opts.programs && !this.noIdle ? this.opts.programs.installed().catch(() => undefined) : Promise.resolve(undefined)
        ])
        const engines = probed.map((e) => (!e.running && this.opts.installed?.(e.engine) ? { ...e, installed: true } : e))
        let idleSec: number | undefined
        try {
          idleSec = this.noIdle ? undefined : this.opts.idleSeconds?.()
        } catch {
          idleSec = undefined
        }
        // Cambió mientras se miraba el equipo: se empieza otra vez con lo de ahora.
        if (this.again) continue
        const polling = (this.polling = new AbortController())
        const send = (withIdle: boolean): Promise<Response> =>
          this.doFetch(`${server.origin}/api/mobile/v1/bridge/poll`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ engines, ...(hardware ? { hardware } : {}), ...(withIdle && typeof idleSec === 'number' ? { idleSec: Math.round(idleSec) } : {}), ...(withIdle && programs ? { programs } : {}), ...(withIdle && computer ? { computer: true } : {}), ...(withIdle && oauth ? { oauth: true } : {}) }),
            signal: AbortSignal.any([AbortSignal.timeout(40_000), polling.signal])
          })
        let res = await send(true)
        // Un espacio con una versión anterior no conoce «idleSec», «programs» o «computer» (400): se dejan de mandar y se
        // repite sin ellos.
        if (res.status === 400 && (typeof idleSec === 'number' || !!programs || computer || oauth)) {
          this.noIdle = true
          res = await send(false)
        }
        if (!res.ok) {
          // 403: el espacio no acepta este dispositivo; 404: versión del espacio sin puente. Se reintenta despacio.
          const slow = res.status === 401 || res.status === 403 || res.status === 404
          this.set({ lending, pc, computer, connected: false, engines, rejected: res.status === 401 || res.status === 403, error: slow ? tr('Tu kywai no acepta todavía los modelos de este equipo ({status})', { status: res.status }) : tr('Tu kywai respondió {status}', { status: res.status }) })
          await this.sleep(slow ? 60_000 : backoff)
          backoff = Math.min(backoff * 2, 60_000)
          continue
        }
        const data = obj(await res.json())
        this.set({ lending, pc, computer, connected: true, engines, rejected: false, error: undefined })
        backoff = 5_000
        const job = obj(data?.job)
        if (job) void this.handle(server, job as unknown as AnyBridgeJob)
      } catch {
        if (this.again) continue
        this.set({ lending, pc, computer, connected: false, error: tr('Sin conexión con tu kywai: se reintenta solo') })
        await this.sleep(backoff)
        backoff = Math.min(backoff * 2, 60_000)
      }
    }
    this.set({ lending: false, connected: false, busy: false })
  }

  private async reply(server: { origin: string; token: string }, id: string, part: BridgeReply): Promise<boolean> {
    try {
      const res = await this.doFetch(`${server.origin}/api/mobile/v1/bridge/reply/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(part),
        signal: AbortSignal.timeout(30_000)
      })
      return res.status !== 410
    } catch {
      return true
    }
  }

  /** Hace una petición del espacio contra el motor de este equipo y le devuelve la respuesta a trozos. */
  async handle(server: { origin: string; token: string }, raw: AnyBridgeJob): Promise<void> {
    if (typeof raw.id !== 'string' || !/^[A-Za-z0-9_-]{6,32}$/.test(raw.id)) return
    if (isInstallJob(raw)) return this.handleInstall(server, raw)
    if (isComputerJob(raw)) return this.handleComputer(server, raw)
    if (isOAuthJob(raw)) return this.handleOAuth(server, raw)
    const job = raw as BridgeJob
    // Con «Prestar los modelos» apagado, el equipo no contesta peticiones a sus motores.
    if (!this.opts.enabled()) {
      await this.reply(server, job.id, { error: tr('Este equipo no presta sus modelos') })
      return
    }
    if (!bridgeAllowed(job.engine, job.method, job.path) || !bridgeBodyAllowed(job.engine, job.path, job.body) || (job.body !== undefined && (typeof job.body !== 'string' || Buffer.byteLength(job.body) > MAX_BODY))) {
      await this.reply(server, job.id, { error: tr('Este equipo no hace esa petición') })
      return
    }
    const ctl = new AbortController()
    const alive = setInterval(() => {
      void this.reply(server, job.id, { alive: true }).then((ok) => {
        if (!ok) ctl.abort()
      })
    }, ALIVE_MS)
    // Las descargas no usan la tarjeta: van aparte y no hacen esperar a las tareas.
    const heavy = job.path !== '/api/pull'
    const previous = heavy ? this.slot : Promise.resolve()
    let release = (): void => {}
    if (heavy) this.slot = new Promise((r) => (release = r))
    try {
      await previous
      if (ctl.signal.aborted) return
      this.set({ busy: true })
      const base = loopbackUrl(this.opts.engineUrl(job.engine))
      if (!base) throw new Error('bad url')
      // Los trozos salen en orden y en grupos (no una petición por cada palabra del modelo).
      let sending: Promise<unknown> = Promise.resolve()
      let buffer = ''
      let timer: NodeJS.Timeout | null = null
      const send = (part: BridgeReply): void => {
        sending = sending.then(async () => {
          if (!(await this.reply(server, job.id, part))) ctl.abort()
        })
      }
      const flush = (): void => {
        if (timer) clearTimeout(timer)
        timer = null
        if (!buffer) return
        const chunk = buffer
        buffer = ''
        send({ chunk })
      }
      await localRequest(
        `${base}${job.path}`,
        job.method,
        job.body,
        ctl.signal,
        (status) => send({ status }),
        (text) => {
          buffer += text
          if (buffer.length >= FLUSH_BYTES) flush()
          else if (!timer) timer = setTimeout(flush, FLUSH_MS)
        }
      )
      flush()
      send({ done: true })
      await sending
      // Un modelo recién bajado: que el espacio lo vea ya, sin esperar a la siguiente consulta (25 s).
      if (!heavy) this.refresh()
    } catch (e) {
      if (ctl.signal.aborted) return
      const code = (e as NodeJS.ErrnoException).code
      const name = BRIDGE_ENGINE_LABEL[job.engine] ?? job.engine
      await this.reply(server, job.id, { error: code === 'ECONNREFUSED' ? tr('{engine} no está encendido en este equipo', { engine: name }) : tr('{engine} cortó la respuesta: {message}', { engine: name, message: (e as Error).message }) })
    } finally {
      clearInterval(alive)
      release()
      this.set({ busy: false })
    }
  }

  /**
   * Instalar un programa que pide la nube (el usuario ya dijo que sí allí). Solo con el equipo conectado y solo lo del
   * catálogo o de un gestor de programas de confianza: lo comprueba aquí otra vez programs.ts antes de nada.
   */
  private async handleInstall(server: { origin: string; token: string }, job: BridgeInstallJob): Promise<void> {
    const programs = this.opts.programs
    if (!programs || !(this.opts.enabled() || this.opts.pc?.()) || !validProgramRef(job.program)) {
      await this.reply(server, job.id, { error: tr('Este equipo no instala ese programa') })
      return
    }
    const alive = setInterval(() => void this.reply(server, job.id, { alive: true }), ALIVE_MS)
    const line = (o: unknown): Promise<boolean> => this.reply(server, job.id, { chunk: `${JSON.stringify(o)}\n` })
    try {
      this.set({ installing: job.program })
      await this.reply(server, job.id, { status: 200 })
      let last = 0
      const r = await programs.install(job.program, (l) => {
        const now = Date.now()
        if (now - last < 1500) return
        last = now
        void line({ step: l.slice(0, 300) })
      })
      await line({ result: r })
      await this.reply(server, job.id, { done: true })
    } catch (e) {
      await this.reply(server, job.id, { chunk: `${JSON.stringify({ error: (e as Error).message.slice(0, 500) })}\n`, done: true })
    } finally {
      clearInterval(alive)
      this.set({ installing: undefined })
      this.refresh()
    }
  }

  /**
   * Una acción de «Tu ordenador» que pide kywai cloud (los permisos ya se pidieron allí). Solo con «Ratón y teclado»
   * encendido; se ve en la ventanita en vivo de este equipo, con su botón Parar. Contesta { result } o { error }.
   */
  private async handleComputer(server: { origin: string; token: string }, job: BridgeComputerJob): Promise<void> {
    const computer = this.opts.computer
    type Call = { name?: unknown; args?: unknown; agentName?: unknown; runId?: unknown; manos?: unknown }
    const call = ((): Call | null => {
      try {
        const v: unknown = Buffer.byteLength(job.call) <= MAX_COMPUTER_CALL ? JSON.parse(job.call) : null
        return v && typeof v === 'object' ? (v as Call) : null
      } catch {
        return null
      }
    })()
    const name = typeof call?.name === 'string' ? call.name : ''
    if (!computer?.enabled() || !call || !/^ordenador_[a-z]{3,12}$/.test(name)) {
      await this.reply(server, job.id, { error: tr('Este equipo no deja que kywai cloud use su ratón y teclado') })
      return
    }
    const args = call.args && typeof call.args === 'object' && !Array.isArray(call.args) ? (call.args as Record<string, unknown>) : {}
    const agentName = typeof call.agentName === 'string' && call.agentName ? call.agentName.slice(0, 60) : 'kywai'
    const runId = typeof call.runId === 'string' && /^[\w:-]{1,80}$/.test(call.runId) ? call.runId : undefined
    const alive = setInterval(() => void this.reply(server, job.id, { alive: true }), ALIVE_MS)
    try {
      await this.reply(server, job.id, { status: 200 })
      let line: string
      try {
        line = JSON.stringify({ result: await computer.run(name, args, { agentName, ...(runId ? { runId } : {}), ...(call.manos === true ? { handsFree: true } : {}) }) })
      } catch (e) {
        line = JSON.stringify({ error: (e as Error).message.slice(0, 1000) })
      }
      // Una captura puede pasar del tamaño de un trozo: se manda en partes.
      const part = 900 * 1024
      for (let i = 0; i < line.length; i += part) {
        if (!(await this.reply(server, job.id, { chunk: line.slice(i, i + part) }))) return
      }
      await this.reply(server, job.id, { chunk: '\n', done: true })
    } finally {
      clearInterval(alive)
    }
  }

  /**
   * Espera aquí la vuelta de un inicio de sesión del OmniRoute de tu espacio (solo las direcciones conocidas de
   * shared/omniRouteOAuth.ts) y se la devuelve al espacio. Contesta una línea JSON: { url } o { error }.
   */
  private async handleOAuth(server: { origin: string; token: string }, job: BridgeOAuthJob): Promise<void> {
    const target = oauthCallbackTarget(job.redirectUri)
    if (!this.opts.oauth?.enabled() || !target || !validOAuthState(job.state)) {
      await this.reply(server, job.id, { error: tr('Este equipo no hace esa petición') })
      return
    }
    const ctl = new AbortController()
    const alive = setInterval(() => {
      void this.reply(server, job.id, { alive: true }).then((ok) => {
        if (!ok) ctl.abort()
      })
    }, ALIVE_MS)
    try {
      await this.reply(server, job.id, { status: 200 })
      let line: string
      try {
        const url = await catchOAuthCallback({
          target,
          state: job.state,
          timeoutMs: OAUTH_WAIT_MS,
          signal: ctl.signal,
          donePage: oauthDonePage(this.opts.oauth.lang?.() ?? 'es', tr('Cuenta conectada'), tr('Vuelve a la pestaña de OmniRoute: kywai ya terminó de conectarla. Esta pestaña se puede cerrar.'))
        })
        line = JSON.stringify({ url })
      } catch (e) {
        line = JSON.stringify({ error: e instanceof OAuthPortBusyError ? 'busy' : (e as Error).name === 'AbortError' ? 'cancelled' : (e as Error).message === 'timeout' ? 'timeout' : 'failed' })
      }
      await this.reply(server, job.id, { chunk: `${line}\n`, done: true })
    } finally {
      clearInterval(alive)
    }
  }
}
