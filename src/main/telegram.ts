// Hablar con kywai por Telegram (20 nov 2026; idea de OpenClaw, Hermes y Manus, que se usan desde la mensajería).
//
// El usuario crea un bot con @BotFather y pega su token en Ajustes → Conexión. kywai pregunta a Telegram por los
// mensajes nuevos (getUpdates con espera larga: no hace falta abrir ningún puerto ni tener una dirección pública) y:
// - Enlaza UN chat privado: la persona que le escribe «/start <código>» con el código que enseña Ajustes. Los demás
//   reciben que el bot es privado. Así nadie que encuentre el bot puede mandar trabajo a tus agentes.
//   Desde la 1.336.0 (revisión de seguridad): el código caduca a los 10 min, 5 códigos mal puestos bloquean el enlace
//   15 min (y cambian el código), solo se enlaza desde un chat privado (en un grupo se avisa en Ajustes) y lo que
//   llega se acepta por la persona (id de usuario de Telegram), no por el chat.
// - Lo que escribes en ese chat entra al proyecto elegido como un mensaje tuyo (pasa por el coordinador como siempre).
// - Lo que responde el equipo a esas peticiones (no las tareas a medias) vuelve al chat de Telegram, con los archivos
//   entregados (hasta MAX_FILES, de menos de 45 MB, el límite de los bots).
// El token se guarda cifrado con las claves de los agentes; el resto en workspace/telegram.json.
//
// Desde la 1.21.4 (idea de AnyModelBot) no se pierde ninguna respuesta: todo lo que va a Telegram pasa por una cola
// guardada en disco (telegram-outbox.json). Si Telegram no contesta, no hay red o pide esperar (429), se reintenta
// con esperas cada vez más largas, en orden, también tras reiniciar kywai. Las peticiones hechas desde Telegram y lo
// ya enviado también se guardan, así la respuesta a algo que pediste antes de cerrar kywai llega igual. Lo que lleva
// más de un día sin poder salir, o que Telegram rechaza para siempre (chat borrado, bot bloqueado), se descarta.

import { randomInt } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import type { ChatMessage, CoworkEvent, SendMessageInput, TelegramStatus } from '@shared/types'
import { PermissionRelay } from './chatPermisos'

const API = 'https://api.telegram.org'
/** Archivos que se mandan como mucho por respuesta. */
export const MAX_FILES = 3
/** Límite de los bots para enviar documentos (50 MB), con margen. */
export const MAX_FILE_BYTES = 45 * 1024 * 1024
/** Largo máximo de un mensaje de Telegram. */
export const MAX_TEXT = 4000
/** Lo que no sale en este tiempo se descarta (ya no sirve de nada). */
export const OUTBOX_MAX_AGE = 24 * 60 * 60 * 1000
/** Espera máxima entre reintentos. */
export const OUTBOX_MAX_WAIT = 10 * 60 * 1000
/** Peticiones y mensajes enviados que se recuerdan (los más recientes). */
const KEEP_RUNS = 100
const KEEP_SENT = 400
/** El código para enlazar el chat caduca a los 10 minutos. */
export const PAIR_CODE_TTL = 10 * 60 * 1000
/** Códigos mal puestos seguidos antes de bloquear el enlace. */
export const PAIR_MAX_FAILS = 5
/** Cuánto dura el bloqueo tras PAIR_MAX_FAILS códigos mal puestos. */
export const PAIR_LOCK_MS = 15 * 60 * 1000

/** Sin tildes ni mayúsculas, para comparar nombres de proyecto. */
const plain = (v: string): string => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/**
 * Un encargo para otro proyecto dentro del mensaje: «/proyecto 2 texto», «/proyecto Tienda: texto» o, en una frase,
 * «en el proyecto Tienda: texto» (con «:» o con el número). ``explicit``: empieza por /proyecto, así que si no encaja se avisa.
 */
export function parseProjectTarget(text: string): { ref: string; body: string; explicit: boolean } | undefined {
  const num = /^\/proyecto\s+(\d{1,3})\s+([\s\S]+)$/i.exec(text)
  if (num) return { ref: num[1], body: num[2].trim(), explicit: true }
  const named = /^\/proyecto\s+([^:\n]{1,60}?)\s*:\s*([\s\S]+)$/i.exec(text)
  if (named) return { ref: named[1].trim(), body: named[2].trim(), explicit: true }
  const said = /^(?:en|para)\s+(?:el\s+)?proyecto\s+(?:(\d{1,3})\s+(?=\S)|([^:\n]{1,60}?)\s*:\s*)([\s\S]+)$/i.exec(text)
  if (said) return { ref: (said[1] ?? said[2]).trim(), body: said[3].trim(), explicit: false }
  return undefined
}

/** El proyecto al que se refiere ``ref`` (número de /proyectos o nombre, sin tildes ni mayúsculas); 'ambiguous' si encajan varios. */
export function findProject<T extends { id: string; name: string }>(projects: T[], ref: string): T | 'ambiguous' | undefined {
  if (/^\d{1,3}$/.test(ref)) return projects[Number(ref) - 1]
  const want = plain(ref)
  if (!want) return undefined
  const exact = projects.filter((p) => plain(p.name) === want)
  if (exact.length) return exact.length === 1 ? exact[0] : 'ambiguous'
  for (const test of [(n: string) => n.startsWith(want), (n: string) => n.includes(want)]) {
    const hit = projects.filter((p) => test(plain(p.name)))
    if (hit.length) return hit.length === 1 ? hit[0] : 'ambiguous'
  }
  return undefined
}

export interface TelegramDeps {
  fetch: typeof fetch
  /** El token guardado (cifrado), o null. */
  getToken(): string | null
  setToken(token: string | null): void
  /** Carpeta de datos de kywai (para telegram.json). */
  dataDir(): string
  projects(): Array<{ id: string; name: string }>
  send(input: SendMessageInput): Promise<{ runId: string }>
  /** Ruta absoluta de un entregable, o null. */
  artifactFile(projectId: string, artifactId: string): string | null
  tap(fn: (e: CoworkEvent) => void): () => void
  /** Pulsa un botón de un aviso de «Te necesita» (contestar un permiso desde Telegram). */
  answerInbox?(inboxId: string, actionId: string): Promise<string | undefined>
  /** Reloj (las pruebas lo cambian). */
  now?(): number
}

/** Un mensaje o archivo esperando para salir hacia Telegram. */
export interface OutboxItem {
  id: string
  chatId: number
  text?: string
  /** Ruta absoluta de un archivo a mandar como documento. */
  file?: string
  /** Ruta absoluta de una nota de voz (OGG con Opus) a mandar como mensaje de voz. */
  voice?: string
  createdAt: number
  tries: number
  /** No reintentar antes de este momento. */
  nextAt: number
}

/** Error de Telegram con lo que hace falta para decidir si reintentar. */
export class TelegramError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter?: number
  ) {
    super(message)
  }
  /** Telegram no lo aceptará nunca (chat borrado, bot bloqueado, petición mal hecha): no reintentar. */
  get permanent(): boolean {
    return this.status === 400 || this.status === 403 || this.status === 404
  }
}

/** Espera antes del reintento número `tries` (5 s, 10 s, 20 s… hasta 10 min), o la que pide Telegram. */
export function outboxDelay(tries: number, retryAfter?: number): number {
  if (retryAfter && retryAfter > 0) return Math.min(retryAfter * 1000, OUTBOX_MAX_WAIT)
  return Math.min(5000 * 2 ** Math.max(0, tries - 1), OUTBOX_MAX_WAIT)
}

interface Saved {
  chatId?: number
  chatName?: string
  /** La persona de Telegram que enlazó el chat: solo ella puede dar órdenes. */
  userId?: number
  projectId?: string
  pairCode?: string
  /** Cuándo se creó el código (caduca a los PAIR_CODE_TTL). */
  pairCodeAt?: number
  /** Códigos mal puestos seguidos y hasta cuándo está bloqueado el enlace. */
  pairFails?: number
  pairLockedUntil?: number
  /** Último intento de enlazar desde un grupo (se avisa en Ajustes). */
  groupAttempt?: { at: number; title?: string }
  offset?: number
  /** Peticiones lanzadas desde Telegram (para que su respuesta llegue aunque kywai se reinicie). */
  runs?: string[]
  /** Mensajes del chat de kywai ya puestos en la cola. */
  sent?: string[]
  /** «/avisos no»: sin notas de voz cuando algo espera en «Te necesita». */
  voiceOff?: boolean
}

/** El texto que se manda a Telegram: sin pasar del límite. */
export function clipForTelegram(text: string): string {
  const t = text.trim()
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT - 1)}…` : t
}

/** ¿Este mensaje del chat de kywai es una respuesta que debe llegar a Telegram? */
export function isReplyForTelegram(m: ChatMessage, runs: Set<string>): boolean {
  if (!m.runId || !runs.has(m.runId)) return false
  if (m.author.type === 'user' || m.streaming || m.work || m.sharedFrom) return false
  return !!m.text?.trim() || !!m.artifactIds?.length
}

/** Código para enlazar el chat (6 cifras). */
function newCode(): string {
  return String(randomInt(100000, 1000000))
}

export class TelegramBridge {
  private saved: Saved = {}
  private ctrl: AbortController | null = null
  private botName: string | undefined
  private error: string | undefined
  /** Peticiones lanzadas desde Telegram (sus respuestas vuelven allí). */
  private runs = new Set<string>()
  /** Permisos de sus peticiones que esperan respuesta: se contestan con «sí 3», «no 3» o «siempre 3» (chatPermisos.ts). */
  private perms = new PermissionRelay<number>(
    (chatId, text) => this.reply(chatId, text),
    async (id, action) => (this.deps.answerInbox ? this.deps.answerInbox(id, action) : undefined)
  )
  /** Mensajes ya enviados (un mensaje se actualiza varias veces mientras se escribe). */
  private sent = new Set<string>()
  private untap: (() => void) | null = null
  private outbox: OutboxItem[] = []
  private flushing = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private seq = 0

  constructor(private deps: TelegramDeps) {
    this.saved = this.read()
    this.migrate()
    this.runs = new Set(this.saved.runs ?? [])
    this.sent = new Set(this.saved.sent ?? [])
    this.outbox = this.readOutbox()
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  /**
   * Enlaces de antes de autorizar por persona: en un chat privado el id del chat es el de la persona, así que se
   * guarda. Un grupo enlazado antes no dice quién lo enlazó: se desenlaza y Ajustes avisa de que hay que repetirlo
   * desde un chat privado.
   */
  private migrate(): void {
    if (this.saved.chatId === undefined || this.saved.userId !== undefined) return
    if (this.saved.chatId > 0) this.saved.userId = this.saved.chatId
    else {
      this.saved = {
        ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}),
        ...(this.saved.offset ? { offset: this.saved.offset } : {}),
        groupAttempt: { at: this.now(), ...(this.saved.chatName ? { title: this.saved.chatName } : {}) }
      }
    }
    this.write()
  }

  private file(): string {
    return join(this.deps.dataDir(), 'telegram.json')
  }

  private outboxFile(): string {
    return join(this.deps.dataDir(), 'telegram-outbox.json')
  }

  private readOutbox(): OutboxItem[] {
    try {
      const f = this.outboxFile()
      const list = existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as OutboxItem[]) : []
      return Array.isArray(list) ? list.filter((i) => typeof i?.chatId === 'number' && (i.text || i.file || i.voice)) : []
    } catch {
      return []
    }
  }

  private writeOutbox(): void {
    try {
      mkdirSync(dirname(this.outboxFile()), { recursive: true })
      writeFileSync(this.outboxFile(), JSON.stringify(this.outbox))
    } catch (e) {
      console.warn('[cowork] no se pudo guardar telegram-outbox.json', e)
    }
  }

  /** Lo que espera en la cola para salir (para Ajustes y las pruebas). */
  pending(): readonly OutboxItem[] {
    return this.outbox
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
      console.warn('[cowork] no se pudo guardar telegram.json', e)
    }
  }

  status(): TelegramStatus {
    const token = !!this.deps.getToken()
    const projects = this.deps.projects()
    const projectId = this.saved.projectId && projects.some((p) => p.id === this.saved.projectId) ? this.saved.projectId : projects[0]?.id
    return {
      configured: token,
      running: !!this.ctrl,
      ...(this.botName ? { botName: this.botName } : {}),
      ...(this.error ? { error: this.error } : {}),
      paired: this.saved.chatId !== undefined,
      ...(this.saved.chatName ? { chatName: this.saved.chatName } : {}),
      ...(token && this.saved.chatId === undefined ? this.pairInfo() : {}),
      ...(this.saved.chatId === undefined && this.saved.groupAttempt
        ? { groupAttempt: { at: this.saved.groupAttempt.at, ...(this.saved.groupAttempt.title ? { title: this.saved.groupAttempt.title } : {}) } }
        : {}),
      ...(projectId ? { projectId } : {}),
      ...(this.outbox.length ? { pending: this.outbox.length } : {})
    }
  }

  /** El código vigente y cuándo caduca, o hasta cuándo está bloqueado el enlace. */
  private pairInfo(): Pick<TelegramStatus, 'pairCode' | 'pairCodeExpiresAt' | 'pairLockedUntil'> {
    if (this.locked()) return { pairLockedUntil: this.saved.pairLockedUntil }
    const code = this.ensureCode()
    return { pairCode: code, pairCodeExpiresAt: (this.saved.pairCodeAt ?? this.now()) + PAIR_CODE_TTL }
  }

  private locked(): boolean {
    return !!this.saved.pairLockedUntil && this.saved.pairLockedUntil > this.now()
  }

  /** El código vigente: uno nuevo si no hay o ya caducó. */
  private ensureCode(): string {
    const at = this.saved.pairCodeAt
    if (!this.saved.pairCode || at === undefined || this.now() - at >= PAIR_CODE_TTL) {
      this.saved.pairCode = newCode()
      this.saved.pairCodeAt = this.now()
      this.write()
    }
    return this.saved.pairCode
  }

  /** Un código nuevo (el anterior deja de valer). */
  private freshCode(): Pick<Saved, 'pairCode' | 'pairCodeAt'> {
    return { pairCode: newCode(), pairCodeAt: this.now() }
  }

  /** Un código mal puesto o caducado: al llegar a PAIR_MAX_FAILS se bloquea el enlace un rato y el código cambia. */
  private pairFailed(): void {
    this.saved.pairFails = (this.saved.pairFails ?? 0) + 1
    if (this.saved.pairFails >= PAIR_MAX_FAILS) {
      this.saved.pairLockedUntil = this.now() + PAIR_LOCK_MS
      this.saved.pairFails = 0
      Object.assign(this.saved, this.freshCode())
    }
    this.write()
  }

  /** Guarda (o quita, con null) el token del bot y arranca o para la escucha. Comprueba el token con getMe. */
  async setToken(token: string | null): Promise<TelegramStatus> {
    this.stop()
    if (token === null || !token.trim()) {
      this.deps.setToken(null)
      this.saved = {}
      this.write()
      this.clearOutbox()
      this.botName = undefined
      this.error = undefined
      return this.status()
    }
    const clean = token.trim()
    if (!/^\d{5,15}:[\w-]{20,80}$/.test(clean)) throw new Error(tr('Ese token no parece de Telegram (se parece a 123456789:ABC…).'))
    const me = await this.call<{ username?: string }>('getMe', {}, clean)
    this.deps.setToken(clean)
    this.botName = me.username
    this.saved = { ...this.freshCode(), ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}) }
    this.write()
    this.start()
    return this.status()
  }

  setProject(projectId: string): TelegramStatus {
    if (this.deps.projects().some((p) => p.id === projectId)) {
      this.saved.projectId = projectId
      this.write()
    }
    return this.status()
  }

  /** Desenlaza el chat: hará falta un código nuevo. */
  unpair(): TelegramStatus {
    this.clearOutbox()
    this.saved = { ...(this.saved.projectId ? { projectId: this.saved.projectId } : {}), ...this.freshCode(), ...(this.saved.offset ? { offset: this.saved.offset } : {}) }
    this.write()
    return this.status()
  }

  /** Arranca la escucha si hay token. */
  start(): void {
    if (this.ctrl || !this.deps.getToken()) return
    const ctrl = new AbortController()
    this.ctrl = ctrl
    this.untap ??= this.deps.tap((e) => this.onEvent(e))
    void this.loop(ctrl.signal)
    this.schedule(0)
  }

  stop(): void {
    this.ctrl?.abort()
    this.ctrl = null
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private clearOutbox(): void {
    this.outbox = []
    this.runs.clear()
    this.sent.clear()
    this.writeOutbox()
  }

  private async call<T>(method: string, body: Record<string, unknown>, token = this.deps.getToken(), signal?: AbortSignal): Promise<T> {
    if (!token) throw new Error(tr('Falta el token del bot'))
    const r = await this.deps.fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {})
    })
    return this.parse<T>(r)
  }

  private async parse<T>(r: Response): Promise<T> {
    const j = (await r.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } } | null
    if (!j?.ok)
      throw new TelegramError(
        j?.description ? tr('Telegram dice: {msg}', { msg: j.description }) : tr('Telegram no respondió ({code})', { code: r.status }),
        j?.error_code ?? r.status,
        j?.parameters?.retry_after
      )
    return j.result as T
  }

  private async loop(signal: AbortSignal): Promise<void> {
    let wait = 1000
    while (!signal.aborted) {
      try {
        const updates = await this.call<Array<{ update_id: number; message?: TgMessage }>>(
          'getUpdates',
          { timeout: 30, allowed_updates: ['message'], ...(this.saved.offset ? { offset: this.saved.offset } : {}) },
          undefined,
          signal
        )
        this.error = undefined
        wait = 1000
        for (const u of updates) {
          this.saved.offset = u.update_id + 1
          if (u.message) await this.onMessage(u.message).catch((e) => console.warn('[cowork] telegram', e))
        }
        if (updates.length) this.write()
      } catch (e) {
        if (signal.aborted) return
        this.error = (e as Error).message
        await new Promise((r) => setTimeout(r, wait))
        wait = Math.min(wait * 2, 60_000)
      }
    }
  }

  /** Un mensaje que llega a Telegram. Exportado para las pruebas a través de handleUpdate. */
  async onMessage(m: TgMessage): Promise<void> {
    const chatId = m.chat.id
    const text = (m.text ?? m.caption ?? '').trim()
    const userId = m.from?.id
    if (this.saved.chatId === undefined) {
      const code = /^\/start\s+(\d{6})(?:@\w+)?$/.exec(text)?.[1] ?? /^\/start@\w+\s+(\d{6})$/.exec(text)?.[1] ?? (/^\d{6}$/.test(text) ? text : undefined)
      if (!code) {
        await this.reply(chatId, tr('Este bot es privado. Para conectarlo, envía el código que sale en kywai → Ajustes → Conexión → Telegram.'))
        return
      }
      // Bloqueado tras demasiados códigos mal puestos: no se mira ni el código (así no se puede seguir probando).
      if (this.locked()) {
        await this.reply(chatId, tr('Demasiados códigos incorrectos. Espera unos minutos y usa el código nuevo que sale en kywai.'))
        return
      }
      // Solo un chat privado: en un grupo mandaría todo el grupo. El código ya lo han visto otros, así que cambia.
      if (m.chat.type && m.chat.type !== 'private') {
        this.saved.groupAttempt = { at: this.now(), ...(m.chat.title ? { title: m.chat.title } : {}) }
        if (code === this.saved.pairCode) Object.assign(this.saved, this.freshCode())
        this.write()
        await this.reply(chatId, tr('Por seguridad, kywai solo se conecta en un chat privado contigo, no en un grupo. Abre el chat directo con el bot y envía el código nuevo que sale en kywai.'))
        return
      }
      const expired = this.saved.pairCodeAt === undefined || this.now() - this.saved.pairCodeAt >= PAIR_CODE_TTL
      if (code === this.saved.pairCode && !expired && userId !== undefined) {
        this.saved.chatId = chatId
        this.saved.userId = userId
        this.saved.chatName = m.chat.username ? `@${m.chat.username}` : (m.chat.first_name ?? m.chat.title ?? String(chatId))
        this.saved.pairCode = undefined
        this.saved.pairCodeAt = undefined
        this.saved.pairFails = undefined
        this.saved.pairLockedUntil = undefined
        this.saved.groupAttempt = undefined
        this.write()
        const p = this.project()
        await this.reply(chatId, tr('Listo: este chat está conectado con kywai. Lo que escribas aquí va al proyecto «{name}» y te contesto por aquí. /proyectos para cambiar de proyecto.', { name: p?.name ?? '?' }))
      } else {
        this.pairFailed()
        await this.reply(
          chatId,
          code === this.saved.pairCode && expired
            ? tr('Ese código ya caducó. Usa el código nuevo que sale en kywai → Ajustes → Conexión → Telegram.')
            : tr('Ese código no es correcto. Míralo en kywai → Ajustes → Conexión → Telegram.')
        )
      }
      return
    }
    // Se autoriza a la persona que enlazó, no al chat: nadie más puede dar órdenes aunque escriba en ese chat.
    if (chatId !== this.saved.chatId || userId === undefined || userId !== this.saved.userId) {
      await this.reply(chatId, tr('Este bot es privado.'))
      return
    }
    const permAnswer = await this.perms.tryAnswer(text, (w) => w === chatId)
    if (permAnswer) {
      await this.reply(chatId, permAnswer)
      return
    }
    const projects = this.deps.projects()
    if (/^\/proyectos?\s*$/i.test(text)) {
      const current = this.project()?.id
      await this.reply(chatId, [tr('Tus proyectos (cambia con /proyecto N):'), ...projects.slice(0, 30).map((p, i) => `${i + 1}. ${p.name}${p.id === current ? ' ✓' : ''}`)].join('\n'))
      return
    }
    const pick = /^\/proyecto\s+(\d{1,3})$/i.exec(text)
    if (pick) {
      const p = projects[Number(pick[1]) - 1]
      if (p) {
        this.saved.projectId = p.id
        this.write()
      }
      await this.reply(chatId, p ? tr('Ahora escribes al proyecto «{name}».', { name: p.name }) : tr('No hay un proyecto con ese número. Mira /proyectos.'))
      return
    }
    // Un encargo suelto para otro proyecto («/proyecto 2 haz esto», «en el proyecto Tienda: haz esto») sin cambiar el elegido.
    const target = parseProjectTarget(text)
    if (target) {
      const found = findProject(projects, target.ref)
      if (found && found !== 'ambiguous') {
        await this.dispatch(found, target.body)
        await this.reply(chatId, tr('Enviado al proyecto «{name}». Te contesto por aquí.', { name: found.name }))
        await this.call('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => undefined)
        return
      }
      if (target.explicit) {
        await this.reply(
          chatId,
          found === 'ambiguous'
            ? [tr('Hay varios proyectos con ese nombre. Usa el número:'), ...projects.slice(0, 30).map((p, i) => `${i + 1}. ${p.name}`)].join('\n')
            : tr('No hay un proyecto con ese número. Mira /proyectos.')
        )
        return
      }
      // Dicho en una frase corriente y sin proyecto con ese nombre: es parte de lo que escribes, va al proyecto elegido.
    }
    const calls = /^\/avisos\s+(si|sí|no)\s*$/i.exec(text)
    if (calls) {
      this.saved.voiceOff = calls[1].toLowerCase() === 'no'
      this.write()
      await this.reply(
        chatId,
        this.saved.voiceOff
          ? tr('Vale: ya no te mando notas de voz cuando algo te espera. /avisos sí para volver a activarlas.')
          : tr('Listo: si algo lleva más de 30 min esperándote en «Te necesita», te mando una nota de voz. /avisos no para quitarlas.')
      )
      return
    }
    if (/^\/start\b/.test(text)) {
      await this.reply(chatId, tr('Ya estás conectado. Escribe lo que necesitas.'))
      return
    }
    if (!text) {
      await this.reply(chatId, tr('Por ahora solo entiendo texto: escríbemelo.'))
      return
    }
    const p = this.project()
    if (!p) {
      await this.reply(chatId, tr('No hay ningún proyecto en kywai todavía.'))
      return
    }
    await this.dispatch(p, text)
    await this.call('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => undefined)
  }

  /** Manda un texto a un proyecto como mensaje del usuario y apunta la petición para devolver su respuesta a Telegram. */
  private async dispatch(p: { id: string }, text: string): Promise<void> {
    const { runId } = await this.deps.send({ projectId: p.id, text, filePaths: [] })
    this.runs.add(runId)
    this.saved.runs = [...this.runs].slice(-KEEP_RUNS)
    this.write()
  }

  private project(): { id: string; name: string } | undefined {
    const projects = this.deps.projects()
    return projects.find((p) => p.id === this.saved.projectId) ?? projects[0]
  }

  /** Pone un texto en la cola y la vacía en cuanto puede. */
  private async reply(chatId: number, text: string): Promise<void> {
    this.enqueue([{ chatId, text: clipForTelegram(text) }])
    await this.flush()
  }

  /** ¿Se pueden mandar notas de voz de aviso? (bot conectado y sin «/avisos no»). */
  canCall(): boolean {
    return !!this.deps.getToken() && this.saved.chatId !== undefined && !this.saved.voiceOff
  }

  /** Manda un aviso al chat conectado: la nota de voz (si la hay) y el texto. No hace nada si no se puede. */
  notifyByVoice(text: string, voice?: string): boolean {
    if (!this.canCall()) return false
    const chatId = this.saved.chatId!
    this.enqueue([...(voice && existsSync(voice) ? [{ chatId, voice }] : []), { chatId, text: clipForTelegram(text) }])
    void this.flush()
    return true
  }

  private enqueue(items: Array<Pick<OutboxItem, 'chatId' | 'text' | 'file' | 'voice'>>): void {
    const now = this.now()
    for (const it of items) this.outbox.push({ ...it, id: `${now.toString(36)}-${(this.seq++).toString(36)}`, createdAt: now, tries: 0, nextAt: now })
    this.writeOutbox()
  }

  /** Lo que el equipo responde a una petición de Telegram vuelve allí. */
  private onEvent(e: CoworkEvent): void {
    if (e.kind === 'inbox.updated' && this.saved.chatId !== undefined && this.deps.answerInbox) {
      const chatId = this.saved.chatId
      this.perms.onInbox(e.items, (runId) => (this.runs.has(runId) ? chatId : undefined))
      return
    }
    if (e.kind !== 'message.upsert' || this.saved.chatId === undefined) return
    const m = e.message
    if (this.sent.has(m.id) || !isReplyForTelegram(m, this.runs)) return
    this.sent.add(m.id)
    this.saved.sent = [...this.sent].slice(-KEEP_SENT)
    this.write()
    this.deliver(this.saved.chatId, m)
    void this.flush()
  }

  private deliver(chatId: number, m: ChatMessage): void {
    const items: Array<Pick<OutboxItem, 'chatId' | 'text' | 'file'>> = []
    if (m.text?.trim()) items.push({ chatId, text: clipForTelegram(m.text) })
    for (const id of (m.artifactIds ?? []).slice(0, MAX_FILES)) {
      const abs = this.deps.artifactFile(m.projectId, id)
      if (!abs) continue
      try {
        if (statSync(abs).size > MAX_FILE_BYTES) items.push({ chatId, text: tr('«{name}» es demasiado grande para Telegram: ábrelo en kywai.', { name: basename(abs) }) })
        else items.push({ chatId, file: abs })
      } catch {
        // El archivo ya no está: no hay nada que mandar.
      }
    }
    if (items.length) this.enqueue(items)
  }

  private async sendItem(it: OutboxItem): Promise<void> {
    if (it.text) {
      await this.call('sendMessage', { chat_id: it.chatId, text: it.text })
      return
    }
    const path = it.voice ?? it.file
    if (!path || !existsSync(path)) return
    const token = this.deps.getToken()
    if (!token) throw new TelegramError(tr('Falta el token del bot'), 0)
    const form = new FormData()
    form.append('chat_id', String(it.chatId))
    form.append(it.voice ? 'voice' : 'document', new Blob([readFileSync(path)]), basename(path))
    await this.parse(await this.deps.fetch(`${API}/bot${token}/${it.voice ? 'sendVoice' : 'sendDocument'}`, { method: 'POST', body: form }))
  }

  /** Manda lo que hay en la cola, en orden. Si algo falla, se para ahí y lo reintenta más tarde. */
  async flush(): Promise<void> {
    if (this.flushing) return
    this.flushing = true
    try {
      while (this.outbox.length) {
        const it = this.outbox[0]!
        const now = this.now()
        if (now - it.createdAt > OUTBOX_MAX_AGE) {
          this.outbox.shift()
          continue
        }
        if (it.nextAt > now) {
          this.schedule(it.nextAt - now)
          break
        }
        try {
          await this.sendItem(it)
          this.outbox.shift()
        } catch (e) {
          if (e instanceof TelegramError && e.permanent) {
            console.warn('[cowork] telegram descarta un envío', e.message)
            this.outbox.shift()
            continue
          }
          it.tries += 1
          const wait = outboxDelay(it.tries, e instanceof TelegramError ? e.retryAfter : undefined)
          it.nextAt = this.now() + wait
          this.error = (e as Error).message
          this.schedule(wait)
          break
        }
      }
    } finally {
      this.flushing = false
      this.writeOutbox()
    }
  }

  private schedule(ms: number): void {
    if (!this.ctrl || !this.outbox.length) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      void this.flush()
    }, ms)
    ;(this.timer as { unref?: () => void }).unref?.()
  }
}

export interface TgMessage {
  message_id: number
  chat: { id: number; type?: 'private' | 'group' | 'supergroup' | 'channel'; username?: string; first_name?: string; title?: string }
  /** Quién lo escribió (falta en los mensajes de un canal). */
  from?: { id: number; is_bot?: boolean }
  text?: string
  caption?: string
}
