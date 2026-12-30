// Traducción de las líneas de una letra al idioma de kywai, como hace ytm-rs (y la extensión Better Lyrics): primero
// el traductor de Unison (betterlyrics.org, gratis y sin clave, contesta todas las líneas a la vez) y, si falla, el
// traductor público de Google (sin clave). Se piden desde el equipo de la persona (app de escritorio o cliente), no
// desde el servidor de la nube, que Google suele frenar. Solo se manda el texto de la letra, nada de la persona.
// Se guarda en memoria por canción e idioma.

const UNISON = 'https://unison.betterlyrics.org/translate'
/** La misma API con dos clientes: si Google frena uno un rato, el otro suele seguir. */
const GOOGLE: Array<[string, string]> = [
  ['https://translate.googleapis.com/translate_a/single', 'gtx'],
  ['https://clients5.google.com/translate_a/single', 'dict-chrome-ex']
]
const SEPARATOR = '\n\n;\n\n'
const TIMEOUT_MS = 12_000
const MAX_CACHED = 100
const cache = new Map<string, Array<string | undefined>>()

type Json = Record<string, unknown>
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()
const base = (lang: string): string => lang.split(/[-_]/)[0].toLowerCase()

/** Lo que contesta Unison: una fila por línea, con su traducción si hace falta. null si no vale. */
export function parseUnison(json: unknown, count: number): Array<string | undefined> | null {
  const rows = (json as Json | null)?.lines
  if (!Array.isArray(rows) || rows.length !== count) return null
  return rows.map((r) => {
    const row = (r ?? {}) as Json
    if (row.needsTranslation === false) return undefined
    const t = typeof row.translation === 'string' ? row.translation.trim() : ''
    return t || undefined
  })
}

/**
 * Lo que contesta Google a las líneas unidas con SEPARATOR: el texto traducido vuelve en trozos ([0][i][0]) y el idioma
 * que detectó en [2]. null si no se puede repartir línea a línea.
 */
export function parseGoogle(json: unknown, count: number): { lines: Array<string | undefined>; from?: string } | null {
  if (!Array.isArray(json) || !Array.isArray(json[0])) return null
  const full = (json[0] as unknown[]).map((s) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0] : '')).join('')
  let parts = full.split(SEPARATOR)
  if (parts.length !== count) {
    const semi = full.split(';').filter((l) => l.trim())
    const lines = full.split('\n').filter((l) => l.trim())
    if (semi.length === count) parts = semi
    else if (lines.length === count) parts = lines
    else if (count > 1) return null
  }
  const from = typeof json[2] === 'string' ? json[2] : undefined
  return { lines: parts.map((p) => p.trim() || undefined), ...(from ? { from } : {}) }
}

async function unison(lines: string[], to: string): Promise<Array<string | undefined> | null> {
  const res = await fetch(UNISON, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ lines, to }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  if (!res.ok) return null
  return parseUnison(await res.json(), lines.length)
}

async function google(lines: string[], to: string): Promise<Array<string | undefined> | null> {
  for (const [url, client] of GOOGLE) {
    try {
      const params = new URLSearchParams({ client, sl: 'auto', tl: to, dt: 't' })
      const res = await fetch(`${url}?${params}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ q: lines.join(SEPARATOR) }).toString(),
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS)
      })
      if (!res.ok) continue
      const out = parseGoogle(await res.json(), lines.length)
      if (!out) continue
      // Ya está en ese idioma: no hay nada que traducir.
      if (out.from && base(out.from) === base(to)) return lines.map(() => undefined)
      return out.lines
    } catch {
      /* el otro cliente */
    }
  }
  return null
}

/**
 * La traducción de cada línea a «to» (undefined donde no hace falta o no la hay). null si ningún traductor contestó.
 * Las líneas repetidas (los estribillos) se piden una vez.
 */
export async function translateLines(key: string, lines: string[], to: string): Promise<Array<string | undefined> | null> {
  const cacheKey = `${key}\u0000${to}`
  const hit = cache.get(cacheKey)
  if (hit && hit.length === lines.length) return hit
  const uniq = [...new Set(lines.map((l) => l.trim()).filter((l) => l && l !== '♪'))]
  if (!uniq.length) return null
  let got: Array<string | undefined> | null = null
  try {
    got = await unison(uniq, to)
  } catch {
    got = null
  }
  // Unison deja huecos (o no contesta): Google para lo que falte.
  const missing = uniq.map((_, i) => i).filter((i) => !got?.[i])
  if (!got || (missing.length && missing.length === uniq.length)) {
    const g = await google(uniq, to).catch(() => null)
    if (g) got = g
  }
  if (!got) return null
  const table = new Map(uniq.map((u, i) => [u, got![i]]))
  const out = lines.map((l) => {
    const t = table.get(l.trim())
    return t && !same(t, l) ? t : undefined
  })
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string)
  cache.set(cacheKey, out)
  return out
}
