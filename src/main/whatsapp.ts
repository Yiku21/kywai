// Hablar con kywai por WhatsApp (20 nov 2026; como OpenClaw y Hermes, que se usan desde la mensajería).
//
// Se vincula como un dispositivo más, igual que WhatsApp Web: Ajustes → Conexión → WhatsApp enseña un QR y lo escaneas
// en el móvil (Dispositivos vinculados). kywai se conecta hacia fuera, así que no hace falta abrir puertos ni tener una
// dirección pública. Solo escucha tu chat CONTIGO MISMO («Tú», «Mensaje a ti mismo»): lo que escribes ahí entra en el
// proyecto elegido como un mensaje tuyo y la respuesta del equipo (con hasta MAX_FILES archivos) vuelve a ese chat.
// Nunca lee ni contesta los chats con otras personas, y nunca escribe a nadie más: así no molesta a tus contactos y
// WhatsApp no lo ve como un bot que manda mensajes.
// La conexión de verdad (Baileys) va aparte, en whatsappBaileys.ts; aquí solo la lógica, que se prueba sin red.

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import type { ChatMessage, CoworkEvent, SendMessageInput, WhatsAppStatus } from '@shared/types'

/** Archivos que se mandan como mucho por respuesta. */
export const MAX_FILES = 3
/** WhatsApp acepta documentos de hasta 2 GB, pero subirlos tarda: se queda en algo razonable. */
export const MAX_FILE_BYTES = 90 * 1024 * 1024
/** Largo máximo de un mensaje (WhatsApp corta en ~65 000; más de esto no se lee en el móvil). */
export const MAX_TEXT = 6000
/** Marca de lo que escribe kywai: en tu chat contigo mismo todo sale como tuyo y así se distingue (y no se relee). */
export const PREFIX = '🤖 '

export interface WaIncoming {
  id: string
  /** El chat (jid) donde llegó. */
  chat: string
  /** Lo escribiste tú (desde el móvil o desde otro dispositivo vinculado). */
  fromMe: boolean
  text: string
}

export interface WaMe {
  /** Tu jid de teléfono («34600111222:5@s.whatsapp.net»). */
  id: string
  /** Tu identificador oculto («…@lid»), si WhatsApp lo da. */
  lid?: string
  name?: string
}

export interface WaHandlers {
  onQr(qr: string): void
  onOpen(me: WaMe): void
  /** Se cerró: con loggedOut, porque quitaste el dispositivo en el móvil (hay que volver a escanear). */
  onClose(loggedOut: boolean, reason?: string): void
  onMessage(m: WaIncoming): void
}

/** La conexión con WhatsApp (Baileys en la app; una de mentira en las pruebas). */
export interface WaTransport {
  start(authDir: string, h: WaHandlers): Promise<void>
  sendText(jid: string, text: string): Promise<string | undefined>
  sendFile(jid: string, file: string, name: string): Promise<string | undefined>
  logout(): Promise<void>
  stop(): void
}

export interface WhatsAppDeps {
  transport(): WaTransport
  /** Carpeta de datos de kywai (whatsapp.json y la sesión). */
  dataDir(): string
  projects(): Array<{ id: string; name: string }>
  send(input: SendMessageInput): Promise<{ runId: string }>
  artifactFile(projectId: string, artifactId: string): string | null
  tap(fn: (e: CoworkEvent) => void): () => void
  /** El QR como imagen (data:image/png…). */
  qrImage(text: string): Promise<string>
  /** Espera antes de reconectar (en las pruebas, 0). */
  retryMs?: (attempt: number) => number
}

interface Saved {
  enabled?: boolean
  projectId?: string
}

/** El número de un jid, sin dispositivo ni dominio («34600111222:5@s.whatsapp.net» → «34600111222»). */
export function jidUser(jid: string | undefined): string {
  return (jid ?? '').split('@')[0].split(':')[0]
}

/** ¿Es tu chat contigo mismo? (WhatsApp lo identifica con tu número o con tu id oculto). */
export function isSelfChat(chat: string, me: WaMe | null): boolean {
  if (!me || !chat || chat.endsWith('@g.us') || chat === 'status@broadcast') return false
  const u = jidUser(chat)
  return !!u && (u === jidUser(me.id) || (!!me.lid && u === jidUser(me.lid)))
}

export function clipForWhatsApp(text: string): string {
  const t = text.trim()
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT - 1)}…` : t
}

/** ¿Este mensaje del chat de kywai es una respuesta que debe llegar a WhatsApp? */
export function isReplyForWhatsApp(m: ChatMessage, runs: Set<string>): boolean {
  if (!m.runId || !runs.has(m.runId)) return false
  if (m.author.type === 'user' || m.streaming || m.work || m.sharedFrom) return false
  return !!m.text?.trim() || !!m.artifactIds?.length
}

export class WhatsAppBridge {
  private saved: Saved = {}
  private t: WaTransport | null = null
  private state: WhatsAppStatus['state'] = 'off'
  private qr: string | undefined
  private me: WaMe | null = null
  private error: string | undefined
  private attempt = 0
  private retry: ReturnType<typeof setTimeout> | null = null
  private runs = new Set<string>()
  /** Mensajes del chat de kywai ya enviados (se actualizan varias veces mientras se escriben). */
  private sent = new Set<string>()
  /** Mensajes que mandó kywai a WhatsApp: vuelven como tuyos y no se tienen que leer como peticiones. */
  private own = new Set<string>()
  private seen = new Set<string>()
  private untap: (() => void) | null = null

  constructor(private deps: WhatsAppDeps) {
    this.saved = this.read()
  }

  private file(): string {
    return join(this.deps.dataDir(), 'whatsapp.json')
  }

  authDir(): string {
    return join(this.deps.dataDir(), 'whatsapp-sesion')
  }

  private read(): Saved {
    try {
      const f = this.file()
      return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Saved) : {}
    } catch {
      return {}
    }
  }

  private write(): void {
    try {
      mkdirSync(dirname(this.file()), { recursive: true })
      writeFileSync(this.file(), JSON.stringify(this.saved, null, 2))
    } catch (e) {
      console.warn('[cowork] no se pudo guardar whatsapp.json', e)
    }
  }

  status(): WhatsAppStatus {
    const projects = this.deps.projects()
    const projectId = this.project()?.id
    return {
      enabled: !!this.saved.enabled,
      state: this.state,
      ...(this.state === 'qr' && this.qr ? { qr: this.qr } : {}),
      ...(this.me ? { phone: `+${jidUser(this.me.id)}`, ...(this.me.name ? { name: this.me.name } : {}) } : {}),
      ...(this.error ? { error: this.error } : {}),
      ...(projectId && projects.length ? { projectId } : {})
    }
  }

  /** Enciende WhatsApp: conecta y, si no hay sesión, enseña el QR para vincularlo. */
  async enable(): Promise<WhatsAppStatus> {
    this.saved.enabled = true
    this.write()
    this.error = undefined
    await this.connect()
    return this.status()
  }

  /** Apaga WhatsApp y cierra la sesión (en el móvil desaparece de Dispositivos vinculados). */
  async disable(): Promise<WhatsAppStatus> {
    const t = this.t
    this.halt()
    if (t) await t.logout().catch(() => undefined)
    rmSync(this.authDir(), { recursive: true, force: true })
    this.saved = { ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}) }
    this.write()
    this.me = null
    this.error = undefined
    return this.status()
  }

  setProject(projectId: string): WhatsAppStatus {
    if (this.deps.projects().some((p) => p.id === projectId)) {
      this.saved.projectId = projectId
      this.write()
    }
    return this.status()
  }

  /** Al abrir kywai: si estaba encendido, vuelve a conectar con la sesión guardada. */
  start(): void {
    if (this.saved.enabled && !this.t) void this.connect()
  }

  /** Al cerrar kywai: corta la conexión sin cerrar la sesión. */
  stop(): void {
    this.halt()
  }

  private halt(): void {
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    this.t?.stop()
    this.t = null
    this.state = 'off'
    this.qr = undefined
  }

  private async connect(): Promise<void> {
    this.halt()
    this.untap ??= this.deps.tap((e) => this.onEvent(e))
    const t = this.deps.transport()
    this.t = t
    this.state = 'connecting'
    mkdirSync(this.authDir(), { recursive: true })
    try {
      await t.start(this.authDir(), {
        onQr: (qr) => {
          if (this.t !== t) return
          this.state = 'qr'
          void this.deps.qrImage(qr).then((img) => {
            if (this.t === t) this.qr = img
          }, () => undefined)
        },
        onOpen: (me) => {
          if (this.t !== t) return
          this.me = me
          this.state = 'open'
          this.qr = undefined
          this.error = undefined
          this.attempt = 0
        },
        onClose: (loggedOut, reason) => {
          if (this.t !== t) return
          this.t = null
          this.state = 'off'
          this.qr = undefined
          if (loggedOut) {
            // Quitaste kywai de Dispositivos vinculados: la sesión ya no vale y hay que volver a escanear.
            rmSync(this.authDir(), { recursive: true, force: true })
            this.me = null
            this.saved.enabled = false
            this.write()
            this.error = tr('Se cerró la sesión de WhatsApp desde el móvil. Vuelve a vincularlo para seguir.')
            return
          }
          if (reason) this.error = reason
          this.scheduleRetry()
        },
        onMessage: (m) => {
          if (this.t === t) void this.onMessage(m).catch((e) => console.warn('[cowork] whatsapp', e))
        }
      })
    } catch (e) {
      if (this.t !== t) return
      this.t = null
      this.state = 'off'
      this.error = tr('No se pudo conectar con WhatsApp: {msg}', { msg: (e as Error).message })
      this.scheduleRetry()
    }
  }

  private scheduleRetry(): void {
    if (!this.saved.enabled || this.retry) return
    const wait = this.deps.retryMs?.(this.attempt) ?? Math.min(2000 * 2 ** this.attempt, 5 * 60_000)
    this.attempt++
    this.retry = setTimeout(() => {
      this.retry = null
      if (this.saved.enabled && !this.t) void this.connect()
    }, wait)
  }

  private project(): { id: string; name: string } | undefined {
    const projects = this.deps.projects()
    return projects.find((p) => p.id === this.saved.projectId) ?? projects[0]
  }

  /** Un mensaje que llega por WhatsApp. Solo cuentan los que escribes en tu chat contigo mismo. */
  async onMessage(m: WaIncoming): Promise<void> {
    if (!m.fromMe || !isSelfChat(m.chat, this.me)) return
    if (this.own.has(m.id) || this.seen.has(m.id)) return
    this.seen.add(m.id)
    if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value!)
    const text = m.text.trim()
    if (!text || text.startsWith(PREFIX.trim())) return
    const projects = this.deps.projects()
    if (/^\/proyectos?\s*$/i.test(text)) {
      const current = this.project()?.id
      await this.reply(m.chat, [tr('Tus proyectos (cambia con /proyecto N):'), ...projects.slice(0, 30).map((p, i) => `${i + 1}. ${p.name}${p.id === current ? ' ✓' : ''}`)].join('\n'))
      return
    }
    const pick = /^\/proyecto\s+(\d{1,3})$/i.exec(text)
    if (pick) {
      const p = projects[Number(pick[1]) - 1]
      if (p) {
        this.saved.projectId = p.id
        this.write()
      }
      await this.reply(m.chat, p ? tr('Ahora escribes al proyecto «{name}».', { name: p.name }) : tr('No hay un proyecto con ese número. Mira /proyectos.'))
      return
    }
    const p = this.project()
    if (!p) {
      await this.reply(m.chat, tr('No hay ningún proyecto en kywai todavía.'))
      return
    }
    const { runId } = await this.deps.send({ projectId: p.id, text, filePaths: [] })
    this.runs.add(runId)
  }

  private async reply(jid: string, text: string): Promise<void> {
    const t = this.t
    if (!t) return
    try {
      const id = await t.sendText(jid, clipForWhatsApp(`${PREFIX}${text}`))
      if (id) this.own.add(id)
    } catch (e) {
      console.warn('[cowork] whatsapp sendText', e)
    }
  }

  /** Lo que el equipo responde a una petición de WhatsApp vuelve a tu chat contigo mismo. */
  private onEvent(e: CoworkEvent): void {
    if (e.kind !== 'message.upsert' || !this.me || !this.t) return
    const m = e.message
    if (this.sent.has(m.id) || !isReplyForWhatsApp(m, this.runs)) return
    this.sent.add(m.id)
    void this.deliver(this.me.id.replace(/:\d+@/, '@'), m)
  }

  private async deliver(jid: string, m: ChatMessage): Promise<void> {
    if (m.text?.trim()) await this.reply(jid, m.text)
    for (const id of (m.artifactIds ?? []).slice(0, MAX_FILES)) {
      const abs = this.deps.artifactFile(m.projectId, id)
      if (!abs || !this.t) continue
      try {
        if (statSync(abs).size > MAX_FILE_BYTES) {
          await this.reply(jid, tr('«{name}» es demasiado grande para mandarlo por WhatsApp: ábrelo en kywai.', { name: basename(abs) }))
          continue
        }
        const sent = await this.t.sendFile(jid, abs, basename(abs))
        if (sent) this.own.add(sent)
      } catch (e) {
        console.warn('[cowork] whatsapp sendFile', e)
      }
    }
  }
}
