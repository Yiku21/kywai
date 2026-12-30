// Te llama si algo te espera (idea de OnAir «agents can call», vigía ronda 9, 29 nov 2026; sin su servicio de pago).
// Si un aviso de «Te necesita» que pide una decisión tuya lleva más de 30 min abierto y tienes Telegram conectado, kywai
// te manda una nota de voz (con la voz del equipo, la misma de los vídeos) y el texto debajo. Como mucho una nota por
// hora y una vez por aviso. «/avisos no» en Telegram las quita.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { InboxItem, InboxKind } from '@shared/types'
import { lang, tr } from '@shared/i18n'

/** Lo que tiene que llevar esperando un aviso para que suene. */
export const WAIT_MS = 30 * 60_000
/** Entre dos notas de voz, como mínimo. */
export const CALL_GAP_MS = 60 * 60_000
/** Cada cuánto se mira la bandeja. */
const CHECK_MS = 5 * 60_000
/** Avisos ya llamados que se recuerdan (los más viejos se olvidan). */
const KEEP_CALLED = 300

/** Los avisos que esperan algo de ti (no los que solo informan, como «terminado» o «trabajo de fondo»). */
export const CALL_KINDS: ReadonlySet<InboxKind> = new Set<InboxKind>(['question', 'plan', 'blocked', 'permission', 'conflict', 'budget', 'shared-request', 'verify-failed'])

/** Los avisos por los que toca llamar ahora (los más antiguos primero), o ninguno si aún no toca. */
export function dueCalls(items: InboxItem[], called: ReadonlySet<string>, lastCallAt: number, now: number): InboxItem[] {
  if (now - lastCallAt < CALL_GAP_MS) return []
  return items
    .filter((i) => !i.resolvedAt && !i.dismissedAt && CALL_KINDS.has(i.kind) && !called.has(i.id) && now - i.createdAt >= WAIT_MS)
    .sort((a, b) => a.createdAt - b.createdAt)
}

/** Lo que dice la nota (corto, para oírlo) y el texto que va debajo (con los títulos). */
export function callText(due: InboxItem[], now: number): { spoken: string; text: string } {
  const first = due[0]!
  const min = Math.max(30, Math.round((now - first.createdAt) / 60_000))
  const spoken =
    due.length === 1
      ? tr('Hola, soy kywai. Hay algo esperándote en «Te necesita» desde hace {n} minutos: {title}. Cuando puedas, ábrelo en kywai.', { n: min, title: first.title })
      : tr('Hola, soy kywai. Hay {count} cosas esperándote en «Te necesita»; la más antigua, desde hace {n} minutos: {title}. Cuando puedas, ábrelas en kywai.', {
          count: due.length,
          n: min,
          title: first.title
        })
  const text = [tr('🔔 Te espera en «Te necesita»:'), ...due.slice(0, 5).map((i) => `• ${i.title}`), ...(due.length > 5 ? [tr('…y {n} más', { n: due.length - 5 })] : []), tr('/avisos no para no recibir estas notas.')].join('\n')
  return { spoken, text }
}

export interface WaitingCallDeps {
  openInbox(): InboxItem[]
  /** ¿Hay a quién llamar? (Telegram conectado y con las notas activadas). */
  canCall(): boolean
  /** Manda la nota (si la hay) y el texto. */
  send(text: string, voiceFile?: string): boolean
  /** Lee `text` con la voz del equipo en un WAV. */
  speak(text: string, lang: string, wav: string): Promise<unknown>
  /** Pasa el WAV a OGG con Opus (lo que Telegram pone como nota de voz). */
  toOgg(wav: string, ogg: string): Promise<boolean>
  /** Carpeta donde guardar los avisos ya llamados y el audio. */
  dir: string
  now?(): number
}

export class WaitingCall {
  private called = new Set<string>()
  private lastCallAt = 0
  private busy = false
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private deps: WaitingCallDeps) {
    try {
      const raw = JSON.parse(readFileSync(this.file(), 'utf8')) as { called?: string[]; lastCallAt?: number }
      this.called = new Set(Array.isArray(raw.called) ? raw.called.filter((x) => typeof x === 'string') : [])
      this.lastCallAt = typeof raw.lastCallAt === 'number' ? raw.lastCallAt : 0
    } catch {
      /* primera vez */
    }
  }

  private file(): string {
    return join(this.deps.dir, 'avisos-voz.json')
  }

  private save(): void {
    try {
      mkdirSync(this.deps.dir, { recursive: true })
      writeFileSync(this.file(), JSON.stringify({ called: [...this.called].slice(-KEEP_CALLED), lastCallAt: this.lastCallAt }), 'utf8')
    } catch (e) {
      console.warn('[cowork] no se pudo guardar avisos-voz.json', (e as Error).message)
    }
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => void this.check(), CHECK_MS)
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Mira la bandeja y, si toca, llama. Devuelve si mandó algo. */
  async check(): Promise<boolean> {
    if (this.busy || !this.deps.canCall()) return false
    const now = this.deps.now?.() ?? Date.now()
    const due = dueCalls(this.deps.openInbox(), this.called, this.lastCallAt, now)
    if (!due.length) return false
    this.busy = true
    try {
      const { spoken, text } = callText(due, now)
      const wav = join(this.deps.dir, 'aviso-voz.wav')
      const ogg = join(this.deps.dir, 'aviso-voz.ogg')
      let voice: string | undefined
      try {
        mkdirSync(this.deps.dir, { recursive: true })
        rmSync(ogg, { force: true })
        await this.deps.speak(spoken, lang(), wav)
        if (existsSync(wav) && (await this.deps.toOgg(wav, ogg)) && existsSync(ogg)) voice = ogg
      } catch (e) {
        // Sin voz (sin ffmpeg, sin voces): el aviso va igual, solo con el texto.
        console.warn('[cowork] la nota de voz del aviso no salió; va solo el texto', (e as Error).message)
      }
      if (!this.deps.send(text, voice)) return false
      for (const i of due) this.called.add(i.id)
      this.lastCallAt = now
      this.save()
      return true
    } finally {
      this.busy = false
    }
  }
}
