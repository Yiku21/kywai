// Búsqueda del historial: lo puro para ordenar por relevancia (sin red ni disco). Los mensajes largos se parten en
// trozos, las palabras se comparan sin tildes ni terminaciones («cobrar» encuentra «cobramos») con BM25, y el orden
// por palabras y el orden por significado se juntan en uno (fusión por posiciones, RRF).

/** Tamaño de cada trozo de un mensaje largo, y cuánto se repite del anterior para no cortar una idea en dos. */
export const CHUNK_CHARS = 700
const CHUNK_OVERLAP = 120
/** Un mensaje enorme (un registro pegado) no llena el índice: se miran sus primeros trozos. */
export const MAX_CHUNKS = 24

/** Parte un texto en trozos por el final de una línea, de una frase o de una palabra. Uno corto queda entero. */
export function chunkText(text: string): string[] {
  if (text.length <= CHUNK_CHARS) return [text]
  const out: string[] = []
  let from = 0
  while (out.length < MAX_CHUNKS) {
    let to = Math.min(text.length, from + CHUNK_CHARS)
    if (to < text.length) {
      const half = from + CHUNK_CHARS / 2
      const cut = [text.lastIndexOf('\n', to), text.lastIndexOf('. ', to) + 1, text.lastIndexOf(' ', to)].find((i) => i > half && i <= to)
      if (cut) to = cut
    }
    const piece = text.slice(from, to).trim()
    if (piece) out.push(piece)
    if (to >= text.length) break
    const back = text.indexOf(' ', to - CHUNK_OVERLAP)
    from = back > from && back < to ? back + 1 : to
  }
  return out
}

const STOP = new Set(
  (
    'a al algo ante aquel aquella aqui asi aun aunque cada como con cual cuando de del desde donde dos e el ella ellos en entre era eran es esa ese eso esta estaba estan este esto estos fue ha habia hacia han hasta hay he la las le les lo los mas me mi mis muy nada ni no nos o os para pero por porque que quien se ser si sin sobre son soy su sus tal tambien te tu tus un una uno unos y ya yo ' +
    'an and are as at be by for from how if in is it of on or that the this to was we what when where which who why with you'
  ).split(' ')
)

/** Quita la terminación de una palabra ya sin tildes (plurales, verbos, -ción…), dejando al menos tres letras. */
export function stem(word: string): string {
  if (word.length < 5 || /\d/.test(word)) return word
  let w = word.replace(/(aciones|acion|amientos?|imientos?|adoras?|adores|ador|mente|idades|idad)$/, '')
  if (w.length < 4) w = word
  const s = w.replace(/(andolo|andola|ando|iendo|aron|ieron|aban|abas|aba|ados|adas|ado|ada|idos|idas|ido|ida|arlo|arla|erlo|irlo|ar|er|ir|amos|emos|imos|an|en|as|es|os|a|e|o|s)$/, '')
  return s.length < 3 ? w : s
}

const CJK = /[\u3040-\u30ff\u3400-\u9fff]/
const LETTER = /[\p{L}\p{N}\p{M}]/u

/** Sin tildes ni mayúsculas. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Las palabras con contenido de un texto, reducidas a su raíz. El chino y el japonés, que no separan, de dos en dos. */
export function wordsOf(text: string): string[] {
  const out: string[] = []
  for (const w of fold(text).split(/[^\p{L}\p{N}\p{M}]+/u)) {
    if (CJK.test(w)) for (let i = 0; i < Math.max(1, w.length - 1); i++) out.push(w.slice(i, i + 2))
    else if (w.length > 1 && !STOP.has(w)) out.push(stem(w))
  }
  return out
}

/**
 * Cuántas veces sale una palabra (ya reducida, de `wordsOf`) en un texto pasado por `fold`. Va directo a donde
 * aparece, sin separar todo el texto en palabras: así se puede buscar mientras se escribe.
 */
export function countStem(folded: string, term: string, stopAt = Infinity): number {
  const cjk = CJK.test(term)
  let n = 0
  for (let i = folded.indexOf(term); i >= 0 && n < stopAt; i = folded.indexOf(term, i + 1)) {
    if (cjk) {
      n++
      continue
    }
    if (i > 0 && LETTER.test(folded[i - 1])) continue
    let end = i + term.length
    while (end < folded.length && LETTER.test(folded[end])) end++
    if (stem(folded.slice(i, end)) === term) n++
  }
  return n
}

/** Qué parte del peso de la pregunta tiene que llevar un trozo para salir (que no baste una palabra corriente suelta). */
export const MIN_COVER = 0.2

/**
 * Puntuación BM25 de cada trozo para las palabras de la pregunta (de `wordsOf`); 0 = no sale. `chunks` pueden ser solo
 * los que llevan alguna: `total` y `averageChars` son los de todo el historial, para saber qué palabras son raras.
 */
export function wordScores(terms: string[], chunks: string[], total: number, averageChars: number): number[] {
  if (!terms.length || !chunks.length) return chunks.map(() => 0)
  const found = chunks.map((c) => {
    const plain = fold(c)
    return terms.map((t) => countStem(plain, t))
  })
  const weight = terms.map((_t, i) => {
    const n = found.reduce((k, f) => k + (f[i] ? 1 : 0), 0)
    return Math.log(1 + (Math.max(total, n) - n + 0.5) / (n + 0.5))
  })
  const all = weight.reduce((a, b) => a + b, 0)
  return found.map((f, k) => {
    const long = 1.2 * (0.25 + (0.75 * chunks[k].length) / Math.max(1, averageChars))
    let score = 0
    let cover = 0
    f.forEach((n, i) => {
      if (!n) return
      cover += weight[i]
      score += (weight[i] * n * 2.2) / (n + long)
    })
    return cover >= all * MIN_COVER ? score : 0
  })
}

const RRF_K = 20

/**
 * Junta varios órdenes (listas de índices, de mejor a peor) en uno: cuenta la posición en cada lista, no la
 * puntuación, porque BM25 y el coseno no se pueden sumar.
 */
export function fuseRanks(lists: number[][]): number[] {
  const score = new Map<number, number>()
  for (const list of lists) list.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (RRF_K + i)))
  return [...score].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}

/**
 * Qué recuerdos caben en un encargo. `lines` viene en orden de preferencia (lo más nuevo o confirmado, antes): `first`
 * letras son para los primeros, el resto para los que más tienen que ver con `about` y, si sobra, para los siguientes.
 * Devuelve sus posiciones, en el mismo orden.
 */
export function pickRelevant(lines: string[], about: string, room: number, first: number, max = Infinity): number[] {
  const picked = new Set<number>()
  let used = 0
  const fill = (order: number[], upTo: number, most: number): void => {
    for (const i of order) {
      if (picked.has(i)) continue
      if (picked.size >= most || used + lines[i].length > upTo) return
      picked.add(i)
      used += lines[i].length
    }
  }
  const all = lines.map((_l, i) => i)
  const average = lines.reduce((n, l) => n + l.length, 0) / Math.max(1, lines.length)
  const scores = wordScores([...new Set(wordsOf(about))], lines, lines.length, average)
  const fits = lines.length <= max && average * lines.length <= room
  fill(all, fits ? room : first, fits ? max : Math.ceil(max / 2))
  fill(all.filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a]), room, max)
  fill(all, room, max)
  return [...picked].sort((a, b) => a - b)
}
