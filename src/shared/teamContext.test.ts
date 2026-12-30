import { describe, expect, it } from 'vitest'
import { describeTeamContext, parseTeamContext } from './teamContext'

const note = (over: Record<string, unknown> = {}) => ({
  id: 'abcdefghij', tipo: 'decision', titulo: 'Pagos', texto: 'Usamos Checkout', ruta: '', huella: '', estado: 'fijada',
  caducada: false, autor: { codigo: 'C', clave: 'K', nombre: 'Noa' }, mia: false, actualizado: 1, ...over
})

describe('teamContext', () => {
  it('parseTeamContext limpia lo que llega y no se fía de nada', () => {
    const ctx = parseTeamContext({ notas: [note(), note({ id: 'mal' }), note({ id: 'bbbbbbbbbb', estado: 'otro' }), note({ id: 'cccccccccc', huella: 'xyz' })], pendientes: -3 }, 9)
    expect(ctx.notas.map((n) => n.id)).toEqual(['abcdefghij', 'cccccccccc'])
    expect(ctx.notas[1].huella).toBe('')
    expect(ctx).toMatchObject({ pendientes: 0, agentes: true, recibido: 9 })
    expect(parseTeamContext(null, 1).notas).toEqual([])
  })

  it('describeTeamContext solo enseña lo fijado y avisa de lo caducado', () => {
    const ctx = parseTeamContext({ notas: [note(), note({ id: 'bbbbbbbbbb', estado: 'propuesta', titulo: 'Propuesta' }), note({ id: 'cccccccccc', titulo: 'Redondeo', ruta: 'src/pagos.ts', caducada: true })] }, 1)
    const lines = describeTeamContext(ctx)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('Decisión «Pagos», de Noa')
    expect(lines[1]).toContain('(archivo src/pagos.ts)')
    expect(lines[1]).toContain('CADUCADA')
  })
})
