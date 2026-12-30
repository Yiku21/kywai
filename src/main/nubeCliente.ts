// «Usar kywai Cloud en esta app» (Ajustes → General → Tus datos), solo en la app de escritorio (Tauri).
// La app de escritorio pasa a ser una ventana a tu espacio en la nube: el núcleo de este equipo sigue encendido (para
// volver y para «Pasar a kywai cloud»), pero la ventana abre `<id>.nube.kywai.app`. Se recuerda en
// `nube-cliente.json` de la carpeta de datos: la ventana en Rust (src-tauri/src/lib.rs) lo lee al arrancar.
//
// Dos caminos: con mudanza (mudanzaEnvio.ts lleva chats, proyectos, agentes y ajustes y al acabar da la dirección del
// espacio) o sin nada que llevar: aquí se enlaza el equipo con la cuenta (código corto, confirmar en Mi cuenta, como
// «Usar kywai cloud») solo para saber la dirección del espacio.
import { cloudSpaceOrigin } from './clientConfig'
import type { NubeClienteEstado } from '@shared/types'

const CODE_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/
const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/

/**
 * Cómo quiere iniciar sesión la persona en Mi cuenta (pantalla «Inicia sesión» de la primera vez): con Google, con
 * Microsoft o con su correo ya escrito. Mi cuenta lo usa para saltarse un paso; sin pista, enseña su pantalla de siempre.
 */
export interface NubeClientePista {
  con?: 'google' | 'azure'
  correo?: string
}

/** La pista en la dirección de Mi cuenta (`&con=google` o `&correo=…`), o '' si no vale. */
export function pistaEnlace(pista: unknown): string {
  if (!pista || typeof pista !== 'object') return ''
  const { con, correo } = pista as Record<string, unknown>
  if (con === 'google' || con === 'azure') return `&con=${con}`
  if (typeof correo === 'string' && correo.length <= 254 && EMAIL_RE.test(correo.trim())) return `&correo=${encodeURIComponent(correo.trim())}`
  return ''
}
const SECRET_RE = /^[A-Za-z0-9_-]{40,64}$/

/** Un pase de Mi cuenta para entrar en el espacio (`/entrar-equipo?t=…`), y nada más. */
function validEnter(value: unknown, portal: string): value is string {
  const prefix = `${portal}/entrar-equipo?t=`
  return typeof value === 'string' && value.startsWith(prefix) && SECRET_RE.test(value.slice(prefix.length))
}

/** El archivo con el espacio que abre la ventana. La ventana en Rust lee el mismo nombre. */
export const NUBE_CLIENTE_FILE = 'nube-cliente.json'

export interface NubeClienteDeps {
  portal: string
  domain: string
  fetch: typeof fetch
  deviceName: string
  platform: string
  lang: string
  /**
   * Lee y guarda la dirección del espacio (null la quita) y la llave de esta app, con la que pide un pase nuevo cuando
   * caduca la entrada al espacio (8 h) sin volver a iniciar sesión.
   */
  saved: { get(): string | null; key(): string | null; set(origin: string | null, key?: string): void }
  openExternal(url: string): void
  /**
   * Dónde escucha este equipo la vuelta de Mi cuenta (`http://127.0.0.1:<puerto>/__kywai/vuelta-nube`). Con ella, tras
   * iniciar sesión en el navegador, Mi cuenta devuelve un permiso a la app y no hay código que confirmar.
   */
  vuelta?: string
  /** Solo para las pruebas: no esperar de verdad entre preguntas. */
  sleep?(ms: number): Promise<void>
}

/** La dirección guardada en `nube-cliente.json`, si es la de un espacio de kywai Cloud. */
export function readSavedOrigin(text: string | null, domain: string): string | null {
  if (!text) return null
  try {
    const data = JSON.parse(text) as { origin?: unknown }
    return cloudSpaceOrigin(data.origin, domain)
  } catch {
    return null
  }
}

/** La llave guardada junto al espacio, si la hay. */
export function readSavedKey(text: string | null): string | null {
  if (!text) return null
  try {
    const key = (JSON.parse(text) as { llave?: unknown }).llave
    return typeof key === 'string' && SECRET_RE.test(key) ? key : null
  } catch {
    return null
  }
}

/** Cómo terminó «entrar con correo y contraseña» si no se pudo (lo traduce la pantalla). */
const ENTRAR_PROBLEMAS = { credentials: 'credentials', no_space: 'no_space', unconfirmed: 'unconfirmed', terms: 'terms', busy: 'busy', offline: 'offline', code: 'code', email: 'email', expired: 'expired' } as const

export class NubeCliente {
  private run = 0
  private st: Omit<NubeClienteEstado, 'origin'> = {}
  /** El permiso que Mi cuenta devolvió a este equipo (vuelta), para la petición en curso. */
  private permiso: string | null = null
  /** La petición en curso con correo de acceso: el código del correo solo vale con ella. */
  private secreto: string | null = null

  constructor(private readonly d: NubeClienteDeps) {}

  status(): NubeClienteEstado {
    const origin = this.d.saved.get()
    return { ...this.st, ...(origin ? { origin } : {}) }
  }

  /** Recuerda el espacio para que la ventana lo abra (también al volver a abrir la app). */
  use(value: unknown): NubeClienteEstado {
    const origin = cloudSpaceOrigin(value, this.d.domain)
    if (!origin) throw new Error('Esa dirección no es la de un espacio de kywai Cloud')
    this.d.saved.set(origin)
    return this.status()
  }

  /** Vuelve a usar este equipo: la ventana deja de abrir la nube. */
  leave(): NubeClienteEstado {
    this.run++
    this.st = {}
    // La llave deja de valer en Mi cuenta (si no hay conexión, se queda sin usar: ya no está en este equipo).
    const key = this.d.saved.key()
    if (key) void this.post('/api/equipo/olvidar', { key }).catch(() => undefined)
    this.d.saved.set(null)
    return this.status()
  }

  cancel(): NubeClienteEstado {
    this.run++
    this.st = {}
    return this.status()
  }

  /**
   * «Inicia sesión» con correo y contraseña escritos en la app. Por seguridad no basta (19 dic): si valen, Mi
   * cuenta manda además el correo de acceso y la app espera su código (o el enlace abierto en este equipo), como en
   * «Continuar con correo». Lo que no se puede hacer aquí (crear cuenta, términos, preparar el espacio) se dice en
   * `problem` para que la pantalla mande a Mi cuenta.
   */
  async signIn(email: unknown, password: unknown): Promise<NubeClienteEstado> {
    if (typeof email !== 'string' || typeof password !== 'string' || !EMAIL_RE.test(email.trim()) || !password) {
      this.run++
      this.st = { problem: 'credentials' }
      return this.status()
    }
    const correo = email.trim()
    const started = await this.start()
    if (!started) return this.status()
    const { run, code, secret, interval, expiresIn } = started
    let answer: { status: number; data: Record<string, unknown> }
    try {
      answer = await this.post('/api/equipo/entrar-con-correo', { email: correo, password, secret })
    } catch {
      if (run === this.run) this.st = { problem: 'offline' }
      return this.status()
    }
    if (run !== this.run) return this.status()
    if (answer.status === 200 && answer.data['status'] === 'code') {
      this.secreto = secret
      this.st = { waiting: true, code, correo, ...(this.d.vuelta ? { vuelta: true } : {}) }
      void this.wait(run, secret, interval, expiresIn)
      return this.status()
    }
    this.run++
    return this.entered(answer)
  }

  /** Cómo acabó entrar con contraseña o con el código del correo: enlazada al momento, o el problema. */
  private entered(answer: { status: number; data: Record<string, unknown> }): NubeClienteEstado {
    const origin = answer.status === 200 && answer.data['status'] === 'ready' ? cloudSpaceOrigin(answer.data['origin'], this.d.domain) : null
    if (!origin) {
      const error = answer.data['error']
      this.st = { problem: typeof error === 'string' && error in ENTRAR_PROBLEMAS ? ENTRAR_PROBLEMAS[error as keyof typeof ENTRAR_PROBLEMAS] : answer.status === 429 ? 'busy' : 'failed' }
      return this.status()
    }
    const key = answer.data['key']
    this.d.saved.set(origin, typeof key === 'string' && SECRET_RE.test(key) ? key : undefined)
    const enter = answer.data['enter']
    this.st = validEnter(enter, this.d.portal) ? { enter } : {}
    return this.status()
  }

  /**
   * «Continuar con correo» (como Claude): Mi cuenta manda un correo con un enlace y un código. El enlace, abierto en
   * este equipo, vuelve solo a la app (la misma vuelta que con Google o Microsoft); el código se escribe en la app
   * (`signInCode`). Mientras, la pantalla enseña «Revisa tu correo».
   */
  async sendEmail(email: unknown): Promise<NubeClienteEstado> {
    if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email.trim())) {
      this.run++
      this.st = { problem: 'email' }
      return this.status()
    }
    const correo = email.trim()
    const started = await this.start()
    if (!started) return this.status()
    const { run, code, secret, interval, expiresIn } = started
    let sent: { status: number; data: Record<string, unknown> }
    try {
      sent = await this.post('/api/equipo/enviar-correo', { secret, email: correo })
    } catch {
      if (run === this.run) this.st = { problem: 'offline' }
      return this.status()
    }
    if (run !== this.run) return this.status()
    if (sent.status !== 200 || sent.data['ok'] !== true) {
      const error = sent.data['error']
      this.run++
      this.st = { problem: error === 'busy' || sent.status === 429 ? 'busy' : error === 'email' ? 'email' : error === 'expired' ? 'expired' : 'offline' }
      return this.status()
    }
    this.secreto = secret
    this.st = { waiting: true, code, correo, ...(this.d.vuelta ? { vuelta: true } : {}) }
    void this.wait(run, secret, interval, expiresIn)
    return this.status()
  }

  /** El código del correo de acceso, escrito en la app (va con la petición que mandó ese correo). */
  async signInCode(code: unknown): Promise<NubeClienteEstado> {
    const digits = typeof code === 'string' ? code.replace(/\s/g, '') : ''
    const waiting = this.st
    const secret = this.secreto
    if (!waiting.waiting || !waiting.correo || !secret) {
      this.st = { problem: 'expired' }
      return this.status()
    }
    if (!/^[0-9]{6,10}$/.test(digits)) {
      this.st = { ...waiting, problem: 'code' }
      return this.status()
    }
    const run = this.run
    let answer: { status: number; data: Record<string, unknown> }
    try {
      answer = await this.post('/api/equipo/entrar-con-codigo', { secret, code: digits })
    } catch {
      if (run === this.run) this.st = { ...waiting, problem: 'offline' }
      return this.status()
    }
    // Mientras, la espera terminó (el enlace del correo se abrió en este equipo, o se canceló): manda lo que dejó.
    if (run !== this.run) return this.status()
    if (answer.status === 200 && answer.data['status'] === 'ready') {
      // Entró: la espera del enlace ya no hace falta.
      this.run++
      return this.entered(answer)
    }
    // Código mal: sigue esperando (el enlace aún vale) y la pantalla dice qué pasó.
    const result = this.entered(answer)
    if (result.problem === 'code' || result.problem === 'busy' || result.problem === 'offline') this.st = { ...waiting, problem: result.problem }
    else this.run++
    return this.status()
  }

  /**
   * La vuelta de Mi cuenta llegó a este equipo (`/__kywai/vuelta-nube?c=…&t=…`): si es de la petición en curso, se
   * guarda el permiso y la espera lo usa en su próxima pregunta. Devuelve si era de esta app.
   */
  vuelta(code: unknown, token: unknown): boolean {
    if (!this.st.waiting || typeof code !== 'string' || code !== this.st.code || typeof token !== 'string' || !SECRET_RE.test(token)) return false
    this.permiso = token
    return true
  }

  /**
   * Abre Mi cuenta en el navegador para lo que la app no hace: crear la cuenta, restablecer la contraseña o terminar lo
   * que falte (términos, preparar el espacio). Con el correo ya escrito si vale.
   */
  openAccount(what: unknown, email?: unknown): void {
    const modo = what === 'crear' ? 'signup' : what === 'contrasena' ? 'password' : null
    const correo = pistaEnlace({ correo: email }).replace(/^&/, '')
    const query = [modo ? `modo=${modo}` : '', correo, `lang=${this.d.lang}`].filter(Boolean).join('&')
    this.d.openExternal(`${this.d.portal}/?${query}`)
  }

  /** Vuelve a abrir Mi cuenta mientras espera la confirmación. */
  reopen(): void {
    if (this.st.waiting && this.st.link) this.d.openExternal(this.st.link)
  }

  /**
   * A dónde va la ventana para entrar en el espacio: un pase nuevo de Mi cuenta (con la llave de esta app) para no
   * volver a iniciar sesión. Sin llave o sin conexión: al abrir la app, el espacio (vale si su entrada aún no caducó);
   * si la entrada ya caducó, Mi cuenta para iniciar sesión (nunca el espacio otra vez, que volvería aquí sin fin).
   */
  async enter(opening: boolean): Promise<string> {
    const origin = this.d.saved.get()
    if (!origin) return '/'
    const key = this.d.saved.key()
    if (key) {
      try {
        const { status, data } = await this.post('/api/equipo/entrar', { key })
        const enter = data['enter']
        if (status === 200 && validEnter(enter, this.d.portal)) return enter
      } catch {
        // sin conexión: como sin llave
      }
    }
    return opening ? origin : `${this.d.portal}/`
  }

  private async post(path: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
    const res = await this.d.fetch(`${this.d.portal}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store'
    })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    return { status: res.status, data }
  }

  /** Pide a Mi cuenta una petición para enlazar este equipo (con la vuelta a esta app si la hay). */
  private async start(): Promise<{ run: number; code: string; secret: string; url: string; interval: number; expiresIn: number } | null> {
    const run = ++this.run
    let started: { status: number; data: Record<string, unknown> }
    try {
      this.permiso = null
      started = await this.post('/api/conectar', { name: this.d.deviceName, kind: 'client', platform: this.d.platform, ...(this.d.vuelta ? { vuelta: this.d.vuelta } : {}) })
    } catch {
      if (run === this.run) this.st = { problem: 'offline' }
      return null
    }
    if (run !== this.run) return null
    const { code, secret, url } = started.data
    if (started.status !== 200 || typeof code !== 'string' || !CODE_RE.test(code) || typeof secret !== 'string' || !SECRET_RE.test(secret) || url !== `${this.d.portal}/conectar?c=${code}`) {
      this.st = { problem: started.status === 429 ? 'busy' : 'failed' }
      return null
    }
    return { run, code, secret, url, interval: Number(started.data['interval']), expiresIn: Number(started.data['expiresIn']) }
  }

  /** Enlaza este equipo con la cuenta kywai sin llevar nada: pide un código y espera a que se confirme en Mi cuenta. */
  async link(pista?: NubeClientePista): Promise<NubeClienteEstado> {
    const started = await this.start()
    if (!started) return this.status()
    const { run, code, secret, url, interval, expiresIn } = started
    // Mi cuenta se abre en el idioma de esta app.
    // Con la pista de la pantalla «Inicia sesión», Mi cuenta va directa a Google, a Microsoft o al correo escrito.
    const link = `${url}&lang=${this.d.lang}${pistaEnlace(pista)}`
    // Con vuelta no hay código que comprobar: Mi cuenta devuelve el permiso a esta app al iniciar sesión.
    this.st = { waiting: true, code, link, ...(this.d.vuelta ? { vuelta: true } : {}) }
    this.d.openExternal(link)
    void this.wait(run, secret, interval, expiresIn)
    return this.status()
  }

  private async wait(run: number, secret: string, interval: number, expiresIn: number): Promise<void> {
    const sleep = this.d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
    const every = Math.min(Math.max(interval || 3, 2), 10) * 1000
    const tries = Math.ceil((Math.min(Math.max(expiresIn || 600, 60), 900) * 1000) / every)
    for (let i = 0; i < tries; i++) {
      await sleep(every)
      if (run !== this.run) return
      let answer: { status: number; data: Record<string, unknown> }
      try {
        answer = await this.post('/api/conectar/estado', { secret, ...(this.permiso ? { token: this.permiso } : {}) })
      } catch {
        continue
      }
      if (run !== this.run) return
      const status = answer.data['status']
      if (status === 'pending' || answer.status === 503) continue
      if (status === 'ready') {
        const origin = cloudSpaceOrigin(answer.data['origin'], this.d.domain)
        if (!origin) {
          this.st = { problem: 'failed' }
          this.run++
          return
        }
        const key = answer.data['key']
        this.d.saved.set(origin, typeof key === 'string' && SECRET_RE.test(key) ? key : undefined)
        // El pase de un solo uso para que la ventana entre en el espacio sin volver a iniciar sesión.
        const enter = answer.data['enter']
        this.st = validEnter(enter, this.d.portal) ? { enter } : {}
        this.run++
        return
      }
      this.st = { problem: status === 'denied' ? 'denied' : 'expired' }
      this.run++
      return
    }
    if (run === this.run) {
      this.st = { problem: 'expired' }
      this.run++
    }
  }
}
