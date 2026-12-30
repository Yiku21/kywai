import { describe, expect, it } from 'vitest'
import { describeTeamTask, parseTeamBoard, tasksIn, type TeamTask } from './teamTasks'

const task = (over: Partial<TeamTask> = {}): TeamTask => ({
  id: 'abcdefghij', titulo: 'Pagos', detalle: '', estado: 'por_hacer', creador: { codigo: '', clave: '', nombre: 'Ana' },
  asignado: null, agente: '', mia: false, reserva: 0, actualizado: 0, ...over
})

describe('describeTeamTask', () => {
  it('dice quién la tiene y con qué agente', () => {
    expect(describeTeamTask(task())).toBe('[abcdefghij] «Pagos» — por hacer, libre')
    expect(describeTeamTask(task({ estado: 'en_marcha', asignado: { codigo: '', clave: '', nombre: 'Marta' }, agente: 'claude' }))).toContain('la tiene Marta con claude')
    expect(describeTeamTask(task({ estado: 'en_marcha', mia: true }))).toContain('la tienes tú')
  })
})

describe('parseTeamBoard', () => {
  it('acota lo largo y limita la reserva', () => {
    const b = parseTeamBoard({ tareas: [{ id: 'abcdefghij', titulo: 'x'.repeat(500), estado: 'en_marcha', reserva: 99999, creador: {}, asignado: { nombre: 'Z' } }] }, 1)
    expect(b.tareas[0].titulo).toHaveLength(120)
    expect(b.tareas[0].reserva).toBe(600)
    expect(b.tareas[0].asignado?.nombre).toBe('Z')
  })
  it('lo que no es una lista da un tablero vacío', () => {
    expect(parseTeamBoard(null, 1).tareas).toEqual([])
    expect(parseTeamBoard({ tareas: 'x' }, 1).tareas).toEqual([])
  })
  it('tasksIn separa por columna', () => {
    const b = { tareas: [task(), task({ id: 'bbbbbbbbbb', estado: 'hecho' })], recibido: 0 }
    expect(tasksIn(b, 'hecho').map((t) => t.id)).toEqual(['bbbbbbbbbb'])
  })
})
