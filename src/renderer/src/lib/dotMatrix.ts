/**
 * Cargas de puntos de kywai: una rejilla de puntos donde cada punto se enciende con un pequeño retraso según su sitio.
 * Aquí solo está la parte pura (qué puntos hay y cuándo se enciende cada uno); el dibujo con CSS está en
 * ui/common/DotMatrix.tsx. Idea inspirada en las «dot matrix loaders»; el código es propio.
 */

/** Los dibujos. Cada agente tiene el suyo (ver `patternFor`) para distinguir de un vistazo quién trabaja. */
export type DotPattern =
  | 'spiral' // espiral hacia el centro: pensando
  | 'sweep' // barrido en diagonal
  | 'rain' // lluvia por columnas
  | 'ring' // ondas desde el centro: hablando
  | 'snake' // serpiente fila a fila
  | 'wave' // ecualizador: te escucha
  | 'breathe' // respira despacio: lista
  | 'logo' // la palabra kywai
  | 'check' // un ✓ con brillo: terminado

export interface Dot {
  /** Momento del ciclo en que se enciende (0…1). */
  k: number
  /** Para dibujos con forma (el logo): si el punto forma parte del dibujo. */
  on: boolean
}

export interface DotGrid {
  cols: number
  rows: number
  dots: Dot[]
}

/** Letras de 5 de alto para «kywai» (la i, de una columna). */
const LETTERS: Record<string, string[]> = {
  k: ['10010', '10100', '11000', '10100', '10010'],
  y: ['10001', '01010', '00100', '00100', '00100'],
  w: ['10001', '10001', '10101', '10101', '01010'],
  a: ['01110', '10001', '11111', '10001', '10001'],
  i: ['1', '1', '1', '1', '1']
}

/** Un ✓ en 5×5. */
const CHECK = ['00000', '00001', '00010', '10100', '01000']

/** La palabra kywai en puntos, con dos columnas de aire entre letras. */
export function logoRows(): string[] {
  const word = ['k', 'y', 'w', 'a', 'i']
  return [0, 1, 2, 3, 4].map((r) => word.map((ch) => LETTERS[ch][r]).join('00'))
}

/** Orden de cada casilla en una espiral desde fuera hacia el centro (0 = esquina de arriba a la izquierda). */
function spiralOrder(n: number): number[] {
  const order = new Array<number>(n * n).fill(0)
  let top = 0
  let left = 0
  let bottom = n - 1
  let right = n - 1
  let i = 0
  while (top <= bottom && left <= right) {
    for (let x = left; x <= right; x++) order[top * n + x] = i++
    top++
    for (let y = top; y <= bottom; y++) order[y * n + right] = i++
    right--
    if (top <= bottom) {
      for (let x = right; x >= left; x--) order[bottom * n + x] = i++
      bottom--
    }
    if (left <= right) {
      for (let y = bottom; y >= top; y--) order[y * n + left] = i++
      left++
    }
  }
  return order
}

const RAIN_OFFSET = [0.1, 0.55, 0.3, 0.8, 0.45, 0.7, 0.2]

/** La rejilla de un dibujo: tamaño y retraso de cada punto. `size` es el lado (los cuadrados) y se ignora en el logo. */
export function dotGrid(pattern: DotPattern, size = 5): DotGrid {
  if (pattern === 'check') {
    const dots: Dot[] = []
    CHECK.forEach((row, y) => [...row].forEach((c, x) => dots.push({ k: (x + y) / 10, on: c === '1' })))
    return { cols: 5, rows: 5, dots }
  }
  if (pattern === 'logo') {
    const rows = logoRows()
    const cols = rows[0].length
    const dots: Dot[] = []
    rows.forEach((row) => [...row].forEach((c, x) => dots.push({ k: x / cols, on: c === '1' })))
    return { cols, rows: rows.length, dots }
  }
  const n = Math.max(3, Math.round(size))
  const c = (n - 1) / 2
  const spiral = pattern === 'spiral' ? spiralOrder(n) : []
  const dots: Dot[] = []
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - c, y - c) / (c || 1)
      let k: number
      switch (pattern) {
        case 'spiral':
          k = spiral[y * n + x] / (n * n)
          break
        case 'sweep':
          k = (x + y) / (2 * (n - 1))
          break
        case 'rain':
          k = (y / n) * 0.6 + RAIN_OFFSET[x % RAIN_OFFSET.length]
          break
        case 'ring':
        case 'breathe':
          k = r * 0.5
          break
        case 'snake':
          k = (y * n + (y % 2 ? n - 1 - x : x)) / (n * n)
          break
        case 'wave':
          k = x / n + (Math.abs(y - c) / n) * 0.35
          break
        default:
          k = 0
      }
      dots.push({ k: Math.round((k % 1) * 1000) / 1000, on: true })
    }
  }
  return { cols: n, rows: n, dots }
}

const AGENT_PATTERNS: DotPattern[] = ['spiral', 'sweep', 'rain', 'snake', 'ring']

/** El dibujo de cada agente: siempre el mismo para el mismo agente; Hermes (y quien coordina) piensa en espiral. */
export function patternFor(agentId: string | undefined): DotPattern {
  if (!agentId || agentId === 'hermes') return 'spiral'
  let h = 0
  for (const ch of agentId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AGENT_PATTERNS[h % AGENT_PATTERNS.length]
}
