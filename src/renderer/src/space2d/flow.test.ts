import { describe, expect, it } from 'vitest'
import { DOCK, LEAD, flowColumns, flowLayout, flowPath } from './flow'

describe('escena Flujo del espacio 2D', () => {
  it('los que esperan a otro van en la columna siguiente', () => {
    const cols = flowColumns([{ id: 'a' }, { id: 'b', waitingFor: 'a' }, { id: 'c', waitingFor: 'b' }, { id: 'd', waitingFor: 'fuera' }])
    expect(cols).toEqual({ a: 0, b: 1, c: 2, d: 0 })
  })

  it('no se cuelga con esperas en círculo', () => {
    const cols = flowColumns([
      { id: 'a', waitingFor: 'b' },
      { id: 'b', waitingFor: 'a' }
    ])
    expect(Object.keys(cols)).toHaveLength(2)
  })

  it('todos tienen puesto dentro del panel y entre el coordinador y las entregas', () => {
    for (const [w, h] of [
      [1200, 680],
      [566, 756],
      [1600, 500]
    ])
      for (let n = 1; n <= 16; n++) {
        const team = Array.from({ length: n }, (_, i) => ({ id: `a${i}`, waitingFor: i % 3 === 2 ? `a${i - 1}` : undefined }))
        const l = flowLayout(team, w, h, Math.min(210, h * 0.26))
        expect(l.places).toHaveLength(n)
        for (const p of l.places) {
          expect(p.x).toBeGreaterThan(l.lead.x)
          // A la derecha queda dentro del panel; en paneles estrechos las entregas bajan debajo del coordinador.
          if (w >= 640) expect(p.x).toBeLessThan((l.dock.x / w) * 100)
          else expect(p.x).toBeLessThan(100)
          expect(p.y).toBeLessThanOrEqual(100)
          expect(p.y - ((Math.min(210, h * 0.26) + 52) * p.scale * 100) / h).toBeGreaterThan(0)
        }
        // Una línea por agente: del coordinador o del agente al que espera.
        expect(l.links).toHaveLength(n)
        expect(l.anchors[LEAD]).toBeDefined()
        expect(l.anchors[DOCK]).toBeDefined()
      }
  })

  it('en la misma columna, ninguno se pisa', () => {
    const team = Array.from({ length: 6 }, (_, i) => ({ id: `a${i}` }))
    const h = 680
    const l = flowLayout(team, 1200, h, 176)
    const byX = new Map<number, number[]>()
    for (const p of l.places) byX.set(Math.round(p.x), [...(byX.get(Math.round(p.x)) ?? []), p.y])
    for (const ys of byX.values()) {
      ys.sort((a, b) => a - b)
      for (let i = 1; i < ys.length; i++) expect(((ys[i] - ys[i - 1]) * h) / 100).toBeGreaterThanOrEqual((176 + 52) * l.places[0].scale)
    }
  })

  it('nadie se arrima a la cotorra ni se pisa con el de la columna de al lado', () => {
    for (const [w, h] of [
      [606, 850],
      [1200, 680],
      [1600, 900]
    ])
      for (const n of [3, 7, 9, 12]) {
        const sprite = Math.min(210, h * 0.26) * 0.64
        const leadW = Math.min(190, h * 0.24) * 0.8
        const team = Array.from({ length: n }, (_, i) => ({ id: `a${i}`, waitingFor: i % 3 === 2 ? `a${i - 1}` : undefined }))
        const l = flowLayout(team, w, h, sprite, 52, leadW)
        const leadRight = (l.lead.x / 100) * w + (leadW * l.lead.scale) / 2
        const xs = [...new Set(l.places.map((p) => Math.round((p.x / 100) * w)))].sort((a, b) => a - b)
        // El borde del primer puesto queda pasado la cotorra, con aire.
        expect(xs[0] - sprite * 0.55 * l.places[0].scale).toBeGreaterThan(leadRight + 60)
        // Entre columnas, más que el ancho de un puesto.
        for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(Math.max(sprite * 1.4 * l.places[0].scale, 96) - 1)
      }
  })

  it('las líneas salen del borde del puesto', () => {
    expect(flowPath({ x: 100, y: 100 }, { x: 400, y: 200 }, 40, 40).startsWith('M 140 100')).toBe(true)
  })

  it('las entregas y la cotorra no se salen del panel, ni en paneles estrechos', () => {
    for (const [w, h] of [
      [420, 730],
      [460, 730],
      [566, 756],
      [1200, 680]
    ])
      for (const n of [5, 9]) {
        const team = Array.from({ length: n }, (_, i) => ({ id: `a${i}`, waitingFor: i % 4 === 3 ? `a${i - 1}` : undefined }))
        const sprite = Math.min(210, h * 0.26) * 0.64
        const l = flowLayout(team, w, h, sprite, 52, 200)
        const dockHalf = Math.min(75, Math.max(45, w * 0.06))
        expect(l.dock.x - dockHalf).toBeGreaterThan(0)
        expect(l.dock.x + dockHalf).toBeLessThan(w)
        // La plataforma de la cotorra (200 px a escala 1) entera dentro por la izquierda.
        expect((l.lead.x / 100) * w - (200 * l.lead.scale) / 2).toBeGreaterThanOrEqual(0)
        for (const p of l.places) expect((p.x / 100) * w + Math.max(sprite * 0.55 * p.scale, 46)).toBeLessThanOrEqual(w)
      }
  })
})

