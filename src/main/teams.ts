// Hablar con kywai desde Microsoft Teams (22 nov 2026; idea de OpenComputer y de Qwen Code, que añadió un canal de
// Teams esta semana).
//
// Un bot de Teams de verdad necesita una dirección pública y un registro en Azure Bot Service; kywai corre en tu
// equipo sin puertos abiertos, así que usa Microsoft Graph con TU cuenta (como Telegram, todo hacia fuera):
// - Entras con un código (microsoft.com/devicelogin, el mismo sistema que «Mi YouTube»): permisos Chat.ReadWrite
//   (tus chats), Files.ReadWrite (subir lo entregado a tu OneDrive, carpeta «kywai») y User.Read. Ninguno pide
//   permiso del administrador. Vale con cuentas de trabajo o de centro educativo (Graph no da los chats de las
//   cuentas personales de Teams).
// - Eliges UN chat: el tuyo contigo mismo o un chat de grupo. kywai mira cada pocos segundos si hay mensajes nuevos
//   tuyos en él (o de cualquiera del chat, si lo abres) y los manda al proyecto como mensajes tuyos.
// - La respuesta vuelve a ese chat marcada con 🤖, con hasta MAX_FILES archivos (subidos a OneDrive y adjuntos).
// Los tokens se guardan cifrados con las claves de los agentes; el resto en workspace/teams.json.

import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import type { ChatMessage, CoworkEvent, SendMessageInput, TeamsStatus } from '@shared/types'

const GRAPH = 'https://graph.microsoft.com/v1.0'
const LOGIN = 'https://login.microsoftonline.com/organizations/oauth2/v2.0'
export const TEAMS_SCOPES = 'Chat.ReadWrite Files.ReadWrite User.Read offline_access'
export const MAX_FILES = 3
/** Subida simple de Graph: hasta 250 MB. */
export const MAX_FILE_BYTES = 200 * 1024 * 1024
export const MAX_TEXT = 20000
/** Cada cuánto se mira el chat. */
export const POLL_MS = 5000
/** Marca de lo que escribe kywai (así no se lee a sí mismo en tu chat contigo mismo). */
export const BOT_MARK = '🤖'

export interface TeamsDeps {
  fetch: typeof fetch
  /** El id de la app de Microsoft Entra de kywai (cliente público), si la versión lo trae. */
  clientId(): string | null
  getTokens(): Tokens | null
  setTokens(t: Tokens | null): void
  dataDir(): string
  projects(): Array<{ id: string; name: string }>
  send(input: SendMessageInput): Promise<{ runId: string }>
  artifactFile(projectId: string, artifactId: string): string | null
  tap(fn: (e: CoworkEvent) => void): () => void
  now?(): number
}

export interface Tokens {
  access: string
  refresh: string
  /** Cuándo caduca el de acceso (ms). */
  expires: number
}

interface Saved {
  /** Id de una app de Entra propia (si la versión de kywai no trae la suya o el usuario quiere la de su empresa). */
  clientId?: string
  me?: { id: string; name: string }
  chatId?: string
  chatName?: string
  allowAll?: boolean
  projectId?: string
  /** Último mensaje visto (fecha ISO de Graph). */
  since?: string
}

interface GraphMessage {
  id: string
  createdDateTime: string
  messageType?: string
  deletedDateTime?: string | null
  from?: { user?: { id?: string; displayName?: string } } | null
  body?: { contentType?: string; content?: string }
}

/** HTML de un mensaje de Teams a texto. */
export function fromTeams(html: string): string {
  return html
    .replace(/<at[^>]*>[^<]*<\/at>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

/** Markdown del equipo a HTML de Teams (lo básico: negritas, enlaces, títulos y saltos de línea). */
export function toTeams(text: string): string {
  let t = text.trim()
  if (t.length > MAX_TEXT) t = `${t.slice(0, MAX_TEXT - 1)}…`
  return t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>')
    .replace(/\n/g, '<br>')
}

export function isReplyForTeams(m: ChatMessage, runs: Set<string>): boolean {
  if (!m.runId || !runs.has(m.runId)) return false
  if (m.author.type === 'user' || m.streaming || m.work || m.sharedFrom) return false
  return !!m.text?.trim() || !!m.artifactIds?.length
}

export class TeamsBridge {
  private saved: Saved = {}
  private timer: ReturnType<typeof setTimeout> | null = null
  private running = false
  private error: string | undefined
  /** Inicio de sesión en marcha (código para microsoft.com/devicelogin). */
  private login: { code: string; url: string; device: string; until: number; every: number } | null = null
  private runs = new Set<string>()
  private sent = new Set<string>()
  /** Mensajes que ha escrito kywai (para no leerlos como tuyos). */
  private mine = new Set<string>()
  private untap: (() => void) | null = null

  constructor(private deps: TeamsDeps) {
    this.saved = this.read()
  }

  private client(): string | null {
    return this.saved.clientId ?? this.deps.clientId()
  }

  /** Usar la app de Entra de tu empresa (o quitarla, con null). */
  setClientId(id: string | null): TeamsStatus {
    const v = id?.trim()
    if (v && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new Error(tr('El id de la app parece un código como 00000000-0000-0000-0000-000000000000.'))
    if (v) this.saved.clientId = v
    else delete this.saved.clientId
    this.write()
    return this.status()
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  private file(): string {
    return join(this.deps.dataDir(), 'teams.json')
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
      console.warn('[cowork] no se pudo guardar teams.json', e)
    }
  }

  status(): TeamsStatus {
    const projects = this.deps.projects()
    const projectId = this.saved.projectId && projects.some((p) => p.id === this.saved.projectId) ? this.saved.projectId : projects[0]?.id
    const login = this.login && this.login.until > this.now() ? this.login : null
    return {
      available: !!this.client(),
      ownApp: !!this.saved.clientId,
      signedIn: !!this.deps.getTokens(),
      running: this.running,
      ...(this.saved.me ? { account: this.saved.me.name } : {}),
      ...(login ? { loginCode: login.code, loginUrl: login.url } : {}),
      ...(this.error ? { error: this.error } : {}),
      ...(this.saved.chatId ? { chatId: this.saved.chatId, chatName: this.saved.chatName } : {}),
      allowAll: !!this.saved.allowAll,
      ...(projectId ? { projectId } : {})
    }
  }

  private async form<T>(url: string, body: Record<string, string>): Promise<{ ok: boolean; json: T }> {
    const r = await this.deps.fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body).toString()
    })
    return { ok: r.ok, json: ((await r.json().catch(() => ({}))) as T) ?? ({} as T) }
  }

  /** Empieza a entrar con tu cuenta: devuelve el código que escribir en microsoft.com/devicelogin. */
  async signIn(): Promise<TeamsStatus> {
    const client = this.client()
    if (!client) throw new Error(tr('Teams aún no está disponible en esta versión de kywai.'))
    const { ok, json } = await this.form<{ device_code?: string; user_code?: string; verification_uri?: string; expires_in?: number; interval?: number; error_description?: string }>(
      `${LOGIN}/devicecode`,
      { client_id: client, scope: TEAMS_SCOPES }
    )
    if (!ok || !json.device_code || !json.user_code) throw new Error(json.error_description ?? tr('Microsoft no dio un código para entrar.'))
    this.login = {
      code: json.user_code,
      url: json.verification_uri ?? 'https://microsoft.com/devicelogin',
      device: json.device_code,
      until: this.now() + (json.expires_in ?? 900) * 1000,
      every: Math.max(json.interval ?? 5, 2) * 1000
    }
    this.error = undefined
    void this.waitLogin()
    return this.status()
  }

  /** Mira si ya entraste (lo llama solo signIn cada pocos segundos). Público para las pruebas. */
  async pollLogin(): Promise<'done' | 'pending' | 'failed'> {
    const l = this.login
    const client = this.client()
    if (!l || !client) return 'failed'
    if (l.until < this.now()) {
      this.login = null
      this.error = tr('El código caducó: vuelve a pulsar «Entrar».')
      return 'failed'
    }
    const { json } = await this.form<{ access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string }>(`${LOGIN}/token`, {
      client_id: client,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: l.device
    })
    if (json.access_token && json.refresh_token) {
      this.login = null
      this.deps.setTokens({ access: json.access_token, refresh: json.refresh_token, expires: this.now() + (json.expires_in ?? 3600) * 1000 - 60_000 })
      const me = await this.graph<{ id: string; displayName?: string; userPrincipalName?: string }>('GET', '/me')
      this.saved = { ...this.saved, me: { id: me.id, name: me.displayName ?? me.userPrincipalName ?? me.id } }
      this.write()
      return 'done'
    }
    if (json.error === 'authorization_pending' || json.error === 'slow_down') return 'pending'
    this.login = null
    this.error = json.error_description?.split('\n')[0] ?? json.error ?? tr('No se pudo entrar en Microsoft.')
    return 'failed'
  }

  private async waitLogin(): Promise<void> {
    while (this.login) {
      await new Promise((r) => setTimeout(r, this.login?.every ?? 5000))
      const r = await this.pollLogin().catch((e) => {
        this.error = (e as Error).message
        return 'failed' as const
      })
      if (r !== 'pending') return
    }
  }

  async signOut(): Promise<TeamsStatus> {
    this.stop()
    this.login = null
    this.deps.setTokens(null)
    this.saved = { ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}), ...(this.saved.clientId ? { clientId: this.saved.clientId } : {}) }
    this.write()
    this.error = undefined
    return this.status()
  }

  private async token(): Promise<string> {
    const t = this.deps.getTokens()
    if (!t) throw new Error(tr('Entra antes con tu cuenta de Microsoft.'))
    if (t.expires > this.now()) return t.access
    const client = this.client()
    if (!client) throw new Error(tr('Teams aún no está disponible en esta versión de kywai.'))
    const { json } = await this.form<{ access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string }>(`${LOGIN}/token`, {
      client_id: client,
      grant_type: 'refresh_token',
      refresh_token: t.refresh,
      scope: TEAMS_SCOPES
    })
    if (!json.access_token) throw new Error(json.error_description?.split('\n')[0] ?? tr('Microsoft cerró la sesión: vuelve a entrar.'))
    const next = { access: json.access_token, refresh: json.refresh_token ?? t.refresh, expires: this.now() + (json.expires_in ?? 3600) * 1000 - 60_000 }
    this.deps.setTokens(next)
    return next.access
  }

  private async graph<T>(method: string, path: string, body?: unknown, raw?: { body: Blob; type: string }): Promise<T> {
    const access = await this.token()
    const r = await this.deps.fetch(path.startsWith('https://') ? path : `${GRAPH}${path}`, {
      method,
      headers: { authorization: `Bearer ${access}`, ...(raw ? { 'content-type': raw.type } : body !== undefined ? { 'content-type': 'application/json' } : {}) },
      ...(raw ? { body: raw.body } : body !== undefined ? { body: JSON.stringify(body) } : {})
    })
    const j = (await r.json().catch(() => null)) as (T & { error?: { message?: string } }) | null
    if (!r.ok) throw new Error(j?.error?.message ? tr('Teams dice: {msg}', { msg: j.error.message }) : tr('Teams no respondió ({code})', { code: r.status }))
    return j as T
  }

  /** Tus chats para elegir: el tuyo contigo mismo primero, luego los de grupo y los de dos. */
  async chats(): Promise<Array<{ id: string; name: string }>> {
    const r = await this.graph<{ value: Array<{ id: string; topic?: string | null; chatType?: string; members?: Array<{ displayName?: string; userId?: string }> }> }>(
      'GET',
      '/me/chats?$expand=members&$top=50'
    )
    const me = this.saved.me?.id
    const out = r.value.map((c) => {
      const others = (c.members ?? []).filter((m) => m.userId !== me).map((m) => m.displayName ?? '?')
      const self = c.id === '48:notes' || (c.chatType === 'oneOnOne' && others.length === 0)
      return { id: c.id, name: self ? tr('Tú (chat contigo mismo)') : c.topic || others.slice(0, 3).join(', ') || c.id, self }
    })
    if (!out.some((c) => c.self)) out.unshift({ id: '48:notes', name: tr('Tú (chat contigo mismo)'), self: true })
    return out.sort((a, b) => Number(b.self) - Number(a.self)).map(({ id, name }) => ({ id, name }))
  }

  async setChat(chatId: string, chatName: string): Promise<TeamsStatus> {
    this.saved.chatId = chatId
    this.saved.chatName = chatName
    // Lo escrito antes de elegirlo no cuenta.
    this.saved.since = new Date(this.now()).toISOString()
    this.write()
    this.start()
    const p = this.project()
    await this.post(tr('{mark} kywai está conectado a este chat. Lo que escribas aquí va al proyecto «{name}» y te contesto aquí. «proyectos» para cambiar de proyecto.', { mark: BOT_MARK, name: p?.name ?? '?' })).catch(
      (e) => (this.error = (e as Error).message)
    )
    return this.status()
  }

  setProject(projectId: string): TeamsStatus {
    if (this.deps.projects().some((p) => p.id === projectId)) {
      this.saved.projectId = projectId
      this.write()
    }
    return this.status()
  }

  setAllowAll(on: boolean): TeamsStatus {
    this.saved.allowAll = on
    this.write()
    return this.status()
  }

  start(): void {
    if (this.running || !this.deps.getTokens() || !this.saved.chatId) return
    this.running = true
    this.untap ??= this.deps.tap((e) => this.onEvent(e))
    const tick = async (): Promise<void> => {
      if (!this.running) return
      await this.poll().catch((e) => (this.error = (e as Error).message))
      if (this.running) this.timer = setTimeout(() => void tick(), POLL_MS)
    }
    void tick()
  }

  stop(): void {
    this.running = false
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /** Lee los mensajes nuevos del chat elegido. Público para las pruebas. */
  async poll(): Promise<void> {
    const chat = this.saved.chatId
    if (!chat) return
    const r = await this.graph<{ value: GraphMessage[] }>('GET', `/chats/${encodeURIComponent(chat)}/messages?$top=20&$orderby=createdDateTime desc`)
    this.error = undefined
    const since = this.saved.since ?? ''
    const fresh = r.value.filter((m) => m.createdDateTime > since).sort((a, b) => a.createdDateTime.localeCompare(b.createdDateTime))
    for (const m of fresh) {
      this.saved.since = m.createdDateTime
      await this.onMessage(m).catch((e) => console.warn('[cowork] teams', e))
    }
    if (fresh.length) this.write()
  }

  private async onMessage(m: GraphMessage): Promise<void> {
    if (m.messageType && m.messageType !== 'message') return
    if (m.deletedDateTime || this.mine.has(m.id)) return
    const text = fromTeams(m.body?.content ?? '')
    if (!text || text.startsWith(BOT_MARK)) return
    const from = m.from?.user?.id
    if (!from) return
    if (!this.saved.allowAll && from !== this.saved.me?.id) return
    const projects = this.deps.projects()
    if (/^(proyectos?|projects?)$/i.test(text)) {
      const current = this.project()?.id
      await this.post([tr('Tus proyectos (cambia con «proyecto N»):'), ...projects.slice(0, 30).map((p, i) => `${i + 1}. ${p.name}${p.id === current ? ' ✓' : ''}`)].join('\n'))
      return
    }
    const pick = /^(?:proyecto|project)\s+(\d{1,3})$/i.exec(text)
    if (pick) {
      const p = projects[Number(pick[1]) - 1]
      if (p) {
        this.saved.projectId = p.id
        this.write()
      }
      await this.post(p ? tr('Ahora escribes al proyecto «{name}».', { name: p.name }) : tr('No hay un proyecto con ese número. Escribe «proyectos».'))
      return
    }
    const p = this.project()
    if (!p) {
      await this.post(tr('No hay ningún proyecto en kywai todavía.'))
      return
    }
    const { runId } = await this.deps.send({ projectId: p.id, text, filePaths: [] })
    this.runs.add(runId)
  }

  private project(): { id: string; name: string } | undefined {
    const projects = this.deps.projects()
    return projects.find((p) => p.id === this.saved.projectId) ?? projects[0]
  }

  private async post(text: string, attachments?: Array<{ id: string; contentType: 'reference'; contentUrl: string; name: string }>): Promise<void> {
    const chat = this.saved.chatId
    if (!chat) return
    const marked = text.startsWith(BOT_MARK) ? text : `${BOT_MARK} ${text}`
    const tags = (attachments ?? []).map((a) => `<attachment id="${a.id}"></attachment>`).join('')
    const r = await this.graph<{ id: string }>('POST', `/chats/${encodeURIComponent(chat)}/messages`, {
      body: { contentType: 'html', content: toTeams(marked) + tags },
      ...(attachments?.length ? { attachments } : {})
    })
    if (r?.id) this.mine.add(r.id)
  }

  private onEvent(e: CoworkEvent): void {
    if (e.kind !== 'message.upsert') return
    const m = e.message
    if (this.sent.has(m.id) || !isReplyForTeams(m, this.runs)) return
    this.sent.add(m.id)
    void this.deliver(m).catch((err) => console.warn('[cowork] teams responder', err))
  }

  private async deliver(m: ChatMessage): Promise<void> {
    const files: Array<{ id: string; contentType: 'reference'; contentUrl: string; name: string }> = []
    const notes: string[] = []
    for (const id of (m.artifactIds ?? []).slice(0, MAX_FILES)) {
      const abs = this.deps.artifactFile(m.projectId, id)
      if (!abs) continue
      try {
        if (statSync(abs).size > MAX_FILE_BYTES) {
          notes.push(tr('«{name}» es demasiado grande para Teams: ábrelo en kywai.', { name: basename(abs) }))
          continue
        }
        files.push(await this.upload(abs))
      } catch (e) {
        console.warn('[cowork] teams subir archivo', e)
      }
    }
    const text = [m.text?.trim(), ...notes].filter(Boolean).join('\n\n') || tr('Aquí tienes:')
    await this.post(text, files)
  }

  /** Sube un entregable a tu OneDrive (carpeta «kywai») para adjuntarlo al mensaje. */
  private async upload(abs: string): Promise<{ id: string; contentType: 'reference'; contentUrl: string; name: string }> {
    const name = basename(abs)
    const item = await this.graph<{ webUrl: string; name: string; eTag?: string }>(
      'PUT',
      `/me/drive/root:/kywai/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=rename`,
      undefined,
      { body: new Blob([readFileSync(abs)]), type: 'application/octet-stream' }
    )
    const guid = /\{?([0-9a-f-]{36})\}?/i.exec(item.eTag ?? '')?.[1] ?? randomUUID()
    return { id: guid, contentType: 'reference', contentUrl: item.webUrl, name: item.name ?? name }
  }
}
