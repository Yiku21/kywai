/**
 * ytm-rs (https://github.com/grapedjuice/ytm-rs, código abierto con licencia GPL-3.0) es una app de escritorio de
 * YouTube Music para Windows, Mac y Linux. kywai usa su propia copia, compilada en el fork público Yiku21/ytm-rs (con
 * las órdenes que necesita kywai): la descarga la primera vez, la abre escondida y la maneja con su mando a distancia
 * local (un WebSocket en 127.0.0.1). Nadie tiene que instalarla ni abrir su ventana. Ver src/main/ytmrs.ts.
 */

import { LYRICS_LANGS, type Lyrics } from './lyrics'

/** La versión de ytm-rs que usa kywai: la etiqueta de su Release en el fork. */
export const YTMRS_TAG = 'v0.4.0-kywai.3'
/** El código de esa versión (la licencia GPL pide que esté a mano). */
export const YTMRS_SOURCE = `https://github.com/Yiku21/ytm-rs/tree/${YTMRS_TAG}`
/**
 * El mando de la copia de kywai escucha solo en este puerto de 127.0.0.1 (no «localhost»: podría ir por IPv6). No es
 * el 26540 de ytm-rs, para no chocar con un ytm-rs que la persona tenga abierto por su cuenta.
 */
export const YTMRS_PORT = 26541

export type YtmrsRepeat = 'off' | 'all' | 'one'

/** Lo que kywai le pide a ytm-rs. */
export type YtmrsAction =
  | { kind: 'status' }
  // Encenderla (descargándola la primera vez): suena sin ventana.
  | { kind: 'open' }
  // Enseñar su ventana (para entrar con tu cuenta de YouTube, sus ajustes o tu biblioteca).
  | { kind: 'show' }
  | { kind: 'playpause' }
  | { kind: 'next' }
  | { kind: 'previous' }
  | { kind: 'volume'; percent: number }
  | { kind: 'like' }
  | { kind: 'shuffle' }
  | { kind: 'repeat' }
  // Órdenes que ytm-rs aún no trae (propuestas a su autor): solo se mandan si su mando dice que las sabe.
  | { kind: 'play'; videoId: string }
  | { kind: 'queue'; videoId: string }
  | { kind: 'seekTo'; seconds: number }
  // La letra que enseña ytm-rs (con sus tiempos por palabra y su traducción a «lang»), si su mando sabe «lyrics».
  | { kind: 'lyrics'; lang?: string }

/** Órdenes nuevas que un ytm-rs puede anunciar en «commands»; sin ellas, el panel no las ofrece. */
export type YtmrsExtra = 'play' | 'queue' | 'seek' | 'lyrics'

/** Lo que está sonando en ytm-rs (o por qué no se sabe). */
export interface YtmrsStatus {
  /** Hay copia de ytm-rs para este equipo (no en kywai cloud ni en un sistema sin versión de ytm-rs). */
  supported?: boolean
  /** kywai ya la ha descargado. */
  installed: boolean
  /** Mientras se descarga la primera vez: cuánto lleva, de 0 a 100. */
  preparing?: number
  /** Está encendida. */
  running: boolean
  /** Su mando a distancia responde. */
  remote: boolean
  state: 'playing' | 'paused' | 'stopped'
  title?: string
  artists?: string
  album?: string
  positionMs?: number
  /**
   * Hace cuánto (ms) que ytm-rs dio positionMs. ytm-rs solo avisa cuando cambia el segundo, así que la posición que se
   * lee puede tener casi un segundo; con esto la letra calcula dónde va de verdad (positionMs + positionAgeMs).
   */
  positionAgeMs?: number
  durationMs?: number
  /** 0 a 100. */
  volume?: number
  art?: string
  liked?: boolean
  shuffle?: boolean
  repeat?: YtmrsRepeat
  /** La canción que suena en YouTube Music (si ytm-rs la dice). */
  videoId?: string
  /** Las órdenes nuevas que sabe este ytm-rs (vacío en las versiones de hoy). */
  extras?: YtmrsExtra[]
  /** Solo al pedir { kind: 'lyrics' }: la letra que enseña ytm-rs (null si no tiene para lo que suena). */
  lyrics?: Lyrics | null
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const EXTRAS: YtmrsExtra[] = ['play', 'queue', 'seek', 'lyrics']

/** Un identificador de YouTube válido (11 letras, cifras, «-» o «_»), o null. */
export function videoIdOf(v: unknown): string | null {
  return typeof v === 'string' && VIDEO_ID.test(v) ? v : null
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : undefined)
const seconds = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 24 * 3600 ? Math.floor(v) : undefined
const millis = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 24 * 3600 * 1000 ? Math.floor(v) : undefined

/**
 * Lo que manda el mando de ytm-rs al conectarse y en cada cambio: un JSON con title, artist, album, cover_url,
 * playing, liked, repeat, shuffle, volume (0 a 1), position y duration (segundos enteros). Los ytm-rs con la orden
 * «lyrics» mandan además position_ms (la posición en milisegundos, para que la letra vaya al ritmo).
 */
export function parseSnapshot(raw: string): Omit<YtmrsStatus, 'installed' | 'running' | 'remote'> | null {
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    return null
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const s = v as Record<string, unknown>
  const title = text(s.title)
  const position = seconds(s.position)
  const positionMs = millis(s.position_ms)
  const duration = seconds(s.duration)
  const volume = typeof s.volume === 'number' && Number.isFinite(s.volume) ? Math.round(Math.min(1, Math.max(0, s.volume)) * 100) : undefined
  const art = text(s.cover_url)
  const repeat = s.repeat === 'all' || s.repeat === 'one' ? s.repeat : 'off'
  return {
    state: !title ? 'stopped' : s.playing === true ? 'playing' : 'paused',
    title,
    artists: text(s.artist),
    album: text(s.album),
    positionMs: positionMs ?? (position === undefined ? undefined : position * 1000),
    durationMs: duration ? duration * 1000 : undefined,
    volume,
    art: art && /^https:\/\//i.test(art) ? art : undefined,
    liked: s.liked === true,
    shuffle: s.shuffle === true,
    repeat,
    videoId: videoIdOf(s.video_id) ?? undefined,
    extras: Array.isArray(s.commands) ? EXTRAS.filter((c) => (s.commands as unknown[]).includes(c)) : []
  }
}

/** La acción que llega por IPC o por la web, comprobada (null si no vale). */
export function checkAction(input: unknown): YtmrsAction | null {
  if (!input || typeof input !== 'object') return null
  const a = input as Record<string, unknown>
  switch (a.kind) {
    case 'status':
    case 'open':
    case 'playpause':
    case 'next':
    case 'previous':
    case 'like':
    case 'shuffle':
    case 'repeat':
    case 'show':
      return { kind: a.kind }
    case 'lyrics': {
      const lang = typeof a.lang === 'string' ? a.lang.slice(0, 2).toLowerCase() : ''
      return (LYRICS_LANGS as readonly string[]).includes(lang) ? { kind: 'lyrics', lang } : { kind: 'lyrics' }
    }
    case 'volume': {
      const p = Number(a.percent)
      return Number.isFinite(p) ? { kind: 'volume', percent: Math.min(100, Math.max(0, Math.round(p))) } : null
    }
    case 'play':
    case 'queue': {
      const videoId = videoIdOf(a.videoId)
      return videoId ? { kind: a.kind, videoId } : null
    }
    case 'seekTo': {
      const n = Number(a.seconds)
      return Number.isFinite(n) && n >= 0 && n < 24 * 3600 ? { kind: 'seekTo', seconds: Math.floor(n) } : null
    }
    default:
      return null
  }
}

/** La orden nueva que necesita cada acción (null si la saben todas las versiones de ytm-rs). */
export function extraNeeded(action: YtmrsAction): YtmrsExtra | null {
  if (action.kind === 'play' || action.kind === 'queue' || action.kind === 'lyrics') return action.kind
  return action.kind === 'seekTo' ? 'seek' : null
}

/** La orden JSON que entiende el mando de ytm-rs para cada acción (null si no se le manda nada). */
export function ytmrsCommand(action: YtmrsAction): string | null {
  switch (action.kind) {
    case 'playpause':
      return JSON.stringify({ cmd: 'toggle' })
    case 'next':
      return JSON.stringify({ cmd: 'next' })
    case 'previous':
      return JSON.stringify({ cmd: 'prev' })
    case 'volume':
      return JSON.stringify({ cmd: 'set_volume', value: action.percent / 100 })
    case 'like':
      return JSON.stringify({ cmd: 'like' })
    case 'shuffle':
      return JSON.stringify({ cmd: 'shuffle' })
    case 'repeat':
      return JSON.stringify({ cmd: 'repeat' })
    case 'play':
      return JSON.stringify({ cmd: 'play', value: action.videoId })
    case 'queue':
      return JSON.stringify({ cmd: 'queue', value: action.videoId })
    case 'seekTo':
      return JSON.stringify({ cmd: 'seek', value: action.seconds })
    case 'lyrics':
      return JSON.stringify(action.lang ? { cmd: 'lyrics', value: action.lang } : { cmd: 'lyrics' })
    case 'show':
      return JSON.stringify({ cmd: 'show' })
    case 'status':
    case 'open':
      return null
  }
}
