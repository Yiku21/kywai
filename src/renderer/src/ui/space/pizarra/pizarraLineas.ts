// Las líneas y flechas de kywai Colab con las opciones de Miro: recta, en codo o curva; grosor; continua, de rayas o de
// puntos; y la punta de cada extremo (nada, flecha, flecha abierta, círculo, rombo o barra). Todo va en `data` del objeto:
// trazado, grosor, estilo, inicio y fin. Una «flecha» sin `fin` lleva flecha al final, como siempre.

export const TRAZADOS = ['recta', 'codo', 'curva'] as const
export type Trazado = (typeof TRAZADOS)[number]
export const GROSORES = [1, 2, 3, 4, 6, 8, 12] as const
export const ESTILOS_LINEA = ['continua', 'rayas', 'puntos'] as const
export type EstiloLinea = (typeof ESTILOS_LINEA)[number]
export const PUNTAS = ['nada', 'flecha', 'abierta', 'circulo', 'rombo', 'barra'] as const
export type Punta = (typeof PUNTAS)[number]

type P = [number, number]

const deLista = <T extends string>(lista: readonly T[], v: unknown, defecto: T): T => ((lista as readonly unknown[]).includes(v) ? (v as T) : defecto)

/** Las opciones de una línea leídas de sus datos, con los valores de siempre si faltan. */
export function opcionesLinea(kind: string, d: Record<string, unknown>): { trazado: Trazado; grosor: number; estilo: EstiloLinea; inicio: Punta; fin: Punta } {
  const g = typeof d.grosor === 'number' && d.grosor > 0 && d.grosor <= 24 ? d.grosor : 2.5
  return {
    trazado: deLista(TRAZADOS, d.trazado, 'recta'),
    grosor: g,
    estilo: deLista(ESTILOS_LINEA, d.estilo, 'continua'),
    inicio: deLista(PUNTAS, d.inicio, 'nada'),
    fin: deLista(PUNTAS, d.fin, kind === 'line' ? 'nada' : 'flecha')
  }
}

/** El camino SVG de p1 a p2 y el ángulo con el que llega a cada extremo (hacia fuera de la línea). */
export function caminoLinea(a: P, b: P, trazado: Trazado): { d: string; angInicio: number; angFin: number } {
  const [x1, y1] = a
  const [x2, y2] = b
  const r = (n: number): number => Math.round(n * 10) / 10
  if (trazado === 'codo') {
    const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1)
    if (horizontal) {
      const mx = (x1 + x2) / 2
      return { d: `M${r(x1)},${r(y1)} H${r(mx)} V${r(y2)} H${r(x2)}`, angInicio: x2 >= x1 ? Math.PI : 0, angFin: x2 >= x1 ? 0 : Math.PI }
    }
    const my = (y1 + y2) / 2
    return { d: `M${r(x1)},${r(y1)} V${r(my)} H${r(x2)} V${r(y2)}`, angInicio: y2 >= y1 ? -Math.PI / 2 : Math.PI / 2, angFin: y2 >= y1 ? Math.PI / 2 : -Math.PI / 2 }
  }
  if (trazado === 'curva') {
    const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1)
    const k = horizontal ? (x2 - x1) / 2 : (y2 - y1) / 2
    const c1: P = horizontal ? [x1 + k, y1] : [x1, y1 + k]
    const c2: P = horizontal ? [x2 - k, y2] : [x2, y2 - k]
    const angFin = Math.atan2(y2 - c2[1], x2 - c2[0])
    const angInicio = Math.atan2(y1 - c1[1], x1 - c1[0])
    return { d: `M${r(x1)},${r(y1)} C${r(c1[0])},${r(c1[1])} ${r(c2[0])},${r(c2[1])} ${r(x2)},${r(y2)}`, angInicio: x1 === x2 && y1 === y2 ? 0 : angInicio, angFin: x1 === x2 && y1 === y2 ? 0 : angFin }
  }
  const ang = Math.atan2(y2 - y1, x2 - x1)
  return { d: `M${r(x1)},${r(y1)} L${r(x2)},${r(y2)}`, angInicio: ang + Math.PI, angFin: ang }
}

/** La punta dibujada hacia +x en el origen (luego se gira y se lleva al extremo). Tamaño según el grosor. */
export function puntaSvg(p: Punta, grosor: number): { d: string; relleno: boolean } | null {
  const L = 9 + grosor * 2.2
  const a = L * 0.45
  switch (p) {
    case 'flecha':
      return { d: `M0,0 L${-L},${-a} L${-L},${a} Z`, relleno: true }
    case 'abierta':
      return { d: `M${-L},${-a} L0,0 L${-L},${a}`, relleno: false }
    case 'circulo':
      return { d: `M${-a * 2},0 A${a} ${a} 0 1 1 0,0 A${a} ${a} 0 1 1 ${-a * 2},0 Z`, relleno: true }
    case 'rombo':
      return { d: `M0,0 L${-L * 0.6},${-a} L${-L * 1.2},0 L${-L * 0.6},${a} Z`, relleno: true }
    case 'barra':
      return { d: `M0,${-a} L0,${a}`, relleno: false }
    default:
      return null
  }
}

/** El patrón de rayas o puntos del trazo. */
export function rayasDe(estilo: EstiloLinea, grosor: number): string | undefined {
  if (estilo === 'rayas') return `${grosor * 4} ${grosor * 2.5}`
  if (estilo === 'puntos') return `0.01 ${grosor * 2.6}`
  return undefined
}
