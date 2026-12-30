// Escena «Flujo» del espacio 2D: el coordinador a la izquierda, cada agente en su puesto y, a la derecha, la caja de
// «Entregas». Los agentes que esperan el trabajo de otro van en la columna siguiente, unidos por una línea por la que
// viajan los sobres (los envíos reales entre agentes). Todo se calcula en píxeles del panel y se devuelve en % para
// colocar los botones, y en píxeles para dibujar las líneas.

export interface FlowAgent {
  id: string
  /** El agente cuyo trabajo espera, si espera a alguien del equipo. */
  waitingFor?: string
}

export interface FlowPlace {
  /** Pie del puesto, en % del panel (el botón se pinta encima de este punto). */
  x: number
  y: number
  scale: number
}

export interface FlowPoint {
  x: number
  y: number
}

export interface FlowLayout {
  lead: FlowPlace
  places: FlowPlace[]
  dock: FlowPoint
  /** Puntos de enganche de las líneas (px): el del coordinador, el de cada agente y el de las entregas. */
  anchors: Record<string, FlowPoint>
  /** Medio ancho del puesto (px) de cada uno, para que la línea salga del borde y no del centro. */
  half: Record<string, number>
  links: Array<[string, string]>
}

export const LEAD = 'lead'
export const DOCK = 'dock'

/** Columna lógica de cada agente: 0 si no espera a nadie del equipo; si espera, la de ese agente más uno (máx. 3). */
export function flowColumns(team: FlowAgent[]): Record<string, number> {
  const byId = new Map(team.map((a) => [a.id, a]))
  const out: Record<string, number> = {}
  const depth = (id: string, seen: Set<string>): number => {
    if (out[id] != null) return out[id]
    const wf = byId.get(id)?.waitingFor
    if (!wf || !byId.has(wf) || seen.has(wf)) return 0
    seen.add(id)
    return Math.min(3, depth(wf, seen) + 1)
  }
  for (const a of team) out[a.id] = depth(a.id, new Set([a.id]))
  return out
}

/** Aire mínimo (px) entre el dibujo del coordinador y la primera columna de agentes (más en paneles anchos). */
const leadGap = (w: number): number => Math.max(64, w * 0.07)

/**
 * Coloca el equipo. `sprite` es el alto del dibujo a escala 1, `label` el de la etiqueta (nombre y estado) y `leadW` el
 * ancho del coordinador (la cotorra o su plataforma, lo que sea más ancho). Se busca la mayor escala (hasta 1) a la que todos caben con aire entre
 * ellos: si una columna no cabe a lo alto se parte en dos, y las columnas tienen que caber a lo ancho entre el
 * coordinador y las entregas, sin arrimarse a la cotorra.
 */
export function flowLayout(team: FlowAgent[], w: number, h: number, sprite: number, label = 52, leadW = sprite * 0.9): FlowLayout {
  const cols = flowColumns(team)
  const plat = Math.min(38, Math.max(14, h * 0.046))
  const figure = sprite + plat + label
  const top = h * 0.06
  const bottom = h * 0.97
  const band = bottom - top
  // En paneles estrechos se aprovecha más el ancho (el coordinador y las entregas se arriman a los bordes).
  const narrow = w < 900
  // La cotorra y su plataforma (a su escala) no se salen por el borde izquierdo.
  const leadAt = (k: number): number => Math.max(w * (narrow ? 0.115 : 0.11), Math.min(w * 0.24, (leadW * Math.min(1, k * 1.15)) / 2 + 10))
  // La caja de «Entregas» (medio ancho como .dock en el CSS) entera dentro del panel. En paneles estrechos no cabe a la
  // derecha sin montarse en los agentes ni cortarse por el borde: allí baja debajo del coordinador, donde hay sitio.
  const dockHalf = Math.min(75, Math.max(45, w * 0.06))
  const dockBelow = w < 640
  const dockX = dockBelow ? 0 : Math.min(w * (narrow ? 0.915 : 0.9), w - dockHalf - 26)
  // La última columna, con su dibujo y su etiqueta, dentro del panel y antes de la caja de «Entregas».
  const colEdge = (k: number): number => Math.max(sprite * 0.6 * k, 50) + 8
  const right = (k: number): number =>
    dockBelow ? w - colEdge(k) : Math.min(w * (narrow ? 0.81 : 0.76), dockX - dockHalf - colEdge(k))
  // Ancho de una columna: el puesto con aire a los lados (antes iban casi pegados), y nunca menos que la etiqueta.
  const colMin = (k: number): number => Math.max(sprite * 1.4 * k, 96)
  // La primera columna empieza pasada la cotorra (su medio ancho a su escala, media columna y aire), no encima.
  const leftOf = (k: number): number => Math.max(w * (narrow ? 0.27 : 0.3), leadAt(k) + (leadW * Math.min(1, k * 1.15)) / 2 + colMin(k) / 2 + leadGap(w))
  // Alto de un agente con su etiqueta, que no baja de un tamaño que se lee (Space2D.module.css, --s2-label).
  const tall = (k: number): number => (sprite + plat) * k + label * Math.max(k, 0.78)

  // Columnas físicas para una escala: cada columna lógica partida en las que hagan falta para caber a lo alto.
  const split = (k: number, at: Record<string, number>): string[][] => {
    const logical = Math.max(0, ...Object.values(at)) + 1
    const cap = Math.max(1, Math.floor(band / (tall(k) * 1.15)))
    const out: string[][] = []
    for (let c = 0; c < logical; c++) {
      const ids = team.filter((a) => at[a.id] === c).map((a) => a.id)
      for (let i = 0; i < ids.length; i += cap) out.push(ids.slice(i, i + cap))
    }
    return out.filter((c) => c.length)
  }
  // Los centros de las columnas van de `left` a `right`: caben si entre centro y centro hay una columna entera.
  const fits = (k: number, phys: string[][]): boolean => (phys.length - 1) * colMin(k) <= right(k) - leftOf(k)
  // La mayor escala a la que caben todos: en paneles estrechos todo se hace más pequeño antes que montar la primera
  // columna sobre la cotorra o la última sobre las entregas.
  const scaleFor = (at: Record<string, number>): { k: number; phys: string[][]; ok: boolean } => {
    let k = 1
    let phys = split(k, at)
    while (k > 0.3 && !fits(k, phys)) {
      k *= 0.95
      phys = split(k, at)
    }
    return { k, phys, ok: fits(k, phys) }
  }
  let fit = scaleFor(cols)
  // Si las columnas de «espera a…» no caben a lo ancho (o los dejan diminutos), todos van en la misma columna lógica,
  // partida a lo alto: las líneas siguen uniendo a quien espera con quien le pasa el trabajo.
  if (!fit.ok || fit.k < 0.55) {
    const flat = Object.fromEntries(team.map((a) => [a.id, 0]))
    const alt = scaleFor(flat)
    if (alt.ok && (!fit.ok || alt.k > fit.k)) fit = alt
  }
  const { k, phys } = fit

  const places: Record<string, FlowPlace> = {}
  const anchors: Record<string, FlowPoint> = {}
  const half: Record<string, number> = {}
  const n = phys.length
  const end = right(k)
  const left = Math.min(leftOf(k), end)
  const leadX = leadAt(k)
  phys.forEach((ids, c) => {
    const x = n === 1 ? (left + end) / 2 : left + ((end - left) * c) / (n - 1)
    const slot = Math.min(band / ids.length, tall(k) * 1.4)
    const start = (top + bottom) / 2 - (slot * ids.length) / 2
    ids.forEach((id, i) => {
      const y = start + slot * (i + 1) - (slot - tall(k)) / 2
      places[id] = { x: (x / w) * 100, y: (y / h) * 100, scale: k }
      anchors[id] = { x, y: y - (label + plat * 0.6) * k }
      half[id] = sprite * 0.55 * k
    })
  })

  const kl = Math.min(1, k * 1.15)
  const leadY = Math.min(bottom, (top + bottom) / 2 + (figure * kl) / 2)
  anchors[LEAD] = { x: leadX, y: leadY - (label + plat * 0.6) * kl }
  half[LEAD] = Math.max(sprite * 0.55, leadW * 0.5) * kl
  const dock = dockBelow
    ? { x: Math.max(leadX, dockHalf + 12), y: Math.min(bottom - 50, Math.max(leadY + 110, (leadY + bottom) / 2)) }
    : { x: dockX, y: (top + bottom) / 2 }
  anchors[DOCK] = dock
  half[DOCK] = Math.min(80, w * 0.06)

  const ids = new Set(team.map((a) => a.id))
  const links: Array<[string, string]> = team.map((a) => [a.waitingFor && ids.has(a.waitingFor) && cols[a.id] > 0 ? a.waitingFor : LEAD, a.id])

  return {
    lead: { x: (leadX / w) * 100, y: (leadY / h) * 100, scale: kl },
    places: team.map((a) => places[a.id]),
    dock,
    anchors,
    half,
    links
  }
}

/** Camino de una línea: sale por la derecha de `a`, baja o sube por el medio y entra por la izquierda de `b`. */
export function flowPath(a: FlowPoint, b: FlowPoint, ha: number, hb: number): string {
  const sx = a.x + ha
  const ex = b.x - hb
  if (ex - sx < 24) {
    // Sin hueco a lo ancho (columnas partidas): curva suave de centro a centro.
    const my = Math.min(a.y, b.y) - 40
    return `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${my} ${b.x} ${b.y}`
  }
  const mx = (sx + ex) / 2
  const dy = b.y - a.y
  if (Math.abs(dy) < 2) return `M ${sx} ${a.y} H ${ex}`
  const r = Math.min(14, Math.abs(dy) / 2, (ex - sx) / 2)
  const sg = Math.sign(dy)
  return `M ${sx} ${a.y} H ${mx - r} Q ${mx} ${a.y} ${mx} ${a.y + sg * r} V ${b.y - sg * r} Q ${mx} ${b.y} ${mx + r} ${b.y} H ${ex}`
}
