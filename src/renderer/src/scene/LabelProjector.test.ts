import { describe, expect, it } from 'vitest'
import type { Anchor } from './anchors'
import { freeSpot } from './LabelProjector'

const anchor = (): Anchor => ({ el: null, obj: null, opacity: 1 }) as unknown as Anchor

describe('etiquetas del espacio 3D que no tapan a otros agentes', () => {
  it('sin nada delante se queda donde está', () => {
    expect(freeSpot({ a: anchor(), x: 100, y: 100, w: 120, h: 40 }, [])).toEqual({ x: 0, y: 0 })
  })

  it('no cuenta su propio cuerpo', () => {
    const a = anchor()
    expect(freeSpot({ a, x: 100, y: 100, w: 120, h: 40 }, [{ x0: 80, x1: 120, y0: 60, y1: 200, own: a }])).toEqual({ x: 0, y: 0 })
  })

  it('si tapa el cuerpo de otro agente, se aparta lo justo (a un lado si basta poco, si no, hacia arriba)', () => {
    const p = { a: anchor(), x: 100, y: 100, w: 120, h: 40 }
    // Cuerpo de otro un poco a la izquierda: basta apartarse a la derecha.
    const side = freeSpot(p, [{ x0: 20, x1: 60, y0: 70, y1: 200 }])
    expect(side.y).toBe(0)
    expect(side.x).toBeGreaterThan(0)
    // Cuerpo de otro justo debajo y ancho: sube por encima.
    const up = freeSpot(p, [{ x0: 0, x1: 400, y0: 80, y1: 200 }])
    expect(up.x).toBe(0)
    expect(100 - up.y).toBeLessThanOrEqual(80)
  })
})
