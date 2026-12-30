// Hablar con kywai desde Slack (22 nov 2026; idea de OpenComputer, que lanza agentes al mencionarlo en Slack).
//
// El usuario crea una app de Slack con el manifiesto que le da kywai (un clic en Ajustes → Conexión → Slack), la
// instala en su espacio y pega dos tokens: el del bot (xoxb-…) y el de la app con «connections:write» (xapp-…).
// kywai abre una conexión «Socket Mode» (un WebSocket que abre kywai hacia Slack): no hace falta ningún puerto
// abierto ni dirección pública, igual que con Telegram.
// - Se enlaza UNA conversación: el canal o el mensaje directo donde alguien escribe el código que enseña Ajustes
//   (en un canal, mencionando al bot: «@kywai 123456»). Las demás reciben que el bot es privado.
// - En un mensaje directo vale cualquier mensaje; en un canal, solo los que mencionan al bot. Por defecto solo quien
//   enlazó puede mandar trabajo; con «Todo el canal» también sus compañeros.
// - La respuesta del equipo (no las tareas a medias) vuelve en el hilo del mensaje, con hasta MAX_FILES archivos.
// Los tokens se guardan cifrados con las claves de los agentes; el resto en workspace/slack.json.

import { randomInt } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import { PermissionRelay } from './chatPermisos'
import type { ChatMessage, CoworkEvent, SendMessageInput, SlackStatus } from '@shared/types'

const API = 'https://slack.com/api'
/** Archivos que se mandan como mucho por respuesta. */
export const MAX_FILES = 3
/** Más grande que esto no se sube (Slack admite más, pero en un chat no tiene sentido). */
export const MAX_FILE_BYTES = 100 * 1024 * 1024
/** Slack corta los mensajes de más de 40 000 caracteres; dejamos margen y que se lea bien. */
export const MAX_TEXT = 12000

/** El manifiesto de la app: con él, crearla en Slack es pegar y pulsar «Crear». */
export const SLACK_MANIFEST = {
  display_information: { name: 'kywai', description: 'Tu equipo de agentes de kywai, desde Slack', background_color: '#2f5bea' },
  features: {
    app_home: { home_tab_enabled: false, messages_tab_enabled: true, messages_tab_read_only_enabled: false },
    bot_user: { display_name: 'kywai', always_online: true }
  },
  oauth_config: {
    scopes: { bot: ['app_mentions:read', 'chat:write', 'files:write', 'im:history', 'im:read', 'im:write', 'users:read'] }
  },
  settings: {
    event_subscriptions: { bot_events: ['app_mention', 'message.im'] },
    interactivity: { is_enabled: false },
    org_deploy_enabled: false,
    socket_mode_enabled: true,
    token_rotation_enabled: false
  }
}

/** Enlace que abre Slack con la app ya rellenada. */
export const SLACK_CREATE_URL = `https://api.slack.com/apps?new_app=1&manifest_json=${encodeURIComponent(JSON.stringify(SLACK_MANIFEST))}`

/** Un evento de mensaje de Slack (solo lo que usamos). */
export interface SlackEvent {
  type: 'message' | 'app_mention' | string
  channel: string
  channel_type?: string
  user?: string
  text?: string
  ts: string
  thread_ts?: string
  bot_id?: string
  subtype?: string
}

/** Lo mínimo de un WebSocket (el global de Node o uno falso en las pruebas). */
export interface SocketLike {
  onmessage: ((ev: { data: unknown }) => void) | null
  onclose: ((ev: unknown) => void) | null
  onerror: ((ev: unknown) => void) | null
  send(data: string): void
  close(): void
}

export interface SlackDeps {
  fetch: typeof fetch
  openSocket(url: string): SocketLike
  getTokens(): { bot: string; app: string } | null
  setTokens(tokens: { bot: string; app: string } | null): void
  dataDir(): string
  projects(): Array<{ id: string; name: string }>
  send(input: SendMessageInput): Promise<{ runId: string }>
  artifactFile(projectId: string, artifactId: string): string | null
  tap(fn: (e: CoworkEvent) => void): () => void
  /** Pulsa un botón de un aviso de «Te necesita» (contestar un permiso desde Slack). */
  answerInbox?(inboxId: string, actionId: string): Promise<string | undefined>
  /** Crea un chat nuevo en el proyecto sin abrirlo (cada hilo de Slack es su propio chat). Devuelve su id. */
  newChat?(projectId: string, title: string): string
}

/** Hilos de Slack que se recuerdan (cada uno con su chat de kywai). */
export const KEEP_THREADS = 200

interface Saved {
  channel?: string
  channelName?: string
  /** Quien enlazó la conversación. */
  owner?: string
  /** Todos los del canal pueden mandar trabajo (si no, solo owner). */
  allowAll?: boolean
  projectId?: string
  pairCode?: string
  /** «canal:hilo» → su chat de kywai: lo que se escribe en el mismo hilo sigue en el mismo chat. */
  threads?: Record<string, { projectId: string; conversationId: string }>
}

/** Texto de Slack a texto normal: sin menciones al bot, con los enlaces y los signos de verdad. */
export function fromSlack(text: string): string {
  return text
    .replace(/<@[A-Z0-9]+>/g, '')
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, '$2 ($1)')
    .replace(/<(https?:[^>]+)>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim()
}

/** Markdown del equipo al «mrkdwn» de Slack: negritas, enlaces y títulos. */
export function toSlack(text: string): string {
  const t = text
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<$2|$1>')
    .replace(/\*\*([^*\n]+)\*\*/g, '*$1*')
    .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT - 1)}…` : t
}

/** ¿Este mensaje del chat de kywai es una respuesta que debe llegar a Slack? */
export function isReplyForSlack(m: ChatMessage, runs: Map<string, unknown>): boolean {
  if (!m.runId || !runs.has(m.runId)) return false
  if (m.author.type === 'user' || m.streaming || m.work || m.sharedFrom) return false
  return !!m.text?.trim() || !!m.artifactIds?.length
}

function newCode(): string {
  return String(randomInt(100000, 1000000))
}

export class SlackBridge {
  private saved: Saved = {}
  private socket: SocketLike | null = null
  private running = false
  private botUser: string | undefined
  private team: string | undefined
  private error: string | undefined
  /** Petición → dónde contestar (canal e hilo). */
  private runs = new Map<string, { channel: string; thread: string }>()
  private sent = new Set<string>()
  private untap: (() => void) | null = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private wait = 1000
  /** Permisos de sus peticiones que esperan respuesta en el hilo (chatPermisos.ts). */
  private perms = new PermissionRelay<{ channel: string; thread: string }>(
    (w, text) => this.reply(w.channel, w.thread, w.channel.startsWith('D') ? text : `${text}\n${tr('(En un canal, mencióname: «@kywai sí 3».)')}`),
    async (id, action) => (this.deps.answerInbox ? this.deps.answerInbox(id, action) : undefined)
  )

  constructor(private deps: SlackDeps) {
    this.saved = this.read()
  }

  private file(): string {
    return join(this.deps.dataDir(), 'slack.json')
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
      console.warn('[cowork] no se pudo guardar slack.json', e)
    }
  }

  status(): SlackStatus {
    const configured = !!this.deps.getTokens()
    const projects = this.deps.projects()
    const projectId = this.saved.projectId && projects.some((p) => p.id === this.saved.projectId) ? this.saved.projectId : projects[0]?.id
    return {
      configured,
      running: this.running,
      createUrl: SLACK_CREATE_URL,
      ...(this.team ? { team: this.team } : {}),
      ...(this.error ? { error: this.error } : {}),
      paired: this.saved.channel !== undefined,
      ...(this.saved.channelName ? { channelName: this.saved.channelName } : {}),
      allowAll: !!this.saved.allowAll,
      ...(configured && this.saved.channel === undefined ? { pairCode: this.ensureCode() } : {}),
      ...(projectId ? { projectId } : {})
    }
  }

  private ensureCode(): string {
    if (!this.saved.pairCode) {
      this.saved.pairCode = newCode()
      this.write()
    }
    return this.saved.pairCode
  }

  /** Guarda (o quita, con null) los dos tokens. Comprueba el del bot con auth.test y el de la app al conectar. */
  async setTokens(tokens: { bot: string; app: string } | null): Promise<SlackStatus> {
    this.stop()
    if (!tokens || !tokens.bot.trim() || !tokens.app.trim()) {
      this.deps.setTokens(null)
      this.saved = {}
      this.write()
      this.team = undefined
      this.error = undefined
      return this.status()
    }
    const bot = tokens.bot.trim()
    const app = tokens.app.trim()
    if (!/^xoxb-[\w-]{20,}$/.test(bot)) throw new Error(tr('El token del bot de Slack empieza por xoxb-'))
    if (!/^xapp-[\w-]{20,}$/.test(app)) throw new Error(tr('El token de la app de Slack empieza por xapp- (en «Basic Information» → «App-Level Tokens», con connections:write)'))
    const me = await this.call<{ user_id?: string; team?: string }>('auth.test', {}, bot)
    await this.call<{ url: string }>('apps.connections.open', {}, app)
    this.deps.setTokens({ bot, app })
    this.botUser = me.user_id
    this.team = me.team
    this.saved = { pairCode: newCode(), ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}) }
    this.write()
    this.start()
    return this.status()
  }

  setProject(projectId: string): SlackStatus {
    if (this.deps.projects().some((p) => p.id === projectId)) {
      this.saved.projectId = projectId
      this.write()
    }
    return this.status()
  }

  setAllowAll(on: boolean): SlackStatus {
    this.saved.allowAll = on
    this.write()
    return this.status()
  }

  unpair(): SlackStatus {
    this.saved = { ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}), pairCode: newCode() }
    this.write()
    return this.status()
  }

  start(): void {
    if (this.running || !this.deps.getTokens()) return
    this.running = true
    this.untap ??= this.deps.tap((e) => this.onEvent(e))
    void this.connect()
  }

  stop(): void {
    this.running = false
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    const s = this.socket
    this.socket = null
    try {
      s?.close()
    } catch {
      // ya cerrado
    }
  }

  private async call<T>(method: string, body: Record<string, unknown>, token?: string): Promise<T> {
    const t = token ?? this.deps.getTokens()?.bot
    if (!t) throw new Error(tr('Faltan los tokens de Slack'))
    const r = await this.deps.fetch(`${API}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', authorization: `Bearer ${t}` },
      body: JSON.stringify(body)
    })
    const j = (await r.json().catch(() => null)) as ({ ok?: boolean; error?: string } & T) | null
    if (!j?.ok) throw new Error(j?.error ? tr('Slack dice: {msg}', { msg: j.error }) : tr('Slack no respondió ({code})', { code: r.status }))
    return j
  }

  private later(): void {
    if (!this.running) return
    this.retry = setTimeout(() => void this.connect(), this.wait)
    this.wait = Math.min(this.wait * 2, 60_000)
  }

  private async connect(): Promise<void> {
    const tokens = this.deps.getTokens()
    if (!this.running || !tokens) return
    try {
      if (!this.botUser) {
        const me = await this.call<{ user_id?: string; team?: string }>('auth.test', {}, tokens.bot)
        this.botUser = me.user_id
        this.team = me.team
      }
      const { url } = await this.call<{ url: string }>('apps.connections.open', {}, tokens.app)
      const s = this.deps.openSocket(url)
      this.socket = s
      s.onmessage = (ev) => void this.onFrame(String(ev.data)).catch((e) => console.warn('[cowork] slack', e))
      s.onerror = () => undefined
      s.onclose = () => {
        if (this.socket !== s) return
        this.socket = null
        this.later()
      }
    } catch (e) {
      this.error = (e as Error).message
      this.later()
    }
  }

  /** Un mensaje del WebSocket de Socket Mode. Público para las pruebas. */
  async onFrame(raw: string): Promise<void> {
    let f: { type?: string; envelope_id?: string; payload?: { event?: SlackEvent } }
    try {
      f = JSON.parse(raw)
    } catch {
      return
    }
    if (f.type === 'hello') {
      this.error = undefined
      this.wait = 1000
      return
    }
    if (f.type === 'disconnect') {
      // Slack pide reconectar (rota las conexiones cada pocas horas): se abre otra.
      const s = this.socket
      this.socket = null
      try {
        s?.close()
      } catch {
        // ya cerrado
      }
      void this.connect()
      return
    }
    if (f.envelope_id) this.socket?.send(JSON.stringify({ envelope_id: f.envelope_id }))
    if (f.type === 'events_api' && f.payload?.event) await this.onMessage(f.payload.event)
  }

  async onMessage(e: SlackEvent): Promise<void> {
    if (e.bot_id || (e.subtype && e.subtype !== 'file_share') || !e.user || e.user === this.botUser) return
    const direct = e.channel_type === 'im' || e.channel.startsWith('D')
    // En un canal solo cuenta lo que menciona al bot (Slack manda entonces «app_mention»).
    if (!direct && e.type !== 'app_mention') return
    const text = fromSlack(e.text ?? '')
    const thread = e.thread_ts ?? e.ts
    if (this.saved.channel === undefined) {
      if (/^\d{6}$/.test(text) && text === this.saved.pairCode) {
        this.saved.channel = e.channel
        this.saved.owner = e.user
        this.saved.channelName = direct ? tr('mensaje directo') : await this.channelName(e.channel)
        this.saved.pairCode = undefined
        this.write()
        const p = this.project()
        await this.reply(e.channel, thread, tr('Listo: esta conversación está conectada con kywai. Lo que me escribas va al proyecto «{name}» y te contesto en el hilo. «proyectos» para cambiar de proyecto.', { name: p?.name ?? '?' }))
      } else {
        await this.reply(e.channel, thread, tr('Este bot es privado. Para conectarlo, escribe el código que sale en kywai → Ajustes → Conexión → Slack.'))
      }
      return
    }
    if (e.channel !== this.saved.channel) {
      await this.reply(e.channel, thread, tr('Este bot es privado.'))
      return
    }
    if (!this.saved.allowAll && this.saved.owner && e.user !== this.saved.owner) {
      await this.reply(e.channel, thread, tr('Solo quien conectó kywai puede pedirle trabajo aquí (se puede abrir a todo el canal en Ajustes → Conexión → Slack).'))
      return
    }
    const permAnswer = await this.perms.tryAnswer(text, (w) => w.channel === e.channel && w.thread === thread)
    if (permAnswer) {
      await this.reply(e.channel, thread, permAnswer)
      return
    }
    const projects = this.deps.projects()
    if (/^(proyectos?|projects?)$/i.test(text)) {
      const current = this.project()?.id
      await this.reply(e.channel, thread, [tr('Tus proyectos (cambia con «proyecto N»):'), ...projects.slice(0, 30).map((p, i) => `${i + 1}. ${p.name}${p.id === current ? ' ✓' : ''}`)].join('\n'))
      return
    }
    const pick = /^(?:proyecto|project)\s+(\d{1,3})$/i.exec(text)
    if (pick) {
      const p = projects[Number(pick[1]) - 1]
      if (p) {
        this.saved.projectId = p.id
        this.write()
      }
      await this.reply(e.channel, thread, p ? tr('Ahora escribes al proyecto «{name}».', { name: p.name }) : tr('No hay un proyecto con ese número. Escribe «proyectos».'))
      return
    }
    if (!text) {
      await this.reply(e.channel, thread, tr('Por ahora solo entiendo texto: escríbemelo.'))
      return
    }
    const p = this.project()
    if (!p) {
      await this.reply(e.channel, thread, tr('No hay ningún proyecto en kywai todavía.'))
      return
    }
    // Cada hilo de Slack es su propio chat en kywai: una mención nueva abre uno; lo que sigue en el hilo va al mismo.
    const key = `${e.channel}:${thread}`
    const known = this.saved.threads?.[key]
    const chat = known && projects.some((x) => x.id === known.projectId) ? known : this.openChat(p.id, key, text)
    const { runId } = await this.deps.send({ projectId: chat?.projectId ?? p.id, text, filePaths: [], ...(chat ? { conversationId: chat.conversationId } : {}) })
    this.runs.set(runId, { channel: e.channel, thread })
    // Un 👀 en el mensaje: «lo he visto y el equipo está en ello».
    await this.call('reactions.add', { channel: e.channel, timestamp: e.ts, name: 'eyes' }).catch(() => undefined)
  }

  /** Crea el chat de kywai de un hilo nuevo de Slack y lo recuerda. undefined si no se pudo (va al chat abierto). */
  private openChat(projectId: string, key: string, text: string): { projectId: string; conversationId: string } | undefined {
    if (!this.deps.newChat) return undefined
    try {
      const title = `Slack: ${text.replace(/\s+/g, ' ').slice(0, 60)}`
      const chat = { projectId, conversationId: this.deps.newChat(projectId, title) }
      const entries = Object.entries({ ...(this.saved.threads ?? {}), [key]: chat })
      this.saved.threads = Object.fromEntries(entries.slice(-KEEP_THREADS))
      this.write()
      return chat
    } catch (err) {
      console.warn('[cowork] slack: no se pudo crear el chat del hilo', err)
      return undefined
    }
  }

  private async channelName(id: string): Promise<string> {
    try {
      const r = await this.call<{ channel?: { name?: string } }>('conversations.info', { channel: id })
      return r.channel?.name ? `#${r.channel.name}` : id
    } catch {
      return id
    }
  }

  private project(): { id: string; name: string } | undefined {
    const projects = this.deps.projects()
    return projects.find((p) => p.id === this.saved.projectId) ?? projects[0]
  }

  private async reply(channel: string, thread: string, text: string): Promise<void> {
    await this.call('chat.postMessage', { channel, thread_ts: thread, text: toSlack(text), unfurl_links: false }).catch((e) =>
      console.warn('[cowork] slack chat.postMessage', e)
    )
  }

  private onEvent(e: CoworkEvent): void {
    if (e.kind === 'inbox.updated' && this.deps.answerInbox) {
      this.perms.onInbox(e.items, (runId) => this.runs.get(runId))
      return
    }
    if (e.kind !== 'message.upsert') return
    const m = e.message
    if (this.sent.has(m.id) || !isReplyForSlack(m, this.runs)) return
    const where = this.runs.get(m.runId as string)
    if (!where) return
    this.sent.add(m.id)
    void this.deliver(where, m)
  }

  private async deliver(where: { channel: string; thread: string }, m: ChatMessage): Promise<void> {
    if (m.text?.trim()) await this.reply(where.channel, where.thread, m.text)
    for (const id of (m.artifactIds ?? []).slice(0, MAX_FILES)) {
      const abs = this.deps.artifactFile(m.projectId, id)
      if (!abs) continue
      try {
        const size = statSync(abs).size
        if (size > MAX_FILE_BYTES) {
          await this.reply(where.channel, where.thread, tr('«{name}» es demasiado grande para Slack: ábrelo en kywai.', { name: basename(abs) }))
          continue
        }
        await this.upload(where, abs, size)
      } catch (e) {
        console.warn('[cowork] slack subir archivo', e)
      }
    }
  }

  /** Subida en tres pasos de Slack: pedir dirección, mandar los bytes y completar en el hilo. */
  private async upload(where: { channel: string; thread: string }, abs: string, size: number): Promise<void> {
    const bot = this.deps.getTokens()?.bot
    if (!bot) return
    const name = basename(abs)
    const form = new URLSearchParams({ filename: name, length: String(size) })
    const r = await this.deps.fetch(`${API}/files.getUploadURLExternal`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Bearer ${bot}` },
      body: form.toString()
    })
    const j = (await r.json().catch(() => null)) as { ok?: boolean; upload_url?: string; file_id?: string; error?: string } | null
    if (!j?.ok || !j.upload_url || !j.file_id) throw new Error(j?.error ?? 'files.getUploadURLExternal')
    await this.deps.fetch(j.upload_url, { method: 'POST', body: new Blob([readFileSync(abs)]) })
    await this.call('files.completeUploadExternal', { files: [{ id: j.file_id, title: name }], channel_id: where.channel, thread_ts: where.thread })
  }
}
