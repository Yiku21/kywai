// La portada de cada pizarra en la lista de kywai Colab: un dibujo abstracto (notas y una flecha) que sale del id, así
// cada pizarra tiene siempre la suya y se distinguen de un vistazo. Es decoración, no el contenido real del lienzo.

export interface NotaPortada {
  x: number
  y: number
  w: number
  h: number
  /** 0 = cobre, 1 = arena, 2 = grafito claro. */
  tono: 0 | 1 | 2
  giro: number
}

export interface Portada {
  notas: NotaPortada[]
  /** Flecha curva entre la primera y la última nota: [x1, y1, cx, cy, x2, y2] en un lienzo de 240×120. */
  flecha: [number, number, number, number, number, number]
}

/** Un número pseudoaleatorio estable a partir de un texto (FNV-1a + xorshift). */
function semilla(texto: string): () => number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let s = h >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

/** La portada de una pizarra (lienzo de 240×120): de 4 a 6 notas repartidas en columnas, sin salirse del borde. */
export function portadaDe(id: string): Portada {
  const r = semilla(id)
  const n = 4 + Math.floor(r() * 3)
  const ancho = 240 / n
  const notas: NotaPortada[] = []
  for (let i = 0; i < n; i++) {
    const w = 26 + Math.round(r() * 12)
    const h = 24 + Math.round(r() * 14)
    const x = Math.round(i * ancho + (ancho - w) * r())
    const y = Math.round(14 + (120 - 28 - h) * r())
    notas.push({ x: Math.max(6, Math.min(234 - w, x)), y, w, h, tono: Math.floor(r() * 3) as 0 | 1 | 2, giro: Math.round((r() - 0.5) * 10) })
  }
  const a = notas[0]
  const b = notas[notas.length - 1]
  const x1 = a.x + a.w
  const y1 = a.y + a.h / 2
  const x2 = b.x
  const y2 = b.y + b.h / 2
  const flecha: Portada['flecha'] = [x1, y1, Math.round((x1 + x2) / 2), r() < 0.5 ? 8 : 112, x2, y2]
  return { notas, flecha }
}
