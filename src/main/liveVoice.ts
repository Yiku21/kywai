// «Hablar con kywai» (conversación por voz en directo con Gemini Live), la parte del motor: guarda la clave de Gemini
// del usuario (cifrada, como las demás) y, cada vez que la interfaz abre una conversación, pide a Google un token de un
// solo uso que caduca enseguida. Así la clave nunca sale de este equipo: ni a la interfaz, ni al navegador, ni al
// móvil. En kywai Cloud, si el usuario no ha puesto su clave, el token lo da el portal «Mi cuenta» con la clave de
// kywai y su cupo de minutos del mes (variables KYWAI_VOZ_URL y KYWAI_VOZ_SECRETO del contenedor).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { VOZ_PROPIA_MODEL } from './vozPropia'
import { LIVE_MODEL, LIVE_OUT_RATE, SAMPLE_TTS_MODELS, isLiveEngine, liveSocketUrl, liveVoiceId, sampleLang, sampleLine, type LiveVoiceEngine, type LiveVoiceSample, type LiveVoiceStatus, type LiveVoiceTicket } from '@shared/liveVoice'

const API = 'https://generativelanguage.googleapis.com'
/** Nombre con el que se guarda la clave entre las claves cifradas de kywai. */
export const LIVE_KEY_ID = 'gemini-live'

export interface LiveVoiceDeps {
  /** La clave guardada en kywai (o null). */
  savedKey(): string | null
  saveKey(key: string): void
  clearKey(): void
  /** El motor elegido y dónde se guarda (hoy solo Gemini). */
  engine?(): LiveVoiceEngine
  setEngine?(engine: LiveVoiceEngine): void
  fetch?: typeof fetch
  env?: NodeJS.ProcessEnv
  now?: () => number
  home?: string
  /** Carpeta donde se guardan las muestras de las voces ya oídas (así la segunda vez no gasta nada). */
  sampleDir?: string
  /** El puente de la voz de kywai (vozKywaiPuente.ts); sin él, solo Gemini. */
  bridge?: { available(): boolean; issue(): string }
}

/** La clave de Gemini que ya usa Gemini CLI en este equipo (variable o ~/.gemini/.env), si la hay. */
export function geminiCliKey(env: NodeJS.ProcessEnv = process.env, home = homedir()): string | null {
  const fromEnv = env.GEMINI_API_KEY?.trim()
  if (fromEnv) return fromEnv
  for (const file of [join(home, '.gemini', '.env'), join(home, '.env')]) {
    try {
      if (!existsSync(file)) continue
      const m = /^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*["']?([^"'\s#]+)/m.exec(readFileSync(file, 'utf8'))
      if (m) return m[1]
    } catch {
      /* sin permiso o ilegible: se sigue */
    }
  }
  return null
}

/** Lo que contesta el portal en /estado. */
interface PortalState {
  usedMinutes?: number
  limitMinutes?: number
  packMinutes?: number
  credits?: number
  minutePrice?: number
  enabled?: boolean
  propia?: { usedMinutes?: number; freeMinutes?: number; packMinutes?: number; minutePrice?: number }
}

/** La cuenta de la voz de kywai pocket en el portal: si puede seguir hablando y con qué precio. */
export interface PocketVoiceAccount {
  puede: boolean
  freeMinutes?: number
  minutePrice?: number
}

/** Lo que enseña kywai pocket cuando ya no quedan minutos ni créditos. */
export function pocketSinSaldo(c: PocketVoiceAccount): string {
  return `Sin minutos de voz este mes. ${c.minutePrice ? `Cada minuto más cuesta ${c.minutePrice} créditos: recarga` : 'Recarga'} en Mi cuenta.`
}

const errorOf = async (r: Response): Promise<string> => {
  try {
    const j = (await r.json()) as { error?: { message?: string } | string }
    const msg = typeof j.error === 'string' ? j.error : j.error?.message
    if (msg) return msg
  } catch {
    /* sin cuerpo JSON */
  }
  return `HTTP ${r.status}`
}

export class LiveVoice {
  /** Con qué motor se dio el último ticket (para apuntar los minutos donde toca al colgar). */
  private lastEngine: LiveVoiceEngine = 'own'
  /**
   * El portal de kywai Cloud dio un permiso de voz que aún no se ha apuntado. Cada conexión (también cada reconexión de
   * una misma llamada, o una que no llegó a abrirse) pide uno nuevo, y el portal lo deja abierto hasta que se apunta:
   * con tres sin apuntar dejaba de dar voz («Hay conversaciones de voz sin cerrar») aunque no hubiera ninguna.
   */
  private portalOpen = false

  constructor(private readonly deps: LiveVoiceDeps) {}

  private get fetch(): typeof fetch {
    return this.deps.fetch ?? fetch
  }

  private get env(): NodeJS.ProcessEnv {
    return this.deps.env ?? process.env
  }

  private now(): number {
    return (this.deps.now ?? Date.now)()
  }

  private cloud(): { url: string; secret: string } | null {
    const url = this.env.KYWAI_VOZ_URL?.trim().replace(/\/+$/, '')
    const secret = this.env.KYWAI_VOZ_SECRETO?.trim()
    return url && secret ? { url, secret } : null
  }

  /** La clave que se usa: la que se puso en kywai o, si no hay, la de Gemini CLI de este equipo. */
  private key(): { key: string; source: 'own' | 'gemini-cli' } | null {
    const own = this.deps.savedKey()
    if (own) return { key: own, source: 'own' }
    const cli = geminiCliKey(this.env, this.deps.home)
    return cli ? { key: cli, source: 'gemini-cli' } : null
  }

  /**
   * Las tres formas de hablar (17 dic 2026), cada una con su precio a la vista: tu propia clave de Gemini (gratis,
   * siempre), el Gemini de kywai (kywai Cloud: minutos del plan y luego créditos) y la voz de kywai (donde el espacio la
   * tiene: los mismos minutos del plan y luego créditos).
   */
  private engines(): LiveVoiceEngine[] {
    return ['own', ...(this.cloud() ? (['cloud'] as const) : []), ...(this.deps.bridge?.available() ? (['kywai'] as const) : [])]
  }

  /**
   * El motor elegido. Sin elegir (o «gemini», el de antes): tu clave si la hay; si no, el Gemini de kywai si es kywai
   * Cloud. Uno que ya no está disponible aquí se lee igual.
   */
  private engine(): LiveVoiceEngine {
    const e = this.deps.engine?.()
    if (e && e !== 'gemini' && this.engines().includes(e)) return e
    return this.key() || !this.cloud() ? 'own' : 'cloud'
  }

  /** Elige el motor de la voz. */
  async setEngine(engine: unknown): Promise<LiveVoiceStatus> {
    if (!isLiveEngine(engine)) throw new Error('Motor de voz no válido')
    if (engine !== 'gemini' && !this.engines().includes(engine)) throw new Error('Ese motor de voz no está disponible aquí')
    this.deps.setEngine?.(engine)
    return this.status()
  }

  /** Lo que dice el portal de kywai Cloud (minutos, créditos y precios), o null fuera de Cloud o si no contesta. */
  private async portal(): Promise<{ ok: true; j: PortalState } | { ok: false; error: string } | null> {
    const c = this.cloud()
    if (!c) return null
    try {
      const r = await this.fetch(`${c.url}/estado`, { headers: { Authorization: `Bearer ${c.secret}` } })
      if (!r.ok) return { ok: false, error: await errorOf(r) }
      return { ok: true, j: (await r.json()) as PortalState }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  }

  async status(): Promise<LiveVoiceStatus> {
    const engine = this.engine()
    const p = await this.portal()
    const j = p?.ok ? p.j : null
    const cloudPrice = Number(j?.minutePrice) || 0
    const kywaiPrice = Number(j?.propia?.minutePrice) || 0
    const prices = cloudPrice || kywaiPrice ? { ...(cloudPrice ? { cloud: cloudPrice } : {}), ...(kywaiPrice ? { kywai: kywaiPrice } : {}) } : undefined
    const base = engine === 'kywai' ? this.kywaiStatus(p) : engine === 'cloud' ? this.cloudStatus(p) : this.ownStatus()
    return { ...base, engine, engines: this.engines(), ...(prices ? { prices } : {}) }
  }

  /** Tu propia clave de Gemini (la puesta en kywai o la de Gemini CLI de este equipo). */
  private ownStatus(): LiveVoiceStatus {
    const k = this.key()
    return k ? { ready: true, source: k.source } : { ready: false, source: null }
  }

  /** La voz de kywai: en kywai Cloud, con los minutos del plan (los mismos de Gemini) y luego créditos; fuera de Cloud, sin cuentas. */
  private kywaiStatus(p: Awaited<ReturnType<LiveVoice['portal']>>): LiveVoiceStatus {
    if (!p) return { ready: true, source: 'kywai' }
    if (!p.ok) return { ready: false, source: 'kywai', error: p.error }
    const used = Number(p.j.propia?.usedMinutes) || 0
    const free = Number(p.j.propia?.freeMinutes) || 0
    const pack = Number(p.j.propia?.packMinutes) || 0
    const price = Number(p.j.propia?.minutePrice) || 0
    const credits = Number(p.j.credits) || 0
    return { ready: price <= 0 || used < free || pack > 0 || credits >= price, source: 'kywai', kywai: { usedMinutes: used, freeMinutes: free, minutePrice: price, credits, ...(pack > 0 ? { packMinutes: pack } : {}) } }
  }

  /** El Gemini de kywai (kywai Cloud): minutos del plan, paquetes y créditos kywai. */
  private cloudStatus(p: Awaited<ReturnType<LiveVoice['portal']>>): LiveVoiceStatus {
    if (!p) return { ready: false, source: null }
    if (!p.ok) return { ready: false, source: 'cloud', error: p.error }
    const j = p.j
    const used = Number(j.usedMinutes) || 0
    const limit = Number(j.limitMinutes) || 0
    const pack = Number(j.packMinutes) || 0
    const price = Number(j.minutePrice) || 0
    // Gastados los minutos del mes, se sigue con los de paquete o con créditos kywai (el portal los cobra por minuto).
    const paid = pack > 0 || (price > 0 && (Number(j.credits) || 0) >= price)
    // La voz incluida de kywai Cloud sin su clave puesta: hace falta la tuya (el aviso explica cómo sacarla gratis).
    if (j.enabled === false) return { ready: false, source: 'cloud', error: 'La voz incluida aún no está activada' }
    return { ready: limit <= 0 || used < limit || paid, source: 'cloud', usedMinutes: used, limitMinutes: limit, ...(pack > 0 ? { packMinutes: pack } : {}) }
  }

  /** Comprueba la clave con Google (lista de modelos, sin gasto), la guarda cifrada y pasa a usarla. */
  async connect(key: unknown): Promise<LiveVoiceStatus> {
    const clean = typeof key === 'string' ? key.trim() : ''
    if (!/^[\w.-]{20,200}$/.test(clean)) throw new Error('Esa clave no parece una clave de Gemini')
    const r = await this.fetch(`${API}/v1beta/models?pageSize=1`, { headers: { 'x-goog-api-key': clean } })
    if (!r.ok) throw new Error(`Google no acepta esa clave: ${await errorOf(r)}`)
    this.deps.saveKey(clean)
    this.deps.setEngine?.('own')
    return this.status()
  }

  disconnect(): Promise<LiveVoiceStatus> {
    this.deps.clearKey()
    if (this.deps.engine?.() === 'own') this.deps.setEngine?.('gemini')
    return this.status()
  }

  /** Un token de un solo uso para abrir una conversación (caduca a los 2 minutos si no se usa). */
  async ticket(): Promise<LiveVoiceTicket> {
    const engine = this.engine()
    if (engine === 'kywai' && this.deps.bridge) return this.kywaiTicket(this.deps.bridge)
    if (engine === 'own') {
      this.lastEngine = 'own'
      const k = this.key()
      if (!k) throw new Error('Falta la clave de Gemini: ponla en Ajustes → Sonido y voz → «Hablar con kywai»')
      return this.mint(k.key, k.source)
    }
    this.lastEngine = 'cloud'
    const c = this.cloud()
    if (!c) throw new Error('Falta la clave de Gemini: ponla en Ajustes → Sonido y voz → «Hablar con kywai»')
    const r = await this.fetch(`${c.url}/token`, { method: 'POST', headers: { Authorization: `Bearer ${c.secret}` } })
    if (!r.ok) throw new Error(await errorOf(r))
    this.portalOpen = true
    const j = (await r.json()) as { token?: string; model?: string; expiresAt?: number }
    if (!j.token) throw new Error('kywai Cloud no ha dado un token para la voz')
    return { url: liveSocketUrl(j.token), model: j.model || LIVE_MODEL, expiresAt: Number(j.expiresAt) || this.now() + 60_000, source: 'cloud' }
  }

  /** La voz de kywai: el portal da permiso (minutos del plan o créditos) y el espacio abre su puente. */
  private async kywaiTicket(bridge: { available(): boolean; issue(): string }): Promise<LiveVoiceTicket> {
    if (!bridge.available()) throw new Error('La voz de kywai no está disponible aquí: elige Gemini en Ajustes → Sonido y voz → «Hablar con kywai»')
    const c = this.cloud()
    if (c) {
      const r = await this.fetch(`${c.url}/propia/token`, { method: 'POST', headers: { Authorization: `Bearer ${c.secret}` } })
      if (!r.ok) throw new Error(await errorOf(r))
      this.portalOpen = true
    }
    this.lastEngine = 'kywai'
    return { url: bridge.issue(), model: VOZ_PROPIA_MODEL, expiresAt: this.now() + 2 * 60_000, source: 'kywai' }
  }

  private async mint(key: string, source: 'own' | 'gemini-cli'): Promise<LiveVoiceTicket> {
    const now = this.now()
    const body = JSON.stringify({
      uses: 1,
      expireTime: new Date(now + 30 * 60_000).toISOString(),
      newSessionExpireTime: new Date(now + 2 * 60_000).toISOString()
    })
    const r = await this.fetch(`${API}/v1alpha/auth_tokens`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body
    })
    if (!r.ok) throw new Error(`Google no ha dado un token para la voz: ${await errorOf(r)}`)
    const j = (await r.json()) as { name?: string }
    if (!j.name) throw new Error('Google no ha dado un token para la voz')
    return { url: liveSocketUrl(j.name), model: LIVE_MODEL, expiresAt: now + 2 * 60_000, source }
  }

  /**
   * Apunta los segundos hablados en una conexión (solo cuenta en kywai Cloud, para el cupo del mes) y cierra su permiso
   * en el portal. Con 0 (la conexión no llegó a abrirse) solo lo cierra: el portal cuenta 1 segundo.
   */
  async usage(seconds: unknown): Promise<void> {
    const s = Math.round(Number(seconds))
    const c = this.cloud()
    const kywai = this.lastEngine === 'kywai'
    if (!c || !(s >= 0) || s > 6 * 3600 || this.lastEngine === 'own') return
    const open = this.portalOpen
    this.portalOpen = false
    if (s === 0 && !open) return
    try {
      await this.fetch(`${c.url}/${kywai ? 'propia/uso' : 'uso'}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${c.secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ seconds: Math.max(1, s) })
      })
    } catch {
      /* sin conexión con el portal: se pierde este apunte */
    }
  }

  /**
   * kywai pocket con la voz de kywai: apunta los segundos hablados (o, sin ellos, solo mira la cuenta) y devuelve si puede
   * seguir. null fuera de kywai Cloud o si el portal no contesta: entonces no se corta a nadie.
   */
  async pocketAccount(seconds?: unknown): Promise<PocketVoiceAccount | null> {
    const c = this.cloud()
    const s = Math.round(Number(seconds))
    if (!c || (seconds !== undefined && !(s > 0 && s <= 6 * 3600))) return null
    try {
      const auth = { Authorization: `Bearer ${c.secret}` }
      const r = seconds === undefined
        ? await this.fetch(`${c.url}/pocket/estado`, { headers: auth })
        : await this.fetch(`${c.url}/pocket/uso`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ seconds: s }) })
      if (!r.ok) return null
      const j = (await r.json()) as Partial<PocketVoiceAccount>
      return typeof j.puede === 'boolean' ? { puede: j.puede, freeMinutes: Number(j.freeMinutes) || 0, minutePrice: Number(j.minutePrice) || 0 } : null
    } catch {
      return null
    }
  }

  /**
   * Una muestra de cómo suena una voz, en el idioma de la persona. Con la clave propia (o la de Gemini CLI) se pide a
   * Gemini TTS, que tiene las mismas voces que Gemini Live; en kywai Cloud sin clave, al portal. Se guarda en disco: la
   * segunda vez suena al momento y sin gasto.
   */
  async sample(voice: unknown, lang: unknown): Promise<LiveVoiceSample> {
    const v = liveVoiceId(voice)
    const l = sampleLang(lang)
    const file = this.deps.sampleDir ? join(this.deps.sampleDir, `${v}-${l}.pcm`) : null
    if (file && existsSync(file)) return { audio: readFileSync(file).toString('base64'), rate: LIVE_OUT_RATE }
    let out: LiveVoiceSample
    const k = this.key()
    const c = this.cloud()
    if (k) out = await this.ttsSample(k.key, v, l)
    else if (c) {
      const r = await this.fetch(`${c.url}/muestra`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${c.secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voz: v, idioma: l })
      })
      if (!r.ok) throw new Error(await errorOf(r))
      const j = (await r.json()) as { audio?: string; rate?: number }
      if (!j.audio) throw new Error('No ha llegado la muestra de la voz')
      out = { audio: j.audio, rate: Number(j.rate) || LIVE_OUT_RATE }
    } else throw new Error('Para escuchar las voces, conecta antes tu clave gratis de Gemini.')
    if (file && out.rate === LIVE_OUT_RATE) {
      try {
        mkdirSync(this.deps.sampleDir!, { recursive: true })
        writeFileSync(file, Buffer.from(out.audio, 'base64'))
      } catch {
        /* sin disco: se vuelve a pedir la próxima vez */
      }
    }
    return out
  }

  private async ttsSample(key: string, voice: string, lang: string): Promise<LiveVoiceSample> {
    let last = 'Gemini no ha leído la muestra'
    for (const model of SAMPLE_TTS_MODELS) {
      const r = await this.fetch(`${API}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: sampleLine(voice, lang) }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }
        })
      })
      if (!r.ok) {
        last = await errorOf(r)
        // Otro modelo solo si este no existe en la cuenta; una clave mala o sin cupo falla igual con todos.
        if (r.status === 404) continue
        throw new Error(last)
      }
      const j = (await r.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] }
      const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData
      if (!part?.data) throw new Error(last)
      return { audio: part.data, rate: Number(/rate=(\d+)/.exec(part.mimeType ?? '')?.[1]) || LIVE_OUT_RATE }
    }
    throw new Error(last)
  }
}
