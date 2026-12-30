// «Modo contexto» (21 nov 2026; idea de Context Mode, MIT, un plugin para Google Antigravity): que los registros,
// las salidas de pruebas o compilaciones y los archivos enormes no llenen el contexto del agente. En Antigravity lo
// hace un gancho que intercepta cada volcado; en kywai los agentes son CLIs con su propia terminal, así que va como
// herramienta de kywai («leer_grande», coworkMcp.ts): el agente guarda la salida en un archivo y la lee con ella.
// Hasta 8 KB devuelve el archivo entero, como siempre. Por encima, trocea el texto, lo indexa en memoria (BM25 sobre
// palabras y trozos de palabra, como el FTS5 con trigramas del original, sin base de datos) y devuelve solo lo útil:
// el principio, el final, las líneas con errores y los trozos que mejor encajan con lo que busca. Puede repetir la
// búsqueda con otras palabras: el índice se guarda un rato por archivo y fecha de cambio.
import { statSync, readFileSync } from 'node:fs'

/** Por debajo de esto el archivo pasa entero (lo mismo que el original). */
export const CONTEXT_THRESHOLD = 8 * 1024
/** Lo más grande que se lee (un registro de 50 MB no cabe en ningún sitio y tarda en trocear). */
export const CONTEXT_MAX_FILE = 50 * 1024 * 1024
const CHUNK_LINES = 40
const CHUNK_CHARS = 2400
const HEAD_LINES = 15
const TAIL_LINES = 25
const MAX_ISSUE_LINES = 30
const TOP_CHUNKS = 5

export interface Chunk {
  /** Primera línea del trozo, contando desde 1. */
  from: number
  to: number
  text: string
}

export interface TextIndex {
  chunks: Chunk[]
  lines: number
  bytes: number
  /** Por trozo: cuántas veces sale cada término. */
  tf: Map<string, number>[]
  /** En cuántos trozos sale cada término. */
  df: Map<string, number>
  avgLen: number
}

/** Palabras sin tildes ni mayúsculas; los identificadores largos (camelCase, rutas) también por piezas. */
export function terms(text: string): string[] {
  const base = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
  return base.split(/[^a-z0-9_]+/).filter((w) => w.length >= 2 && w.length <= 40)
}

/** Trozos de tres letras de una palabra, para encontrar «timeout» dentro de «connectionTimeoutError». */
function trigrams(word: string): string[] {
  if (word.length < 4) return []
  const out: string[] = []
  for (let i = 0; i + 3 <= word.length; i++) out.push(`#${word.slice(i, i + 3)}`)
  return out
}

function termsWithGrams(text: string): string[] {
  const ws = terms(text)
  return [...ws, ...ws.flatMap(trigrams)]
}

/** Parte el texto en trozos de unas 40 líneas (o menos si las líneas son muy largas). */
export function chunkText(text: string): Chunk[] {
  const lines = text.split(/\r?\n/)
  const out: Chunk[] = []
  let start = 0
  while (start < lines.length) {
    let end = start
    let size = 0
    while (end < lines.length && end - start < CHUNK_LINES && (size === 0 || size + lines[end].length < CHUNK_CHARS)) {
      size += lines[end].length + 1
      end++
    }
    const body = lines.slice(start, end).join('\n')
    out.push({ from: start + 1, to: end, text: body.length > CHUNK_CHARS * 2 ? `${body.slice(0, CHUNK_CHARS * 2)}…` : body })
    start = end
  }
  return out
}

export function indexText(text: string): TextIndex {
  const chunks = chunkText(text)
  const df = new Map<string, number>()
  const tf = chunks.map((c) => {
    const m = new Map<string, number>()
    for (const w of termsWithGrams(c.text)) m.set(w, (m.get(w) ?? 0) + 1)
    for (const w of m.keys()) df.set(w, (df.get(w) ?? 0) + 1)
    return m
  })
  const total = tf.reduce((n, m) => n + [...m.values()].reduce((a, b) => a + b, 0), 0)
  return { chunks, tf, df, lines: chunks.length ? chunks[chunks.length - 1].to : 0, bytes: Buffer.byteLength(text), avgLen: chunks.length ? total / chunks.length : 1 }
}

/** Los trozos que mejor encajan con la búsqueda (BM25; la frase exacta suma mucho). */
export function searchIndex(idx: TextIndex, query: string, k = TOP_CHUNKS): Chunk[] {
  const q = [...new Set(termsWithGrams(query))]
  if (!q.length || !idx.chunks.length) return []
  const N = idx.chunks.length
  const phrase = query.trim().toLowerCase()
  const scored = idx.chunks.map((c, i) => {
    const m = idx.tf[i]
    const len = [...m.values()].reduce((a, b) => a + b, 0)
    let s = 0
    for (const w of q) {
      const f = m.get(w)
      if (!f) continue
      const n = idx.df.get(w) ?? 0
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5))
      // Las palabras enteras pesan más que los trozos de tres letras.
      const weight = w.startsWith('#') ? 0.3 : 1
      s += weight * idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (len / idx.avgLen))))
    }
    if (phrase.length >= 3 && c.text.toLowerCase().includes(phrase)) s += 5
    return { c, s }
  })
  return scored
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.c.from - b.c.from)
    .slice(0, k)
    .map((x) => x.c)
}

const ISSUE = /\w*(?:error|exception)\b|\bfail(?:ed|ure|s)?\b|\bfatal\b|\bpanic\b|traceback|\bwarn(?:ing)?\b|\bdenied\b|\bcannot\b|can't|\bunable\b|not found|\bundefined\b|segfault|assert|✗|×|ERR!|^\s*at\s+\S+.*:\d+/i

/** Las líneas con pinta de error o aviso, numeradas (sin repetir la misma línea). */
export function issueLines(text: string, max = MAX_ISSUE_LINES): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length && out.length < max; i++) {
    const l = lines[i]
    if (!ISSUE.test(l)) continue
    const key = l.trim().replace(/\d+/g, '#')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(`${i + 1}: ${l.length > 300 ? `${l.slice(0, 300)}…` : l}`)
  }
  return out
}

const numbered = (lines: string[], first: number): string => lines.map((l, i) => `${first + i}: ${l.length > 300 ? `${l.slice(0, 300)}…` : l}`).join('\n')

/** Lo que recibe el agente de un texto grande: datos, principio, errores, trozos que encajan y final. */
export function bigTextView(rel: string, text: string, idx: TextIndex, query: string): string {
  const lines = text.split(/\r?\n/)
  const parts: string[] = [
    `${rel}: ${idx.lines} líneas, ${Math.round(idx.bytes / 1024)} KB. Es grande: kywai lo ha indexado y te da solo lo útil (Modo contexto). Vuelve a llamar con otro «buscar» para ver otras partes, o con «desde» y «hasta» para unas líneas concretas.`
  ]
  if (query) {
    const hits = searchIndex(idx, query)
    parts.push(
      hits.length
        ? `## Lo que encaja con «${query}»\n${hits.map((c) => `--- líneas ${c.from}-${c.to}\n${numbered(c.text.split('\n'), c.from)}`).join('\n')}`
        : `## «${query}»: nada encaja. Prueba con otras palabras (el nombre del error, de la prueba o de la función).`
    )
  }
  const issues = issueLines(text)
  if (issues.length) parts.push(`## Líneas con errores o avisos (${issues.length}${issues.length >= MAX_ISSUE_LINES ? ' primeras' : ''})\n${issues.join('\n')}`)
  if (!query) parts.push(`## Principio\n${numbered(lines.slice(0, HEAD_LINES), 1)}`)
  const tailFrom = Math.max(HEAD_LINES, lines.length - TAIL_LINES)
  parts.push(`## Final\n${numbered(lines.slice(tailFrom), tailFrom + 1)}`)
  return parts.join('\n\n')
}

/** Unas líneas concretas (como mucho 200 seguidas). */
export function lineRange(text: string, from: number, to: number): string {
  const lines = text.split(/\r?\n/)
  const a = Math.max(1, Math.floor(from))
  const b = Math.min(lines.length, Math.max(a, Math.floor(to)), a + 199)
  return numbered(lines.slice(a - 1, b), a)
}

// Índices recientes por archivo (ruta + fecha de cambio + tamaño), para buscar varias veces sin volver a trocear.
const cache = new Map<string, { key: string; text: string; idx: TextIndex }>()
const CACHE_MAX = 12

/** Lee y, si hace falta, indexa un archivo. Devuelve null si cabe entero. */
export function loadBig(abs: string): { text: string; idx: TextIndex | null } {
  const st = statSync(abs)
  if (!st.isFile()) throw new Error('Eso no es un archivo')
  if (st.size > CONTEXT_MAX_FILE) throw new Error(`El archivo pesa ${Math.round(st.size / 1048576)} MB: más de lo que se lee (50 MB). Filtra antes la salida (grep, tail) y guárdala en otro archivo.`)
  const key = `${st.mtimeMs}:${st.size}`
  const hit = cache.get(abs)
  if (hit && hit.key === key) return { text: hit.text, idx: hit.idx }
  const text = readFileSync(abs, 'utf8')
  if (Buffer.byteLength(text) <= CONTEXT_THRESHOLD) return { text, idx: null }
  const idx = indexText(text)
  cache.delete(abs)
  cache.set(abs, { key, text, idx })
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
  return { text, idx }
}
