import { describe, expect, it } from 'vitest'
import type { Task } from './types'
import { hiloTeamOf } from './hilos'

const task = (o: Partial<Task>): Task => ({ id: o.title ?? 'x', projectId: 'p', runId: 'r2', title: 'x', description: '', agentId: 'codex', dependsOn: [], status: 'pending', difficulty: 'normal', createdAt: 2, artifactIds: [], ...o }) as Task

describe('hiloTeamOf', () => {
  it('cada agente con sus partes, quién revisa y por qué, solo de la última petición', () => {
    const team = hiloTeamOf([
      task({ title: 'Vieja', runId: 'r1', createdAt: 1, agentId: 'gemini' }),
      task({ title: 'Lógica', agentId: 'codex', status: 'running', verification: { by: 'claude', byName: 'Claude', status: 'passed', ok: true, fixes: 0 } as Task['verification'] }),
      task({ title: 'Datos', agentId: 'gemini', why: '«Datos» la hace Gemini: le queda más cuota' }),
      task({ title: 'Pruebas', agentId: 'codex' }),
      task({ title: '¿Dónde está?', agentId: 'claude', quick: true }),
      task({ title: 'Cancelada', agentId: 'hermes', status: 'cancelled' })
    ])
    expect(team).toEqual([
      { agentId: 'codex', parts: ['Lógica', 'Pruebas'], working: true, now: ['Lógica'], reviewer: 'claude' },
      { agentId: 'gemini', parts: ['Datos'], working: false, why: '«Datos» la hace Gemini: le queda más cuota' }
    ])
  })
  it('dice a quién sustituye el que tomó la parte de otro', () => {
    expect(hiloTeamOf([task({ title: 'Rust', agentId: 'codex-becario-1', passedFrom: 'nvidia', why: 'Era de NVIDIA y pasó a Codex' })])[0]).toMatchObject({ agentId: 'codex-becario-1', instead: 'nvidia' })
  })
  it('sin tareas no hay equipo', () => {
    expect(hiloTeamOf([])).toEqual([])
  })
})
