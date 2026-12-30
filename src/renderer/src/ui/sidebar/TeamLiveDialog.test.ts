import { describe, expect, it } from 'vitest'
import type { TeamAgent } from '@shared/teamLive'
import { graphLayout, groupByPerson, overlaps } from './TeamLiveDialog'

const agent = (over: Partial<TeamAgent>): TeamAgent => ({
  agente: 'claude', nombre: 'Claude', estado: 'trabajando', accion: '', archivo: '', tarea: '', aviso: '',
  persona: { codigo: 'AAAA-BBBB', clave: 'AAAABBBB', nombre: 'Ana' }, mio: false, hace: 1, ...over
})

describe('overlaps', () => {
  it('avisa cuando dos agentes distintos tocan el mismo archivo', () => {
    const list = [agent({ archivo: 'src/pagos.ts' }), agent({ agente: 'gemini', archivo: 'src/pagos.ts', persona: { codigo: 'C', clave: 'CCCC', nombre: 'Marta' } })]
    expect(overlaps(list)).toEqual(['src/pagos.ts'])
  })
  it('un solo agente o archivos distintos no es un choque', () => {
    expect(overlaps([agent({ archivo: 'a.ts' }), agent({ agente: 'x', archivo: 'b.ts' })])).toEqual([])
    expect(overlaps([agent({ archivo: 'a.ts' })])).toEqual([])
    expect(overlaps([agent({ archivo: 'a.ts', estado: 'libre' }), agent({ agente: 'x', archivo: 'a.ts' })])).toEqual([])
  })
})

describe('groupByPerson', () => {
  it('junta los agentes de cada persona y pone primero los tuyos', () => {
    const marta = { codigo: 'C', clave: 'CCCC', nombre: 'Marta' }
    const groups = groupByPerson([agent({ persona: marta }), agent({ agente: 'codex', mio: true, persona: { codigo: 'Y', clave: 'YYYY', nombre: 'Yo' } }), agent({ agente: 'g', persona: marta })])
    expect(groups.map((g) => [g.nombre, g.agentes.length])).toEqual([['Yo', 1], ['Marta', 2]])
  })
})

describe('graphLayout', () => {
  const groups = (people: number, perPerson: number) =>
    groupByPerson(
      Array.from({ length: people }, (_, i) =>
        Array.from({ length: perPerson }, (_, j) =>
          agent({ agente: `a${j}`, mio: i === 0, persona: { codigo: `P${i}`, clave: `CLAVE${i}`, nombre: `Persona${i}` } })
        )
      ).flat()
    )

  it('ningún nodo se sale del recuadro, sea cual sea el número de personas y agentes', () => {
    for (let people = 0; people <= 6; people++) {
      for (let per = 1; per <= 6; per++) {
        const { people: placed, viewBox } = graphLayout(groups(people, per))
        const [x0, y0, w, h] = viewBox.split(' ').map(Number)
        const inside = (x: number, y: number, r: number) => x - r >= x0 && x + r <= x0 + w && y - r >= y0 && y + r <= y0 + h
        for (const p of placed) {
          expect(inside(p.x, p.y, 22), `persona ${people}x${per}`).toBe(true)
          for (const a of p.agents) expect(inside(a.x, a.y, 15), `agente ${people}x${per}`).toBe(true)
        }
        expect(w / h).toBeCloseTo(560 / 340, 2)
      }
    }
  })

  it('con una persona y un agente (el caso de la captura) el grafo queda centrado', () => {
    const { people, viewBox } = graphLayout(groups(1, 1))
    const [x0, , w] = viewBox.split(' ').map(Number)
    const left = 280 - 44 - x0
    const right = x0 + w - (people[0].agents[0].x + 15)
    expect(Math.abs(left - right)).toBeLessThan(1)
  })
})
