import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isChatSessionId } from '@shared/chatSession'
import { cleanHiloBrief, cleanHiloTitle, hiloNeedOf, hiloStateOf, hiloTeamOf, type HiloInfo, type HiloSummary } from '@shared/hilos'
import { INTERRUPTED_ERROR } from '@shared/defaults'
import type { ChatMessage, ConversationSummary, ProjectState, ProviderKind, SearchHit, SearchOptions, SearchResult, Task, TitleBy } from '@shared/types'
import { exportSessions, lastSession, rememberSession, replaceSessions, usableSession, type AgentSession } from './agentSessions'
import { getProject, isValidProjectId, listProjects, placeMessage, scheduleSave, setChatRouter, setEditableChat, writeNow } from './projects'
import { sinRastro, sumarRastro, type Rastro } from './rastroDeChat'
import { withLogSession } from './sessionLog'
import type { SharedChats } from './sharedProjects'

/**
 * Varias conversaciones por proyecto, como en Claude: la abierta vive en el proyecto (messages y tasks, como
 * siempre, así el motor no cambia) y las demás se guardan en conversaciones/<id>.json dentro de la carpeta
 * interna del proyecto, con las sesiones de CLI de cada agente para retomarlas donde se dejaron.
 * Abrir una guardada intercambia: la abierta se guarda y la elegida pasa a ser la abierta.
 *
 * Conversaciones en paralelo: cada petición recuerda la conversación donde empezó. Si cambias a otra mientras el
 * equipo trabaja, lo que siga llegando de esa petición (mensajes, tareas, sesiones de los CLI) va a su
 * conversación en segundo plano (ver «Segundo plano» más abajo) y no a la que tienes abierta.
 */

const FINISHED: ReadonlySet<Task['status']> = new Set(['done', 'failed', 'cancelled'])
const CID_RE = /^[a-z0-9][a-z0-9\-]{0,60}$/
const TITLE_MAX = 60

interface StoredConversation {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
  tasks: Task[]
  /** Sesiones de CLI de los agentes en esta conversación (agentId → sesión). */
  sessions?: Record<string, AgentSession>
  pinned?: boolean
  /** Traída de otra app (ver importChats.ts). */
  importedFrom?: string
  /** Quién puso el título: tú a mano o el coordinador (ver setAutoTitle). Sin él, es el de titleFrom o uno de antes. */
  titleBy?: TitleBy
  /** ID de sesión (src/shared/chatSession.ts): se da al crearla y no cambia; las de antes lo reciben al cargarse. */
  chatSessionId?: string
  /** Es un hilo del chat principal (src/shared/hilos.ts): su encargo, de qué chat nació y si está resuelto. */
  hilo?: HiloInfo
}

/** Lo que enseña la lista de un hilo: lo guardado más cómo va (se calcula con lo que tiene dentro). */
function hiloSummary(h: HiloInfo | undefined, messages: ChatMessage[], tasks: Task[]): HiloSummary | undefined {
  if (!h) return undefined
  const team = hiloTeamOf(tasks)
  const state = hiloStateOf({ resolved: h.resolved, busy: !!h.waitsFor?.length, tasks, messages })
  const need = state === 'te_necesita' ? hiloNeedOf(tasks, messages) : undefined
  return { ...h, state, ...(team.length ? { team } : {}), ...(need ? { need } : {}) }
}

export function isValidConversationId(id: unknown): id is string {
  return typeof id === 'string' && CID_RE.test(id)
}

function newId(now = Date.now()): string {
  return `c-${now.toString(36)}-${randomBytes(3).toString('hex')}`
}

/** ID de sesión nuevo: el `id` de arriba no sirve (cambia si al mover o importar choca con otro). */
const newSessionId = (): string => randomUUID()

const folder = (st: ProjectState): string => join(st.project.dir, 'conversaciones')
const fileOf = (st: ProjectState, cid: string): string => join(folder(st), `${cid}.json`)

/** Título de una conversación: el comienzo de tu primer mensaje (cortado en una palabra), o la fecha. */
export function titleFrom(messages: ChatMessage[], at = Date.now()): string {
  const first = messages.find((m) => m.author.type === 'user' && m.text.trim())
  const text = (first?.text ?? '')
    .replace(/[#*_`>[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return `Conversación del ${new Date(at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`
  if (text.length <= TITLE_MAX) return text
  const cut = text.slice(0, TITLE_MAX)
  const space = cut.lastIndexOf(' ')
  return `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '')}…`
}

function lastAt(messages: ChatMessage[], fallback: number): number {
  const last = messages.reduce((max, m) => Math.max(max, m.createdAt || 0), 0)
  return last || fallback
}

/** La conversación abierta tiene id desde el primer momento que se necesita (proyectos de antes no lo tenían). */
function ensureCurrent(st: ProjectState, touch = true): NonNullable<ProjectState['conversation']> {
  if (!st.conversation) {
    const createdAt = st.messages[0]?.createdAt ?? st.project.createdAt ?? Date.now()
    st.conversation = { id: newId(createdAt), title: '', createdAt, chatSessionId: newSessionId() }
    scheduleSave(st.project.id, touch)
  } else if (!isChatSessionId(st.conversation.chatSessionId)) {
    // Abierta desde antes de los ID de sesión: recibe uno y se guarda (no es actividad: el proyecto no sube).
    st.conversation.chatSessionId = newSessionId()
    scheduleSave(st.project.id, false)
  }
  return st.conversation
}

function currentSummary(st: ProjectState): ConversationSummary {
  // Mirar la lista no cuenta como actividad: el proyecto no sube en «Recientes».
  const c = ensureCurrent(st, false)
  return {
    id: c.id,
    projectId: st.project.id,
    title: c.title || titleFrom(st.messages, c.createdAt),
    createdAt: c.createdAt,
    updatedAt: lastAt(st.messages, c.createdAt),
    messageCount: st.messages.length,
    current: true,
    pinned: c.pinned || undefined,
    importedFrom: c.importedFrom,
    chatSessionId: c.chatSessionId,
    ...(c.hilo ? { hilo: hiloSummary(c.hilo, st.messages, st.tasks) } : {})
  }
}

/**
 * Pasa a conversaciones las copias que dejaba «Limpiar el chat» en historial/chat-<fecha>.json, una sola vez
 * por proyecto: así las conversaciones de antes también salen en la barra y se pueden retomar.
 */
function importHistory(st: ProjectState): void {
  if (st.historyImported) return
  st.historyImported = true
  const dir = join(st.project.dir, 'historial')
  let names: string[] = []
  try {
    names = existsSync(dir) ? readdirSync(dir).filter((n) => /^chat-.*\.json$/.test(n)) : []
  } catch {
    names = []
  }
  const list = st.conversations ?? []
  for (const name of names) {
    try {
      const raw = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { savedAt?: number; messages?: ChatMessage[]; tasks?: Task[] }
      const messages = Array.isArray(raw.messages) ? raw.messages : []
      if (!messages.length) continue
      const savedAt = typeof raw.savedAt === 'number' ? raw.savedAt : Date.now()
      const createdAt = messages[0]?.createdAt ?? savedAt
      const conv: StoredConversation = {
        id: newId(createdAt),
        title: titleFrom(messages, createdAt),
        createdAt,
        updatedAt: lastAt(messages, savedAt),
        messages,
        tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
        chatSessionId: newSessionId()
      }
      writeConversation(st, conv)
      list.push(summaryOf(st, conv))
    } catch {
      /* una copia rota no impide las demás */
    }
  }
  st.conversations = list.sort((a, b) => b.updatedAt - a.updatedAt)
  scheduleSave(st.project.id)
}

function summaryOf(st: ProjectState, c: StoredConversation): ConversationSummary {
  return {
    id: c.id,
    projectId: st.project.id,
    title: c.title,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messageCount: c.messages.length,
    pinned: c.pinned || undefined,
    importedFrom: c.importedFrom,
    chatSessionId: c.chatSessionId,
    ...(c.hilo ? { hilo: hiloSummary(c.hilo, c.messages, c.tasks) } : {})
  }
}

function writeConversation(st: ProjectState, c: StoredConversation): void {
  mkdirSync(folder(st), { recursive: true })
  const file = fileOf(st, c.id)
  writeFileSync(`${file}.tmp`, JSON.stringify(c), 'utf8')
  renameSync(`${file}.tmp`, file)
}

function readConversation(st: ProjectState, cid: string): StoredConversation {
  if (!isValidConversationId(cid)) throw new Error('Conversación no válida')
  // Si el equipo trabaja en ella en segundo plano, la de memoria es la buena (el archivo va unos instantes por detrás).
  const live = background.get(bgKey(st.project.id, cid))
  if (live) return live.conv
  let conv: StoredConversation
  let raw: StoredConversation
  try {
    raw = JSON.parse(readFileSync(fileOf(st, cid), 'utf8')) as StoredConversation
    conv = { ...raw, id: cid, messages: Array.isArray(raw.messages) ? raw.messages : [], tasks: Array.isArray(raw.tasks) ? raw.tasks : [] }
  } catch {
    throw new Error('No se encuentra esa conversación')
  }
  if (!isChatSessionId(conv.chatSessionId)) {
    // Guardada antes de los ID de sesión: recibe uno al cargarse y se apunta ya en su archivo (y en el índice).
    conv.chatSessionId = newSessionId()
    try {
      mkdirSync(folder(st), { recursive: true })
      writeFileSync(`${fileOf(st, cid)}.tmp`, JSON.stringify({ ...raw, chatSessionId: conv.chatSessionId }), 'utf8')
      renameSync(`${fileOf(st, cid)}.tmp`, fileOf(st, cid))
    } catch (e) {
      console.error('[cowork] no se pudo guardar el ID de sesión de la conversación', cid, e)
    }
    const i = (st.conversations ?? []).findIndex((c) => c.id === cid)
    if (i >= 0) {
      st.conversations![i] = { ...st.conversations![i], chatSessionId: conv.chatSessionId }
      scheduleSave(st.project.id, false)
    }
  }
  // Tareas que se quedaron a medias en segundo plano al cerrar la app: ya no pueden seguir.
  for (const t of conv.tasks) {
    if (t.status === 'running' || t.status === 'pending' || t.status === 'blocked') {
      t.status = 'cancelled'
      t.error = t.error ?? INTERRUPTED_ERROR
      t.finishedAt = t.finishedAt ?? Date.now()
    }
  }
  return conv
}

function load(projectId: string): ProjectState {
  if (!isValidProjectId(projectId)) throw new Error('Proyecto no válido')
  const st = getProject(projectId)
  importHistory(st)
  ensureSessionIds(st)
  return st
}

/** Guardadas del índice cuyo archivo no se pudo leer: no se vuelve a probar en cada carga. */
const unreadable = new Set<string>()

/** Las guardadas sin ID de sesión en el índice lo reciben (de su archivo, o uno nuevo que se guarda): una vez. */
function ensureSessionIds(st: ProjectState): void {
  for (const c of st.conversations ?? []) {
    if (isChatSessionId(c.chatSessionId) || c.id === st.conversation?.id) continue
    const key = `${st.project.id}/${c.id}`
    if (unreadable.has(key)) continue
    try {
      const id = readConversation(st, c.id).chatSessionId
      if (id && !isChatSessionId(c.chatSessionId)) {
        c.chatSessionId = id
        scheduleSave(st.project.id, false)
      }
    } catch {
      // Sin archivo legible: se queda sin ID (lo recibe al abrirla si vuelve a leerse).
      unreadable.add(key)
    }
  }
}

/** El ID de sesión de una conversación del proyecto (la abierta o una guardada); undefined si no existe. */
export function chatSessionOf(projectId: string, cid: string | undefined): string | undefined {
  if (!cid) return undefined
  try {
    const st = load(projectId)
    if (st.conversation?.id === cid) return ensureCurrent(st).chatSessionId
    return readConversation(st, cid).chatSessionId
  } catch {
    return undefined
  }
}

/**
 * Ejecuta `fn` con el ID de sesión de la conversación de la petición (o, sin petición, la de donde se escribe ahora)
 * en cada línea de log (sessionLog.ts). Lo que `fn` deje en marcha lo hereda.
 */
export function inRunLog<T>(projectId: string, runId: string | undefined, fn: () => T): T {
  let session: string | undefined
  try {
    if (runId) locateRun(projectId, runId)
    session = chatSessionOf(projectId, runId ? conversationOfRun(projectId, runId) : currentConversationId(projectId))
  } catch {
    session = undefined
  }
  return withLogSession(session, fn)
}

// ---------- Segundo plano: conversaciones donde el equipo sigue trabajando mientras miras otra ----------

/** Petición → conversación donde empezó. En memoria: al reiniciar la app no queda ninguna petición en marcha. */
const runConversation = new Map<string, string>()

interface Background {
  st: ProjectState
  conv: StoredConversation
  timer?: NodeJS.Timeout
}
/** Conversaciones no abiertas que reciben trabajo: se cargan de su archivo y se guardan al rato de cada cambio. */
const background = new Map<string, Background>()
const BG_SAVE_MS = 400
/** Lo más que se espera entre reintentos de guardar una conversación. */
const BG_RETRY_MAX_MS = 30_000
const bgKey = (projectId: string, cid: string): string => `${projectId}/${cid}`

/**
 * Chat al lado o en otra ventana: escribes en una conversación que no es la abierta del proyecto. Mientras se
 * registra ese mensaje (sendMessage hasta que devuelve), las peticiones nuevas que nazcan van a esa conversación y
 * no a la abierta. Va por contexto asíncrono, así que lo que escribas a la vez en el chat principal no se mezcla.
 */
interface SendScope {
  projectId: string
  cid: string
  done: boolean
}
const sendScope = new AsyncLocalStorage<SendScope>()

function scopedConversation(projectId: string): string | undefined {
  const s = sendScope.getStore()
  return s && !s.done && s.projectId === projectId ? s.cid : undefined
}

/** Ejecuta `fn` (un envío) escribiendo en la conversación `cid` del proyecto, esté abierta o no. */
export async function inConversation<T>(projectId: string, cid: string | undefined, fn: () => Promise<T>): Promise<T> {
  if (!cid) return fn()
  if (!isValidConversationId(cid)) throw new Error('Conversación no válida')
  const st = load(projectId)
  // La abierta: sin ámbito, salvo que se esté escribiendo en otra (desde un hilo se pone al día su aviso del chat principal).
  if (st.conversation?.id === cid) {
    const other = scopedConversation(projectId)
    return other && other !== cid ? sendScope.exit(fn) : fn()
  }
  // Que exista antes de escribir nada en ella (la pudieron borrar o mover desde otra ventana).
  backgroundFor(st, cid)
  const scope: SendScope = { projectId, cid, done: false }
  return sendScope.run(scope, async () => {
    try {
      return await fn()
    } finally {
      // Lo que siga en marcha después (el equipo trabajando) ya tiene su petición atada a esta conversación.
      scope.done = true
    }
  })
}

/** La conversación de una petición; si aún no tiene, la abierta ahora (donde la escribiste). */
export function conversationOfRun(projectId: string, runId: string): string {
  let cid = runConversation.get(runId)
  if (!cid) {
    cid = scopedConversation(projectId) ?? ensureCurrent(load(projectId)).id
    runConversation.set(runId, cid)
  }
  return cid
}

/**
 * El proyecto siempre con su conversación abierta (un proyecto nuevo aún no la tiene). Sin ella, la ventana no sabía
 * de qué chat era cada petición y el «Detener» de un hilo salía también en el chat principal (27 dic 2026). Abrirlo no
 * es actividad: el proyecto no sube en «Recientes».
 */
export function ensureOpenConversation(projectId: string): void {
  ensureCurrent(load(projectId), false)
}

/** La conversación donde se está escribiendo ahora (la del envío en curso o la abierta). La usa «/manual». */
export function currentConversationId(projectId: string): string {
  return scopedConversation(projectId) ?? ensureCurrent(load(projectId)).id
}

/** La conversación de un mensaje: la de su petición, o la abierta si no tiene. */
export function conversationOfMessage(m: ChatMessage): string | undefined {
  if (!isValidProjectId(m.projectId)) return undefined
  if (m.runId) return conversationOfRun(m.projectId, m.runId)
  return scopedConversation(m.projectId) ?? ensureCurrent(load(m.projectId)).id
}

/**
 * Mensajes y tareas donde se está escribiendo ahora: la conversación del envío en curso (chat al lado u otra
 * ventana) o la abierta. Para buscar el mensaje al que respondes, el plan pendiente, tu último mensaje…
 */
export function currentChat(projectId: string): { messages: ChatMessage[]; tasks: Task[] } {
  const st = load(projectId)
  const cid = scopedConversation(projectId)
  if (!cid || st.conversation?.id === cid) return st
  return backgroundFor(st, cid).conv
}

/**
 * La conversación de una petición antigua. Cuál era se guarda solo en memoria: tras reiniciar kywai se busca en la
 * abierta y en las guardadas del proyecto y se apunta, para que Reanudar y Quitar trabajen en la buena y no en la
 * que tengas abierta ahora. Sin rastro de la petición (p. ej. borraste su conversación), no apunta nada.
 */
export function locateRun(projectId: string, runId: string): void {
  if (runConversation.has(runId)) return
  const st = load(projectId)
  const has = (c: { messages: ChatMessage[]; tasks: Task[] }): boolean => c.tasks.some((t) => t.runId === runId) || c.messages.some((m) => m.runId === runId)
  if (has(st)) {
    runConversation.set(runId, ensureCurrent(st).id)
    return
  }
  for (const c of st.conversations ?? []) {
    if (c.id === st.conversation?.id) continue
    try {
      if (has(readConversation(st, c.id))) {
        runConversation.set(runId, c.id)
        return
      }
    } catch {
      /* conversación ilegible: se sigue buscando */
    }
  }
}

/** La conversación de una petición antigua, o nada si no queda rastro (conversationOfRun daría la abierta). */
export function findConversationOfRun(projectId: string, runId: string): string | undefined {
  locateRun(projectId, runId)
  return runConversation.get(runId)
}

/** Solo para pruebas: olvida en qué conversación empezó cada petición, como al reiniciar kywai. */
export function __forgetRunConversationsForChecks(): void {
  runConversation.clear()
}

/** Una conversación guardada (no la abierta), en memoria para recibir trabajo. Falla si ya no existe. */
function backgroundFor(st: ProjectState, cid: string): Background {
  const key = bgKey(st.project.id, cid)
  let b = background.get(key)
  if (!b) {
    b = { st, conv: readConversation(st, cid) }
    background.set(key, b)
  }
  return b
}

/** La conversación en segundo plano de una petición, o null si es la abierta (o ya no existe: entonces va a la abierta). */
function backgroundOf(projectId: string, runId: string | undefined): Background | null {
  if (!isValidProjectId(projectId)) return null
  // Sin petición (la nota de voz mientras se pasa a texto, un aviso): la del envío en curso, si escribes en otra.
  const cid = runId ? conversationOfRun(projectId, runId) : scopedConversation(projectId)
  if (!cid) return null
  const st = load(projectId)
  if (st.conversation?.id === cid) return null
  try {
    return backgroundFor(st, cid)
  } catch {
    return null
  }
}

/** Devuelve si se guardó. Si no, sigue pendiente (en memoria) y se reintenta. */
function writeBackground(b: Background, wait = BG_SAVE_MS, now = false): boolean {
  if (b.timer) clearTimeout(b.timer)
  b.timer = undefined
  const { st, conv } = b
  conv.updatedAt = lastAt(conv.messages, conv.updatedAt)
  let saved = true
  try {
    if (now) writeNow(() => writeConversation(st, conv))
    else writeConversation(st, conv)
  } catch (e) {
    saved = false
    console.error('[cowork] no se pudo guardar la conversación en segundo plano', conv.id, e)
    const next = Math.min(wait * 2, BG_RETRY_MAX_MS)
    b.timer = setTimeout(() => writeBackground(b, next), next)
  }
  const summary = summaryOf(st, conv)
  st.conversations = [summary, ...(st.conversations ?? []).filter((c) => c.id !== conv.id)]
  scheduleSave(st.project.id)
  return saved
}

function touch(b: Background): void {
  if (b.timer) return
  b.timer = setTimeout(() => writeBackground(b), BG_SAVE_MS)
}

/** Deja de tenerla en segundo plano (se abre, se borra o se mueve): lo pendiente se guarda antes en su archivo. */
function releaseBackground(projectId: string, cid: string, save = true): void {
  const key = bgKey(projectId, cid)
  const b = background.get(key)
  if (!b) return
  // Sin poder guardarla no se suelta: lo de memoria es lo único que hay. Quien iba a abrirla lo intenta luego.
  if (save && !writeBackground(b, BG_SAVE_MS, true)) throw new Error('No se pudo guardar esa conversación en el disco. Inténtalo otra vez en un momento.')
  if (b.timer) clearTimeout(b.timer)
  background.delete(key)
}

/** Guarda ya lo pendiente de las conversaciones en segundo plano (al cerrar la app). */
export function flushBackground(): void {
  for (const b of background.values()) if (b.timer) writeBackground(b, BG_SAVE_MS, true)
}

setChatRouter({
  message(m) {
    const b = backgroundOf(m.projectId, m.runId)
    if (!b) return false
    placeMessage(b.conv.messages, m)
    touch(b)
    return true
  },
  task(t) {
    const b = backgroundOf(t.projectId, t.runId)
    if (!b) return false
    const copy = JSON.parse(JSON.stringify(t)) as Task
    const i = b.conv.tasks.findIndex((x) => x.id === copy.id)
    if (i >= 0) b.conv.tasks[i] = copy
    else b.conv.tasks.push(copy)
    touch(b)
    return true
  }
})

// Editar un mensaje tuyo (o cambiar de versión con ‹ ›) en el chat de al lado: se hace en su conversación.
setEditableChat((projectId) => {
  const cid = scopedConversation(projectId)
  if (!cid) return null
  const st = load(projectId)
  if (st.conversation?.id === cid) return null
  const b = backgroundFor(st, cid)
  return {
    projectId,
    conversationId: cid,
    get messages() {
      return b.conv.messages
    },
    set messages(v) {
      b.conv.messages = v
    },
    get tasks() {
      return b.conv.tasks
    },
    set tasks(v) {
      b.conv.tasks = v
    },
    save: () => touch(b)
  }
})

/** Un reintento de envío llega enseguida: no hace falta leer del disco las conversaciones de hace días. */
const RESEND_MS = 24 * 60 * 60 * 1000

/** El mensaje tuyo que se envió con ese clientMessageId, esté en la conversación que esté del proyecto. */
export function sentMessage(projectId: string, clientMessageId: string): ChatMessage | undefined {
  const mine = (list: ChatMessage[]): ChatMessage | undefined => list.find((m) => m.author.type === 'user' && m.clientMessageId === clientMessageId)
  const st = getProject(projectId)
  const here = mine(currentChat(projectId).messages) ?? mine(st.messages)
  if (here) return here
  for (const c of st.conversations ?? []) {
    if (c.id === st.conversation?.id || Date.now() - c.updatedAt > RESEND_MS) continue
    try {
      const m = mine(readConversation(st, c.id).messages)
      if (m) return m
    } catch {
      /* conversación ilegible: se sigue buscando */
    }
  }
  return undefined
}

/** Mensajes y tareas de la conversación de una petición (la abierta o la que sigue en segundo plano). */
export function runChat(projectId: string, runId: string): { messages: ChatMessage[]; tasks: Task[] } {
  const b = backgroundOf(projectId, runId)
  return b ? b.conv : getProject(projectId)
}

/**
 * Una conversación para verla sin abrirla (chat al lado o en otra ventana): sus mensajes y tareas, estén en la
 * abierta, en memoria (trabajando en segundo plano) o en su archivo. Las tareas a medias siguen en el proyecto.
 */
export function conversationView(projectId: string, cid: string): { conversation: { id: string; title: string; createdAt: number; hilo?: HiloInfo }; open: boolean; messages: ChatMessage[]; tasks: Task[] } {
  if (!isValidConversationId(cid)) throw new Error('Conversación no válida')
  const st = load(projectId)
  if (st.conversation?.id === cid) return { conversation: { id: cid, title: st.conversation.title, createdAt: st.conversation.createdAt, ...(st.conversation.hilo ? { hilo: st.conversation.hilo } : {}) }, open: true, messages: st.messages, tasks: st.tasks }
  const conv = backgroundFor(st, cid).conv
  const mine = new Set(conv.tasks.map((t) => t.id))
  const running = st.tasks.filter((t) => !mine.has(t.id) && t.runId && runConversation.get(t.runId) === cid)
  return {
    conversation: { id: cid, title: conv.title || titleFrom(conv.messages, conv.createdAt), createdAt: conv.createdAt, ...(conv.hilo ? { hilo: conv.hilo } : {}) },
    open: false,
    messages: conv.messages,
    tasks: [...conv.tasks, ...running]
  }
}

/**
 * Las tareas del proyecto que siguen abiertas o se movieron desde `since`, de todas sus conversaciones (con los hilos, casi
 * ninguna está en la abierta). Solo lee; mira como mucho las `max` conversaciones más recientes.
 */
export function projectTasksSince(projectId: string, since: number, max = 40): Task[] {
  const st = load(projectId)
  const out = new Map<string, Task>()
  const add = (list: Task[]): void => {
    for (const t of list) if (t.status === 'running' || t.status === 'pending' || t.status === 'blocked' || (t.finishedAt ?? t.startedAt ?? t.createdAt) >= since) out.set(t.id, t)
  }
  const others = (st.conversations ?? []).filter((c) => c.id !== st.conversation?.id).sort((a, b) => b.updatedAt - a.updatedAt)
  for (const c of others.filter((c) => c.updatedAt >= since || background.has(bgKey(projectId, c.id))).slice(0, max)) {
    try {
      add(background.get(bgKey(projectId, c.id))?.conv.tasks ?? readCached(st, c.id).tasks)
    } catch {
      /* conversación ilegible: se sigue con las demás */
    }
  }
  add(st.tasks)
  return [...out.values()]
}

/** Un mensaje del proyecto por su id: en la conversación abierta o en una que trabaja en segundo plano. */
export function findMessage(projectId: string, messageId: string): ChatMessage | undefined {
  const st = getProject(projectId)
  const open = st.messages.find((x) => x.id === messageId)
  if (open) return open
  return keptWhere(projectId, (c) => c.messages.some((x) => x.id === messageId))?.conv.messages.find((x) => x.id === messageId)
}

/**
 * La conversación que no es la abierta y cumple algo: las que están en memoria y, si no, las guardadas. Con el trabajo en
 * hilos, un plan o una tarea casi nunca están en la abierta, y tras reiniciar ni siquiera en memoria.
 */
function keptWhere(projectId: string, has: (c: StoredConversation) => boolean): Background | undefined {
  for (const [key, b] of background) if (key.startsWith(`${projectId}/`) && has(b.conv)) return b
  const st = load(projectId)
  for (const c of st.conversations ?? []) {
    if (c.id === st.conversation?.id || background.has(bgKey(projectId, c.id))) continue
    try {
      if (has(readConversation(st, c.id))) return backgroundFor(st, c.id)
    } catch {
      /* conversación ilegible: se sigue buscando */
    }
  }
  return undefined
}

/** Una tarea del proyecto, esté en la conversación abierta o en otra (un hilo). */
export function findTask(projectId: string, taskId: string): Task | undefined {
  const is = (t: Task): boolean => t.id === taskId
  return getProject(projectId).tasks.find(is) ?? keptWhere(projectId, (c) => c.tasks.some(is))?.conv.tasks.find(is)
}

/** Las tareas de todas las conversaciones del proyecto que cumplen algo (lee también las guardadas, sin abrirlas). */
export function tareasDeTodas(projectId: string, si: (t: Task) => boolean): Task[] {
  const st = getProject(projectId)
  const out = new Map(st.tasks.filter(si).map((t) => [t.id, t]))
  const suma = (c: StoredConversation): void => {
    for (const t of c.tasks) if (!out.has(t.id) && si(t)) out.set(t.id, t)
  }
  for (const [key, b] of background) if (key.startsWith(`${projectId}/`)) suma(b.conv)
  for (const c of st.conversations ?? []) {
    if (c.id === st.conversation?.id || background.has(bgKey(projectId, c.id))) continue
    try {
      suma(readConversation(st, c.id))
    } catch {
      /* conversación ilegible: se sigue buscando */
    }
  }
  return [...out.values()]
}

/** ¿Es de este proyecto esa petición, en cualquiera de sus conversaciones? */
export function ownsRun(projectId: string, runId: string): boolean {
  const of = (x: { runId?: string }): boolean => x.runId === runId
  const st = getProject(projectId)
  return st.messages.some(of) || st.tasks.some(of) || !!keptWhere(projectId, (c) => c.messages.some(of) || c.tasks.some(of))
}

/** Guarda la sesión de CLI con la que un agente acaba de trabajar, en la conversación de su petición. */
export function rememberRunSession(projectId: string, runId: string, agentId: string, s: AgentSession): void {
  const b = backgroundOf(projectId, runId)
  if (!b) return rememberSession(projectId, agentId, s)
  if (!s.sessionId) return
  b.conv.sessions = { ...(b.conv.sessions ?? {}), [agentId]: s }
  touch(b)
}

/** La sesión que un agente puede retomar en la conversación de su petición. */
export function lastRunSession(projectId: string, runId: string, agentId: string, want: { provider: ProviderKind; cwd: string }): AgentSession | undefined {
  const b = backgroundOf(projectId, runId)
  if (!b) return lastSession(projectId, agentId, want)
  return usableSession(b.conv.sessions?.[agentId], want)
}

/**
 * La última sesión de un agente en este chat y en todos sus hilos. El trabajo se hace en hilos y cada uno guarda la suya:
 * mirando solo el chat principal no se encontraba ninguna (29 dic 2026: «revisa todo el repositorio en cada petición»).
 */
export function familySession(projectId: string, runId: string, agentId: string, want: { provider: ProviderKind; cwd: string }): AgentSession | undefined {
  const st = load(projectId)
  let best: AgentSession | undefined
  for (const id of familyIds(projectId, conversationOfRun(projectId, runId))) {
    try {
      const all = st.conversation?.id === id ? exportSessions(projectId) : (background.get(bgKey(projectId, id))?.conv ?? readCached(st, id)).sessions
      const s = usableSession(all?.[agentId], want)
      if (s && (!best || s.at > best.at)) best = s
    } catch {
      /* una conversación que no se lee no deja sin las demás */
    }
  }
  return best
}

/** Conversaciones del proyecto: la abierta primero si tiene algo, y luego las guardadas de la más reciente a la más antigua. */
export function listConversations(projectId: string): ConversationSummary[] {
  const st = load(projectId)
  const saved = [...(st.conversations ?? [])].sort((a, b) => b.updatedAt - a.updatedAt).map((c) => ({ ...c, projectId }))
  const cur = currentSummary(st)
  return cur.messageCount ? [cur, ...saved].sort((a, b) => b.updatedAt - a.updatedAt) : [cur, ...saved]
}

/** Las conversaciones con mensajes más recientes de todos los proyectos. */
export function recentConversations(limit = 12): ConversationSummary[] {
  return allConversations().slice(0, Math.max(1, Math.min(50, limit)))
}

/** Historial: todas las conversaciones con mensajes de todos los proyectos, de la más reciente a la más antigua. */
export function allConversations(): ConversationSummary[] {
  const all: ConversationSummary[] = []
  for (const p of listProjects()) {
    try {
      all.push(...listConversations(p.id).filter((c) => c.messageCount > 0))
    } catch {
      /* un proyecto que no carga no deja la lista vacía */
    }
  }
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Guarda la abierta en conversaciones/ (si tiene mensajes) y deja el proyecto sin conversación abierta. */
function stashCurrent(st: ProjectState): void {
  const finished = st.tasks.filter((t) => FINISHED.has(t.status))
  if (st.messages.length) {
    const cur = ensureCurrent(st)
    const conv: StoredConversation = {
      id: cur.id,
      title: cur.title || titleFrom(st.messages, cur.createdAt),
      createdAt: cur.createdAt,
      updatedAt: lastAt(st.messages, cur.createdAt),
      messages: st.messages,
      tasks: finished,
      sessions: exportSessions(st.project.id),
      pinned: cur.pinned || undefined,
      importedFrom: cur.importedFrom,
      titleBy: cur.titleBy,
      chatSessionId: cur.chatSessionId,
      ...(cur.hilo ? { hilo: cur.hilo } : {})
    }
    writeConversation(st, conv)
    st.conversations = [summaryOf(st, conv), ...(st.conversations ?? []).filter((c) => c.id !== conv.id)]
  }
  st.messages = []
  // Las tareas a medias (en pausa, esperando) se quedan: siguen siendo del proyecto.
  st.tasks = st.tasks.filter((t) => !FINISHED.has(t.status))
  st.conversation = undefined
}

/** Conversación nueva: la abierta se guarda (si tiene algo) y el chat queda vacío. Devuelve el id de la nueva. */
export function newConversation(projectId: string): string {
  const st = load(projectId)
  if (!st.messages.length && st.conversation) return st.conversation.id
  stashCurrent(st)
  replaceSessions(projectId, {})
  const now = Date.now()
  st.conversation = { id: newId(now), title: '', createdAt: now, chatSessionId: newSessionId() }
  scheduleSave(projectId)
  return st.conversation.id
}

/** Vuelve a una conversación guardada para seguir en ella: sus mensajes, sus tareas y las sesiones de sus agentes. */
export function openConversation(projectId: string, conversationId: string): void {
  const st = load(projectId)
  if (st.conversation?.id === conversationId) return
  const conv = readConversation(st, conversationId)
  // Si trabajaba en segundo plano, vuelve a ser la abierta: lo que llegue irá otra vez al chat.
  releaseBackground(projectId, conversationId)
  stashCurrent(st)
  st.messages = conv.messages
  st.tasks = [...st.tasks, ...conv.tasks.filter((t) => !st.tasks.some((x) => x.id === t.id))]
  st.conversation = { id: conv.id, title: conv.title, createdAt: conv.createdAt, pinned: conv.pinned || undefined, importedFrom: conv.importedFrom, titleBy: conv.titleBy, chatSessionId: conv.chatSessionId, ...(conv.hilo ? { hilo: conv.hilo } : {}) }
  st.conversations = (st.conversations ?? []).filter((c) => c.id !== conv.id)
  // Su archivo se queda tal cual (sirve de copia): el índice ya no la lista y se reescribe al volver a guardarla.
  replaceSessions(projectId, conv.sessions)
  // Abrir un chat no es actividad: el proyecto no sube en la barra lateral por mirarlo.
  scheduleSave(projectId, false)
}

function cleanTitle(title: unknown): string {
  return (typeof title === 'string' ? title : '').replace(/\s+/g, ' ').trim().slice(0, 80)
}

export function renameConversation(projectId: string, conversationId: string, title: unknown): void {
  const st = load(projectId)
  const t = cleanTitle(title)
  if (!t) throw new Error('Escribe un nombre para la conversación')
  if (st.conversation?.id === conversationId) {
    st.conversation.title = t
    st.conversation.titleBy = 'user'
  } else {
    const conv = readConversation(st, conversationId)
    conv.title = t
    conv.titleBy = 'user'
    writeConversation(st, conv)
    st.conversations = (st.conversations ?? []).map((c) => (c.id === conversationId ? { ...c, title: t } : c))
  }
  scheduleSave(projectId)
}

// ---------- Título automático: el coordinador dice de qué trata la conversación ----------

const AUTO_TITLE_MAX = 60

/**
 * El título de una conversación se puede cambiar solo: no lo has puesto tú y el coordinador aún no le dio uno. Un
 * título de antes que no coincide con el comienzo de tu primer mensaje (renombrado a mano o traído de otra app) se
 * respeta como tuyo.
 */
function titleIsOpen(c: { title: string; titleBy?: TitleBy; createdAt: number }, messages: ChatMessage[]): boolean {
  if (c.titleBy) return false
  return !c.title || c.title === titleFrom(messages, c.createdAt)
}

/** Limpia el título que propone el coordinador: una línea, sin comillas ni punto final, y corto. */
export function cleanAutoTitle(raw: unknown): string {
  let t = (typeof raw === 'string' ? raw : '')
    .replace(/[#*_`>[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.;:,]+$/, '')
    .replace(/^["'«“‘]+|["'»”’]+$/g, '')
    .replace(/[\s.;:,]+$/, '')
    .trim()
  if (t.length > AUTO_TITLE_MAX) {
    const cut = t.slice(0, AUTO_TITLE_MAX)
    const space = cut.lastIndexOf(' ')
    t = `${(space > 20 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '')}…`
  }
  return t
}

/** La conversación `cid` del proyecto: la abierta, la que trabaja en segundo plano o la de su archivo. */
function titleTarget(st: ProjectState, cid: string): { c: { title: string; titleBy?: TitleBy; createdAt: number }; messages: ChatMessage[]; save: () => void } {
  if (st.conversation?.id === cid) {
    const cur = ensureCurrent(st)
    return { c: cur, messages: st.messages, save: () => scheduleSave(st.project.id) }
  }
  const live = background.get(bgKey(st.project.id, cid))
  if (live) return { c: live.conv, messages: live.conv.messages, save: () => writeBackground(live) }
  const conv = readConversation(st, cid)
  return {
    c: conv,
    messages: conv.messages,
    save: () => {
      writeConversation(st, conv)
      st.conversations = (st.conversations ?? []).map((x) => (x.id === cid ? { ...x, title: conv.title } : x))
      scheduleSave(st.project.id)
    }
  }
}

/** La conversación de una petición está esperando título del coordinador (no lo pusiste tú ni lo tiene ya). */
export function wantsAutoTitle(projectId: string, runId: string): boolean {
  try {
    const { c, messages } = titleTarget(load(projectId), conversationOfRun(projectId, runId))
    return titleIsOpen(c, messages)
  } catch {
    return false
  }
}

/**
 * Pone a una conversación el título que propone la IA. Nunca pisa uno puesto a mano ni el que ya dio antes.
 * Devuelve true si cambió (para avisar a la barra lateral, Órbita y la web).
 */
export function setConversationAutoTitle(projectId: string, cid: string, raw: unknown): boolean {
  const t = cleanAutoTitle(raw)
  if (!t) return false
  try {
    const target = titleTarget(load(projectId), cid)
    if (!titleIsOpen(target.c, target.messages)) return false
    target.c.title = t
    target.c.titleBy = 'ai'
    target.save()
    return true
  } catch {
    return false
  }
}

/** Lo mismo, para la conversación de una petición (el coordinador lo da al planificar). */
export function setAutoTitle(projectId: string, runId: string, raw: unknown): boolean {
  if (!isValidProjectId(projectId)) return false
  return setConversationAutoTitle(projectId, conversationOfRun(projectId, runId), raw)
}

/** Lo que la IA necesita leer para titular un chat antiguo: tu primer mensaje y el comienzo de la respuesta. */
function titleSample(messages: ChatMessage[]): string {
  const clean = (x: string, n: number): string => x.replace(/\s+/g, ' ').trim().slice(0, n)
  const i = messages.findIndex((m) => m.author.type === 'user' && m.text.trim())
  if (i < 0) return ''
  const first = clean(messages[i].text, 400)
  const answer = messages.slice(i + 1).find((m) => m.author.type === 'agent' && m.text.trim())
  return answer ? `${first}\n→ ${clean(answer.text, 200)}` : first
}

/**
 * Chats de antes que siguen con el título sacado del primer mensaje (ni puesto a mano ni por la IA), de todos los
 * proyectos, del más reciente al más antiguo: los que «Poner título con IA» del Historial puede mejorar.
 */
export function untitledConversations(): Array<{ projectId: string; id: string; sample: string }> {
  const out: Array<{ projectId: string; id: string; sample: string; at: number }> = []
  for (const c of allConversations()) {
    try {
      const { c: conv, messages } = titleTarget(load(c.projectId), c.id)
      if (!titleIsOpen(conv, messages)) continue
      const sample = titleSample(messages)
      if (sample) out.push({ projectId: c.projectId, id: c.id, sample, at: c.updatedAt })
    } catch {
      /* una conversación ilegible no impide las demás */
    }
  }
  return out.sort((a, b) => b.at - a.at).map(({ at: _at, ...x }) => x)
}

/** Un chat recién borrado, hasta que borrarChat.ts se lleva también lo que entregó. */
export const POR_LIMPIAR = '.purga.json'

/**
 * Quita una conversación guardada. Su archivo pasa a conversaciones/borradas/<id>.purga.json: es la lista de lo que hay
 * que borrar con ella (archivos, memoria, avisos…), que hace borrarChat.ts, también si kywai se cierra a medias.
 */
export function deleteConversation(projectId: string, conversationId: string): void {
  const st = load(projectId)
  if (st.conversation?.id === conversationId) throw new Error('Es la conversación abierta: abre otra o empieza una nueva antes de borrarla')
  if (!isValidConversationId(conversationId)) throw new Error('Conversación no válida')
  releaseBackground(projectId, conversationId)
  const trash = join(folder(st), 'borradas')
  mkdirSync(trash, { recursive: true })
  try {
    renameSync(fileOf(st, conversationId), join(trash, `${conversationId}${POR_LIMPIAR}`))
  } catch {
    /* ya no estaba el archivo: basta con quitarla de la lista */
  }
  st.conversations = (st.conversations ?? []).filter((c) => c.id !== conversationId)
  scheduleSave(projectId)
}

/** El chat principal y todos sus hilos, desde cualquiera de ellos: lo que se considera «el mismo chat». */
export function familyIds(projectId: string, conversationId: string): string[] {
  const list = listConversations(projectId)
  const root = list.find((c) => c.id === conversationId)?.hilo?.parentId ?? conversationId
  return [root, ...list.filter((c) => c.id !== root && c.hilo?.parentId === root).map((c) => c.id)]
}

/** Los archivos, tareas, peticiones y adjuntos de unas conversaciones. `unread`: alguna no se pudo leer (puede faltar algo). */
export function rastroDe(projectId: string, ids: string[]): { rastro: Rastro; unread: boolean } {
  const st = load(projectId)
  const rastro = sinRastro()
  let unread = false
  for (const id of ids) {
    try {
      const c = st.conversation?.id === id ? st : (background.get(bgKey(projectId, id))?.conv ?? readCached(st, id))
      sumarRastro({ messages: c.messages, tasks: c.tasks }, rastro)
    } catch {
      unread = true
    }
  }
  return { rastro, unread }
}

/** Fija o suelta una conversación (la abierta o una guardada) en la barra lateral. */
export function setConversationPinned(projectId: string, conversationId: string, pinned: boolean): void {
  const st = load(projectId)
  const value = pinned || undefined
  if (st.conversation?.id === conversationId) {
    st.conversation.pinned = value
  } else {
    const conv = readConversation(st, conversationId)
    conv.pinned = value
    writeConversation(st, conv)
    st.conversations = (st.conversations ?? []).map((c) => (c.id === conversationId ? { ...c, pinned: value } : c))
  }
  scheduleSave(projectId)
}

// ---------- Hilos: conversaciones hijas del chat principal (src/shared/hilos.ts, src/main/hilos.ts) ----------

/**
 * Crea la conversación de un hilo SIN abrirla: el chat que miras sigue siendo el mismo. Nace vacía: quien la crea le
 * manda enseguida el encargo (hilos.ts). El título y el encargo se limpian aquí; los adjuntos son ids de mensajes del chat
 * principal (el hilo recibe su texto en el primer mensaje, no el historial).
 */
export function createHiloConversation(
  projectId: string,
  input: { title: string; goal: string; attachedMessageIds: string[]; asContext?: boolean; sessions?: Record<string, AgentSession>; parentId?: string; agentId?: string; agentPinned?: boolean; by: 'coordinador' | 'usuario'; waitsFor?: string[]; fromHilo?: { conversationId: string; messageId?: string } }
): string {
  const st = load(projectId)
  const title = cleanHiloTitle(input.title)
  const goal = cleanHiloBrief(input.goal)
  if (!title || !goal) throw new Error('Un hilo necesita un título y un encargo')
  const now = Date.now()
  const conv: StoredConversation = {
    id: newId(now),
    title,
    createdAt: now,
    updatedAt: now,
    messages: [],
    tasks: [],
    // El título lo puso el coordinador o tú: la conversación no se vuelve a retitular sola.
    titleBy: input.by === 'usuario' ? 'user' : 'ai',
    chatSessionId: newSessionId(),
    // Quien continúa algo suyo del chat principal retoma su sesión también desde el hilo.
    ...(input.sessions && Object.keys(input.sessions).length ? { sessions: input.sessions } : {}),
    hilo: {
      ...(input.parentId ? { parentId: input.parentId } : {}),
      goal,
      attachedMessageIds: input.attachedMessageIds,
      ...(input.asContext ? { asContext: true } : {}),
      ...(input.waitsFor?.length ? { waitsFor: input.waitsFor } : {}),
      ...(input.agentId ? { agentId: input.agentId } : {}),
      ...(input.agentPinned ? { agentPinned: true } : {}),
      ...(input.fromHilo ? { fromHilo: input.fromHilo } : {}),
      createdAt: now,
      by: input.by
    }
  }
  writeConversation(st, conv)
  st.conversations = [summaryOf(st, conv), ...(st.conversations ?? [])]
  scheduleSave(projectId)
  return conv.id
}

/**
 * Crea un chat SIN abrirlo (el que miras sigue igual), con un título de partida que se puede retitular solo. Lo usa
 * Slack: cada hilo de Slack es su propio chat. Devuelve su id.
 */
export function createBackgroundConversation(projectId: string, title: string): string {
  const st = load(projectId)
  const now = Date.now()
  const conv: StoredConversation = { id: newId(now), title: cleanTitle(title), createdAt: now, updatedAt: now, messages: [], tasks: [], chatSessionId: newSessionId() }
  while (existsSync(fileOf(st, conv.id))) conv.id = newId(now)
  writeConversation(st, conv)
  st.conversations = [summaryOf(st, conv), ...(st.conversations ?? [])]
  scheduleSave(projectId)
  return conv.id
}

/** Lo que se guardó de un hilo (undefined si esa conversación no es un hilo o ya no existe). */
export function hiloInfoOf(projectId: string, conversationId: string): HiloInfo | undefined {
  try {
    const st = load(projectId)
    if (st.conversation?.id === conversationId) return st.conversation.hilo
    return readConversation(st, conversationId).hilo
  } catch {
    return undefined
  }
}

/** Da un hilo por resuelto (sale de la lista) o lo reabre. */
export function setHiloResolved(projectId: string, conversationId: string, resolved: boolean): void {
  const st = load(projectId)
  const apply = (h: HiloInfo): HiloInfo => {
    const { resolved: _r, resolvedAt: _a, ...rest } = h
    return resolved ? { ...rest, resolved: true, resolvedAt: Date.now() } : rest
  }
  if (st.conversation?.id === conversationId) {
    if (!st.conversation.hilo) throw new Error('Esa conversación no es un hilo')
    st.conversation.hilo = apply(st.conversation.hilo)
  } else {
    const conv = readConversation(st, conversationId)
    if (!conv.hilo) throw new Error('Esa conversación no es un hilo')
    conv.hilo = apply(conv.hilo)
    writeConversation(st, conv)
    st.conversations = (st.conversations ?? []).map((c) => (c.id === conversationId ? summaryOf(st, conv) : c))
  }
  scheduleSave(projectId)
}

/** Cambia de qué hilos espera uno (vacío: ya no espera a nadie y empieza). */
export function setHiloWaits(projectId: string, conversationId: string, waitsFor: string[]): void {
  patchHilo(projectId, conversationId, (h) => {
    const { waitsFor: _w, ...rest } = h
    return waitsFor.length ? { ...rest, waitsFor } : rest
  })
}

/** Cambia lo guardado de un hilo (su rama, su PR…). Una conversación que no es un hilo no se toca. */
export function patchHilo(projectId: string, conversationId: string, apply: (h: HiloInfo) => HiloInfo): void {
  const st = load(projectId)
  if (st.conversation?.id === conversationId) {
    if (!st.conversation.hilo) return
    st.conversation.hilo = apply(st.conversation.hilo)
  } else {
    const conv = readConversation(st, conversationId)
    if (!conv.hilo) return
    conv.hilo = apply(conv.hilo)
    writeConversation(st, conv)
    st.conversations = (st.conversations ?? []).map((c) => (c.id === conversationId ? summaryOf(st, conv) : c))
  }
  scheduleSave(projectId)
}

/** Los hilos del proyecto (vivos y resueltos), del más reciente al más antiguo. */
export function listHilos(projectId: string): ConversationSummary[] {
  return listConversations(projectId).filter((c) => !!c.hilo)
}

/** Las conversaciones fijadas de todos los proyectos, de la más reciente a la más antigua. */
export function pinnedConversations(): ConversationSummary[] {
  const all: ConversationSummary[] = []
  for (const p of listProjects()) {
    try {
      all.push(...listConversations(p.id).filter((c) => c.pinned && c.messageCount > 0))
    } catch {
      /* un proyecto que no carga no deja la lista vacía */
    }
  }
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Una conversación completa (la abierta o una guardada), para copiarla. */
function fullConversation(st: ProjectState, conversationId: string): StoredConversation {
  if (st.conversation?.id !== conversationId) return readConversation(st, conversationId)
  const cur = st.conversation
  return {
    id: cur.id,
    title: cur.title || titleFrom(st.messages, cur.createdAt),
    createdAt: cur.createdAt,
    updatedAt: lastAt(st.messages, cur.createdAt),
    messages: st.messages,
    tasks: st.tasks.filter((t) => FINISHED.has(t.status)),
    pinned: cur.pinned,
    importedFrom: cur.importedFrom,
    chatSessionId: cur.chatSessionId
  }
}

/**
 * Bifurca una conversación: una copia aparte con sus mensajes y tareas terminadas, para seguir por otro camino
 * sin tocar la original. Los agentes empiezan sesión nueva en la copia (compartir la de la original mezclaría las dos).
 * Con `from`, la copia llega solo hasta ese mensaje (clic derecho → «Bifurcar desde aquí»); con `before`, hasta
 * justo antes de él («Editar y reenviar» un mensaje tuyo: la copia sigue desde ahí con el texto cambiado).
 */
export function forkConversation(projectId: string, conversationId: string, from?: { messageId: string; before?: boolean }): string {
  const st = load(projectId)
  const src = fullConversation(st, conversationId)
  if (!src.messages.length) throw new Error('La conversación está vacía: no hay nada que bifurcar')
  let messages = src.messages
  if (from) {
    const i = messages.findIndex((m) => m.id === from.messageId)
    if (i < 0) throw new Error('Ese mensaje ya no está en la conversación')
    messages = messages.slice(0, from.before ? i : i + 1)
  }
  // Solo las tareas de las peticiones que siguen en la copia.
  const runs = new Set(messages.map((m) => m.runId).filter(Boolean))
  const tasks = from ? src.tasks.filter((t) => !t.runId || runs.has(t.runId)) : src.tasks
  const now = Date.now()
  const copy: StoredConversation = {
    id: newId(now),
    title: cleanTitle(`${src.title} (bifurcada)`),
    createdAt: now,
    updatedAt: now,
    messages: messages.map((m) => ({ ...m })),
    tasks: tasks.map((t) => ({ ...t })),
    // Otra conversación: su propia sesión (no la de la original).
    chatSessionId: newSessionId()
  }
  writeConversation(st, copy)
  st.conversations = [summaryOf(st, copy), ...(st.conversations ?? [])]
  scheduleSave(projectId)
  return copy.id
}

/**
 * Pasa una conversación a otro proyecto. Si era la abierta, el proyecto de origen queda con una conversación nueva.
 * Las sesiones de los agentes no viajan (son de la carpeta del proyecto de origen): allí empiezan de cero.
 * Devuelve el id que tiene en el destino.
 */
export function moveConversation(projectId: string, conversationId: string, toProjectId: string): string {
  if (projectId === toProjectId) return conversationId
  const st = load(projectId)
  const dest = load(toProjectId)
  releaseBackground(projectId, conversationId)
  if (st.conversation?.id === conversationId) {
    if (!st.messages.length) throw new Error('La conversación está vacía: no hay nada que mover')
    stashCurrent(st)
    replaceSessions(projectId, {})
    const now = Date.now()
    st.conversation = { id: newId(now), title: '', createdAt: now, chatSessionId: newSessionId() }
  }
  // Su ID de sesión viaja con ella (el `id` puede cambiar en el destino si choca con otro).
  const conv = readConversation(st, conversationId)
  delete conv.sessions
  if (existsSync(fileOf(dest, conv.id))) conv.id = newId()
  writeConversation(dest, conv)
  dest.conversations = [summaryOf(dest, conv), ...(dest.conversations ?? []).filter((c) => c.id !== conv.id)]
  try {
    unlinkSync(fileOf(st, conversationId))
  } catch {
    /* ya no estaba: basta con quitarla de la lista */
  }
  st.conversations = (st.conversations ?? []).filter((c) => c.id !== conversationId)
  scheduleSave(projectId)
  scheduleSave(toProjectId)
  return conv.id
}

export function setPinned(projectId: string, pinned: boolean): void {
  const st = load(projectId)
  st.project.pinned = pinned || undefined
  scheduleSave(projectId)
}

// ---------- buscador ----------

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/**
 * Lo que se busca, ya normalizado: cada palabra por separado (en cualquier orden) y lo que va entre comillas
 * («frase exacta», "frase exacta" o “frase exacta”) como un solo trozo. Sin palabras de menos de dos letras sueltas.
 */
export function parseQuery(raw: unknown): string[] {
  const text = norm(typeof raw === 'string' ? raw : '').slice(0, 200)
  const terms: string[] = []
  const rest = text.replace(/["“”«»]([^"“”«»]+)["“”«»]?/g, (_m, phrase: string) => {
    const p = phrase.replace(/\s+/g, ' ').trim()
    if (p) terms.push(p)
    return ' '
  })
  for (const w of rest.split(/\s+/)) {
    const word = w.replace(/^[.,;:¿?¡!()]+|[.,;:¿?¡!()]+$/g, '')
    if (word.length >= 2 || (word.length === 1 && /\d/.test(word))) terms.push(word)
  }
  return [...new Set(terms)]
}

/** Trozo del texto alrededor de lo encontrado (o el principio si no está). */
export function snippetOf(text: string, q: string | string[], size = 120): string {
  const terms = Array.isArray(q) ? q : [q]
  // Sin nada que resaltar basta el principio: no se repasa entero un mensaje enorme.
  if (!terms.length) return text.slice(0, size * 20).replace(/\s+/g, ' ').trim().slice(0, size)
  const flat = text.replace(/\s+/g, ' ').trim()
  const folded = norm(flat)
  const found = terms.map((t) => folded.indexOf(t)).filter((x) => x >= 0)
  const i = found.length ? Math.min(...found) : -1
  if (i < 0) return flat.slice(0, size)
  const start = Math.max(0, i - Math.floor(size / 3))
  const end = Math.min(flat.length, start + size)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}

/*
 * Índice en memoria: el texto normalizado de cada mensaje se calcula una vez (mientras no cambie) y las
 * conversaciones guardadas se leen del disco solo cuando su archivo cambia. Así buscar a cada tecla no relee
 * todos los archivos de todos los proyectos.
 */
const folded = new WeakMap<object, { text: string; norm: string }>()

function normOf(owner: object, text: string | undefined): string {
  if (!text) return ''
  const hit = folded.get(owner)
  if (hit && hit.text === text) return hit.norm
  const n = norm(text)
  folded.set(owner, { text, norm: n })
  return n
}

const fileCache = new Map<string, { stamp: string; conv: StoredConversation }>()

function readCached(st: ProjectState, cid: string): StoredConversation {
  const file = fileOf(st, cid)
  let stamp = ''
  try {
    const info = statSync(file)
    stamp = `${info.mtimeMs}:${info.size}`
  } catch {
    fileCache.delete(file)
    throw new Error('No se encuentra esa conversación')
  }
  const hit = fileCache.get(file)
  if (hit && hit.stamp === stamp) return hit.conv
  const conv = readConversation(st, cid)
  fileCache.set(file, { stamp, conv })
  return conv
}

const DEFAULT_HITS = 40
const MAX_LIMIT = 400
const MAX_MATCHES = 5

function byOf(m: ChatMessage): string {
  return m.author.type === 'agent' ? m.author.agentId : m.author.type
}

function authorOk(by: string, author: string | undefined): boolean {
  if (!author) return true
  if (author === 'user') return by === 'user'
  if (author === 'agents') return by !== 'user' && by !== 'system'
  return by === author
}

/**
 * Busca en el historial (sin distinguir mayúsculas ni tildes): conversaciones (abierta y guardadas), tareas,
 * resultados, memoria y nombres de proyecto, de uno o de todos. Con varias palabras, todas tienen que estar (en
 * cualquier orden) en el mismo mensaje, tarea o nota; lo que va entre comillas, tal cual. Los títulos que coinciden
 * van antes que el texto de dentro, y luego lo más reciente. Devuelve los primeros `limit` y el total.
 */
export function searchHistory(query: unknown, options: SearchOptions = {}): SearchResult {
  const terms = parseQuery(query)
  if (!terms.length || terms.join('').length < 2) return { hits: [], total: 0 }
  const onlyProject = typeof options.projectId === 'string' && options.projectId ? options.projectId : undefined
  const since = typeof options.since === 'number' && Number.isFinite(options.since) ? options.since : 0
  const author = typeof options.author === 'string' && options.author ? options.author : undefined
  const limit = Math.max(1, Math.min(MAX_LIMIT, typeof options.limit === 'number' ? Math.floor(options.limit) : DEFAULT_HITS))
  const projects = listProjects().filter((p) => !onlyProject || p.id === onlyProject)
  const hits: Array<SearchHit & { score: number }> = []
  const all = (n: string): boolean => terms.every((t) => n.includes(t))
  const has = (owner: object, s: string | undefined): boolean => !!s && all(normOf(owner, s))
  const hasPlain = (s: string | undefined): boolean => !!s && all(norm(s))
  const recent = (at: number | undefined): boolean => !since || (at ?? 0) >= since

  for (const p of projects) {
    let st: ProjectState
    try {
      st = load(p.id)
    } catch {
      continue
    }
    const base = { projectId: p.id, projectName: p.name }
    if (!author && hasPlain(p.name) && recent(p.updatedAt)) hits.push({ ...base, kind: 'project', title: p.name, snippet: '', at: p.updatedAt, score: 3 })

    const convs: Array<{ id: string; title: string; updatedAt: number; messages: ChatMessage[]; tasks: Task[] }> = []
    const cur = currentSummary(st)
    convs.push({ id: cur.id, title: cur.title, updatedAt: cur.updatedAt, messages: st.messages, tasks: st.tasks })
    for (const c of st.conversations ?? []) {
      try {
        const full = readCached(st, c.id)
        convs.push({ id: c.id, title: c.title, updatedAt: c.updatedAt, messages: full.messages, tasks: full.tasks })
      } catch {
        /* sin archivo: se salta */
      }
    }

    for (const c of convs) {
      if (!c.messages.length) continue
      const titleHit = !author && hasPlain(c.title) && recent(c.updatedAt)
      const found = c.messages.filter((m) => recent(m.createdAt) && authorOk(byOf(m), author) && has(m, m.text))
      if (titleHit || found.length) {
        const first = found[0]
        const matches = found.slice(0, MAX_MATCHES).map((m) => ({ messageId: m.id, snippet: snippetOf(m.text, terms), at: m.createdAt, by: byOf(m) }))
        hits.push({
          ...base,
          kind: 'conversation',
          conversationId: c.id,
          title: c.title,
          snippet: first ? snippetOf(first.text, terms) : snippetOf(c.messages.find((m) => m.author.type === 'user')?.text ?? '', terms),
          at: found.length ? found[found.length - 1].createdAt : c.updatedAt,
          ...(first ? { messageId: first.id, matchCount: found.length, matches } : {}),
          score: titleHit ? 2 : 1
        })
      }
      if (author === 'user') continue
      for (const t of c.tasks) {
        if (!recent(t.finishedAt ?? t.createdAt) || !authorOk(t.agentId, author)) continue
        const where = has(t, t.title) ? t.title : hasPlain(t.result) ? t.result : hasPlain(t.description) ? t.description : undefined
        if (!where) continue
        hits.push({
          ...base,
          kind: 'task',
          conversationId: c.id,
          title: t.title,
          snippet: where === t.title ? snippetOf(t.result ?? t.description, terms) : snippetOf(where, terms),
          at: t.finishedAt ?? t.createdAt,
          ref: t.id,
          score: where === t.title ? 2 : 1
        })
      }
    }
    if (author) continue
    for (const a of st.artifacts) {
      if (!recent(a.createdAt) || (!hasPlain(a.name) && !hasPlain(a.relPath))) continue
      hits.push({ ...base, kind: 'artifact', title: a.name, snippet: a.relPath, at: a.createdAt, ref: a.id, score: 2 })
    }
    for (const m of st.memory ?? []) {
      if (m.status === 'superseded' || !recent(m.updatedAt ?? m.createdAt) || !has(m, m.text)) continue
      hits.push({ ...base, kind: 'memory', title: m.text.slice(0, 90), snippet: m.byName, at: m.updatedAt ?? m.createdAt, ref: m.id, score: 1 })
    }
  }
  const sorted = hits.sort((a, b) => b.score - a.score || b.at - a.at)
  return { hits: sorted.slice(0, limit).map(({ score: _s, ...h }) => h), total: sorted.length }
}

/** Algo del historial para buscar lo parecido (ver semanticSearch.ts): el resultado que sería y su texto entero. */
export interface HistoryDocument {
  hit: SearchHit
  text: string
  /** El mensaje, la tarea o la nota de donde sale: sirve para no preparar dos veces lo mismo. */
  owner: object
}

/** El texto de un trozo del historial sin tildes ni mayúsculas (se calcula una vez mientras no cambie). */
export function foldedText(d: HistoryDocument): string {
  return normOf(d.owner, d.text)
}

/**
 * Lo que se puede encontrar por parecido, con los mismos filtros que searchHistory: los mensajes del usuario y de
 * los agentes con algo de texto, las tareas (título y resultado) y la memoria. Lo más reciente primero.
 */
export function historyDocuments(options: SearchOptions & { agent?: string } = {}): HistoryDocument[] {
  const onlyProject = typeof options.projectId === 'string' && options.projectId ? options.projectId : undefined
  const since = typeof options.since === 'number' && Number.isFinite(options.since) ? options.since : 0
  const author = typeof options.author === 'string' && options.author ? options.author : undefined
  const recent = (at: number | undefined): boolean => !since || (at ?? 0) >= since
  const out: HistoryDocument[] = []
  for (const p of listProjects().filter((x) => !onlyProject || x.id === onlyProject)) {
    let st: ProjectState
    try {
      st = load(p.id)
    } catch {
      continue
    }
    const base = { projectId: p.id, projectName: p.name }
    const cur = currentSummary(st)
    const convs: Array<{ id: string; title: string; messages: ChatMessage[]; tasks: Task[] }> = [{ id: cur.id, title: cur.title, messages: st.messages, tasks: st.tasks }]
    for (const c of st.conversations ?? []) {
      try {
        const full = readCached(st, c.id)
        convs.push({ id: c.id, title: c.title, messages: full.messages, tasks: full.tasks })
      } catch {
        /* sin archivo: se salta */
      }
    }
    for (const c of convs) {
      for (const m of c.messages) {
        const by = byOf(m)
        if (by === 'system' || !recent(m.createdAt) || !authorOk(by, author) || (m.text ?? '').trim().length < 12) continue
        out.push({
          hit: { ...base, kind: 'conversation', conversationId: c.id, title: c.title, snippet: snippetOf(m.text, []), at: m.createdAt, messageId: m.id, matchCount: 1, matches: [{ messageId: m.id, snippet: snippetOf(m.text, []), at: m.createdAt, by }] },
          text: m.text,
          owner: m
        })
      }
      if (author === 'user') continue
      for (const t of c.tasks) {
        if (!recent(t.finishedAt ?? t.createdAt) || !authorOk(t.agentId, author)) continue
        out.push({
          hit: { ...base, kind: 'task', conversationId: c.id, title: t.title, snippet: snippetOf(t.result ?? t.description, []), at: t.finishedAt ?? t.createdAt, ref: t.id },
          text: `${t.title}\n${t.result ?? t.description ?? ''}`,
          owner: t
        })
      }
    }
    if (author) continue
    for (const m of st.memory ?? []) {
      if (m.status === 'superseded' || !recent(m.updatedAt ?? m.createdAt)) continue
      // Si busca un agente, lo privado de otro no sale.
      if (options.agent && m.privateTo && m.privateTo !== options.agent) continue
      out.push({ hit: { ...base, kind: 'memory', title: m.text.slice(0, 90), snippet: m.byName, at: m.updatedAt ?? m.createdAt, ref: m.id }, text: m.text, owner: m })
    }
  }
  return out.sort((a, b) => b.hit.at - a.hit.at)
}

/** El buscador de antes (Órbita y clientes antiguos): una sola caja, de uno o de todos los proyectos, 40 resultados. */
export function search(query: unknown, onlyProject?: unknown): SearchHit[] {
  return searchHistory(query, { projectId: typeof onlyProject === 'string' ? onlyProject : undefined }).hits
}

/** Lo que trae una conversación importada de otra app (ver importChats.ts). */
export interface ImportedConversation {
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
  sessions?: Record<string, AgentSession>
  importedFrom: string
}

/**
 * Guarda en el proyecto una conversación traída de otra app, como una más de la barra lateral (no la abre: la
 * abierta sigue igual). Los mensajes llevan el id del proyecto. Devuelve su id.
 */
export function addImportedConversation(projectId: string, input: ImportedConversation): string {
  const st = load(projectId)
  const conv: StoredConversation = {
    id: newId(input.createdAt),
    title: cleanTitle(input.title) || titleFrom(input.messages, input.createdAt),
    createdAt: input.createdAt,
    updatedAt: Math.max(input.createdAt, input.updatedAt),
    messages: input.messages.map((m) => ({ ...m, projectId })),
    tasks: [],
    sessions: input.sessions && Object.keys(input.sessions).length ? input.sessions : undefined,
    importedFrom: input.importedFrom,
    chatSessionId: newSessionId()
  }
  while (existsSync(fileOf(st, conv.id))) conv.id = newId(conv.createdAt)
  writeConversation(st, conv)
  st.conversations = [summaryOf(st, conv), ...(st.conversations ?? [])].sort((a, b) => b.updatedAt - a.updatedAt)
  scheduleSave(projectId)
  return conv.id
}

/**
 * Quita una conversación importada para volver a importarla ordenada (reimportar desde ⚙ → «Importar de otras
 * apps…»). Su archivo va a conversaciones/borradas/. Si era la abierta, el proyecto queda con el chat vacío y
 * devuelve true (hay que avisar a la ventana).
 */
export function dropImportedConversation(projectId: string, conversationId: string): boolean {
  const st = load(projectId)
  if (!isValidConversationId(conversationId)) throw new Error('Conversación no válida')
  const wasOpen = st.conversation?.id === conversationId
  releaseBackground(projectId, conversationId)
  if (wasOpen) {
    st.messages = []
    st.tasks = st.tasks.filter((t) => !FINISHED.has(t.status))
    st.conversation = undefined
    replaceSessions(projectId, {})
  }
  const trash = join(folder(st), 'borradas')
  try {
    mkdirSync(trash, { recursive: true })
    renameSync(fileOf(st, conversationId), join(trash, `${conversationId}.json`))
  } catch {
    /* no tenía archivo (la abierta sin guardar): basta con quitarla de la lista */
  }
  st.conversations = (st.conversations ?? []).filter((c) => c.id !== conversationId)
  scheduleSave(projectId)
  return wasOpen
}

/** Mensajes de una conversación (la abierta o una guardada), para saber si alguien siguió escribiendo en ella. */
export function conversationMessages(projectId: string, conversationId: string): ChatMessage[] {
  const st = load(projectId)
  return st.conversation?.id === conversationId ? st.messages : readConversation(st, conversationId).messages
}

/** La conversación sigue existiendo en el proyecto (guardada o abierta): sirve para no duplicar al importar otra vez. */
export function hasConversation(projectId: string, conversationId: string): boolean {
  if (!isValidProjectId(projectId) || !isValidConversationId(conversationId)) return false
  try {
    const st = load(projectId)
    return st.conversation?.id === conversationId || (st.conversations ?? []).some((c) => c.id === conversationId)
  } catch {
    return false
  }
}

// ---------- Proyectos compartidos: cada chat viaja como chat propio ----------

/**
 * Lo que necesitan los proyectos compartidos (sharedProjects.ts) para que cada chat del proyecto llegue a las demás
 * copias como un chat propio, con su título y su conversación (antes todo caía en el chat abierto de cada uno).
 * Los hilos no viajan: son trabajo de los agentes que cuelga de un chat.
 */
export const sharedChats: SharedChats = {
  list(projectId) {
    return listConversations(projectId)
      .filter((c) => !c.hilo)
      .map((c) => ({ id: c.id, title: c.title, stamp: `${c.updatedAt}:${c.messageCount}` }))
  },
  messages: (projectId, cid) => conversationMessages(projectId, cid),
  exists: (projectId, cid) => hasConversation(projectId, cid),
  current(projectId) {
    const cid = currentConversationId(projectId)
    return { id: cid, messages: currentChat(projectId).messages }
  },
  create(projectId, title, first) {
    const st = load(projectId)
    const given = cleanTitle(title)
    const createdAt = first.createdAt || Date.now()
    const conv: StoredConversation = {
      id: newId(createdAt),
      title: given || titleFrom([first], createdAt),
      ...(given ? { titleBy: 'ai' as const } : {}),
      createdAt,
      updatedAt: createdAt,
      messages: [],
      tasks: [],
      chatSessionId: newSessionId()
    }
    while (existsSync(fileOf(st, conv.id)) || st.conversation?.id === conv.id) conv.id = newId(createdAt)
    writeConversation(st, conv)
    st.conversations = [summaryOf(st, conv), ...(st.conversations ?? []).filter((c) => c.id !== conv.id)]
    scheduleSave(projectId)
    return conv.id
  },
  put(projectId, cid, m) {
    const st = load(projectId)
    if (st.conversation?.id === cid) {
      placeMessage(st.messages, m)
      scheduleSave(projectId)
      return 'open'
    }
    const b = backgroundFor(st, cid)
    placeMessage(b.conv.messages, m)
    touch(b)
    return 'saved'
  },
  setTitle(projectId, cid, title) {
    const t = cleanTitle(title)
    if (!t) return false
    try {
      const target = titleTarget(load(projectId), cid)
      if (target.c.titleBy === 'user' || target.c.title === t) return false
      target.c.title = t
      target.c.titleBy = 'ai'
      target.save()
      return true
    } catch {
      return false
    }
  },
  find(projectId, messageId) {
    const st = load(projectId)
    const open = st.messages.find((x) => x.id === messageId)
    if (open) return { cid: ensureCurrent(st).id, message: open }
    for (const c of st.conversations ?? []) {
      try {
        const m = readConversation(st, c.id).messages.find((x) => x.id === messageId)
        if (m) return { cid: c.id, message: m }
      } catch {
        /* una conversación ilegible no impide buscar en las demás */
      }
    }
    return undefined
  },
  flush: () => flushBackground()
}
