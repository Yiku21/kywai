// Bandeja «Te necesita»: lo que espera una decisión o una acción tuya, en un solo sitio para el escritorio, la web y
// Órbita (que avisa con una notificación del móvil). Cada aviso trae sus botones; al pulsarlos se hace lo que dicen
// (aprobar un plan, deshacer una tarea, abrir Compartir pantalla…) y el aviso se cierra. Los avisos de una tarea se
// cierran solos cuando la tarea termina, y los de un plan cuando se aprueba o descarta.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AgentQuestion, InboxAction, InboxItem, InboxKind, InboxOrigen, InboxReplyInput, InboxTexts } from '@shared/types'
import { INBOX_HIDE, INBOX_RESTORE, avisoCaducado, avisoDesde, enPausa, origenesDeAviso } from '@shared/inbox'
import { emit } from './events'
import { LANGS, lang, renderMsg, tl, tr, type Msg } from '@shared/i18n'
import { watchJobs } from './longJob'

/** Avisos que se guardan (los cerrados se van borrando, los más antiguos primero). */
const KEEP = 150
/** Tareas en pausa archivadas que se guardan en el historial, aparte de lo anterior. */
const KEEP_ARCHIVED = 50
/** Cada cuánto se mira si algún aviso ha caducado. */
const CLEAN_MS = 5 * 60_000
/** Un mismo permiso de macOS no se repite en este tiempo. */
const MAC_PERMISSION_DEDUP_MS = 10 * 60_000

let file = ''
let items: InboxItem[] = []
let saveTimer: NodeJS.Timeout | null = null
/** Busca la conversación de una petición (la pone limpiarInbox al arrancar). */
let conversacionDe: ((projectId: string, runId: string) => string | undefined) | null = null
/** Lo que hace cada botón (lo registra quien sabe hacerlo: el orquestador, para aprobar planes o deshacer). */
const handlers = new Map<string, (item: InboxItem, input?: InboxReplyInput) => Promise<string | void> | string | void>()

export function initInbox(workspaceRoot: string): void {
  mkdirSync(workspaceRoot, { recursive: true })
  file = join(workspaceRoot, 'inbox.json')
  items = []
  conversacionDe = null
  try {
    if (existsSync(file)) {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as { items?: InboxItem[] }
      if (Array.isArray(raw.items)) items = raw.items.filter((i) => i && typeof i.id === 'string' && typeof i.title === 'string')
    }
  } catch {
    items = []
  }
  // Al arrancar no hay tareas vivas: lo que dependía de una tarea en marcha ya no espera nada.
  const now = Date.now()
  for (const i of items) if (!i.resolvedAt && (i.kind === 'stalled' || i.kind === 'mac-permission')) Object.assign(i, { resolvedAt: now, resolution: tr('La app se reinició') })
  if (tidy(now)) save()
}

/**
 * Deja en «Te necesita» un solo aviso por origen (el más reciente) y quita los caducados. Las tareas en pausa no se
 * pierden: pasan al historial, de donde se pueden recuperar.
 */
function tidy(now: number): boolean {
  let any = false
  const close = (i: InboxItem, resolution: string): void => {
    Object.assign(i, { resolvedAt: now, resolution, ...(enPausa(i) ? { archivedAt: now } : {}) })
    any = true
  }
  const seen = new Set<string>()
  // Del más reciente al más antiguo; con la misma hora, gana el último que entró.
  const open = items.filter((i) => !i.resolvedAt).reverse().sort((a, b) => avisoDesde(b) - avisoDesde(a))
  for (const i of open) {
    if (avisoCaducado(i, now)) {
      close(i, tr('Caducó'))
      continue
    }
    const from = origenesDeAviso(i)
    if (from.some((o) => seen.has(o))) close(i, tr('Hay un aviso más reciente de lo mismo'))
    for (const o of from) seen.add(o)
  }
  return any
}

/**
 * Limpieza de la bandeja, y aviso a las apps si algo cambió. `conversationOf` (se pasa una vez, al arrancar) busca la
 * conversación de una petición: la ponen los avisos que se guardaron sin ella y todos los nuevos.
 */
export function limpiarInbox(conversationOf?: (projectId: string, runId: string) => string | undefined): void {
  if (conversationOf) {
    conversacionDe = conversationOf
    for (const i of items) {
      if (i.resolvedAt || i.conversationId) continue
      const cid = buscarConversacion(i)
      if (cid) i.conversationId = cid
    }
  }
  if (tidy(Date.now())) changed()
}

function buscarConversacion(i: Pick<InboxItem, 'projectId' | 'runId'>): string | undefined {
  if (!conversacionDe || !i.projectId || !i.runId) return undefined
  try {
    return conversacionDe(i.projectId, i.runId)
  } catch {
    return undefined // proyecto borrado o ilegible: se queda sin conversación
  }
}

/** Repite la limpieza mientras kywai está abierto. */
export function startInboxCleanup(): () => void {
  const timer = setInterval(() => limpiarInbox(), CLEAN_MS)
  timer.unref?.()
  return () => clearInterval(timer)
}

function save(): void {
  if (!file) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    try {
      writeFileSync(file, JSON.stringify({ items }, null, 1), 'utf8')
    } catch (e) {
      console.warn('[cowork] no se pudo guardar la bandeja', e)
    }
  }, 300)
}

export function flushInbox(): void {
  if (!saveTimer || !file) return
  clearTimeout(saveTimer)
  saveTimer = null
  try {
    writeFileSync(file, JSON.stringify({ items }, null, 1), 'utf8')
  } catch {
    /* ignore */
  }
}

function changed(): void {
  tidy(Date.now())
  // Se quitan los cerrados más antiguos si hay demasiados.
  if (items.length > KEEP) {
    const open = items.filter((i) => !i.resolvedAt)
    const archived = items.filter((i) => i.resolvedAt && i.archivedAt).sort((a, b) => b.archivedAt! - a.archivedAt!).slice(0, KEEP_ARCHIVED)
    const closed = items.filter((i) => i.resolvedAt && !i.archivedAt).sort((a, b) => b.createdAt - a.createdAt)
    items = [...open, ...archived, ...closed.slice(0, Math.max(0, KEEP - open.length))].sort((a, b) => a.createdAt - b.createdAt)
  }
  save()
  announce()
}

/** Manda a todas las apps la lista de avisos abiertos (así quitan los que ya no esperan nada). */
function announce(): void {
  emit({ kind: 'inbox.updated', items: openInbox() })
}

/** Los avisos abiertos, del más reciente al más antiguo. */
export function openInbox(): InboxItem[] {
  return items.filter((i) => !i.resolvedAt).sort((a, b) => b.createdAt - a.createdAt).map((i) => ({ ...i }))
}

/**
 * Los abiertos, las pausas del historial y los últimos cerrados hasta `limit`, del más reciente al más antiguo. Los
 * abiertos van siempre todos: si se recortaran, una app que acaba de abrir contaría menos que las demás.
 */
export function listInbox(limit = 60): InboxItem[] {
  const always = items.filter((i) => !i.resolvedAt || i.archivedAt)
  const closed = items.filter((i) => i.resolvedAt && !i.archivedAt).sort((a, b) => b.createdAt - a.createdAt)
  return [...always, ...closed.slice(0, Math.max(0, limit - always.length))].sort((a, b) => b.createdAt - a.createdAt).map((i) => ({ ...i }))
}

/** Un botón de un aviso: su nombre puede ir por traducir (tl(…)) para que cada app lo lea en su idioma. */
export interface InboxActionInput extends Omit<InboxAction, 'label' | 'reply'> {
  label: string | Msg
  /** El botón se contesta escribiendo en el aviso; el texto de ayuda del cuadro también va por traducir. */
  reply?: { placeholder?: string | Msg; secret?: boolean }
}

export interface InboxInput {
  kind: InboxKind
  /** Mejor con tl(…): así cada app lo muestra en su idioma. Un texto tal cual sale igual en todos. */
  title: string | Msg
  /** Varias partes (una lista) van en líneas separadas. */
  detail?: string | Msg | Array<string | Msg>
  projectId?: string
  runId?: string
  taskId?: string
  messageId?: string
  agentId?: string
  actions?: InboxActionInput[]
  /** La conversación de su petición (si no se da, se busca). */
  conversationId?: string
  /** Clave para no repetir el mismo aviso mientras siga abierto (si existe, se actualiza). */
  key?: string
  /** Las preguntas de un aviso «question»: se contestan en el propio aviso. */
  questions?: AgentQuestion[]
  /** De dónde viene un mensaje de una app conectada. */
  origen?: InboxOrigen
}

const REPLY_MAX = 8000

/** Lo que llega con un botón que se contesta en el aviso: solo un texto acotado o la lista de respuestas (se limpia al usarla). */
export function replyInput(raw: unknown): InboxReplyInput | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, REPLY_MAX) : ''
  const answers = Array.isArray(o.answers) && o.answers.length <= 12 ? (o.answers as InboxReplyInput['answers']) : undefined
  return text || answers ? { ...(text ? { text } : {}), ...(answers ? { answers } : {}) } : undefined
}

const TITLE_MAX = 300
const DETAIL_MAX = 2000

/** El aviso escrito en cada idioma de la app (el del servidor va también en title/detail/label). */
function written(input: InboxInput, actions: InboxActionInput[]): { title: string; detail?: string; actions: InboxAction[]; texts: Record<string, InboxTexts> } {
  const texts: Record<string, InboxTexts> = {}
  for (const { id } of LANGS) {
    const parts = input.detail == null ? [] : Array.isArray(input.detail) ? input.detail : [input.detail]
    const detail = parts.map((d) => renderMsg(d, id)).join('\n').slice(0, DETAIL_MAX) || undefined
    texts[id] = {
      title: renderMsg(input.title, id).slice(0, TITLE_MAX),
      ...(detail ? { detail } : {}),
      actions: Object.fromEntries(actions.map((a) => [a.id, renderMsg(a.label, id)])),
      ...(actions.some((a) => a.reply?.placeholder) ? { placeholders: Object.fromEntries(actions.filter((a) => a.reply?.placeholder).map((a) => [a.id, renderMsg(a.reply!.placeholder!, id)])) } : {})
    }
  }
  const here = texts[lang()]
  return {
    title: here.title,
    ...(here.detail ? { detail: here.detail } : {}),
    actions: actions.map((a) => {
      const { reply, ...rest } = a
      return { ...rest, label: here.actions?.[a.id] ?? renderMsg(a.label), ...(reply ? { reply: { ...(here.placeholders?.[a.id] ? { placeholder: here.placeholders[a.id] } : {}), ...(reply.secret ? { secret: true } : {}) } } : {}) }
    }),
    texts
  }
}

/** Añade un aviso (o actualiza el abierto con la misma clave) y lo anuncia. */
export function addInbox(input: InboxInput): InboxItem {
  // Si lo descartaste con la X, el mismo aviso (misma clave) no vuelve a salir: se actualiza sin reabrirse.
  const existing = input.key
    ? (items.find((i) => !i.resolvedAt && i.key === input.key) ?? items.find((i) => i.dismissedAt && i.key === input.key))
    : undefined
  if (existing) {
    const w = written(input, input.actions ?? existing.actions)
    Object.assign(existing, { title: w.title, detail: w.detail, actions: w.actions, texts: w.texts, ...(input.questions ? { questions: input.questions } : {}) })
    changed()
    return { ...existing }
  }
  // Lo mismo vuelve a esperarte: el archivado con esta clave ya no hace falta en el historial.
  if (input.key) for (const i of items) if (i.archivedAt && i.key === input.key) delete i.archivedAt
  const w = written(input, input.actions ?? [{ id: 'dismiss', label: tl('Entendido') }])
  const conversationId = input.conversationId ?? buscarConversacion(input)
  const item: InboxItem = {
    id: randomUUID(),
    kind: input.kind,
    title: w.title,
    ...(w.detail ? { detail: w.detail } : {}),
    ...(input.projectId ? { projectId: input.projectId } : {}),
    ...(input.runId ? { runId: input.runId } : {}),
    ...(input.taskId ? { taskId: input.taskId } : {}),
    ...(input.messageId ? { messageId: input.messageId } : {}),
    ...(input.agentId ? { agentId: input.agentId } : {}),
    ...(conversationId ? { conversationId } : {}),
    ...(input.key ? { key: input.key } : {}),
    ...(input.questions?.length ? { questions: input.questions } : {}),
    actions: w.actions,
    texts: w.texts,
    ...(input.origen ? { origen: input.origen } : {}),
    createdAt: Date.now()
  }
  items.push(item)
  changed()
  return { ...item }
}

/**
 * Nada de fondo se queda colgado sin avisar (longJob.ts): si un programa (un montaje, una descarga, una instalación)
 * lleva 10 minutos sin dar señales, sale aquí con cuándo lo parará kywai; el aviso se retira solo cuando acaba o se
 * corta. Devuelve cómo dejar de vigilar.
 */
export function watchLongJobs(): () => void {
  const key = (id: number): string => `job:${id}`
  return watchJobs({
    quiet: (job, now) => {
      addInbox({
        kind: 'stalled',
        key: key(job.id),
        title: tl('Un trabajo de fondo lleva {n} min sin dar señales: {label}', { n: Math.max(1, Math.round((now - job.lastOutputAt) / 60_000)), label: job.label }),
        detail: tl('Puede que siga trabajando en silencio. Si no termina, kywai lo para dentro de {n} min como mucho y te dice por qué: no hace falta que hagas nada.', {
          n: Math.max(1, Math.ceil((job.deadline - now) / 60_000))
        }),
        actions: [{ id: 'dismiss', label: tl('Entendido') }]
      })
    },
    gone: (job) => {
      resolveInboxWhere((i) => i.key === key(job.id), tr('El trabajo terminó o se paró'))
    }
  })
}

/** Cierra los avisos abiertos que cumplen la condición (p. ej. los de una tarea que ya terminó). */
export function resolveInboxWhere(pred: (i: InboxItem) => boolean, resolution: string): number {
  let n = 0
  const now = Date.now()
  for (const i of items) {
    if (i.archivedAt && pred(i)) {
      // Ya se resolvió por otro lado (p. ej. la reanudaste desde el chat): fuera del historial.
      delete i.archivedAt
      i.resolution = resolution
      n++
      continue
    }
    if (i.resolvedAt || !pred(i)) continue
    i.resolvedAt = now
    i.resolution = resolution
    n++
  }
  if (n) changed()
  return n
}

/** Borra avisos del todo, abiertos o cerrados (los de un chat que se borra). */
export function forgetInboxWhere(pred: (i: InboxItem) => boolean): number {
  const kept = items.filter((i) => !pred(i))
  const n = items.length - kept.length
  if (!n) return 0
  items = kept
  changed()
  return n
}

/** Registra qué hace un botón (por su id: «approve», «undo»…). Sin manejador, el botón solo cierra el aviso. */
export function onInboxAction(actionId: string, fn: (item: InboxItem, input?: InboxReplyInput) => Promise<string | void> | string | void): void {
  handlers.set(actionId, fn)
}

/** Pulsar un botón de un aviso: hace lo suyo y lo cierra. Devuelve el texto para el usuario (si lo hay). */
export async function actInbox(id: string, actionId: string, input?: InboxReplyInput): Promise<{ item: InboxItem; message?: string }> {
  const item = items.find((i) => i.id === id)
  if (!item) {
    // La app que lo pulsó tenía la lista vieja (p. ej. se perdió un cambio sin conexión): se pone al día.
    announce()
    throw new Error(tr('Ese aviso ya no existe'))
  }
  if (actionId === INBOX_HIDE) return { item: dismissInbox(item) }
  if (actionId === INBOX_RESTORE) return { item: restoreInbox(item) }
  const action = item.actions.find((a) => a.id === actionId)
  if (!action) throw new Error(tr('Esa acción no está en el aviso'))
  const fn = handlers.get(actionId)
  // Uno descartado con la X sigue esperando lo suyo: sus botones (p. ej. el permiso desde el chat) aún funcionan.
  if (item.resolvedAt && !item.dismissedAt) {
    // Un plan cerrado aquí puede seguir esperando en el chat: sus botones miran el plan de verdad (si ya se aprobó o
    // descartó, fallan). Si no se puede hacer nada, la lista de todas las apps se pone al día para que deje de salir.
    if (item.kind === 'plan' && fn) {
      try {
        const message = (await fn(item, input)) ?? undefined
        announce()
        return { item: { ...item }, ...(message ? { message } : {}) }
      } catch {
        /* ya no espera nada: se avisa abajo */
      }
    }
    announce()
    return { item: { ...item }, message: tr('Ese aviso ya estaba resuelto') }
  }
  const message = fn ? ((await fn(item, input)) ?? undefined) : undefined
  if (!action.url) delete item.dismissedAt
  // «Abrir» (un enlace) no resuelve nada por sí mismo: el aviso sigue hasta que se confirme.
  if (!action.url) {
    item.resolvedAt = Date.now()
    item.resolution = message ? `${action.label}: ${message}` : action.label
    changed()
  }
  return { item: { ...item }, ...(message ? { message } : {}) }
}

/**
 * La X de un aviso: lo quita de «Te necesita» en todas las apps (escritorio, cliente, web y Órbita) y no vuelve a salir,
 * ni tras reiniciar. No toca la tarea: no aprueba, no deniega ni para nada; lo que esperaba sigue esperando en el chat.
 */
export function dismissInbox(item: InboxItem): InboxItem {
  if (!item.resolvedAt) {
    const now = Date.now()
    Object.assign(item, { resolvedAt: now, dismissedAt: now, resolution: tr('Descartado') })
    changed()
  } else announce()
  return { ...item }
}

/** «Recuperar» en el historial: la tarea en pausa vuelve a «Te necesita» con sus botones. */
function restoreInbox(item: InboxItem): InboxItem {
  if (item.archivedAt) {
    delete item.archivedAt
    delete item.resolvedAt
    delete item.resolution
    item.restoredAt = Date.now()
    changed()
  } else announce()
  return { ...item }
}

/** Dirección para abrir Compartir pantalla con el servidor (la pone el acceso remoto cuando sabe su nombre). */
let screenUrl: () => string | null = () => null
export function setScreenShareUrl(fn: () => string | null): void {
  screenUrl = fn
}

const recentMac = new Map<string, number>()

/**
 * macOS pide un permiso de Privacidad (Documentos, Escritorio, Acceso total al disco…) en la pantalla del servidor y
 * un agente se queda esperando: solo se puede aceptar delante del Mac (o por Compartir pantalla). Lo llama quien lo
 * detecta (el registro de privacidad del sistema). `service` es el identificador de TCC
 * (p. ej. kTCCServiceSystemPolicyDocumentsFolder) y `serviceLabel` su nombre para el usuario («Documentos»).
 */
export function notifyMacPermission(p: { service: string; serviceLabel: string; taskId?: string; agentId?: string; projectId?: string; detail?: string }): void {
  const last = recentMac.get(p.service) ?? 0
  if (Date.now() - last < MAC_PERMISSION_DEDUP_MS && items.some((i) => !i.resolvedAt && i.key === `mac:${p.service}`)) return
  recentMac.set(p.service, Date.now())
  const url = screenUrl()
  addInbox({
    kind: 'mac-permission',
    key: `mac:${p.service}`,
    title: tl('macOS pide permiso para «{serviceLabel}» en la pantalla del servidor', { serviceLabel: p.serviceLabel }),
    detail:
      p.detail ??
      tl('Un agente está esperando a que se acepte el aviso de Privacidad de macOS, y solo se puede aceptar delante del Mac. Ábrelo con Compartir pantalla y pulsa «Permitir»; para que no vuelva a pasar, activa «Acceso total al disco» para kywai (Ajustes del Sistema → Privacidad y seguridad).'),
    taskId: p.taskId,
    agentId: p.agentId,
    projectId: p.projectId,
    actions: [...(url ? [{ id: 'open', label: tl('Abrir Compartir pantalla'), url }] : []), { id: 'dismiss', label: tl('Ya lo he aceptado') }]
  })
}
