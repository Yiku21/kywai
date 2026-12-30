// Amigos de kywai Cloud: el panel «Amigos» de la app habla con el portal de Mi cuenta,
// que guarda los amigos y los mensajes de todas las cuentas. El espacio se reconoce con el mismo secreto que la voz
// incluida (KYWAI_VOZ_URL y KYWAI_VOZ_SECRETO, como «Crea tu agente»). Fuera de la nube no hay cuentas: available=false.
import {
  CALL_ACTIONS,
  CALL_SIGNAL_TYPES,
  FRIEND_ACTIONS,
  FRIEND_FILE_MAX,
  FRIEND_TEXT_MAX,
  GROUP_ACTIONS,
  GROUP_NAME_MAX,
  friendKey,
  type CallAction,
  type CallPoll,
  type CallSignal,
  type CallSignalType,
  type CallState,
  type FriendAction,
  type FriendCall,
  type FriendFile,
  type FriendLast,
  type FriendMessage,
  type FriendGroup,
  type FriendPerson,
  type FriendsResult,
  type FriendsState,
  type GroupAction,
  type GroupMember,
  type GroupMessage,
  type GroupResult
} from '@shared/friends'
import { lang } from '@shared/i18n'
import { portalUrlOk } from './portalUrl'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

/** El portal de amigos de este espacio (null fuera de kywai Cloud). */
export function friendsPortal(env: NodeJS.ProcessEnv = process.env): Portal | null {
  const url = env.KYWAI_VOZ_URL?.trim()
  const token = env.KYWAI_VOZ_SECRETO?.trim()
  if (!url || !token || !portalUrlOk(url, env)) return null
  return { url: url.replace(/\/api\/voz\/?$/, '') + '/api/amigos', token }
}

const EMPTY: FriendsState = { available: false, amigos: [], recibidas: [], enviadas: [], pendientes: 0 }

const last = (x: unknown): FriendLast | undefined => {
  const u = x as Partial<FriendLast> | null
  if (!u || typeof u.texto !== 'string' || !Number.isFinite(u.creado)) return undefined
  return {
    texto: u.texto.slice(0, 80),
    creado: u.creado!,
    mio: u.mio === true,
    ...(typeof u.archivo === 'string' ? { archivo: u.archivo.slice(0, 200) } : {}),
    ...(u.audio === true ? { audio: true } : {})
  }
}

const person = (x: unknown): FriendPerson | null => {
  const p = x as Partial<FriendPerson> | null
  if (!p || typeof p.codigo !== 'string' || !friendKey(p.clave) || typeof p.nombre !== 'string') return null
  return {
    codigo: p.codigo,
    clave: friendKey(p.clave)!,
    nombre: p.nombre.slice(0, 60),
    ...(Number.isFinite(p.desde) ? { desde: p.desde } : {}),
    ...(Number.isSafeInteger(p.sin_leer) ? { sin_leer: p.sin_leer } : {}),
    ...(last(p.ultimo) ? { ultimo: last(p.ultimo) } : {}),
    ...(p.soporte === true ? { soporte: true } : {})
  }
}
const people = (x: unknown): FriendPerson[] => (Array.isArray(x) ? x.map(person).filter((p): p is FriendPerson => !!p) : [])

const groupMember = (x: unknown): GroupMember | null => {
  const m = x as Partial<GroupMember> | null
  const base = person(x)
  return base ? { ...base, admin: m?.admin === true, yo: m?.yo === true } : null
}

const GROUP_ID = /^[0-9a-f]{8,40}$/

const toGroup = (x: unknown): FriendGroup | null => {
  const g = x as (Partial<FriendGroup> & { miembros?: unknown }) | null
  if (!g || typeof g.id !== 'string' || !GROUP_ID.test(g.id) || typeof g.nombre !== 'string') return null
  const u = g.ultimo as Partial<NonNullable<FriendGroup['ultimo']>> | undefined
  const ultimo =
    u && typeof u.texto === 'string' && Number.isFinite(u.creado)
      ? { texto: u.texto.slice(0, 80), creado: u.creado as number, mio: u.mio === true, de: typeof u.de === 'string' ? u.de.slice(0, 60) : '' }
      : undefined
  return {
    id: g.id,
    nombre: g.nombre.slice(0, GROUP_NAME_MAX),
    admin: g.admin === true,
    miembros: Array.isArray(g.miembros) ? g.miembros.map(groupMember).filter((m): m is GroupMember => !!m) : [],
    creado: Number.isFinite(g.creado) ? (g.creado as number) : 0,
    sin_leer: Number.isSafeInteger(g.sin_leer) ? (g.sin_leer as number) : 0,
    ...(ultimo ? { ultimo } : {})
  }
}

const groupMessage = (x: unknown): GroupMessage | null => {
  const m = x as (Partial<GroupMessage> & { de?: unknown }) | null
  if (!m || !Number.isSafeInteger(m.id) || typeof m.texto !== 'string' || !Number.isFinite(m.creado)) return null
  const de = person(m.de)
  return { id: m.id!, mio: m.mio === true, texto: m.texto, creado: m.creado!, ...(de ? { de } : {}) }
}

const file = (x: unknown): FriendFile | undefined => {
  const f = x as Partial<FriendFile> | null
  if (!f || typeof f.nombre !== 'string' || !Number.isSafeInteger(f.tamano)) return undefined
  return {
    nombre: f.nombre.slice(0, 200),
    tamano: f.tamano!,
    tipo: typeof f.tipo === 'string' ? f.tipo.slice(0, 100) : '',
    imagen: f.imagen === true,
    ...(f.audio === true ? { audio: true } : {}),
    disponible: f.disponible === true
  }
}

const message = (x: unknown): FriendMessage | null => {
  const m = x as (Partial<FriendMessage> & { archivo?: unknown }) | null
  if (!m || !Number.isSafeInteger(m.id) || typeof m.texto !== 'string' || !Number.isFinite(m.creado)) return null
  const archivo = file(m.archivo)
  return { id: m.id!, mio: m.mio === true, texto: m.texto, creado: m.creado!, ...(archivo ? { archivo } : {}) }
}

const CALL_STATES: readonly CallState[] = ['sonando', 'en_curso', 'terminada', 'rechazada', 'perdida']

const toCall = (x: unknown): FriendCall | null => {
  const c = x as Partial<FriendCall> | null
  const a = c?.amigo as Partial<FriendCall['amigo']> | undefined
  if (!c || typeof c.id !== 'string' || !/^[0-9a-f]{8,64}$/.test(c.id) || !CALL_STATES.includes(c.estado as CallState) || !a || !friendKey(a.clave)) return null
  return {
    id: c.id,
    estado: c.estado as CallState,
    entrante: c.entrante === true,
    amigo: { clave: friendKey(a.clave)!, codigo: typeof a.codigo === 'string' ? a.codigo.slice(0, 20) : '', nombre: typeof a.nombre === 'string' ? a.nombre.slice(0, 60) : '' },
    creado: Number.isFinite(c.creado) ? (c.creado as number) : 0
  }
}

const toSignal = (x: unknown): CallSignal | null => {
  const s = x as Partial<CallSignal> | null
  if (!s || !Number.isSafeInteger(s.id) || !CALL_SIGNAL_TYPES.includes(s.tipo as CallSignalType) || !s.datos || typeof s.datos !== 'object' || Array.isArray(s.datos)) return null
  return { id: s.id!, tipo: s.tipo as CallSignalType, datos: s.datos as Record<string, unknown> }
}

export function createFriends(deps: { portal: () => Portal | null; fetch?: Fetch }) {
  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('Colaboradores solo está en kywai Cloud')
    const res = await (deps.fetch ?? fetch)(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, 'X-Kywai-Lang': lang(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (res.status === 401 || res.status === 403) throw new Error('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
    if (res.status >= 500) throw new Error('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
    return { status: res.status, data }
  }
  const result = ({ data }: { data: Record<string, unknown> }): FriendsResult => ({
    ok: data.ok === true,
    aviso: typeof data.aviso === 'string' ? data.aviso.slice(0, 300) : ''
  })
  /** Las llamadas viven en /api/llamadas del mismo portal; los errores de la persona (ocupado, no es amigo…) vuelven como estado. */
  const callApi = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('Colaboradores solo está en kywai Cloud')
    const res = await (deps.fetch ?? fetch)(portal.url.replace(/\/api\/amigos$/, '/api/llamadas') + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, 'X-Kywai-Lang': lang(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(10_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (res.status === 401 || res.status === 403 || res.status >= 500) throw new Error('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
    return { status: res.status, data }
  }
  /** Los chats grupales viven en /api/grupos del mismo portal. */
  const groupApi = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('Colaboradores solo está en kywai Cloud')
    const res = await (deps.fetch ?? fetch)(portal.url.replace(/\/api\/amigos$/, '/api/grupos') + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, 'X-Kywai-Lang': lang(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (res.status === 401 || res.status >= 500) throw new Error('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
    return { status: res.status, data }
  }
  const groupId = (id: unknown): string => {
    if (typeof id !== 'string' || !GROUP_ID.test(id)) throw new Error('Ese grupo no es válido')
    return id
  }
  const key = (code: unknown): string => {
    const k = friendKey(code)
    if (!k) throw new Error('Ese ID no es válido')
    return k
  }

  return {
    async state(): Promise<FriendsState> {
      if (!deps.portal()) return EMPTY
      const { data } = await call('')
      return {
        available: true,
        yo: person(data.yo) ?? undefined,
        avisos: data.avisos === true,
        amigos: people(data.amigos),
        grupos: Array.isArray(data.grupos) ? data.grupos.map(toGroup).filter((g): g is FriendGroup => !!g) : [],
        recibidas: people(data.recibidas),
        enviadas: people(data.enviadas),
        max: Number.isSafeInteger(data.max) ? (data.max as number) : undefined,
        pendientes: Number.isSafeInteger(data.pendientes) ? (data.pendientes as number) : 0
      }
    },
    async add(code: unknown): Promise<FriendsResult> {
      if (typeof code !== 'string' || code.length > 40) throw new Error('Ese ID no es válido')
      return result(await call('/anadir', { method: 'POST', body: { codigo: code } }))
    },
    async act(code: unknown, action: unknown): Promise<FriendsResult> {
      if (!FRIEND_ACTIONS.includes(action as FriendAction)) throw new Error('Datos no válidos')
      return result(await call(`/${key(code)}/${action as FriendAction}`, { method: 'POST', body: {} }))
    },
    async name(name: unknown): Promise<FriendsResult> {
      if (typeof name !== 'string' || name.length > 200) throw new Error('Datos no válidos')
      return result(await call('/nombre', { method: 'POST', body: { nombre: name } }))
    },
    async emails(on: unknown): Promise<FriendsResult> {
      return result(await call('/avisos', { method: 'POST', body: { avisos: on === true } }))
    },
    async messages(code: unknown, since: unknown): Promise<FriendMessage[]> {
      const from = Number.isSafeInteger(since) && (since as number) > 0 ? (since as number) : 0
      const { status, data } = await call(`/${key(code)}/mensajes?desde=${from}`)
      if (status === 404) throw new Error('Solo puedes escribir a tus colaboradores.')
      return Array.isArray(data.mensajes) ? data.mensajes.map(message).filter((m): m is FriendMessage => !!m) : []
    },
    /**
     * Manda un archivo a un amigo: `body` es el archivo tal cual (se reenvía al portal sin guardarlo aquí).
     * Devuelve el mensaje nuevo o lanza el aviso del portal.
     */
    async sendFile(code: unknown, name: unknown, text: unknown, body: ReadableStream<Uint8Array> | Uint8Array, size: number): Promise<FriendMessage> {
      const portal = deps.portal()
      if (!portal) throw new Error('Colaboradores solo está en kywai Cloud')
      if (typeof name !== 'string' || !name.trim() || name.length > 300) throw new Error('Datos no válidos')
      if (!Number.isSafeInteger(size) || size <= 0) throw new Error('Datos no válidos')
      if (size > FRIEND_FILE_MAX) throw new Error('El archivo es demasiado grande: como mucho 100 MB.')
      const texto = typeof text === 'string' ? text.slice(0, FRIEND_TEXT_MAX) : ''
      const query = new URLSearchParams({ nombre: name, ...(texto.trim() ? { texto } : {}) })
      const res = await (deps.fetch ?? fetch)(`${portal.url}/${key(code)}/archivo?${query}`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + portal.token, 'X-Kywai-Lang': lang(), 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
        body,
        // Un flujo como cuerpo necesita «half» en Node; con 10 min basta para 100 MB dentro del mismo servidor.
        ...({ duplex: 'half' } as object),
        signal: AbortSignal.timeout(600_000)
      })
      const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
      const m = message(data.mensaje)
      if (res.ok && m) return m
      if (res.status === 401 || res.status === 403) throw new Error('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
      if (res.status === 404) throw new Error('Solo puedes escribir a tus colaboradores.')
      throw new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'No se pudo enviar. Inténtalo de nuevo.')
    },
    /** Pide al portal un archivo de la conversación con un amigo (para reenviarlo tal cual al navegador). */
    async file(code: unknown, id: unknown, view: boolean): Promise<Response> {
      const portal = deps.portal()
      if (!portal) throw new Error('Colaboradores solo está en kywai Cloud')
      if (!Number.isSafeInteger(id) || (id as number) <= 0) throw new Error('Datos no válidos')
      return (deps.fetch ?? fetch)(`${portal.url}/${key(code)}/archivo/${id as number}${view ? '?ver=1' : ''}`, {
        headers: { Authorization: 'Bearer ' + portal.token },
        signal: AbortSignal.timeout(600_000)
      })
    },
    /** Llama a un amigo: empieza a sonarle. */
    async callStart(code: unknown): Promise<FriendCall> {
      const { status, data } = await callApi('', { method: 'POST', body: { codigo: key(code) } })
      const c = toCall(data.llamada)
      if (status === 200 && c) return c
      throw new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'No se pudo llamar. Inténtalo de nuevo.')
    },
    /** La llamada de este momento (o la que acaba de terminar) y las señales de la otra persona con id mayor que `since`. */
    async callPoll(since: unknown): Promise<CallPoll> {
      const from = Number.isSafeInteger(since) && (since as number) > 0 ? (since as number) : 0
      const { data } = await callApi(`/actual?desde=${from}`)
      const senales = Array.isArray(data.senales) ? data.senales.map(toSignal).filter((s): s is CallSignal => !!s) : []
      return { llamada: toCall(data.llamada), senales }
    },
    async callAct(id: unknown, action: unknown): Promise<FriendCall> {
      if (typeof id !== 'string' || !/^[0-9a-f]{8,64}$/.test(id) || !CALL_ACTIONS.includes(action as CallAction)) throw new Error('Datos no válidos')
      const { data } = await callApi(`/${id}/${action as CallAction}`, { method: 'POST', body: {} })
      const c = toCall(data.llamada)
      if (c) return c
      throw new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'No se pudo hacer eso ahora.')
    },
    async callSignal(id: unknown, type: unknown, data: unknown): Promise<void> {
      if (typeof id !== 'string' || !/^[0-9a-f]{8,64}$/.test(id) || !CALL_SIGNAL_TYPES.includes(type as CallSignalType)) throw new Error('Datos no válidos')
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Datos no válidos')
      const res = await callApi(`/${id}/senal`, { method: 'POST', body: { tipo: type, datos: data } })
      if (res.status !== 200) throw new Error(typeof res.data.error === 'string' ? res.data.error.slice(0, 300) : 'No se pudo hacer eso ahora.')
    },
    /** Crea un chat grupal con amigos tuyos (`codes` son sus IDs): tú eres su administrador. */
    async groupCreate(name: unknown, codes: unknown): Promise<GroupResult> {
      if (typeof name !== 'string' || !name.trim() || name.length > 200) throw new Error('Ponle un nombre al grupo.')
      if (!Array.isArray(codes) || !codes.length || codes.length > 40) throw new Error('Elige al menos un colaborador para el grupo.')
      const { data } = await groupApi('', { method: 'POST', body: { nombre: name, miembros: codes.map(key) } })
      const grupo = toGroup(data.grupo)
      return { ...result({ data }), ...(grupo ? { grupo } : {}) }
    },
    async groupMessages(id: unknown, since: unknown): Promise<GroupMessage[]> {
      const from = Number.isSafeInteger(since) && (since as number) > 0 ? (since as number) : 0
      const { status, data } = await groupApi(`/${groupId(id)}/mensajes?desde=${from}`)
      if (status === 404) throw new Error('Ese grupo ya no existe.')
      return Array.isArray(data.mensajes) ? data.mensajes.map(groupMessage).filter((m): m is GroupMessage => !!m) : []
    },
    async groupSend(id: unknown, text: unknown): Promise<GroupMessage> {
      if (typeof text !== 'string' || !text.trim() || text.length > FRIEND_TEXT_MAX) throw new Error('Escribe algo antes de enviar.')
      const { data } = await groupApi(`/${groupId(id)}/mensaje`, { method: 'POST', body: { texto: text } })
      const m = groupMessage(data.mensaje)
      if (!m) throw new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'No se pudo enviar. Inténtalo de nuevo.')
      return m
    },
    /** Añadir o quitar a alguien (`value` es su ID), cambiar el nombre (`value` es el nombre nuevo) o salir (sin `value`). */
    async groupAct(id: unknown, action: unknown, value?: unknown): Promise<FriendsResult> {
      if (!GROUP_ACTIONS.includes(action as GroupAction)) throw new Error('Datos no válidos')
      const what = action as GroupAction
      let body: Record<string, string> = {}
      if (what === 'anadir' || what === 'quitar') body = { codigo: key(value) }
      if (what === 'nombre') {
        if (typeof value !== 'string' || !value.trim() || value.length > 200) throw new Error('Ponle un nombre al grupo.')
        body = { nombre: value }
      }
      return result(await groupApi(`/${groupId(id)}/${what}`, { method: 'POST', body: Object.keys(body).length ? body : {} }))
    },
    async send(code: unknown, text: unknown): Promise<FriendMessage> {
      if (typeof text !== 'string' || !text.trim() || text.length > FRIEND_TEXT_MAX) throw new Error('Escribe algo antes de enviar.')
      const { data } = await call(`/${key(code)}/mensaje`, { method: 'POST', body: { texto: text } })
      const m = message(data.mensaje)
      if (!m) throw new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'No se pudo enviar. Inténtalo de nuevo.')
      return m
    }
  }
}
