import { describe, expect, it } from 'vitest'
import type { TeamTask } from '@shared/teamTasks'
import { cardActions } from './TeamBoardPanel'

const task = (over: Partial<TeamTask>): TeamTask => ({
  id: 'abcdefghij', titulo: 'T', detalle: '', estado: 'por_hacer', creador: { codigo: '', clave: '', nombre: 'Ana' },
  asignado: null, agente: '', mia: false, reserva: 0, actualizado: 0, ...over
})

describe('cardActions', () => {
  it('una libre se toma; quien no escribe no puede nada', () => {
    expect(cardActions(task({}), true, false)).toEqual(['tomar'])
    expect(cardActions(task({}), false, true)).toEqual([])
  })
  it('lo mío en marcha se renueva, pasa a revisión, se da por hecho o se suelta', () => {
    expect(cardActions(task({ estado: 'en_marcha', mia: true }), true, false)).toEqual(['renovar', 'revision', 'hecho', 'soltar', 'borrar'])
  })
  it('lo de otra persona solo lo mueve el dueño', () => {
    expect(cardActions(task({ estado: 'en_marcha' }), true, false)).toEqual([])
    expect(cardActions(task({ estado: 'en_marcha' }), true, true)).toEqual(['revision', 'hecho', 'soltar', 'borrar'])
  })
})
