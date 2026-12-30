import { describe, expect, it } from 'vitest'
import { mascotMoodFor, type MascotTask } from './mascot'

const run = (phase?: MascotTask['phase']): MascotTask => ({ status: 'running', phase })
const done: MascotTask = { status: 'done' }

describe('pegatina del coordinador', () => {
  it('saluda en la primera respuesta y descansa en las demás', () => {
    expect(mascotMoodFor({ tasks: [], first: true })).toBe('saluda')
    expect(mascotMoodFor({ tasks: [] })).toBe('reposo')
  })

  it('piensa mientras escribe el plan', () => {
    expect(mascotMoodFor({ tasks: [], typing: true })).toBe('piensa')
  })

  it('pide el visto bueno del plan y avisa cuando te necesita', () => {
    expect(mascotMoodFor({ tasks: [], proposalPending: true })).toBe('pulgar')
    expect(mascotMoodFor({ tasks: [], asksYou: true })).toBe('te-necesita')
    expect(mascotMoodFor({ tasks: [run(), { status: 'running', needsYou: true }] })).toBe('te-necesita')
    expect(mascotMoodFor({ tasks: [], error: true })).toBe('te-necesita')
  })

  it('coordina, revisa y espera según las tareas', () => {
    expect(mascotMoodFor({ tasks: [run('work'), done] })).toBe('coordina')
    expect(mascotMoodFor({ tasks: [run('verify'), done] })).toBe('revisa')
    expect(mascotMoodFor({ tasks: [{ status: 'pending' }, done] })).toBe('duerme')
  })

  it('entrega al terminar y celebra con la respuesta final', () => {
    expect(mascotMoodFor({ tasks: [done, done] })).toBe('entrega')
    expect(mascotMoodFor({ tasks: [done], finalAnswer: true })).toBe('celebra')
    expect(mascotMoodFor({ tasks: [done, { status: 'failed' }] })).toBe('te-necesita')
    expect(mascotMoodFor({ tasks: [], afterFinishedPlan: true })).toBe('celebra')
  })

  it('no celebra una respuesta negativa: pone cara de «lo siento»', () => {
    expect(mascotMoodFor({ tasks: [], afterFinishedPlan: true, tone: 'negativa' })).toBe('lo-siento')
    expect(mascotMoodFor({ tasks: [done], finalAnswer: true, tone: 'negativa' })).toBe('lo-siento')
    expect(mascotMoodFor({ tasks: [], tone: 'negativa' })).toBe('lo-siento')
    // Lo que pide algo o sigue trabajando no cambia.
    expect(mascotMoodFor({ tasks: [], asksYou: true, tone: 'negativa' })).toBe('te-necesita')
    expect(mascotMoodFor({ tasks: [run('work')], tone: 'negativa' })).toBe('coordina')
    expect(mascotMoodFor({ tasks: [], afterFinishedPlan: true, tone: 'neutra' })).toBe('celebra')
  })
})
