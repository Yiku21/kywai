// Amigos de kywai Cloud (panel «Amigos»): lo que la app recibe del portal de Mi cuenta.

/** Lo último que se escribieron: para la pestaña «Chats» (el texto viene recortado a 80 caracteres). */
export interface FriendLast {
  texto: string
  /** Segundos. */
  creado: number
  mio: boolean
  /** Nombre del archivo si el último mensaje lleva uno ('' si ya caducó). */
  archivo?: string
  /** El archivo es una nota de voz. */
  audio?: boolean
}

/** Una persona: su ID para enseñar («7KQ4-M2XP»), el mismo sin guion (para las rutas) y el nombre que eligió. */
export interface FriendPerson {
  codigo: string
  clave: string
  nombre: string
  /** Desde cuándo sois amigos o desde cuándo está la solicitud (segundos). */
  desde?: number
  /** Mensajes suyos sin leer. */
  sin_leer?: number
  /** Último mensaje de la conversación (solo en la lista de amigos, y solo si ya hablaron). */
  ultimo?: FriendLast
  /** «Soporte kywai»: el equipo de kywai. No se quita, no se llama y no se le comparte nada. */
  soporte?: boolean
}

/** Un miembro de un chat grupal: una persona más si es admin del grupo o eres tú. */
export interface GroupMember extends FriendPerson {
  admin: boolean
  /** Eres tú. */
  yo: boolean
}

/** Chat grupal entre amigos (kywai Cloud): hasta 20 personas, solo texto. */
export interface FriendGroup {
  id: string
  nombre: string
  /** Eres su administrador (añade y quita gente, le cambia el nombre). */
  admin: boolean
  miembros: GroupMember[]
  /** Segundos. */
  creado: number
  sin_leer: number
  /** Lo último que se escribió; `de` es quién lo escribió. */
  ultimo?: { texto: string; creado: number; mio: boolean; de: string }
}

/** Un mensaje de un chat grupal: `de` es quién lo escribió cuando no eres tú. */
export interface GroupMessage {
  id: number
  mio: boolean
  texto: string
  /** Segundos. */
  creado: number
  de?: FriendPerson
}

/** Lo que contesta crear un grupo: el grupo nuevo si salió bien. */
export interface GroupResult extends FriendsResult {
  grupo?: FriendGroup
}

export type GroupAction = 'anadir' | 'quitar' | 'nombre' | 'salir'
export const GROUP_ACTIONS: readonly GroupAction[] = ['anadir', 'quitar', 'nombre', 'salir']
export const GROUP_MAX_MEMBERS = 20
export const GROUP_NAME_MAX = 40
/** El nombre que ven tus amigos: como mucho esto (el portal lo recorta igual: MAX_NOMBRE). */
export const FRIEND_NAME_MAX = 40

export interface FriendsState {
  /** false fuera de kywai Cloud (la self host no tiene cuentas): entonces no sale el botón «Amigos». */
  available: boolean
  yo?: FriendPerson
  /** Avisos por correo de solicitudes nuevas. */
  avisos?: boolean
  amigos: FriendPerson[]
  /** Chats grupales (el más reciente primero); vacío en una nube sin grupos. */
  grupos?: FriendGroup[]
  recibidas: FriendPerson[]
  enviadas: FriendPerson[]
  max?: number
  /** Solicitudes por responder + mensajes sin leer, también de los grupos (el número del botón). */
  pendientes: number
}

/** Un archivo mandado en la conversación (se guarda 30 días en el portal). */
export interface FriendFile {
  nombre: string
  /** Bytes. */
  tamano: number
  tipo: string
  /** PNG, JPEG, GIF o WebP: se puede ver dentro del chat. */
  imagen: boolean
  /** Nota de voz (se oye dentro de la conversación). */
  audio?: boolean
  /** false cuando ya pasaron los 30 días. */
  disponible: boolean
}

export interface FriendMessage {
  id: number
  mio: boolean
  texto: string
  /** Segundos. */
  creado: number
  archivo?: FriendFile
}

/** Lo que contesta una acción: el aviso ya viene traducido al idioma de la cuenta. */
export interface FriendsResult {
  ok: boolean
  aviso: string
}

export type FriendAction = 'aceptar' | 'rechazar' | 'cancelar' | 'quitar'
export const FRIEND_ACTIONS: readonly FriendAction[] = ['aceptar', 'rechazar', 'cancelar', 'quitar']

/** «7kq4-m2xp», «KYW 7KQ4M2XP»… → «7KQ4M2XP» (o null si no puede ser un ID; sin 0/O ni 1/I). */
export function friendKey(value: unknown): string | null {
  if (typeof value !== 'string') return null
  let code = value.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  if (code.startsWith('KYW') && code.length === 11) code = code.slice(3)
  return /^[2-9A-HJ-NP-Z]{8}$/.test(code) ? code : null
}

export const FRIEND_TEXT_MAX = 2000
/** Lo más grande que se puede mandar a un amigo. */
export const FRIEND_FILE_MAX = 100 * 1024 * 1024
/** Cuántos archivos se pueden adjuntar a la vez en la conversación (se mandan uno detrás de otro). */
export const FRIEND_FILES_PER_MESSAGE = 10

/** Las notas de voz son archivos «nota-de-voz-<fecha>-<segundos>s.<webm|ogg|m4a>»: la nube las reconoce por ese nombre. */
export const VOICE_NOTE_PREFIX = 'nota-de-voz'
/** Lo más largo que dura una nota de voz (segundos). */
export const VOICE_NOTE_MAX_SECONDS = 300

/** Segundos de una nota de voz según su nombre (el audio grabado en el navegador no trae su duración). */
export function voiceNoteSeconds(name: string): number | null {
  const m = new RegExp(`^${VOICE_NOTE_PREFIX}-.*?-(\\d{1,4})s\\.[a-z0-9]{3,4}$`, 'i').exec(name)
  return m ? Number(m[1]) : null
}

/** Dirección del servidor de kywai para subir un archivo a un amigo o bajarlo (pasa por el portal). */
export function friendFileUrl(code: string, id?: number, view = false): string {
  return `/api/amigos-archivo/${encodeURIComponent(code)}` + (id === undefined ? '' : `/${id}${view ? '?ver=1' : ''}`)
}

/** Llamadas de voz entre amigos (kywai Cloud): lo que el portal cuenta de la llamada de este momento. */
export type CallState = 'sonando' | 'en_curso' | 'terminada' | 'rechazada' | 'perdida'
export const CALL_ACTIONS = ['aceptar', 'rechazar', 'colgar'] as const
export type CallAction = (typeof CALL_ACTIONS)[number]
export const CALL_SIGNAL_TYPES = ['offer', 'answer', 'ice'] as const
export type CallSignalType = (typeof CALL_SIGNAL_TYPES)[number]

export interface FriendCall {
  id: string
  estado: CallState
  /** La inició la otra persona (a ti te suena). */
  entrante: boolean
  amigo: { clave: string; codigo: string; nombre: string }
  /** Segundos. */
  creado: number
}

/** Un mensaje de señal de WebRTC de la otra persona (oferta, respuesta o dirección ICE). */
export interface CallSignal {
  id: number
  tipo: CallSignalType
  datos: Record<string, unknown>
}

export interface CallPoll {
  llamada: FriendCall | null
  senales: CallSignal[]
}

/** Una dirección STUN/TURN para la conexión de voz (la misma forma que RTCIceServer). */
export interface CallIceServer {
  urls: string[]
  username?: string
  credential?: string
}
