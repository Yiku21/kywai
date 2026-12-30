// Proyectos compartidos con amigos (solo kywai Cloud). Cada persona tiene su propia copia del proyecto en su espacio:
// así cada uno trabaja aunque el otro no esté. El portal de Mi cuenta hace de
// buzón: cada copia le manda sus cambios (mensajes del chat y archivos) y recoge los de las demás en orden.
//
// - Compartir: el dueño crea el proyecto en el portal, invita a amigos y manda su copia (mensajes y archivos).
// - Aceptar: el invitado crea un proyecto nuevo en su espacio y recibe todo desde el principio.
// - Después, cada pocos segundos, cada copia manda lo nuevo y recoge lo de los demás. Lo que llega de otra copia
//   lleva `sharedFrom` (quién lo escribió) y nunca se vuelve a mandar.
// - Un archivo que cambiaron los dos a la vez no se pisa: lo que llega se guarda al lado como «(copia de Marta)».
// - Cada tarea corre en el espacio de quien la lanza, con sus agentes y sus créditos: aquí solo viaja el chat.
//   En modo «aprobacion», lo que escribe un invitado llega al chat del dueño sin lanzar nada en su espacio: le sale en
//   «Te necesita» (y en el chat) con «Lanzar» y «No lanzar». Si lo lanza, corre en el espacio del dueño, con sus agentes
//   y sus créditos, y la decisión viaja a las demás copias (solo el dueño puede mandarla: lo comprueba el portal).
// - Cada chat del proyecto viaja como un chat propio: cada mensaje lleva la clave de su chat (el id del chat en la
//   copia donde nació) y quien lo recibe lo pone en su chat de esa clave, que crea con su título la primera vez.
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, promises as fsp, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import type { Artifact, ChatMessage, ProjectState } from '@shared/types'
import type { SharedAuthor, SharedLink, SharedMode, SharedPermission, SharedProject, SharedResult, SharedState } from '@shared/sharedProjects'
import { SHARED_MODES, SHARED_PERMISSIONS, sharedPersonName } from '@shared/sharedProjects'
import { friendKey } from '@shared/friends'
import * as store from './projects'
import { emit } from './events'
import { addInbox, onInboxAction, resolveInboxWhere } from './inbox'
import { tl, tr } from '@shared/i18n'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

/** Cada cuánto se sincroniza cada proyecto compartido. */
export const SYNC_EVERY_MS = 10_000
const FILE_MAX = 100 * 1024 * 1024
const BATCH = 50
const SIDECAR = 'compartido.json'

/** El buzón de proyectos compartidos de este espacio (null fuera de kywai Cloud). */
export function sharedPortal(env: NodeJS.ProcessEnv = process.env): Portal | null {
  const url = env.KYWAI_VOZ_URL?.trim()
  const token = env.KYWAI_VOZ_SECRETO?.trim()
  if (!url || !token || !/^https:\/\//.test(url)) return null
  return { url: url.replace(/\/api\/voz\/?$/, '') + '/api/compartidos', token }
}

/** Lo que cada copia lleva apuntado para no mandar dos veces lo mismo (compartido.json en la carpeta del proyecto). */
interface Sidecar {
  /** Mensajes de aquí ya mandados. */
  enviados: string[]
  /** Archivo → la última versión que se sincronizó (mandada o recibida) y cómo estaba en disco entonces. */
  archivos: Record<string, { huella: string; tamano: number; mtime: number }>
  /** Clave de un chat que nació en otra copia → el chat de aquí donde van sus mensajes. */
  chats: Record<string, string>
  /** Chat de aquí → cómo estaba la última vez que se mandó todo lo suyo (no se vuelve a leer si no cambió). */
  vistos: Record<string, string>
  /** Apuntado por una versión de antes de los chats: lo viejo de los chats cerrados no se manda ahora de golpe. */
  antiguo?: boolean
}

/** Los chats del proyecto, para que cada uno viaje como chat propio (lo da conversations.ts). */
export interface SharedChats {
  /** Los chats del proyecto (sin hilos): id, título y un sello que cambia cuando entra algo. */
  list(projectId: string): Array<{ id: string; title: string; stamp: string }>
  messages(projectId: string, cid: string): ChatMessage[]
  exists(projectId: string, cid: string): boolean
  /** El chat donde se está escribiendo ahora (el del envío en curso o el abierto) y sus mensajes. */
  current(projectId: string): { id: string; messages: ChatMessage[] }
  /** Un chat nuevo, sin abrirlo, para lo que llega de otra copia. Devuelve su id. */
  create(projectId: string, title: string, first: ChatMessage): string
  /** Pone (o actualiza) un mensaje en ese chat: «open» si es el abierto, «saved» si es otro. Falla si ya no existe. */
  put(projectId: string, cid: string, m: ChatMessage): 'open' | 'saved'
  /** Cambia el título que no pusiste tú a mano. true si cambió. */
  setTitle(projectId: string, cid: string, title: string): boolean
  find(projectId: string, messageId: string): { cid: string; message: ChatMessage } | undefined
  /** Guarda ya lo pendiente de los chats que no están abiertos. */
  flush(): void
}

const CHAT_KEY_RE = /^[A-Za-z0-9_.:-]{1,80}$/

/** Un cambio del buzón. */
interface Event {
  seq: number
  ref: string
  tipo: 'mensaje' | 'archivo' | 'proyecto' | 'decision'
  datos: Record<string, unknown>
  creado: number
  autor: { codigo: string; clave: string; nombre: string }
  mio: boolean
}

const ID_RE = /^[a-z0-9]{12}$/
const strMap = (x: unknown): Record<string, string> => {
  const out: Record<string, string> = {}
  if (x && typeof x === 'object' && !Array.isArray(x)) for (const [k, v] of Object.entries(x)) if (typeof v === 'string') out[k] = v
  return out
}
const str = (x: unknown, max: number): string => (typeof x === 'string' ? x.slice(0, max) : '')

/** Ruta de archivo que llega de otra copia: relativa, sin «..», sin ocultos ni los archivos internos del proyecto. */
export function safeSharedPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.length > 300 || value.includes('\0') || value.includes('\\')) return null
  const parts = value.split('/')
  if (parts.some((p) => !p || p === '.' || p === '..' || p.startsWith('.'))) return null
  if (parts.length === 1 && (value === 'project.json' || value === SIDECAR)) return null
  if (parts[0] === 'conversaciones' || parts[0] === 'historial') return null
  return value
}

/** «diseño.png» + Marta → «diseño (copia de Marta).png» (y «(copia de Marta 2)» si también existe). */
export function conflictName(rel: string, who: string, exists: (rel: string) => boolean): string {
  const ext = extname(rel)
  const base = rel.slice(0, rel.length - ext.length)
  const clean = who.replace(/[\\/:*?"<>|]/g, '').trim() || 'amigo'
  for (let i = 1; i < 100; i++) {
    const candidate = `${base} (copia de ${clean}${i > 1 ? ' ' + i : ''})${ext}`
    if (!exists(candidate)) return candidate
  }
  return `${base} (copia de ${clean} ${randomUUID().slice(0, 6)})${ext}`
}

export async function hashFile(abs: string): Promise<string> {
  const h = createHash('sha256')
  await new Promise<void>((resolve, reject) => {
    createReadStream(abs)
      .on('data', (c) => h.update(c))
      .on('end', () => resolve())
      .on('error', reject)
  })
  return h.digest('hex')
}

/** ¿Debe viajar este mensaje de aquí a las otras copias? Solo lo terminado, con texto, y que no llegó de fuera. */
export function shareableMessage(m: ChatMessage): boolean {
  if (m.sharedFrom || m.streaming || !m.text?.trim()) return false
  if (m.author.type === 'system') return false
  if (m.work && m.work.status === 'running') return false
  if (m.proposal && m.proposal.status === 'pending') return false
  return true
}

/** Un mensaje que aún no viaja pero viajará (se está escribiendo, trabajando o esperando un sí). */
function notYetShareable(m: ChatMessage): boolean {
  if (m.sharedFrom || !m.text?.trim() || m.author.type === 'system') return !!m.streaming
  return !shareableMessage(m)
}

export function createSharedProjects(deps: {
  portal: () => Portal | null
  agentName: (agentId: string) => string
  /** Lanza una petición en este espacio (la que aprueba el dueño). */
  launch?: (projectId: string, text: string, conversationId?: string) => unknown
  /** Los chats del proyecto (conversations.ts). Sin ellos, todo va y viene del chat abierto (como antes). */
  chats?: SharedChats
  fetch?: Fetch
  now?: () => number
}) {
  const doFetch: Fetch = (...a) => (deps.fetch ?? fetch)(...a)
  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('Los proyectos compartidos solo están en kywai Cloud')
    const res = await doFetch(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(20_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (res.status === 401 || res.status >= 500) throw new Error('No se pudo hablar con Mi cuenta. Vuelve a intentarlo en un momento.')
    return { status: res.status, data }
  }
  const result = (data: Record<string, unknown>): SharedResult => ({ ok: data.ok === true, aviso: str(data.aviso, 300) })
  const projectArg = (id: unknown): string => {
    if (!store.isValidProjectId(id)) throw new Error('Proyecto no válido')
    return id
  }
  const sharedArg = (id: unknown): string => {
    if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error('Proyecto no válido')
    return id
  }

  // ── Lo apuntado de cada copia ──

  const sidecarPath = (projectId: string): string => join(store.projectDir(projectId), SIDECAR)
  const readSidecar = (projectId: string): Sidecar => {
    try {
      const raw = JSON.parse(readFileSync(sidecarPath(projectId), 'utf8')) as Partial<Sidecar>
      return {
        enviados: Array.isArray(raw.enviados) ? raw.enviados.filter((x) => typeof x === 'string') : [],
        archivos: raw.archivos && typeof raw.archivos === 'object' ? raw.archivos : {},
        chats: strMap(raw.chats),
        vistos: strMap(raw.vistos),
        ...(raw.vistos === undefined || raw.antiguo === true ? { antiguo: true } : {})
      }
    } catch {
      return { enviados: [], archivos: {}, chats: {}, vistos: {} }
    }
  }
  const writeSidecar = async (projectId: string, s: Sidecar): Promise<void> => {
    const file = sidecarPath(projectId)
    await fsp.writeFile(file + '.tmp', JSON.stringify(s), 'utf8')
    await fsp.rename(file + '.tmp', file)
  }

  const setLink = (projectId: string, link: SharedLink | undefined): void => {
    const st = store.getProject(projectId)
    if (link) st.project.shared = link
    else delete st.project.shared
    store.scheduleSave(projectId)
    emit({ kind: 'projects.updated' })
  }
  const linkedProject = (sharedId: string): ProjectState | undefined => {
    const p = store.listProjects().find((x) => x.shared?.id === sharedId)
    return p ? store.getProject(p.id) : undefined
  }

  // ── Mandar lo de aquí ──

  /** Los archivos del proyecto que viajan: los entregados por los agentes y los adjuntos. */
  const projectFiles = (st: ProjectState): string[] => {
    const set = new Set<string>()
    for (const a of st.artifacts) if (safeSharedPath(a.relPath)) set.add(a.relPath)
    for (const a of st.attachments) if (safeSharedPath(a.relPath)) set.add(a.relPath)
    return [...set]
  }

  const upload = async (sharedId: string, abs: string, huella: string): Promise<boolean> => {
    const portal = deps.portal()
    if (!portal) return false
    const body = await fsp.readFile(abs)
    const res = await doFetch(`${portal.url}/${sharedId}/archivos/${huella}`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + portal.token, 'Content-Type': 'application/octet-stream' },
      body,
      signal: AbortSignal.timeout(600_000)
    })
    return res.ok
  }

  const pushEvents = async (sharedId: string, eventos: { ref: string; tipo: string; datos: unknown }[]): Promise<boolean> => {
    for (let i = 0; i < eventos.length; i += BATCH) {
      const { status } = await call(`/${sharedId}/eventos`, { method: 'POST', body: { eventos: eventos.slice(i, i + BATCH) } })
      if (status !== 200) return false
    }
    return true
  }

  const messageRef = (m: ChatMessage): string => 'm-' + m.id.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 70)
  /** La clave de un chat de aquí: la de la copia donde nació, o su propio id si nació aquí. */
  const chatKeyOf = (side: Sidecar, cid: string): { key: string; origin: boolean } => {
    for (const [key, local] of Object.entries(side.chats)) if (local === cid) return { key, origin: false }
    return { key: cid, origin: true }
  }
  const messageEvent = (m: ChatMessage, st: ProjectState, chat?: { id: string; titulo?: string }): { ref: string; tipo: string; datos: unknown } => {
    const archivos = (m.artifactIds ?? []).map((id) => st.artifacts.find((a) => a.id === id)?.relPath).filter((x): x is string => !!x)
    const adjuntos = (m.attachments ?? []).map((a) => a.relPath)
    return {
      ref: messageRef(m),
      tipo: 'mensaje',
      datos: {
        autor: m.author.type,
        ...(m.author.type === 'agent' ? { agente: deps.agentName(m.author.agentId) } : {}),
        texto: m.text.slice(0, 20000),
        creado: m.createdAt,
        ...(m.sharedAsk ? { pide: true } : {}),
        ...(chat ? { chat } : {}),
        ...(archivos.length || adjuntos.length ? { archivos: [...archivos, ...adjuntos].slice(0, 50) } : {})
      }
    }
  }

  /** Manda los mensajes y archivos nuevos de esta copia. */
  const push = async (st: ProjectState, link: SharedLink): Promise<void> => {
    if (link.permiso !== 'colaborar' || link.cerrado) return
    const side = readSidecar(st.project.id)
    const sent = new Set(side.enviados)
    let changed = false
    // Primero los archivos, para que lleguen antes que los mensajes que los nombran.
    const fileEvents: { ref: string; tipo: string; datos: unknown }[] = []
    // Las versiones subidas solo se dan por sincronizadas cuando su cambio queda apuntado en el buzón.
    const uploaded: Record<string, Sidecar['archivos'][string]> = {}
    for (const rel of projectFiles(st)) {
      const abs = store.resolveProjectFile(st.project.id, rel)
      if (!abs) continue
      let info
      try {
        info = statSync(abs)
      } catch {
        continue
      }
      if (!info.isFile() || info.size > FILE_MAX) continue
      const prev = side.archivos[rel]
      if (prev && prev.tamano === info.size && prev.mtime === info.mtimeMs) continue
      const huella = await hashFile(abs)
      if (prev && prev.huella === huella) {
        side.archivos[rel] = { huella, tamano: info.size, mtime: info.mtimeMs }
        changed = true
        continue
      }
      if (!(await upload(link.id, abs, huella))) continue
      fileEvents.push({ ref: `f-${huella.slice(0, 32)}-${createHash('sha1').update(rel).digest('hex').slice(0, 16)}`, tipo: 'archivo', datos: { ruta: rel, huella, tamano: info.size, ...(prev ? { base: prev.huella } : {}) } })
      uploaded[rel] = { huella, tamano: info.size, mtime: info.mtimeMs }
    }
    // Los mensajes nuevos de cada chat, con la clave de su chat. Un chat sin nada nuevo desde la última vez no se lee.
    const messages: ChatMessage[] = []
    const messageEvents: { ref: string; tipo: string; datos: unknown }[] = []
    const seen: Record<string, string> = {}
    /** Mensajes de chats cerrados al pasar de una versión de antes: se dan por mandados sin mandarlos. */
    const skipped: string[] = []
    if (deps.chats) {
      const open = side.antiguo ? deps.chats.current(st.project.id).id : ''
      for (const c of deps.chats.list(st.project.id)) {
        if (side.vistos[c.id] === c.stamp) continue
        // Al pasar de una versión de antes: antes solo viajaba el chat abierto, así que los chats cerrados no se mandan
        // ahora enteros (podían ser de antes de compartir); viaja lo que se escriba en ellos a partir de aquí.
        if (side.antiguo && c.id !== open) {
          try {
            for (const m of deps.chats.messages(st.project.id, c.id)) if (!sent.has(m.id)) skipped.push(m.id)
            seen[c.id] = c.stamp
          } catch {
            /* un chat ilegible se queda sin apuntar */
          }
          continue
        }
        let list: ChatMessage[]
        try {
          list = deps.chats.messages(st.project.id, c.id)
        } catch {
          continue
        }
        const { key, origin } = chatKeyOf(side, c.id)
        const chat = { id: key, ...(origin && c.title ? { titulo: c.title.slice(0, 80) } : {}) }
        let later = false
        for (const m of list) {
          if (sent.has(m.id)) continue
          if (!shareableMessage(m)) {
            later ||= notYetShareable(m)
            continue
          }
          messages.push(m)
          messageEvents.push(messageEvent(m, st, chat))
        }
        if (!later) seen[c.id] = c.stamp
      }
    } else {
      for (const m of st.messages) {
        if (sent.has(m.id) || !shareableMessage(m)) continue
        messages.push(m)
        messageEvents.push(messageEvent(m, st))
      }
    }
    const events = [...fileEvents, ...messageEvents]
    if (!events.length && (side.antiguo || Object.entries(seen).some(([cid, stamp]) => side.vistos[cid] !== stamp))) {
      Object.assign(side.vistos, seen)
      side.enviados.push(...skipped)
      delete side.antiguo
      changed = true
    } else if (events.length && (await pushEvents(link.id, events))) {
      for (const m of messages) side.enviados.push(m.id)
      side.enviados.push(...skipped)
      Object.assign(side.archivos, uploaded)
      Object.assign(side.vistos, seen)
      delete side.antiguo
      changed = true
    }
    if (changed) {
      side.enviados = side.enviados.slice(-20000)
      await writeSidecar(st.project.id, side)
    }
  }

  // ── Recoger lo de los demás ──

  const download = async (sharedId: string, huella: string): Promise<Buffer | null> => {
    const portal = deps.portal()
    if (!portal) return null
    const res = await doFetch(`${portal.url}/${sharedId}/archivos/${huella}`, {
      headers: { Authorization: 'Bearer ' + portal.token },
      signal: AbortSignal.timeout(600_000)
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error('No se pudo bajar el archivo')
    const buf = Buffer.from(await res.arrayBuffer())
    if (createHash('sha256').update(buf).digest('hex') !== huella) throw new Error('El archivo llegó incompleto')
    return buf
  }

  /** Aplica un archivo que llegó. false = no se pudo bajar ahora: el cambio se vuelve a intentar en otra vuelta. */
  const applyFile = async (st: ProjectState, link: SharedLink, e: Event, side: Sidecar): Promise<boolean> => {
    const rel = safeSharedPath(e.datos.ruta)
    const huella = str(e.datos.huella, 64)
    if (!rel || !/^[0-9a-f]{64}$/.test(huella)) return true
    const dir = st.project.dir
    const abs = join(dir, rel)
    let target = rel
    let here: string | null = null
    if (existsSync(abs)) {
      const info = statSync(abs)
      const prev = side.archivos[rel]
      const current = prev && prev.tamano === info.size && prev.mtime === info.mtimeMs ? prev.huella : await hashFile(abs)
      if (current === huella) return true
      here = current
      // Solo se sustituye si quien lo manda partió de la versión que hay aquí. Si no, los dos lo cambiaron a la vez:
      // no se pisa nada y lo que llega se guarda al lado.
      if (str(e.datos.base, 64) !== current) target = conflictName(rel, sharedPersonName(e.autor), (r) => existsSync(join(dir, r)))
    }
    let buf: Buffer | null
    try {
      buf = await download(link.id, huella)
    } catch {
      return false
    }
    // Ya no está en el buzón (se cerró o se borró): no hay nada que esperar.
    if (!buf) return true
    // Mientras bajaba se guardó algo nuevo aquí: tampoco se pisa.
    const now = target === rel && existsSync(abs) ? await hashFile(abs) : here
    if (now === huella) return true
    if (now !== here) target = conflictName(rel, sharedPersonName(e.autor), (r) => existsSync(join(dir, r)))
    const out = join(dir, target)
    await fsp.mkdir(dirname(out), { recursive: true })
    await fsp.writeFile(out, buf)
    const info = statSync(out)
    side.archivos[target] = { huella, tamano: info.size, mtime: info.mtimeMs }
    if (!store.findArtifactByPath(st.project.id, target)) {
      const a: Artifact = {
        id: randomUUID(),
        projectId: st.project.id,
        name: basename(target),
        relPath: target,
        kind: store.artifactKind(target),
        size: info.size,
        createdAt: (deps.now ?? Date.now)()
      }
      store.upsertArtifact(a)
      emit({ kind: 'artifact.created', artifact: { ...a } })
    }
    return true
  }

  /** El aviso de «Te necesita» para el dueño: un invitado pide una tarea. */
  const askInbox = (st: ProjectState, m: ChatMessage): void => {
    addInbox({
      kind: 'shared-request',
      key: 'shared:' + m.id,
      title: tl('{name} pide una tarea en «{project}»', { name: m.sharedFrom?.nombre ?? '', project: st.project.name }),
      detail: m.text.length > 400 ? m.text.slice(0, 400) + '…' : m.text,
      projectId: st.project.id,
      messageId: m.id,
      actions: [
        { id: 'shared-approve', label: tl('Lanzar') },
        { id: 'shared-reject', label: tl('No lanzar') }
      ]
    })
  }

  /** El dueño lanzó (o no) lo que pidió un invitado: se apunta en el mensaje de la petición de esta copia. */
  const applyDecision = (st: ProjectState, e: Event): void => {
    const para = str(e.datos.para, 80)
    const decision = e.datos.decision
    if (!para || (decision !== 'approved' && decision !== 'rejected')) return
    if (deps.chats) {
      const found = deps.chats.find(st.project.id, 'sh-' + para) ?? (para.startsWith('m-') ? deps.chats.find(st.project.id, para.slice(2)) : undefined)
      if (!found || (found.message.sharedFrom ? found.message.id !== 'sh-' + para : messageRef(found.message) !== para)) return
      if (found.message.sharedAsk === decision) return
      placeIn(st.project.id, found.cid, { ...found.message, sharedAsk: decision })
      return
    }
    const m = st.messages.find((x) => x.id === 'sh-' + para || (!x.sharedFrom && messageRef(x) === para))
    if (!m || m.sharedAsk === decision) return
    m.sharedAsk = decision
    if (store.upsertMessage(m)) emit({ kind: 'message.upsert', message: { ...m } })
  }

  /** Pone un mensaje en un chat y avisa a la ventana (al chat abierto, o a quien tenga ese chat a la vista). */
  const placeIn = (projectId: string, cid: string, m: ChatMessage): void => {
    const where = deps.chats!.put(projectId, cid, m)
    if (where === 'open') emit({ kind: 'message.upsert', message: { ...m }, conversationId: cid })
    else emit({ kind: 'conversation.message', projectId, conversationId: cid, message: { ...m } })
  }

  /** El chat de aquí para la clave de un chat (lo crea la primera vez, o si lo borraste). */
  const chatFor = (st: ProjectState, side: Sidecar, chat: { id: string; titulo: string }, first: ChatMessage): { cid: string; changed: boolean } => {
    const chats = deps.chats!
    const pid = st.project.id
    const mapped = side.chats[chat.id]
    if (mapped && chats.exists(pid, mapped)) return { cid: mapped, changed: chat.titulo ? chats.setTitle(pid, mapped, chat.titulo) : false }
    // Nació aquí (la clave es un chat de esta copia): sus respuestas vuelven a él.
    if (!mapped && chats.exists(pid, chat.id)) return { cid: chat.id, changed: false }
    const cid = chats.create(pid, chat.titulo, first)
    side.chats[chat.id] = cid
    return { cid, changed: true }
  }

  /** Aplica un mensaje que llegó. true si apareció o cambió un chat en la lista. */
  const applyMessage = (st: ProjectState, link: SharedLink, e: Event, side: Sidecar): boolean => {
    const texto = str(e.datos.texto, 20000)
    if (!texto.trim()) return false
    const agente = e.datos.autor === 'agent' ? str(e.datos.agente, 60) || 'Agente' : undefined
    const from: SharedAuthor = { nombre: sharedPersonName(e.autor), clave: e.autor.clave, ...(agente ? { agente } : {}) }
    const createdAt = Number.isFinite(e.datos.creado) ? (e.datos.creado as number) : e.creado * 1000
    const id = 'sh-' + e.ref.slice(0, 80)
    const rawChat = e.datos.chat && typeof e.datos.chat === 'object' ? (e.datos.chat as Record<string, unknown>) : null
    const chatKey = rawChat && typeof rawChat.id === 'string' && CHAT_KEY_RE.test(rawChat.id) ? rawChat.id : ''
    const wantsAsk = !agente && e.datos.pide === true
    const before = !wantsAsk ? undefined : deps.chats && chatKey ? deps.chats.find(st.project.id, id)?.message : st.messages.find((x) => x.id === id)
    const ask = wantsAsk ? (before?.sharedAsk ?? 'pending') : undefined
    const m: ChatMessage = {
      id,
      projectId: st.project.id,
      author: agente ? { type: 'agent', agentId: 'compartido' } : { type: 'user' },
      text: texto,
      createdAt,
      sharedFrom: from,
      ...(agente ? { importedFrom: `${agente} · ${from.nombre}` } : {}),
      ...(ask ? { sharedAsk: ask } : {})
    }
    let listChanged = false
    if (deps.chats && chatKey) {
      // Cada chat llega como chat propio (lo crea la primera vez con su título).
      const titulo = str(rawChat!.titulo, 80).replace(/\s+/g, ' ').trim()
      const target = chatFor(st, side, { id: chatKey, titulo }, m)
      listChanged = target.changed
      placeIn(st.project.id, target.cid, m)
    } else if (store.upsertMessage(m)) emit({ kind: 'message.upsert', message: { ...m } })
    if (ask === 'pending' && !before && link.soy === 'dueno') askInbox(st, m)
    return listChanged
  }

  /** Recoge y aplica lo nuevo del buzón. Devuelve false si el proyecto ya no está compartido contigo. */
  const pull = async (st: ProjectState, link: SharedLink): Promise<boolean> => {
    const side = readSidecar(st.project.id)
    let seq = link.seq
    let chatsChanged = false
    let got = false
    for (let round = 0; round < 50; round++) {
      const { status, data } = await call(`/${link.id}/eventos?desde=${seq}`)
      if (status === 404) return false
      if (status !== 200) return true
      const eventos = (Array.isArray(data.eventos) ? data.eventos : []) as Event[]
      let stuck = false
      for (const e of eventos) {
        if (!Number.isSafeInteger(e?.seq) || e.seq <= seq) continue
        if (e.tipo === 'mensaje' && !e.mio) got = true
        if (!e.mio && e.datos && typeof e.datos === 'object' && e.autor) {
          if (e.tipo === 'mensaje') chatsChanged = applyMessage(st, link, e, side) || chatsChanged
          else if (e.tipo === 'decision') applyDecision(st, e)
          else if (e.tipo === 'archivo' && !(await applyFile(st, link, e, side))) {
            // No se pudo bajar ahora: se para aquí sin darlo por visto, y la próxima vuelta sigue desde este cambio.
            stuck = true
            break
          } else if (e.tipo === 'proyecto' && link.soy === 'miembro') {
            const nombre = str(e.datos.nombre, 80).trim()
            if (nombre && nombre !== st.project.name) store.renameProject(st.project.id, nombre)
          }
        }
        seq = e.seq
      }
      if (seq !== link.seq) {
        st.project.shared = { ...link, seq }
        link = st.project.shared
        store.scheduleSave(st.project.id)
      }
      if (stuck || data.mas !== true) break
    }
    await writeSidecar(st.project.id, side)
    if (deps.chats && got) {
      // Lo que entró en chats que no están abiertos se guarda ya, para que la lista los enseñe con su último mensaje.
      deps.chats.flush()
      emit({ kind: 'conversations.updated', projectId: st.project.id })
    } else if (chatsChanged) emit({ kind: 'conversations.updated', projectId: st.project.id })
    return true
  }

  let running: Promise<void> | null = null
  /**
   * Una vuelta de sincronización de todos los proyectos compartidos de este espacio. Si ya hay una en marcha, espera
   * a que acabe y da otra (así lo que acabas de escribir sale en esta llamada).
   */
  const syncAll = async (): Promise<void> => {
    if (!deps.portal()) return
    if (running) return running.then(() => syncAll())
    running = syncOnce()
    try {
      await running
    } finally {
      running = null
    }
  }
  const syncOnce = async (): Promise<void> => {
    {
      // De paso se ponen al día el modo y el permiso (los cambia el dueño desde su copia).
      let remote: SharedProject[] | null = null
      try {
        const { status, data } = await call('')
        if (status === 200 && Array.isArray(data.proyectos)) remote = data.proyectos as SharedProject[]
      } catch {
        return
      }
      for (const p of store.listProjects()) {
        const link = p.shared
        if (!link || link.cerrado) continue
        const st = store.getProject(p.id)
        const info = remote?.find((r) => r.id === link.id && r.estado === 'dentro')
        if (remote && !info) {
          setLink(p.id, { ...link, cerrado: true })
          continue
        }
        // También el papel: si quien lo compartió borró su cuenta, el proyecto puede haber pasado a ser tuyo.
        if (info && (info.modo !== link.modo || info.permiso !== link.permiso || info.soy !== link.soy))
          setLink(p.id, { ...link, modo: info.modo, permiso: info.permiso, soy: info.soy })
        try {
          await push(st, st.project.shared!)
          if (!(await pull(st, st.project.shared!))) setLink(p.id, { ...st.project.shared!, cerrado: true })
        } catch (e) {
          console.error('[cowork] no se pudo sincronizar el proyecto compartido', p.id, e)
        }
      }
    }
  }

  /** El dueño lanza (o no) lo que pidió un invitado en modo «Con mi aprobación». */
  const decide = async (projectId: unknown, messageId: unknown, decision: unknown): Promise<string> => {
    const id = projectArg(projectId)
    const st = store.getProject(id)
    const link = st.project.shared
    if (!link || link.soy !== 'dueno' || (decision !== 'approved' && decision !== 'rejected')) throw new Error('Datos no válidos')
    const found =
      deps.chats && typeof messageId === 'string'
        ? deps.chats.find(id, messageId)
        : (() => {
            const x = st.messages.find((y) => y.id === messageId)
            return x ? { cid: undefined as string | undefined, message: x } : undefined
          })()
    const m = found?.message.sharedFrom && found.message.sharedAsk ? found.message : undefined
    if (!m) throw new Error('Esa petición ya no está en el chat')
    if (m.sharedAsk !== 'pending') return m.sharedAsk === 'approved' ? tr('Ya la habías lanzado') : tr('Ya la habías descartado')
    const para = m.id.slice(3)
    // Primero se apunta en el buzón (así las demás copias lo saben); si no se puede, no se lanza nada.
    if (!link.cerrado && !(await pushEvents(link.id, [{ ref: 'd-' + para.slice(0, 70), tipo: 'decision', datos: { para, decision } }]))) {
      throw new Error('No se pudo hablar con Mi cuenta. Vuelve a intentarlo en un momento.')
    }
    m.sharedAsk = decision
    if (deps.chats && found?.cid) placeIn(id, found.cid, { ...m })
    else if (store.upsertMessage(m)) emit({ kind: 'message.upsert', message: { ...m } })
    resolveInboxWhere((i) => i.kind === 'shared-request' && i.messageId === m.id, decision === 'approved' ? tr('Lanzada') : tr('No lanzada'))
    if (decision === 'rejected') return tr('No se lanza')
    // Corre aquí, con los agentes y los créditos del dueño. Hermes sabe quién la pidió.
    // En el mismo chat donde llegó la petición.
    await deps.launch?.(id, `${m.sharedFrom!.nombre} pide (y lo apruebo): ${m.text}`, found?.cid)
    return tr('Lanzada: el equipo empieza')
  }
  onInboxAction('shared-approve', (i) => decide(i.projectId, i.messageId, 'approved'))
  onInboxAction('shared-reject', (i) => decide(i.projectId, i.messageId, 'rejected'))

  return {
    syncAll,
    decide,
    /** Lo que hay compartido contigo y lo que compartes, con la copia local de cada uno. */
    async state(): Promise<SharedState> {
      if (!deps.portal()) return { available: false, proyectos: [], invitaciones: 0 }
      const { data } = await call('')
      const locals = store.listProjects()
      const proyectos = (Array.isArray(data.proyectos) ? (data.proyectos as SharedProject[]) : []).map((p) => {
        const local = locals.find((x) => x.shared?.id === p.id)
        return local ? { ...p, local: local.id } : p
      })
      const topes = data.topes as SharedState['topes']
      return { available: true, proyectos, invitaciones: proyectos.filter((p) => p.estado === 'invitado').length, ...(topes ? { topes } : {}) }
    },
    /** Comparte un proyecto de aquí con amigos (o invita a más si ya estaba compartido). */
    async share(projectId: unknown, codes: unknown, permission: unknown, mode: unknown): Promise<SharedResult> {
      const id = projectArg(projectId)
      const list = Array.isArray(codes) ? codes.map((c) => friendKey(c)).filter((c): c is string => !!c) : []
      if (!list.length) throw new Error('Elige al menos un colaborador')
      const permiso: SharedPermission = SHARED_PERMISSIONS.includes(permission as SharedPermission) ? (permission as SharedPermission) : 'colaborar'
      const modo: SharedMode = SHARED_MODES.includes(mode as SharedMode) ? (mode as SharedMode) : 'aprobacion'
      const st = store.getProject(id)
      let link = st.project.shared && !st.project.shared.cerrado ? st.project.shared : undefined
      if (link && link.soy !== 'dueno') throw new Error('Solo quien compartió el proyecto puede invitar a más gente')
      if (!link) {
        const { data } = await call('/crear', { method: 'POST', body: { nombre: st.project.name } })
        if (data.ok !== true || typeof data.id !== 'string' || !ID_RE.test(data.id)) return result(data)
        link = { id: data.id, soy: 'dueno', seq: 0, modo: 'aprobacion', permiso: 'colaborar' }
        setLink(id, link)
        // La copia empieza desde cero: todo lo de aquí se manda.
        await writeSidecar(id, { enviados: [], archivos: {}, chats: {}, vistos: {} })
      }
      if (link.modo !== modo) {
        await call(`/${link.id}/ajustes`, { method: 'POST', body: { modo } })
        setLink(id, { ...link, modo })
      }
      let last: SharedResult = { ok: true, aviso: '' }
      for (const codigo of list) {
        const { data } = await call(`/${link.id}/invitar`, { method: 'POST', body: { codigo, permiso } })
        last = result(data)
        if (!last.ok) break
      }
      void syncAll()
      return last
    },
    /** Acepta una invitación: crea la copia en este espacio y recoge todo desde el principio. */
    async accept(sharedId: unknown): Promise<{ result: SharedResult; projectId?: string }> {
      const id = sharedArg(sharedId)
      const { data } = await call(`/${id}/aceptar`, { method: 'POST', body: {} })
      const r = result(data)
      if (!r.ok) return { result: r }
      const existing = linkedProject(id)
      let projectId = existing?.project.id
      if (!projectId) {
        const { data: st } = await call('')
        const info = (Array.isArray(st.proyectos) ? (st.proyectos as SharedProject[]) : []).find((p) => p.id === id)
        const p = store.createProject(info?.nombre || 'Proyecto compartido')
        projectId = p.id
        setLink(p.id, {
          id,
          soy: 'miembro',
          seq: 0,
          modo: info?.modo ?? 'aprobacion',
          permiso: info?.permiso ?? 'colaborar',
          ...(info ? { dueno: sharedPersonName(info.dueno) } : {})
        })
      } else {
        setLink(projectId, { ...existing!.project.shared!, cerrado: false })
      }
      void syncAll()
      return { result: r, projectId }
    },
    async decline(sharedId: unknown): Promise<SharedResult> {
      return result((await call(`/${sharedArg(sharedId)}/rechazar`, { method: 'POST', body: {} })).data)
    },
    /** El dueño deja de compartir, o un invitado sale. La copia de aquí se queda como proyecto normal. */
    async leave(projectId: unknown): Promise<SharedResult> {
      const id = projectArg(projectId)
      const link = store.getProject(id).project.shared
      if (!link) throw new Error('Este proyecto no está compartido')
      const r = link.cerrado ? { ok: true, aviso: '' } : result((await call(`/${link.id}/${link.soy === 'dueno' ? 'cerrar' : 'salir'}`, { method: 'POST', body: {} })).data)
      if (r.ok || link.cerrado) {
        setLink(id, undefined)
        await fsp.rm(sidecarPath(id), { force: true })
      }
      return r
    },
    async setMode(projectId: unknown, mode: unknown): Promise<SharedResult> {
      const id = projectArg(projectId)
      const link = store.getProject(id).project.shared
      if (!link || link.soy !== 'dueno' || !SHARED_MODES.includes(mode as SharedMode)) throw new Error('Datos no válidos')
      const r = result((await call(`/${link.id}/ajustes`, { method: 'POST', body: { modo: mode } })).data)
      if (r.ok) setLink(id, { ...link, modo: mode as SharedMode })
      return r
    },
    async setPermission(projectId: unknown, code: unknown, permission: unknown): Promise<SharedResult> {
      const id = projectArg(projectId)
      const link = store.getProject(id).project.shared
      const codigo = friendKey(code)
      if (!link || link.soy !== 'dueno' || !codigo || !SHARED_PERMISSIONS.includes(permission as SharedPermission)) throw new Error('Datos no válidos')
      return result((await call(`/${link.id}/permiso`, { method: 'POST', body: { codigo, permiso: permission } })).data)
    },
    async remove(projectId: unknown, code: unknown): Promise<SharedResult> {
      const id = projectArg(projectId)
      const link = store.getProject(id).project.shared
      const codigo = friendKey(code)
      if (!link || link.soy !== 'dueno' || !codigo) throw new Error('Datos no válidos')
      return result((await call(`/${link.id}/quitar`, { method: 'POST', body: { codigo } })).data)
    },
    /**
     * Lo que escribe un invitado en un proyecto en modo «Con mi aprobación»: se queda como mensaje (viaja al dueño)
     * sin lanzar nada. Devuelve el mensaje si es así, o null si el envío sigue su camino normal.
     */
    holdForApproval(projectId: string, text: string, opts: { clientMessageId?: string; files?: boolean } = {}): ChatMessage | null {
      if (!store.isValidProjectId(projectId)) return null
      const st = store.getProject(projectId)
      const link = st.project.shared
      if (!link || link.cerrado || link.soy !== 'miembro') return null
      if (link.permiso !== 'colaborar') throw new Error('En este proyecto solo puedes ver: pide a quien lo compartió que te deje colaborar')
      if (link.modo !== 'aprobacion') return null
      // El mismo envío repetido (Órbita reintenta con su clientMessageId) no crea otra petición.
      // En el chat donde se escribe (también el de al lado u otra ventana: index.ts lo llama dentro de ese chat).
      const here = deps.chats?.current(projectId)
      const again = opts.clientMessageId ? (here?.messages ?? st.messages).find((x) => x.clientMessageId === opts.clientMessageId && x.sharedAsk) : undefined
      if (again) return again
      if (opts.files) throw new Error('Lo que pides aquí le llega a quien compartió el proyecto para que lo apruebe, y de momento sin adjuntos: sube el archivo en Archivos y nómbralo en el mensaje')
      if (!text.trim()) return null
      const m: ChatMessage = {
        id: randomUUID(),
        projectId,
        author: { type: 'user' },
        text,
        createdAt: (deps.now ?? Date.now)(),
        sharedAsk: 'pending',
        ...(opts.clientMessageId ? { clientMessageId: opts.clientMessageId } : {})
      }
      if (store.upsertMessage(m)) emit({ kind: 'message.upsert', message: { ...m }, ...(here ? { conversationId: here.id } : {}) })
      else if (here) emit({ kind: 'conversation.message', projectId, conversationId: here.id, message: { ...m } })
      void syncAll()
      return m
    }
  }
}
