// Letras de la canción que suena (música de kywai), desde LRCLib: una base de letras abierta, sin cuenta ni clave.
// Solo se manda título, artista, álbum y duración. Con translateTo, cada línea va con su traducción (ver
// lyricsTranslate.ts). Se guardan un rato en memoria para no repetir la consulta cada vez que se abre la letra.
// Ver @shared/lyrics.
import { checkLyricsQuery, LYRICS_SOURCE, parseLrc, simpleTitle, type Lyrics, type LyricsQuery } from '@shared/lyrics'
import { tr } from '@shared/i18n'
import { translateLines } from './lyricsTranslate'

const TIMEOUT_MS = 8000
const MAX_CACHED = 200
const UA = 'kywai (https://kywai.app)'
const cache = new Map<string, Lyrics>()

type Json = Record<string, unknown>
const NOT_FOUND: Lyrics = { found: false, synced: null, plain: null }

function fromRecord(rec: Json): Lyrics {
  const synced = typeof rec.syncedLyrics === 'string' && rec.syncedLyrics.trim() ? parseLrc(rec.syncedLyrics) : null
  const plain = typeof rec.plainLyrics === 'string' && rec.plainLyrics.trim() ? rec.plainLyrics.trim() : null
  if (rec.instrumental === true) return { found: true, instrumental: true, synced: null, plain: null, source: 'lrclib' }
  if (!synced?.length && !plain) return NOT_FOUND
  return { found: true, synced: synced?.length ? synced : null, plain, source: 'lrclib' }
}

async function getJson(path: string, params: Record<string, string>): Promise<unknown> {
  const url = `${LYRICS_SOURCE}${path}?${new URLSearchParams(params).toString()}`
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`LRCLib ${res.status}`)
  return res.json()
}

async function lookup(q: LyricsQuery): Promise<Lyrics> {
  const params: Record<string, string> = { track_name: q.title, artist_name: q.artist }
  if (q.album) params.album_name = q.album
  if (q.durationS) params.duration = String(q.durationS)
  // La búsqueda exacta primero (título, artista y duración); si no, la de texto, prefiriendo la de duración parecida.
  const exact = await getJson('/api/get', params)
  if (exact && typeof exact === 'object' && !Array.isArray(exact)) {
    const l = fromRecord(exact as Json)
    if (l.found) return l
  }
  const title = simpleTitle(q.title) || q.title
  const list = await getJson('/api/search', { track_name: title, artist_name: q.artist })
  const recs = (Array.isArray(list) ? list : []).filter((r): r is Json => !!r && typeof r === 'object')
  const near = (r: Json): number => (q.durationS && typeof r.duration === 'number' ? Math.abs(r.duration - q.durationS) : 0)
  const ranked = recs
    .filter((r) => !q.durationS || typeof r.duration !== 'number' || near(r) <= 8)
    .sort((a, b) => Number(typeof b.syncedLyrics === 'string') - Number(typeof a.syncedLyrics === 'string') || near(a) - near(b))
  for (const r of ranked) {
    const l = fromRecord(r)
    if (l.found) return l
  }
  return NOT_FOUND
}

/** La misma letra con la traducción de cada línea (si el traductor no contesta, sin ella: la letra sale igual). */
async function translated(key: string, l: Lyrics, to: string): Promise<Lyrics> {
  if (!l.found || l.instrumental) return l
  if (l.synced) {
    const out = await translateLines(key, l.synced.map((x) => x.text), to)
    if (!out?.some(Boolean)) return l
    return { ...l, synced: l.synced.map((x, i) => (out[i] ? { ...x, translation: out[i] } : x)), translated: true }
  }
  if (l.plain) {
    const rows = l.plain.split('\n')
    const out = await translateLines(key, rows, to)
    if (!out?.some(Boolean)) return l
    return { ...l, plain: rows.map((r, i) => (out[i] ? `${r}\n${out[i]}` : r)).join('\n'), translated: true }
  }
  return l
}

/** La letra de la canción que suena (found: false si LRCLib no la tiene), traducida si se pide. */
export async function lyrics(input: unknown): Promise<Lyrics> {
  const q = checkLyricsQuery(input)
  if (!q) throw new Error(tr('Canción no válida para buscar su letra'))
  const key = [q.title, q.artist, q.album ?? '', q.durationS ?? ''].join('\u0000').toLowerCase()
  let result = cache.get(key)
  if (!result) {
    try {
      result = await lookup(q)
    } catch {
      throw new Error(tr('No se pudo buscar la letra ahora. Prueba otra vez en un momento.'))
    }
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string)
    cache.set(key, result)
  }
  return q.translateTo ? translated(key, result, q.translateTo) : result
}
