// Búsqueda por significado: lo puro (sin red ni disco). Los textos se convierten en vectores con multilingual-e5-small
// (MIT) y se comparan por coseno. Se guardan normalizados y en 8 bits: cada trozo ocupa 384 bytes en el índice.
// Antes era Qwen3-Embedding-0.6B en 8 bits recortado a 256: con 76 preguntas en español acertaba 25 entre las cinco
// primeras y este 51, siendo más de cuatro veces más pequeño y quince más rápido (27 dic 2026, scripts/prueba-busqueda).

export const SEMANTIC_DIMS = 384
/** Cada dimensión vale poco (≈0,05): se amplía para aprovechar los 8 bits, que E5 separa los resultados por milésimas. */
const SCALE = 400
/** E5 se entrenó con la pregunta y los textos marcados así (lo pide su ficha). */
export const QUERY_PREFIX = 'query: '
export const PASSAGE_PREFIX = 'passage: '

/** Vector entero → las primeras SEMANTIC_DIMS dimensiones, normalizadas, en 8 bits con signo. */
export function quantize(vec: ArrayLike<number>): Int8Array {
  const n = Math.min(SEMANTIC_DIMS, vec.length)
  let sum = 0
  for (let i = 0; i < n; i++) sum += vec[i] * vec[i]
  const norm = Math.sqrt(sum) || 1
  const out = new Int8Array(SEMANTIC_DIMS)
  for (let i = 0; i < n; i++) out[i] = Math.max(-127, Math.min(127, Math.round((vec[i] / norm) * SCALE)))
  return out
}

/** Coseno entre dos vectores de `quantize` (≈ entre -1 y 1). */
export function similarity(a: Int8Array, b: Int8Array): number {
  let dot = 0
  for (let i = 0; i < SEMANTIC_DIMS; i++) dot += a[i] * b[i]
  return dot / (SCALE * SCALE)
}

export function toBase64(v: Int8Array): string {
  let s = ''
  for (const b of new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) s += String.fromCharCode(b)
  return btoa(s)
}

export function fromBase64(s: string): Int8Array | null {
  try {
    const bin = atob(s)
    if (bin.length !== SEMANTIC_DIMS) return null
    const out = new Int8Array(SEMANTIC_DIMS)
    for (let i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24
    return out
  } catch {
    return null
  }
}

/** Puntuación mínima, y cuánto puede quedar por debajo del mejor. E5 puntúa todo alto y muy junto (0,78 a 0,90). */
export const MIN_SCORE = 0.8
export const MAX_GAP = 0.025

/**
 * Qué resultados enseñar: los que pasan del mínimo y no se alejan mucho del mejor, de mejor a peor, como mucho `limit`.
 * Devuelve los índices.
 */
export function pickSemantic(scores: number[], limit: number): number[] {
  if (!scores.length) return []
  const best = Math.max(...scores)
  if (best < MIN_SCORE) return []
  return scores
    .map((s, i) => [s, i] as const)
    .filter(([s]) => s >= MIN_SCORE && s >= best - MAX_GAP)
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([, i]) => i)
}

/** Si merece la pena buscar por significado: pocas coincidencias exactas y no es una frase exacta entre comillas. */
export function wantsSemantic(query: string, exactTotal: number): boolean {
  const q = query.trim()
  if (q.length < 3 || /^".*"$/.test(q)) return false
  return exactTotal < 5
}
