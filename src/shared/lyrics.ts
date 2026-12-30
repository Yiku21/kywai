/**
 * Letras de la canción que suena, para la música de kywai. Dos fuentes:
 * - ytm-rs, si su mando sabe la orden «lyrics»: pasa la misma letra que enseña su app (palabra a palabra cuando la
 *   tiene) y su traducción. Es la que se usa primero.
 * - LRCLib (https://lrclib.net), una base de letras abierta y gratis, sin cuenta ni clave: se le manda solo el título,
 *   el artista, el álbum y la duración. Las letras sincronizadas llegan en formato LRC («[01:02.34] texto»), a veces con
 *   la marca de cada palabra («<01:02.80>palabra»).
 *
 * La traducción de cada línea (al idioma de kywai) la pide el equipo de la persona: ver src/main/lyricsTranslate.ts.
 */

export const LYRICS_SOURCE = 'https://lrclib.net'

/** Lo que se busca: la canción que suena. */
export interface LyricsQuery {
  title: string
  artist: string
  album?: string
  /** Duración en segundos (ayuda a dar con la versión buena). */
  durationS?: number
  /** Idioma al que traducir cada línea (el de kywai). Sin él, no se traduce. */
  translateTo?: string
}

/** Un trozo cantado de una línea (una palabra o una sílaba) con su tiempo, en milisegundos. */
export interface LyricsWord {
  ms: number
  endMs: number
  /** Tal cual se escribe, con el espacio de detrás si lo lleva. */
  text: string
}

export interface LyricsLine {
  /** Cuándo empieza la línea, en milisegundos. */
  ms: number
  /** Cuándo acaba, si la fuente lo dice. */
  endMs?: number
  text: string
  /** Sus palabras con su tiempo, si la fuente lo trae (si no, la vista lo reparte a lo largo de la línea). */
  words?: LyricsWord[]
  /** La línea traducida al idioma de kywai. */
  translation?: string
  /** Cómo se lee en letras latinas (japonés, coreano…), si la fuente lo trae. */
  roman?: string
}

export type LyricsSource = 'ytmrs' | 'lrclib'

export interface Lyrics {
  found: boolean
  instrumental?: boolean
  /** Líneas con su tiempo (null si solo hay letra sin sincronizar). */
  synced: LyricsLine[] | null
  plain: string | null
  /** De dónde salió (para nombrarla al pie). */
  source?: LyricsSource
  /** El servicio de la letra según ytm-rs (Musixmatch, LRCLib…), para nombrarlo al pie. */
  provider?: string
  /** true si alguna línea trae traducción. */
  translated?: boolean
}

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g
const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null
  const t = v.replace(CONTROL, '').replace(/\s+/g, ' ').trim()
  return t && t.length <= max ? t : null
}

/** Los idiomas de kywai, los únicos a los que se traduce. */
export const LYRICS_LANGS = ['es', 'en', 'pt', 'fr', 'zh', 'hi'] as const

/** La búsqueda que llega por IPC o por la web, comprobada (null si no vale). */
export function checkLyricsQuery(input: unknown): LyricsQuery | null {
  if (!input || typeof input !== 'object') return null
  const q = input as Record<string, unknown>
  const title = clean(q.title, 300)
  const artist = clean(q.artist, 300)
  if (!title || !artist) return null
  const album = clean(q.album, 300) ?? undefined
  const d = Number(q.durationS)
  const durationS = Number.isFinite(d) && d > 0 && d < 24 * 3600 ? Math.round(d) : undefined
  const lang = typeof q.translateTo === 'string' ? q.translateTo.toLowerCase().slice(0, 2) : ''
  const translateTo = (LYRICS_LANGS as readonly string[]).includes(lang) ? lang : undefined
  return { title, artist, album, durationS, ...(translateTo ? { translateTo } : {}) }
}

const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const WORD_STAMP = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g
const toMs = (min: string, sec: string, frac?: string): number => (Number(min) * 60 + Number(sec)) * 1000 + (frac ? Number(frac.padEnd(3, '0')) : 0)

/** «<00:12.80>Hola <00:13.10>mundo <00:13.90>» → palabras con su tiempo (vacío si la línea no trae marcas). */
function wordsOf(rest: string, lineMs: number): { text: string; words?: LyricsWord[] } {
  const marks: Array<{ at: number; end: number; ms: number }> = []
  WORD_STAMP.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = WORD_STAMP.exec(rest))) marks.push({ at: m.index, end: WORD_STAMP.lastIndex, ms: toMs(m[1], m[2], m[3]) })
  const text = rest.replace(WORD_STAMP, '').replace(/\s+/g, ' ').trim()
  if (!marks.length) return { text }
  const words: LyricsWord[] = []
  // El texto antes de la primera marca empieza con la línea.
  const lead = rest.slice(0, marks[0].at)
  if (lead.trim()) words.push({ ms: lineMs, endMs: marks[0].ms, text: lead.replace(/^\s+/, '') })
  for (let i = 0; i < marks.length; i++) {
    const piece = rest.slice(marks[i].end, marks[i + 1]?.at ?? rest.length)
    if (!piece.trim()) continue
    const endMs = marks[i + 1]?.ms ?? marks[i].ms + 600
    words.push({ ms: marks[i].ms, endMs: Math.max(endMs, marks[i].ms), text: piece.replace(/^\s+/, '') })
  }
  if (words.length) words[words.length - 1].text = words[words.length - 1].text.replace(/\s+$/, '')
  return words.length ? { text, words } : { text }
}

/** «[00:12.34] Hola» → líneas ordenadas por tiempo. Una línea con varias marcas sale una vez por marca. */
export function parseLrc(lrc: string): LyricsLine[] {
  const out: LyricsLine[] = []
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps: number[] = []
    STAMP.lastIndex = 0
    let m: RegExpExecArray | null
    let end = 0
    while ((m = STAMP.exec(raw)) && m.index === end) {
      stamps.push(toMs(m[1], m[2], m[3]))
      end = STAMP.lastIndex
    }
    if (!stamps.length) continue
    const rest = raw.slice(end)
    for (const ms of stamps) {
      const { text, words } = wordsOf(rest, ms)
      out.push(words ? { ms, text, words } : { ms, text })
    }
  }
  return out.sort((a, b) => a.ms - b.ms)
}

/** La línea que suena en el instante «ms» (-1 antes de la primera). */
export function lineAt(lines: LyricsLine[], ms: number): number {
  let lo = 0
  let hi = lines.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].ms <= ms) {
      found = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return found
}

/** Lo más que se estira una línea sin marcas de palabra hasta la siguiente: más es un hueco instrumental. */
const MAX_SPREAD_MS = 7000
const MS_PER_CHAR = 90

/**
 * Las palabras de una fuente con sus espacios. Algunas (las partes que manda ytm-rs, por ejemplo) traen cada palabra
 * sin el espacio de detrás y la línea que suena salía pegada («Thescarsofyourlove»): se toman los espacios del texto de
 * la línea. Si una palabra no aparece en la línea, se deja como venía.
 */
export function spacedWords(words: LyricsWord[], lineText: string): LyricsWord[] {
  let at = 0
  return words.map((w, i) => {
    const core = w.text.trim()
    const found = core ? lineText.indexOf(core, at) : -1
    if (found < 0) return w
    at = found + core.length
    const gap = /^\s+/.exec(lineText.slice(at))
    if (gap) at += gap[0].length
    const text = core + (gap && i < words.length - 1 ? ' ' : '')
    return text === w.text ? w : { ...w, text }
  })
}

/**
 * Las palabras de la línea «i» con su tiempo: las de la fuente si las trae y, si no, repartidas a lo largo de la
 * línea según lo largas que son (así se ilumina al ritmo aunque LRCLib solo dé cuándo empieza cada línea).
 */
export function timedWords(lines: LyricsLine[], i: number): LyricsWord[] {
  const line = lines[i]
  if (!line) return []
  if (line.words?.length) return spacedWords(line.words, line.text)
  const pieces = line.text.match(/\S+\s*/g) ?? []
  if (!pieces.length) return []
  const next = lines[i + 1]?.ms
  const natural = line.text.length * MS_PER_CHAR + 400
  const end = line.endMs ?? Math.min(next ?? line.ms + natural, line.ms + Math.max(natural, 1200), line.ms + MAX_SPREAD_MS)
  const span = Math.max(end - line.ms, 300)
  const total = pieces.reduce((n, p) => n + p.trim().length + 1, 0)
  let at = line.ms
  return pieces.map((text) => {
    const dur = (span * (text.trim().length + 1)) / total
    const w = { ms: Math.round(at), endMs: Math.round(at + dur), text }
    at += dur
    return w
  })
}

/** Cuánto se ha cantado de una palabra en el instante «ms», de 0 a 1. */
export function wordProgress(w: LyricsWord, ms: number): number {
  if (ms <= w.ms) return 0
  if (ms >= w.endMs) return 1
  return (ms - w.ms) / Math.max(w.endMs - w.ms, 1)
}

/** «Canción (Official Video)» o «Canción - Remastered 2011» → «Canción», para buscar la letra si no sale a la primera. */
export function simpleTitle(title: string): string {
  return title
    .replace(/\s*[([](?:official|video|audio|lyric|lyrics|letra|visualizer|mv|hd|4k|remaster)[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(?:remaster(?:ed)?|live|en vivo|radio edit)\b.*$/i, '')
    .trim()
}

type Json = Record<string, unknown>
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 24 * 3600 * 1000 ? Math.round(v) : null)
const text = (v: unknown, max = 500): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = v.replace(CONTROL, '').slice(0, max)
  return t.trim() ? t : undefined
}

/**
 * La letra que manda el mando de ytm-rs («{"lyrics": {...}}»), pasada a la de kywai. Los tiempos van en milisegundos:
 * cada línea con start y dur, y sus palabras (parts) igual. null si no trae nada que enseñar.
 */
export function fromYtmrsLyrics(raw: unknown): Lyrics | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Json
  const rows = Array.isArray(r.lines) ? r.lines.slice(0, 2000) : []
  const lines: LyricsLine[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const l = row as Json
    const ms = num(l.start)
    if (ms === null || l.instrumental === true) continue
    const dur = num(l.dur)
    const words: LyricsWord[] = []
    for (const p of Array.isArray(l.parts) ? l.parts.slice(0, 300) : []) {
      if (!p || typeof p !== 'object') continue
      const part = p as Json
      const at = num(part.start)
      const t = text(part.text, 200)
      if (at === null || !t || part.bg === true) continue
      words.push({ ms: at, endMs: at + (num(part.dur) ?? 0), text: t })
    }
    const lineText = text(l.text) ?? words.map((w) => w.text).join('')
    const line: LyricsLine = { ms, text: lineText.replace(/\s+/g, ' ').trim() }
    if (dur !== null && dur > 0) line.endMs = ms + dur
    if (words.length) line.words = words
    const translation = text(l.translation)
    if (translation) line.translation = translation.trim()
    const roman = text(l.roman)
    if (roman) line.roman = roman.trim()
    lines.push(line)
  }
  lines.sort((a, b) => a.ms - b.ms)
  const plain = r.sync === 'plain' ? lines.map((l) => l.text).join('\n') : null
  if (!lines.length) return null
  const provider = text(r.source, 60)?.trim()
  return {
    found: true,
    synced: plain ? null : lines,
    plain,
    source: 'ytmrs',
    ...(provider ? { provider } : {}),
    ...(lines.some((l) => l.translation) ? { translated: true } : {})
  }
}
