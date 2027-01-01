// Metal líquido del botón de enviar (ui/left/MetalLiquido.tsx). El botón ya es un degradado metálico (--af-accent); aquí
// se vuelve a pintar ese mismo degradado sobre una superficie que se abomba bajo el cursor: cada punto refleja el tono que
// le toca según la pendiente, así que el reflejo se dobla como en una gota de mercurio. Parte pura, sin DOM.

export type Rgb = [number, number, number]

export interface Metal {
  /** Hacia dónde va el degradado, en grados de CSS (180 = de arriba abajo). */
  angulo: number
  /** Los tonos del degradado, de 0 a 1 en `TONOS` pasos. */
  tonos: Rgb[]
}

export const TONOS = 128

function rgbDe(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

/** Lee `linear-gradient(180deg, #rrggbb 0%, …)`. Si el acento no es así, null: el botón se queda como está. */
export function leeMetal(css: string): Metal | null {
  const angulo = /linear-gradient\(\s*(-?[\d.]+)deg/i.exec(css)
  const paradas = [...css.matchAll(/(#[0-9a-f]{6})\s+([\d.]+)%/gi)].map((m) => ({ c: rgbDe(m[1]), p: Number(m[2]) / 100 }))
  if (!angulo || paradas.length < 2) return null
  const tonos: Rgb[] = []
  for (let i = 0; i < TONOS; i++) {
    const p = i / (TONOS - 1)
    const b = paradas.findIndex((x) => x.p >= p)
    const hasta = paradas[b < 0 ? paradas.length - 1 : b]
    const desde = paradas[Math.max(0, (b < 0 ? paradas.length : b) - 1)]
    const k = hasta.p > desde.p ? (Math.min(p, hasta.p) - desde.p) / (hasta.p - desde.p) : 0
    tonos.push([0, 1, 2].map((j) => desde.c[j] + (hasta.c[j] - desde.c[j]) * k) as Rgb)
  }
  return { angulo: Number(angulo[1]), tonos }
}

export function luminancia([r, g, b]: Rgb): number {
  const lin = (v: number): number => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contraste(a: Rgb, b: Rgb): number {
  const x = luminancia(a)
  const y = luminancia(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export interface Gota {
  /** Centro del bulto, con el botón de -1 a 1. */
  x: number
  y: number
  /** Cuánto se nota, de 0 (el botón de siempre) a 1. */
  fuerza: number
}

/** Donde va la flecha (con el botón de -1 a 1): ahí el brillo no puede taparla. */
export const ZONA_FLECHA = 0.5
/** Lo ancha que es la gota. */
const ANCHO_GOTA = 0.55
/** Contraste mínimo de la flecha con el metal que tiene detrás. */
export const CONTRASTE_MIN = 3.2

/** El tono del propio metal donde mejor se lee la tinta: hacia ese se oscurece (o se aclara), sin ensuciar el color. */
export function tonoHondo(tonos: Rgb[], tinta: Rgb): Rgb {
  return tonos.reduce((m, c) => (contraste(c, tinta) > contraste(m, tinta) ? c : m))
}

/** Acerca un tono al más hondo del metal hasta que la tinta se lea encima. */
function legible(c: Rgb, tinta: Rgb, hondo: Rgb): Rgb {
  if (contraste(c, tinta) >= CONTRASTE_MIN) return c
  let a = 0
  let b = 1
  const en = (k: number): Rgb => c.map((v, j) => v + (hondo[j] - v) * k) as Rgb
  for (let i = 0; i < 6; i++) {
    const m = (a + b) / 2
    if (contraste(en(m), tinta) >= CONTRASTE_MIN) b = m
    else a = m
  }
  return en(b)
}

/** Los mismos tonos, pero ninguno se come la flecha. Se calcula una vez por acento, no en cada fotograma. */
export function tonosLegibles(tonos: Rgb[], tinta: Rgb): Rgb[] {
  const hondo = tonoHondo(tonos, tinta)
  return tonos.map((c) => legible(c, tinta, hondo))
}

const suave = (a: number, b: number, v: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** Pinta el botón (`lado`×`lado`, RGBA) con la gota en su sitio. */
export function pintaMetal(px: Uint8ClampedArray, lado: number, metal: Metal, seguros: Rgb[], gota: Gota, hondo: Rgb): void {
  const rad = (metal.angulo * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const largo = Math.abs(dx) + Math.abs(dy)
  const f = Math.min(1, Math.max(0, gota.fuerza))
  let i = 0
  for (let py = 0; py < lado; py++) {
    const y = ((py + 0.5) / lado) * 2 - 1
    for (let pxl = 0; pxl < lado; pxl++, i += 4) {
      const x = ((pxl + 0.5) / lado) * 2 - 1
      // El bulto: una campana; su pendiente inclina el reflejo.
      const gx = x - gota.x
      const gy = y - gota.y
      const alto = f * Math.exp(-(gx * gx + gy * gy) / ANCHO_GOTA)
      const pendX = gx * alto * 2.2
      const pendY = gy * alto * 2.2
      // Lo que refleja cada punto: su sitio en el degradado, corrido por la pendiente.
      const t = 0.5 + ((x - pendX) * dx + (y - pendY) * dy) / (2 * largo)
      const n = Math.round(Math.min(1, Math.max(0, t)) * (TONOS - 1))
      const libre = metal.tonos[n]
      const seguro = seguros[n]
      const flecha = f * (1 - suave(ZONA_FLECHA, 0.95, Math.hypot(x, y)))
      // El brillo de la gota: donde su superficie mira a la luz, arriba a la izquierda. La cara de abajo queda en sombra.
      const norma = Math.sqrt(pendX * pendX + pendY * pendY + 1)
      const mira = (-0.36 * pendX - 0.62 * pendY + 0.7) / norma
      const luz = f * 0.85 * suave(0.88, 0.995, mira) * (1 - flecha)
      const sombra = f * 0.55 * suave(0.62, 0.1, mira)
      for (let j = 0; j < 3; j++) {
        let v = libre[j] + (seguro[j] - libre[j]) * flecha
        v += (hondo[j] - v) * sombra
        v += (255 - v) * luz
        px[i + j] = v
      }
      px[i + 3] = 255
    }
  }
}
