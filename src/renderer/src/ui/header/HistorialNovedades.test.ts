import { describe, expect, it } from 'vitest'
import type { PatchNote } from '@shared/patchNotes'
import { agruparPorDia } from './HistorialNovedades'

const nota = (id: string, fecha: string, tipo: PatchNote['tipo']): PatchNote => ({ id, fecha, tipo, titulo: { es: id } })

describe('agruparPorDia', () => {
  it('ordena los días de la más nueva a la más vieja y pone lo destacado primero dentro de cada día', () => {
    const dias = agruparPorDia([
      nota('a', '2026-12-01', 'arreglo'),
      nota('b', '2026-12-19', 'arreglo'),
      nota('c', '2026-12-19', 'destacado'),
      nota('d', '2026-12-10', 'mejora'),
      nota('e', '2026-12-19', 'mejora')
    ])
    expect(dias.map((d) => d.fecha)).toEqual(['2026-12-19', '2026-12-10', '2026-12-01'])
    expect(dias[0].notas.map((x) => x.id)).toEqual(['c', 'e', 'b'])
  })

  it('sin notas, sin días', () => {
    expect(agruparPorDia([])).toEqual([])
  })
})
