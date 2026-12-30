// Pizarras: selección múltiple (cuadro de selección, alinear y distribuir). Sin interfaz: se prueba sola.
import type { PizarraItem } from '@shared/pizarraItems'

export interface Caja {
  x: number
  y: number
  w: number
  h: number
}

/** La caja de un objeto, normalizada (las líneas pueden tener ancho o alto negativos). */
export function cajaDe(it: Pick<PizarraItem, 'x' | 'y' | 'w' | 'h'>): Caja {
  return { x: Math.min(it.x, it.x + it.w), y: Math.min(it.y, it.y + it.h), w: Math.abs(it.w), h: Math.abs(it.h) }
}

/** La caja que envuelve a todos (null si no hay ninguno). */
export function cajaDeTodos(items: Array<Pick<PizarraItem, 'x' | 'y' | 'w' | 'h'>>): Caja | null {
  if (!items.length) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const it of items) {
    const c = cajaDe(it)
    x0 = Math.min(x0, c.x)
    y0 = Math.min(y0, c.y)
    x1 = Math.max(x1, c.x + c.w)
    y1 = Math.max(y1, c.y + c.h)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Los objetos que toca (o contiene) un cuadro de selección dibujado de una esquina a otra. */
export function enCuadro(items: PizarraItem[], a: { x: number; y: number }, b: { x: number; y: number }): string[] {
  const r: Caja = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
  return items
    .filter((it) => {
      const c = cajaDe(it)
      return c.x < r.x + r.w && c.x + c.w > r.x && c.y < r.y + r.h && c.y + c.h > r.y
    })
    .map((it) => it.id)
}

export type ModoAlinear = 'izquierda' | 'centro' | 'derecha' | 'arriba' | 'medio' | 'abajo'

/** Los cambios de posición para alinear los objetos con el conjunto (solo los que se mueven). Los bloqueados no se mueven. */
export function alinear(items: PizarraItem[], modo: ModoAlinear): Array<{ id: string; x: number; y: number }> {
  const caja = cajaDeTodos(items)
  if (!caja || items.length < 2) return []
  const cambios: Array<{ id: string; x: number; y: number }> = []
  for (const it of items) {
    if (it.locked) continue
    const c = cajaDe(it)
    let dx = 0
    let dy = 0
    if (modo === 'izquierda') dx = caja.x - c.x
    else if (modo === 'derecha') dx = caja.x + caja.w - (c.x + c.w)
    else if (modo === 'centro') dx = caja.x + caja.w / 2 - (c.x + c.w / 2)
    else if (modo === 'arriba') dy = caja.y - c.y
    else if (modo === 'abajo') dy = caja.y + caja.h - (c.y + c.h)
    else dy = caja.y + caja.h / 2 - (c.y + c.h / 2)
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) cambios.push({ id: it.id, x: Math.round((it.x + dx) * 10) / 10, y: Math.round((it.y + dy) * 10) / 10 })
  }
  return cambios
}

/** Reparte los objetos con el mismo hueco entre ellos (los dos de los extremos se quedan donde están). */
export function distribuir(items: PizarraItem[], eje: 'horizontal' | 'vertical'): Array<{ id: string; x: number; y: number }> {
  if (items.length < 3) return []
  const h = eje === 'horizontal'
  const orden = [...items].sort((a, b) => (h ? cajaDe(a).x - cajaDe(b).x : cajaDe(a).y - cajaDe(b).y))
  const primero = cajaDe(orden[0])
  const ultimo = cajaDe(orden[orden.length - 1])
  const inicio = h ? primero.x : primero.y
  const fin = h ? ultimo.x + ultimo.w : ultimo.y + ultimo.h
  const ocupado = orden.reduce((s, it) => s + (h ? cajaDe(it).w : cajaDe(it).h), 0)
  const hueco = (fin - inicio - ocupado) / (orden.length - 1)
  const cambios: Array<{ id: string; x: number; y: number }> = []
  let cursor = inicio
  for (const it of orden) {
    const c = cajaDe(it)
    const nuevo = cursor
    if (!it.locked) {
      const d = nuevo - (h ? c.x : c.y)
      if (Math.abs(d) > 0.01) cambios.push({ id: it.id, x: h ? Math.round((it.x + d) * 10) / 10 : it.x, y: h ? it.y : Math.round((it.y + d) * 10) / 10 })
    }
    cursor += (h ? c.w : c.h) + hueco
  }
  return cambios
}

export type Asa = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

/** Qué lados mueve cada asa: -1 el izquierdo o de arriba, 1 el derecho o de abajo, 0 ninguno. */
export const ASAS: Record<Asa, { sx: -1 | 0 | 1; sy: -1 | 0 | 1 }> = {
  nw: { sx: -1, sy: -1 }, n: { sx: 0, sy: -1 }, ne: { sx: 1, sy: -1 }, e: { sx: 1, sy: 0 },
  se: { sx: 1, sy: 1 }, s: { sx: 0, sy: 1 }, sw: { sx: -1, sy: 1 }, w: { sx: -1, sy: 0 }
}

/**
 * La caja nueva al arrastrar un asa hasta el punto `p` (del lienzo). El lado opuesto se queda quieto, también si el
 * objeto está girado. Con `proporcion`, las esquinas conservan el ancho/alto de antes.
 */
export function redimensionarCaja(
  it: { x: number; y: number; w: number; h: number; rotation: number },
  asa: Asa,
  p: { x: number; y: number },
  opciones: { proporcion?: boolean; minimo?: number } = {}
): { x: number; y: number; w: number; h: number } {
  const min = opciones.minimo ?? 24
  const { sx, sy } = ASAS[asa]
  const w0 = Math.abs(it.w)
  const h0 = Math.abs(it.h)
  const cx = it.x + w0 / 2
  const cy = it.y + h0 / 2
  const a = (it.rotation * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  // El punto, en el sistema del objeto (centrado y sin girar).
  const qx = (p.x - cx) * cos + (p.y - cy) * sin
  const qy = -(p.x - cx) * sin + (p.y - cy) * cos
  const ax = -sx * (w0 / 2)
  const ay = -sy * (h0 / 2)
  let w = sx === 0 ? w0 : Math.max(min, sx * (qx - ax))
  let h = sy === 0 ? h0 : Math.max(min, sy * (qy - ay))
  if (opciones.proporcion && sx !== 0 && sy !== 0 && w0 > 0 && h0 > 0) {
    const k = Math.max(w / w0, h / h0)
    w = Math.max(min, w0 * k)
    h = Math.max(min, h0 * k)
  }
  // El centro nuevo (en el sistema del objeto) deja el lado opuesto donde estaba.
  const lx = sx === 0 ? 0 : ax + (sx * w) / 2
  const ly = sy === 0 ? 0 : ay + (sy * h) / 2
  const ncx = cx + lx * cos - ly * sin
  const ncy = cy + lx * sin + ly * cos
  return { x: Math.round((ncx - w / 2) * 10) / 10, y: Math.round((ncy - h / 2) * 10) / 10, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10 }
}
