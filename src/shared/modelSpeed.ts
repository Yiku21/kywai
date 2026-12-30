// A qué velocidad va un modelo local en un equipo, antes de descargarlo. Dos cifras, como las cuenta Ollama:
//  - escribir (tokens por segundo de la respuesta): casi todo es leer el modelo de la memoria una vez por token, así que
//    manda el ancho de banda de la memoria donde corre (el de la tarjeta, el del chip de Apple o el de la RAM);
//  - leer (tokens por segundo del encargo, los archivos y el historial): manda la potencia de cálculo; se calcula a
//    partir de la de escribir, con lo que suele multiplicarla cada tipo de equipo.
// Son aproximadas y así se enseñan («unos 60»). Se ajustaron con velocidades publicadas de Ollama en una RTX 4090, una
// 5060 Ti, una 5070 Ti y un M4 (dic 2026; ver modelSpeed.test.ts). «Medir» en Modelos locales da la de verdad.
import type { AdvisorModel, HardwareInfo } from './modelAdvisor'

export interface ModelSpeed {
  /** Tokens por segundo al escribir la respuesta. */
  write: number
  /** Tokens por segundo al leer lo que se le manda. */
  read: number
}

/** Ancho de banda (GB/s) por el nombre de la tarjeta. Lo más concreto, primero («4070 Ti Super» antes que «4070»). */
const NVIDIA: readonly [RegExp, number, number?][] = [
  // [nombre, de sobremesa, de portátil]
  [/\b5090\b/, 1792, 896],
  [/\b5080\b/, 960, 896],
  [/\b5070 ?ti\b/, 896, 672],
  [/\b5070\b/, 672, 384],
  [/\b5060\b/, 448, 384],
  [/\b5050\b/, 320, 320],
  [/\b4090\b/, 1008, 576],
  [/\b4080\b/, 717, 432],
  [/\b4070 ?ti super\b/, 672],
  [/\b4070\b/, 504, 256],
  [/\b4060 ?ti\b/, 288],
  [/\b4060\b/, 272, 256],
  [/\b4050\b/, 192, 192],
  [/\b3090\b/, 936],
  [/\b3080\b/, 760, 448],
  [/\b3070\b/, 448, 448],
  [/\b3060 ?ti\b/, 448],
  [/\b3060\b/, 360, 336],
  [/\b3050\b/, 224, 192],
  [/\b2080 ?ti\b/, 616],
  [/\b20[78]0\b/, 448, 384],
  [/\b2060\b/, 336, 264]
]

const AMD: readonly [RegExp, number][] = [
  [/\b9070 ?xt\b/, 640],
  [/\b9070\b/, 560],
  [/\b9060\b/, 320],
  [/\b7900 ?xtx\b/, 960],
  [/\b7900 ?gre\b/, 576],
  [/\b7900\b/, 800],
  [/\b7800\b/, 624],
  [/\b7700\b/, 432],
  [/\b7600\b/, 288],
  [/\b6950\b/, 576],
  [/\b6[89]00\b/, 512],
  // Ryzen AI Max (Strix Halo): memoria unificada de 256 bits.
  [/\b80[456]0s\b/, 256]
]

/** Apple por generación: [normal, Pro, Max, Ultra]. */
const APPLE: Record<string, readonly [number, number, number, number]> = {
  1: [68, 200, 400, 800],
  2: [100, 200, 400, 800],
  3: [100, 150, 300, 800],
  4: [120, 273, 410, 800],
  5: [153, 307, 460, 800]
}

/** Sin saber cuál es: lo de una tarjeta o un chip modesto, para no prometer de más. */
const DEFAULT_GPU = 250
const DEFAULT_CPU = 50

/** GB por segundo de la memoria donde correrá el modelo. */
export function memoryBandwidth(hw: HardwareInfo, runsOn: 'gpu' | 'apple' | 'cpu'): number {
  const name = (hw.gpu?.name ?? '').toLowerCase()
  if (runsOn === 'cpu') return DEFAULT_CPU
  if (runsOn === 'apple') {
    const m = /\bm(\d+)\b(?:\s+(pro|max|ultra))?/.exec(name)
    if (!m) return APPLE[1][0]
    const row = APPLE[m[1]] ?? (Number(m[1]) > 5 ? APPLE[5] : APPLE[1])
    return row[m[2] === 'ultra' ? 3 : m[2] === 'max' ? 2 : m[2] === 'pro' ? 1 : 0]
  }
  if (hw.gpu?.kind === 'amd') return AMD.find(([re]) => re.test(name))?.[1] ?? DEFAULT_GPU
  const card = NVIDIA.find(([re]) => re.test(name))
  if (!card) return DEFAULT_GPU
  return /laptop|mobile|max-q/.test(name) ? (card[2] ?? card[1] * 0.6) : card[1]
}

/** Cuántas veces más rápido lee que escribe un modelo denso, según dónde corre. */
const READ_FACTOR = { nvidia: 25, amd: 15, apple: 9, cpu: 4 } as const

const nice = (n: number): number => (n >= 100 ? Math.round(n / 10) * 10 : n >= 10 ? Math.round(n) : Math.max(0.5, Math.round(n * 2) / 2))

/** La velocidad que kywai calcula para un modelo en un equipo donde cabe. */
export function estimateSpeed(model: Pick<AdvisorModel, 'downloadGB' | 'active'>, hw: HardwareInfo, runsOn: 'gpu' | 'apple' | 'cpu'): ModelSpeed {
  const bandwidth = memoryBandwidth(hw, runsOn)
  // Mezcla de expertos: por cada token solo se lee una parte del modelo (con más saltos, así que se aprovecha peor).
  const perToken = model.downloadGB * (model.active ?? 1)
  const write = (bandwidth / perToken) * (model.active ? 0.45 : 0.75)
  const where = runsOn === 'gpu' ? (hw.gpu?.kind === 'amd' ? 'amd' : 'nvidia') : runsOn
  const read = write * READ_FACTOR[where] * (model.active ? 0.6 : 1)
  return { write: nice(write), read: nice(read) }
}

/**
 * Puntos que suma o quita la velocidad al elegir modelo (la inteligencia va de 0 a 100). Con 20 tokens por segundo al
 * escribir y 400 al leer se trabaja a gusto: por debajo pesa mucho, por encima ayuda cada vez menos y con un tope.
 */
export function speedPoints(s: ModelSpeed): number {
  const step = (v: number, ok: number, below: number, above: number, top: number): number => {
    const x = Math.log2(v / ok)
    return x < 0 ? x * below : Math.min(x * above, top)
  }
  return step(s.write, 20, 12, 5, 8) + step(s.read, 400, 4, 2, 4)
}
