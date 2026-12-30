// Puente con los modelos de tu propio equipo. La app de escritorio conectada a este kywai (sobre todo a kywai cloud,
// que no tiene GPU) puede prestarle su Ollama, LM Studio o Colibri: pregunta aquí cada pocos segundos si hay trabajo
// (POST /api/mobile/v1/bridge/poll, con su llave de dispositivo), lo hace contra su propio motor y devuelve la
// respuesta a trozos (POST /api/mobile/v1/bridge/reply/<id>). La conexión sale siempre del equipo: no se abre ningún
// puerto en su casa. Aquí solo se piden las rutas de BRIDGE_ROUTES; el equipo comprueba lo mismo por su cuenta
// (bridgeClient.ts), así que por el puente no viaja nada que no sea una petición al modelo.
import { randomBytes } from 'node:crypto'
import type { LocalModel } from '@shared/types'
import { isBridgeEngine, type BridgeEngine } from '@shared/localEngines'
import { isAdvisorModel, type HardwareInfo } from '@shared/modelAdvisor'
import { blendSeconds, type PcWork } from '@shared/pcPower'

/** Lo único que se puede pedir a un motor por el puente (método y ruta exactos). */
export const BRIDGE_ROUTES: Record<BridgeEngine, readonly string[]> = {
  // /api/pull solo para los modelos que kywai recomienda (ver bridgeBodyAllowed): así se descarga desde la nube el modelo
  // que le va bien al equipo, sin dejar que se baje cualquier cosa.
  ollama: ['GET /api/tags', 'POST /api/chat', 'POST /api/pull'],
  lmstudio: ['GET /v1/models', 'POST /v1/chat/completions'],
  colibri: ['GET /v1/models', 'POST /v1/chat/completions'],
  // OmniRoute para Hermes: su lista de modelos y conversar (como LM Studio). Ni su panel ni sus claves.
  omniroute: ['GET /v1/models', 'POST /v1/chat/completions']
}

export function bridgeAllowed(engine: unknown, method: unknown, path: unknown): boolean {
  return isBridgeEngine(engine) && typeof method === 'string' && typeof path === 'string' && BRIDGE_ROUTES[engine].includes(`${method} ${path}`)
}

/** Lo que va dentro de la petición también cuenta: una descarga solo puede ser de un modelo recomendado. */
export function bridgeBodyAllowed(engine: unknown, path: unknown, body: unknown): boolean {
  if (engine !== 'ollama' || path !== '/api/pull') return true
  if (typeof body !== 'string') return false
  try {
    const j = JSON.parse(body) as Record<string, unknown>
    return !!j && typeof j === 'object' && isAdvisorModel(j.model) && Object.keys(j).every((k) => k === 'model' || k === 'stream')
  } catch {
    return false
  }
}

/** Lo que dice el equipo de cada motor en cada consulta. */
export interface BridgeEngineReport {
  engine: BridgeEngine
  running: boolean
  models: LocalModel[]
  /** Instalado pero apagado (LM Studio con su servidor parado): el PC puede encenderlo. */
  installed?: boolean
}

export interface BridgeJob {
  id: string
  engine: BridgeEngine
  method: 'GET' | 'POST'
  path: string
  body?: string
}

/**
 * Instalar un programa en el equipo (programCatalog.ts): solo va el identificador; el equipo mira por su cuenta que esté
 * en el catálogo (o en el gestor de paquetes de confianza de su sistema) y lo instala con su orden oficial. Contesta con
 * el avance y el resultado en líneas JSON.
 */
export interface BridgeInstallJob {
  id: string
  kind: 'install'
  program: string
}

/**
 * «Tu ordenador» desde kywai cloud (computerControl.ts): una acción en la pantalla del equipo (ver ventanas, pulsar,
 * escribir…). `call` es JSON con la herramienta, sus argumentos, el agente y la ejecución. Los permisos ya se pidieron en
 * la nube; el equipo solo lo hace si la persona encendió «Ratón y teclado» en ⚙ → Este PC, y lo enseña en su ventanita
 * con el botón Parar. Contesta con una línea JSON: { result } o { error }.
 */
export interface BridgeComputerJob {
  id: string
  kind: 'computer'
  call: string
}

/**
 * La extensión de kywai en el navegador de la persona (remoteBrowser.ts): una acción en sus pestañas permitidas. `call`
 * es JSON con la herramienta, sus argumentos y el agente. La extensión comprueba por su cuenta el interruptor general y
 * los sitios permitidos, y contesta con una línea JSON: { result } o { error }.
 */
export interface BridgeBrowserJob {
  id: string
  kind: 'browser'
  call: string
}

/**
 * Recoger en el equipo la vuelta de un inicio de sesión del OmniRoute del espacio (shared/omniRouteOAuth.ts): el equipo
 * escucha un rato en ese puerto y ruta de su 127.0.0.1 y contesta con una línea JSON: { url } o { error }.
 */
export interface BridgeOAuthJob {
  id: string
  kind: 'oauth'
  redirectUri: string
  state: string
}

export type AnyBridgeJob = BridgeJob | BridgeInstallJob | BridgeComputerJob | BridgeBrowserJob | BridgeOAuthJob

/** Un equipo con «Ratón y teclado» encendido: su id, su nombre y su sistema («win32», «darwin», «linux»). */
export interface ComputerDeviceInfo {
  id: string
  name: string
  platform?: string
}

/** «Windows», «Mac» o «Linux» para el sistema de un equipo. */
export function platformName(platform?: string): string {
  return platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'Mac' : platform === 'linux' ? 'Linux' : ''
}

/**
 * El equipo que nombra la persona («mi Windows», «el MacBook», «PC-Salon»): por su nombre o, si no, por su sistema.
 * null si no hay ninguno o la descripción vale para varios.
 */
export function matchComputer(list: ComputerDeviceInfo[], query: string): ComputerDeviceInfo | null {
  const norm = (v: string): string =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\.local$/, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const q = norm(query)
  if (!q) return null
  const byId = list.find((d) => d.id === query)
  if (byId) return byId
  const exact = list.filter((d) => norm(d.name) === q)
  if (exact.length === 1) return exact[0]
  const named = list.filter((d) => norm(d.name).includes(q) || q.includes(norm(d.name)))
  if (named.length === 1) return named[0]
  const words = q.split(/[^a-z0-9]+/)
  const want = words.some((w) => ['windows', 'win', 'pc'].includes(w)) ? 'win32' : words.some((w) => ['mac', 'macbook', 'imac', 'macmini', 'macos', 'mini'].includes(w)) ? 'darwin' : words.includes('linux') ? 'linux' : ''
  if (!want) return null
  const bySystem = (named.length ? named : list).filter((d) => d.platform === want)
  return bySystem.length === 1 ? bySystem[0] : bySystem.length > 1 ? (bySystem.find((d) => named.includes(d)) ?? bySystem[0]) : null
}

/** Lo más grande que se manda al equipo en una acción del ordenador. */
export const MAX_COMPUTER_CALL = 64 * 1024

export function isComputerJob(job: unknown): job is BridgeComputerJob {
  return !!job && typeof job === 'object' && (job as BridgeComputerJob).kind === 'computer' && typeof (job as BridgeComputerJob).call === 'string'
}

export function isOAuthJob(job: unknown): job is BridgeOAuthJob {
  return !!job && typeof job === 'object' && (job as BridgeOAuthJob).kind === 'oauth' && typeof (job as BridgeOAuthJob).redirectUri === 'string' && typeof (job as BridgeOAuthJob).state === 'string'
}

export function isInstallJob(job: unknown): job is BridgeInstallJob {
  return !!job && typeof job === 'object' && (job as BridgeInstallJob).kind === 'install' && typeof (job as BridgeInstallJob).program === 'string'
}

/** Un trozo de la respuesta que manda el equipo. */
export interface BridgeReply {
  /** Código HTTP del motor (va en el primer trozo). */
  status?: number
  chunk?: string
  done?: boolean
  /** El equipo no pudo hacer la petición (motor apagado, ruta no permitida…). */
  error?: string
  /** «Sigo con ello»: un modelo grande puede tardar minutos en contestar. */
  alive?: boolean
}

export interface BridgeDeviceInfo {
  id: string
  name: string
  engines: BridgeEngineReport[]
  /** Memoria, tarjeta gráfica y disco del equipo (para recomendar un modelo que le vaya bien). */
  hardware?: HardwareInfo
  seenAt: number
  /**
   * Cuándo lo usó la persona por última vez (teclado o ratón en ese equipo, según la app). Con varios equipos prestando
   * a la vez, manda el que se está usando: el MacBook en el que escribes, no el PC que quedó encendido en casa.
   */
  activeAt?: number
}

/** Cabeceras de la respuesta de un trabajo: qué equipo lo recogió (id y nombre con encodeURIComponent). */
export const DEVICE_ID_HEADER = 'x-kywai-device-id'
export const DEVICE_NAME_HEADER = 'x-kywai-device-name'

/** Sin noticias del equipo en este tiempo, se da por desconectado (consulta cada 25 s como mucho). */
export const DEVICE_TTL_MS = 45_000
/** Lo que espera una consulta antes de volver sin trabajo. */
export const POLL_WAIT_MS = 25_000
/** Sin ningún trozo (ni «sigo con ello») de una petición en este tiempo, se da por perdida. */
export const JOB_SILENCE_MS = 60_000
const MAX_QUEUE = 8
const MAX_BODY_TO_DEVICE = 4 * 1024 * 1024

export class BridgeOfflineError extends Error {
  /** Como «conexión rechazada»: los lectores de los motores lo toman por «apagado». */
  readonly code = 'ECONNREFUSED'
}

/** De qué tipo es un trabajo del puente (para medir lo que tarda cada equipo y repartir). Las charlas con un modelo no cuentan. */
export function jobWork(job: AnyBridgeJob): PcWork | null {
  return isInstallJob(job) ? 'instalar' : null
}

/** Lo que se cuenta de cada equipo conectado en «/equipos» y en Ajustes. */
export interface BridgeDeviceOverview {
  id: string
  name: string
  hardware?: HardwareInfo
  /** Motores encendidos. */
  engines: BridgeEngine[]
  /** Programas del catálogo que tiene instalados. */
  programs: string[]
  /** Trabajos suyos sin terminar ahora mismo. */
  pending: number
  /** Segundos medidos por tipo de trabajo. */
  seconds: Partial<Record<PcWork, number>>
  /** Es el que la persona usa ahora. */
  inUse: boolean
}

interface Pending {
  job: AnyBridgeJob
  /** Cuándo lo recogió el equipo (para medir lo que tardó). */
  handedAt?: number
  deviceId: string
  controller?: ReadableStreamDefaultController<Uint8Array>
  head?: { resolve: (r: Response) => void; reject: (e: Error) => void }
  timer: NodeJS.Timeout
  handed: boolean
  /** El equipo contestó con un error dentro de las líneas (una instalación): no cuenta para medir lo que tarda. */
  failed?: boolean
}

interface Device extends BridgeDeviceInfo {
  queue: AnyBridgeJob[]
  /** Segundos que tarda en cada tipo de trabajo (medidos aquí, al terminar cada uno). */
  stats: Partial<Record<PcWork, number>>
  idleSec?: number
  programs?: string[]
  /** Deja que kywai cloud use su ratón, teclado y pantalla («Tu ordenador»). */
  computer?: boolean
  /** Sabe recoger la vuelta de un inicio de sesión de OmniRoute (apps desde la 1.367.0 y la extensión del navegador). */
  oauth?: boolean
  /** Es la extensión del navegador (no presta modelos ni cuenta como equipo): no entra en el reparto de trabajo. */
  ext?: boolean
  /** La extensión tiene encendido «Dejar que los agentes usen este navegador». */
  browser?: boolean
  waiter?: (job: AnyBridgeJob | null) => void
}

export class DeviceBridge {
  private readonly devices = new Map<string, Device>()
  private readonly pending = new Map<string, Pending>()
  private readonly encoder = new TextEncoder()

  constructor(private readonly now: () => number = Date.now) {}

  /**
   * El equipo que presta ahora sus modelos, o null. Con varios conectados, el que la persona usó más recientemente
   * (activeAt); a igualdad, el último que consultó.
   */
  device(): BridgeDeviceInfo | null {
    // Un equipo conectado solo por «Manos libres» no presta modelos (no cuenta ningún motor): va detrás de los que sí.
    const best = this.pick((d) => this.online(d) && d.engines.length > 0) ?? this.pick((d) => this.online(d))
    return best ? { id: best.id, name: best.name, engines: best.engines, ...(best.hardware ? { hardware: best.hardware } : {}), seenAt: best.seenAt, ...(best.activeAt ? { activeAt: best.activeAt } : {}) } : null
  }

  /** Los equipos conectados ahora mismo, el que se usa primero. */
  connected(): BridgeDeviceInfo[] {
    return this.hosts()
      .filter((d) => this.online(d))
      .sort((a, b) => this.rank(b) - this.rank(a) || b.seenAt - a.seenAt)
      .map((d) => ({ id: d.id, name: d.name, engines: d.engines, seenAt: d.seenAt, ...(d.activeAt ? { activeAt: d.activeAt } : {}) }))
  }

  private rank(d: Device): number {
    return d.activeAt ?? d.seenAt
  }

  /** De los equipos que cumplen `ok`, el que se usa ahora (el de activeAt más reciente). */
  private pick(ok: (d: Device) => boolean): Device | null {
    let best: Device | null = null
    for (const d of this.hosts()) {
      if (!ok(d)) continue
      if (!best || this.rank(d) > this.rank(best) || (this.rank(d) === this.rank(best) && d.seenAt > best.seenAt)) best = d
    }
    return best
  }

  /** Lo que sabe del motor en el equipo que presta (null: no hay ninguno conectado). */
  engine(engine: BridgeEngine): (BridgeEngineReport & { device: string }) | null {
    const d = this.device()
    if (!d?.engines.length) return null
    const r = d.engines.find((e) => e.engine === engine)
    return { engine, running: !!r?.running, models: r?.models ?? [], ...(r?.installed ? { installed: true } : {}), device: d.name }
  }

  /** Los equipos de verdad (con la app de escritorio): sin las extensiones del navegador. */
  private hosts(): Device[] {
    return [...this.devices.values()].filter((d) => !d.ext)
  }

  private online(d: Device): boolean {
    return this.now() - d.seenAt < DEVICE_TTL_MS
  }

  /**
   * Consulta del equipo: guarda lo que dice de sus motores y espera un trabajo (hasta POLL_WAIT_MS). Devuelve null si no
   * hay nada. `onClose` se llama si la consulta se corta antes (para no dar el trabajo a una conexión muerta).
   */
  poll(id: string, name: string, engines: BridgeEngineReport[], wait = POLL_WAIT_MS, hardware?: HardwareInfo, idleSec?: number): { job: Promise<AnyBridgeJob | null>; cancel: () => void } {
    let d = this.devices.get(id)
    // Un equipo que vuelve después de estar desconectado cuenta como recién abierto (lo acaba de encender o abrir).
    const fresh = !d || !this.online(d)
    if (!d) {
      d = { id, name, engines, seenAt: this.now(), queue: [], stats: {} }
      this.devices.set(id, d)
    }
    // Cuándo lo usó la persona: lo que dice la app (segundos sin tocar teclado ni ratón) o, con una app antigua que no lo
    // dice, cuando se conectó (así gana el último equipo que se abrió).
    const idle = typeof idleSec === 'number' && Number.isFinite(idleSec) && idleSec >= 0 ? Math.min(idleSec, 30 * 86_400) : undefined
    d.idleSec = idle
    if (idle !== undefined) {
      const at = this.now() - idle * 1000
      d.activeAt = fresh ? at : Math.max(d.activeAt ?? 0, at)
    } else if (fresh) d.activeAt = this.now()
    d.name = name
    d.engines = engines
    if (hardware) d.hardware = hardware
    d.seenAt = this.now()
    // Una consulta nueva sustituye a la anterior de este equipo (que vuelve sin trabajo).
    d.waiter?.(null)
    d.waiter = undefined
    const next = d.queue.shift()
    if (next) {
      this.markHanded(next.id)
      return { job: Promise.resolve(next), cancel: () => {} }
    }
    const dev = d
    let timer: NodeJS.Timeout | undefined
    const job = new Promise<AnyBridgeJob | null>((resolve) => {
      const done = (j: AnyBridgeJob | null): void => {
        if (timer) clearTimeout(timer)
        if (dev.waiter === done) dev.waiter = undefined
        resolve(j)
      }
      dev.waiter = done
      timer = setTimeout(() => done(null), wait)
      timer.unref?.()
    })
    return {
      job: job.then((j) => {
        if (j) this.markHanded(j.id)
        return j
      }),
      cancel: () => {
        // Se cortó la consulta: el trabajo que se le iba a dar vuelve a la cola.
        const w = dev.waiter
        if (w) {
          dev.waiter = undefined
          w(null)
        }
      }
    }
  }

  private markHanded(jobId: string): void {
    const p = this.pending.get(jobId)
    if (p) {
      p.handed = true
      p.handedAt ??= this.now()
    }
  }

  /** Los programas del catálogo que dice tener el equipo (programCatalog.ts), ya validados. */
  setPrograms(deviceId: string, programs: string[] | undefined): void {
    const d = this.devices.get(deviceId)
    if (!d) return
    if (programs) d.programs = programs
    else delete d.programs
  }

  /** El equipo dice si deja que la nube use su ratón y teclado (las apps antiguas no lo dicen: no). */
  setComputer(deviceId: string, on: boolean): void {
    const d = this.devices.get(deviceId)
    if (!d) return
    if (on) d.computer = true
    else delete d.computer
  }

  /** El equipo dice si sabe recoger inicios de sesión para OmniRoute (las apps antiguas no lo dicen: no). */
  setOAuth(deviceId: string, on: boolean): void {
    const d = this.devices.get(deviceId)
    if (!d) return
    if (on) d.oauth = true
    else delete d.oauth
  }

  /** Los equipos y extensiones del navegador conectados que saben recoger un inicio de sesión, el que se usa primero. */
  oauthDevices(): string[] {
    return [...this.devices.values()]
      .filter((d) => this.online(d) && d.oauth === true)
      .sort((a, b) => this.rank(b) - this.rank(a) || b.seenAt - a.seenAt)
      .map((d) => d.id)
  }

  /**
   * Pide al equipo que espere la vuelta de un inicio de sesión (redirectUri ya validada con oauthCallbackTarget).
   * Responde una línea JSON: { url } o { error }. Mientras espera, el equipo manda «sigo con ello».
   */
  oauth(deviceId: string, redirectUri: string, state: string, signal?: AbortSignal): Promise<Response> {
    if (signal?.aborted) return Promise.reject(Object.assign(new Error('Cancelada'), { name: 'AbortError' }))
    const d = this.devices.get(deviceId)
    if (!d || !this.online(d) || d.oauth !== true) return Promise.reject(new BridgeOfflineError('Tu equipo no está conectado'))
    if (d.queue.length >= MAX_QUEUE) return Promise.reject(new Error('Tu equipo tiene demasiadas peticiones en cola'))
    const job: BridgeOAuthJob = { id: randomBytes(9).toString('base64url'), kind: 'oauth', redirectUri, state }
    return new Promise<Response>((resolve, reject) => {
      const p: Pending = { job, deviceId: d.id, head: { resolve, reject }, timer: setTimeout(() => {}, 0), handed: false }
      this.pending.set(job.id, p)
      this.touch(p)
      signal?.addEventListener('abort', () => this.fail(p, Object.assign(new Error('Cancelada'), { name: 'AbortError' })), { once: true })
      if (d.waiter) {
        const w = d.waiter
        d.waiter = undefined
        w(job)
      } else d.queue.push(job)
    })
  }

  /**
   * Consulta de la extensión del navegador: igual que `poll`, pero no cuenta como equipo (sin modelos, ni «Tu ordenador»).
   * `on`: tiene encendido «Dejar que los agentes usen este navegador».
   */
  pollBrowser(id: string, name: string, on: boolean, wait = POLL_WAIT_MS): ReturnType<DeviceBridge['poll']> {
    const out = this.poll(id, name, [], wait)
    const d = this.devices.get(id)
    if (d) {
      d.ext = true
      if (on) d.browser = true
      else delete d.browser
    }
    return out
  }

  /** Los navegadores con la extensión conectada y encendida ahora, el último que consultó primero. */
  browserDevices(): ComputerDeviceInfo[] {
    return [...this.devices.values()]
      .filter((d) => d.ext && d.browser === true && this.online(d))
      .sort((a, b) => b.seenAt - a.seenAt)
      .map((d) => ({ id: d.id, name: d.name }))
  }

  /** Una acción en el navegador de la persona (`deviceId`, o el último conectado). Responde una línea JSON: { result } o { error }. */
  browser(call: string, deviceId?: string, signal?: AbortSignal): Promise<Response> {
    if (Buffer.byteLength(call) > MAX_COMPUTER_CALL) return Promise.reject(new Error('La acción es demasiado grande para mandarla a tu navegador'))
    if (signal?.aborted) return Promise.reject(Object.assign(new Error('Cancelada'), { name: 'AbortError' }))
    const list = this.browserDevices()
    const info = (deviceId ? list.find((x) => x.id === deviceId) : undefined) ?? list[0]
    const d = info ? this.devices.get(info.id) : undefined
    if (!d) return Promise.reject(new BridgeOfflineError('Tu navegador no está conectado con la extensión de kywai encendida'))
    if (d.queue.length >= MAX_QUEUE) return Promise.reject(new Error('Tu navegador tiene demasiadas peticiones en cola'))
    const job: BridgeBrowserJob = { id: randomBytes(9).toString('base64url'), kind: 'browser', call }
    return new Promise<Response>((resolve, reject) => {
      const p: Pending = { job, deviceId: d.id, head: { resolve, reject }, timer: setTimeout(() => {}, 0), handed: false }
      this.pending.set(job.id, p)
      this.touch(p)
      signal?.addEventListener('abort', () => this.fail(p, Object.assign(new Error('Cancelada'), { name: 'AbortError' })), { once: true })
      if (d.waiter) {
        const w = d.waiter
        d.waiter = undefined
        w(job)
      } else d.queue.push(job)
    })
  }

  /** Los equipos cuyo ratón y teclado puede usar la nube ahora, el que se usa primero (nombre y sistema). */
  computerDevices(): ComputerDeviceInfo[] {
    return this.hosts()
      .filter((d) => this.online(d) && d.computer === true)
      .sort((a, b) => this.rank(b) - this.rank(a) || b.seenAt - a.seenAt)
      .map((d) => ({ id: d.id, name: d.name, ...(d.hardware?.platform ? { platform: d.hardware.platform } : {}) }))
  }

  /**
   * El equipo donde se hace una acción de «Tu ordenador»: `prefer` (el equipo desde el que escribe la persona) si puede;
   * si no, el que se usa ahora (si hay varios). null: ninguno con «Ratón y teclado» encendido.
   */
  computerDevice(prefer?: string): ComputerDeviceInfo | null {
    const list = this.computerDevices()
    return (prefer ? list.find((d) => d.id === prefer) : undefined) ?? list[0] ?? null
  }

  /** Una acción de «Tu ordenador» en el equipo (`deviceId`, o el que elige computerDevice). Responde una línea JSON: { result } o { error }. */
  computer(call: string, deviceId?: string, signal?: AbortSignal): Promise<Response> {
    if (Buffer.byteLength(call) > MAX_COMPUTER_CALL) return Promise.reject(new Error('La acción es demasiado grande para mandarla a tu equipo'))
    if (signal?.aborted) return Promise.reject(Object.assign(new Error('Cancelada'), { name: 'AbortError' }))
    const info = this.computerDevice(deviceId)
    const d = info && (!deviceId || info.id === deviceId) ? this.devices.get(info.id) : undefined
    if (!d) return Promise.reject(new BridgeOfflineError('Tu PC no está conectado con «Ratón y teclado» encendido'))
    if (d.queue.length >= MAX_QUEUE) return Promise.reject(new Error('Tu equipo tiene demasiadas peticiones en cola'))
    const job: BridgeComputerJob = { id: randomBytes(9).toString('base64url'), kind: 'computer', call }
    return new Promise<Response>((resolve, reject) => {
      const p: Pending = { job, deviceId: d.id, head: { resolve, reject }, timer: setTimeout(() => {}, 0), handed: false }
      this.pending.set(job.id, p)
      this.touch(p)
      signal?.addEventListener('abort', () => this.fail(p, Object.assign(new Error('Cancelada'), { name: 'AbortError' })), { once: true })
      if (d.waiter) {
        const w = d.waiter
        d.waiter = undefined
        w(job)
      } else d.queue.push(job)
    })
  }

  /** Trabajos sin terminar de un equipo (en su cola o haciéndose). */
  private pendingOn(deviceId: string): number {
    let n = 0
    for (const p of this.pending.values()) if (p.deviceId === deviceId && jobWork(p.job)) n++
    return n
  }

  /** Todos los equipos conectados, con lo que hacen, lo que tienen en marcha y lo que tardan (para «/equipos»). */
  overview(): BridgeDeviceOverview[] {
    const using = this.device()?.id
    return this.hosts()
      .filter((d) => this.online(d))
      .sort((a, b) => this.rank(b) - this.rank(a) || b.seenAt - a.seenAt)
      .map((d) => ({
        id: d.id,
        name: d.name,
        ...(d.hardware ? { hardware: d.hardware } : {}),
        engines: d.engines.filter((e) => e.running).map((e) => e.engine),
        programs: [...(d.programs ?? [])],
        pending: this.pendingOn(d.id),
        seconds: { ...d.stats },
        inUse: d.id === using
      }))
  }

  /** Un trozo de respuesta del equipo. false: esa petición ya no existe (el equipo debe dejarla). */
  reply(deviceId: string, jobId: string, part: BridgeReply): boolean {
    const p = this.pending.get(jobId)
    if (!p || p.deviceId !== deviceId) return false
    const d = this.devices.get(deviceId)
    if (d) d.seenAt = this.now()
    this.touch(p)
    if (part.error !== undefined) {
      this.fail(p, new Error(part.error.slice(0, 300) || 'Tu equipo no pudo hacer la petición'))
      return true
    }
    if (part.status !== undefined && p.head) this.open(p, part.status)
    if (part.chunk) {
      if (p.head) this.open(p, 200)
      if (part.chunk.startsWith('{"error"')) p.failed = true
      p.controller?.enqueue(this.encoder.encode(part.chunk))
    }
    if (part.done) {
      if (p.head) this.open(p, 200)
      this.finish(p, true)
      try {
        p.controller?.close()
      } catch {
        /* ya cerrado */
      }
    }
    return true
  }

  private open(p: Pending, status: number): void {
    const head = p.head
    if (!head) return
    p.head = undefined
    const stream = new ReadableStream<Uint8Array>({
      start: (c) => {
        p.controller = c
      },
      cancel: () => this.finish(p)
    })
    const ok = Number.isInteger(status) && status >= 200 && status <= 599 ? status : 502
    // Qué equipo recogió el trabajo (el nombre, sin acentos rotos): quien lo pidió lo necesita para las correcciones y los avisos.
    const dev = this.devices.get(p.deviceId)
    head.resolve(new Response(stream, { status: ok, headers: { 'content-type': 'application/json', [DEVICE_ID_HEADER]: p.deviceId, ...(dev ? { [DEVICE_NAME_HEADER]: encodeURIComponent(dev.name) } : {}) } }))
  }

  private touch(p: Pending): void {
    clearTimeout(p.timer)
    p.timer = setTimeout(() => this.fail(p, new BridgeOfflineError('Se perdió la conexión con tu equipo')), JOB_SILENCE_MS)
    p.timer.unref?.()
  }

  private fail(p: Pending, e: Error): void {
    this.finish(p)
    if (p.head) {
      p.head.reject(e)
      p.head = undefined
    } else {
      try {
        p.controller?.error(e)
      } catch {
        /* ya cerrado */
      }
    }
  }

  private finish(p: Pending, ok = false): void {
    clearTimeout(p.timer)
    if (!this.pending.delete(p.job.id)) return
    const d = this.devices.get(p.deviceId)
    if (d) d.queue = d.queue.filter((j) => j.id !== p.job.id)
    // Lo que tardó de verdad (desde que lo recogió): así el reparto siguiente sabe cuánto da de sí este equipo.
    const work = jobWork(p.job)
    if (ok && d && work && p.handedAt && !p.failed) d.stats[work] = blendSeconds(d.stats[work], (this.now() - p.handedAt) / 1000)
  }

  /**
   * Pide algo al motor del equipo que presta sus modelos. Devuelve una Response como la de fetch (el cuerpo llega a
   * trozos). Sin equipo conectado, o sin ese motor encendido en él, falla con BridgeOfflineError.
   */
  fetch(engine: BridgeEngine, path: string, init: { method?: 'GET' | 'POST'; body?: string; signal?: AbortSignal } = {}): Promise<Response> {
    const method = init.method ?? 'GET'
    if (!bridgeAllowed(engine, method, path) || !bridgeBodyAllowed(engine, path, init.body)) return Promise.reject(new Error(`Ruta no permitida por el puente: ${method} ${path}`))
    if (init.body && Buffer.byteLength(init.body) > MAX_BODY_TO_DEVICE) return Promise.reject(new Error('La petición es demasiado grande para mandarla a tu equipo'))
    if (init.signal?.aborted) return Promise.reject(Object.assign(new Error('Cancelada'), { name: 'AbortError' }))
    const info = this.device()
    const d = info ? this.devices.get(info.id) : undefined
    if (!d) return Promise.reject(new BridgeOfflineError('Tu equipo no está conectado'))
    if (d.queue.length >= MAX_QUEUE) return Promise.reject(new Error('Tu equipo tiene demasiadas peticiones en cola'))
    const job: BridgeJob = { id: randomBytes(9).toString('base64url'), engine, method, path, ...(init.body !== undefined ? { body: init.body } : {}) }
    return new Promise<Response>((resolve, reject) => {
      const p: Pending = { job, deviceId: d.id, head: { resolve, reject }, timer: setTimeout(() => {}, 0), handed: false }
      this.pending.set(job.id, p)
      this.touch(p)
      init.signal?.addEventListener(
        'abort',
        () => this.fail(p, Object.assign(new Error('Cancelada'), { name: 'AbortError' })),
        { once: true }
      )
      if (d.waiter) {
        const w = d.waiter
        d.waiter = undefined
        w(job)
      } else d.queue.push(job)
    })
  }

  /**
   * Instala un programa en un equipo conectado (el que se nombra o, si no, el que se usa ahora). Devuelve una Response
   * cuyo cuerpo son líneas JSON con el avance y el resultado ({ step } … { result: { ok, message } }).
   */
  install(program: string, deviceId?: string, signal?: AbortSignal): Promise<Response> {
    if (!/^[a-z0-9][\w.:+@/-]{0,120}$/i.test(program)) return Promise.reject(new Error('Programa no válido'))
    const using = this.device()
    const d = deviceId ? this.devices.get(deviceId) : using ? this.devices.get(using.id) : undefined
    if (!d || !this.online(d)) return Promise.reject(new BridgeOfflineError('Tu equipo no está conectado'))
    if (d.queue.length >= MAX_QUEUE) return Promise.reject(new Error('Tu equipo tiene demasiadas peticiones en cola'))
    const job: BridgeInstallJob = { id: randomBytes(9).toString('base64url'), kind: 'install', program }
    return new Promise<Response>((resolve, reject) => {
      const p: Pending = { job, deviceId: d.id, head: { resolve, reject }, timer: setTimeout(() => {}, 0), handed: false }
      this.pending.set(job.id, p)
      this.touch(p)
      signal?.addEventListener('abort', () => this.fail(p, Object.assign(new Error('Cancelada'), { name: 'AbortError' })), { once: true })
      if (d.waiter) {
        const w = d.waiter
        d.waiter = undefined
        w(job)
      } else d.queue.push(job)
    })
  }

  /** El equipo conectado con ese nombre o id (sin distinguir mayúsculas), o null. */
  findDevice(nameOrId: string): BridgeDeviceInfo | null {
    const q = nameOrId.trim().toLowerCase()
    if (!q) return null
    const list = this.hosts().filter((d) => this.online(d))
    const d = list.find((x) => x.id === nameOrId || x.name.toLowerCase() === q) ?? list.find((x) => x.name.toLowerCase().includes(q))
    return d ? { id: d.id, name: d.name, engines: d.engines, seenAt: d.seenAt } : null
  }

  /** El equipo dejó de estar autorizado (se quitó en Ajustes o en Mi cuenta → Seguridad). */
  forget(deviceId: string): void {
    const d = this.devices.get(deviceId)
    if (!d) return
    d.waiter?.(null)
    this.devices.delete(deviceId)
    for (const p of [...this.pending.values()]) if (p.deviceId === deviceId) this.fail(p, new BridgeOfflineError('Tu equipo se desconectó'))
  }
}

/** Valida lo que manda el equipo sobre sus motores (lo que no encaja se descarta). */
export function parseEngineReports(input: unknown): BridgeEngineReport[] {
  if (!Array.isArray(input)) return []
  const out: BridgeEngineReport[] = []
  for (const raw of input.slice(0, 6)) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    if (!isBridgeEngine(r.engine) || out.some((o) => o.engine === r.engine)) continue
    const models: LocalModel[] = []
    for (const m of Array.isArray(r.models) ? r.models.slice(0, 200) : []) {
      if (!m || typeof m !== 'object') continue
      const mm = m as Record<string, unknown>
      const id = typeof mm.id === 'string' ? mm.id.trim().slice(0, 200) : ''
      if (!id || !/^[\w.:\-/@]+$/.test(id)) continue
      const label = typeof mm.label === 'string' && mm.label.trim() ? mm.label.trim().slice(0, 120) : id
      const sizeBytes = typeof mm.sizeBytes === 'number' && Number.isFinite(mm.sizeBytes) && mm.sizeBytes > 0 ? mm.sizeBytes : undefined
      const params = typeof mm.params === 'string' ? mm.params.slice(0, 40) : undefined
      const quantization = typeof mm.quantization === 'string' ? mm.quantization.slice(0, 40) : undefined
      models.push({ id, label, ...(sizeBytes ? { sizeBytes } : {}), ...(params ? { params } : {}), ...(quantization ? { quantization } : {}) })
    }
    out.push({ engine: r.engine, running: r.running === true, models, ...(r.installed === true ? { installed: true } : {}) })
  }
  return out
}

/** El puente de este kywai (uno por proceso). */
export const deviceBridge = new DeviceBridge()

/** En kywai cloud los modelos locales siempre van por el puente (el espacio no tiene GPU ni motores propios). */
export function bridgeActive(): boolean {
  return process.env['KYWAI_CLOUD'] === '1'
}
