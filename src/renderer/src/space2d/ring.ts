// «Mesa de ideas» con su ilustración: los agentes en corro sobre el papel, cada uno en su hoja, que aparece cuando entra
// el agente. La libreta (el coordinador) y la bandeja de sobres (las entregas) vienen pintadas en el fondo, así que sus
// sitios se sacan de la imagen, igual que la recorta el CSS (object-fit: cover, pegada abajo).
import { DOCK, LEAD, type FlowAgent, type FlowLayout, type FlowPoint } from './flow'

/** Dónde está cada cosa en la ilustración, en píxeles de la imagen. */
export interface SceneMap {
  w: number
  h: number
  lead: FlowPoint
  dock: FlowPoint
  /** Centro y radios del corro de hojas. */
  center: FlowPoint
  rx: number
  ry: number
  /** Ancho y alto de una hoja. */
  card: { w: number; h: number }
}

export const MESA_MAP: SceneMap = {
  w: 1672,
  h: 941,
  lead: { x: 165, y: 462 },
  dock: { x: 1517, y: 452 },
  center: { x: 842, y: 467 },
  rx: 450,
  ry: 335,
  card: { w: 245, h: 199 }
}

export interface RingLayout extends FlowLayout {
  /** La hoja de cada agente: centro y ancho en píxeles del panel. */
  cards: Array<{ x: number; y: number; w: number }>
}

/** Un punto de la imagen en píxeles del panel (como la recorta object-fit: cover con la imagen pegada abajo). */
export function coverPoint(p: FlowPoint, map: SceneMap, w: number, h: number): FlowPoint {
  const s = Math.max(w / map.w, h / map.h)
  return { x: (w - map.w * s) / 2 + p.x * s, y: h - map.h * s + p.y * s }
}

export function ringLayout(team: FlowAgent[], w: number, h: number, sprite: number, map: SceneMap = MESA_MAP, leadW = sprite * 0.9): RingLayout {
  const s = Math.max(w / map.w, h / map.h)
  const inside = (p: FlowPoint, mx: number, my: number): FlowPoint => ({ x: Math.min(w - mx, Math.max(mx, p.x)), y: Math.min(h - my, Math.max(my, p.y)) })
  const c = inside(coverPoint(map.center, map, w, h), w * 0.3, h * 0.3)
  const ry = Math.min(map.ry * s, h * 0.34)
  const n = team.length
  const lead = inside(coverPoint(map.lead, map, w, h), w * 0.08, h * 0.2)
  // El corro no se mete encima de la cotorra: su hoja de más a la izquierda empieza pasada la cotorra, con aire.
  const roomy = (r: number): number => {
    const per = Math.PI * (3 * (r + ry) - Math.sqrt((3 * r + ry) * (r + 3 * ry)))
    return Math.min(map.card.w * s, w * 0.15, n ? (per / n) * 0.82 : Infinity)
  }
  let rx = Math.min(map.rx * s, w * 0.36)
  // La cotorra se dibuja a su escala (kl, como abajo): su medio ancho de verdad, no el de escala 1.
  const leadHalf = (r: number): number => (leadW * Math.min(1, ((roomy(r) * (map.card.h / map.card.w) * 0.55) / sprite) * 1.7)) / 2
  for (let i = 0; i < 4; i++) rx = Math.max(w * 0.22, Math.min(rx, c.x - (lead.x + leadHalf(rx) + roomy(rx) / 2 + Math.max(48, w * 0.05))))
  // Con muchos agentes las hojas se encogen para no pisarse (el perímetro del corro se reparte entre todos).
  const cardW = roomy(rx)
  const cardH = cardW * (map.card.h / map.card.w)
  // El personaje va dibujado DENTRO de su hoja: cabe entero en ella, sin salirse por arriba ni por los lados.
  const k = Math.min(1, (cardH * 0.55) / sprite)
  const label = 52

  const places: FlowLayout['places'] = []
  const cards: RingLayout['cards'] = []
  const anchors: Record<string, FlowPoint> = {}
  const half: Record<string, number> = {}
  team.forEach((a, i) => {
    // Desde arriba a la izquierda, en el sentido de las agujas del reloj.
    const t = -Math.PI * 0.62 + (2 * Math.PI * i) / Math.max(1, n)
    const x = c.x + rx * Math.cos(t)
    const y = c.y + ry * Math.sin(t)
    cards.push({ x, y, w: cardW })
    // Los pies cerca del borde de abajo de la hoja; la etiqueta, debajo de la hoja.
    const feet = y + cardH * 0.39
    // La etiqueta no baja de un tamaño que se lee (como en Space2D.module.css, --s2-label).
    places.push({ x: (x / w) * 100, y: ((feet + label * Math.max(k, 0.78)) / h) * 100, scale: k })
    anchors[a.id] = { x, y }
    half[a.id] = cardW / 2
  })

  const dock = inside(coverPoint(map.dock, map, w, h), w * 0.07, h * 0.15)
  const kl = Math.min(1, k * 1.7)
  anchors[LEAD] = lead
  half[LEAD] = 40 * kl
  anchors[DOCK] = dock
  half[DOCK] = 50
  const ids = new Set(team.map((a) => a.id))
  const links: Array<[string, string]> = team.map((a) => [a.waitingFor && ids.has(a.waitingFor) && a.waitingFor !== a.id ? a.waitingFor : LEAD, a.id])
  return {
    lead: { x: (lead.x / w) * 100, y: ((lead.y + sprite * 0.45 * kl + label * kl) / h) * 100, scale: kl },
    places,
    dock,
    anchors,
    half,
    links,
    cards
  }
}

/** Un hilo entre dos puntos: una curva que cuelga un poco, como un hilo rojo de verdad. */
export function threadPath(a: FlowPoint, b: FlowPoint): string {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2 + Math.min(60, Math.hypot(b.x - a.x, b.y - a.y) * 0.12)
  return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`
}
