import { describe, expect, it } from 'vitest'
import type { AgentRuntime, Task } from '@shared/types'
import { effectiveRuntime, effectiveRuntimes } from './agentBusy'

const task = (id: string, agentId: string, status: Task['status'], extra: Partial<Task> = {}): Task => ({
  id, projectId: 'p', runId: 'r', title: id, description: '', agentId, dependsOn: [], status, difficulty: 'medium', createdAt: 1, artifactIds: [], ...extra
})
const rt = (agentId: string, activity: AgentRuntime['activity'], extra: Partial<AgentRuntime> = {}): AgentRuntime => ({ agentId, activity, location: 'station', ...extra })

describe('lo que de verdad hace un agente en el espacio', () => {
  it('libre en el servidor pero con su tarea en marcha (kywai monta el vídeo): trabajando, con lo último que hace', () => {
    const tasks = { v: task('v', 'claude', 'running', { startedAt: 5, lastActivity: 'Montando los planos' }) }
    const out = effectiveRuntime('claude', rt('claude', 'idle', { lastActivity: 'Montando el vídeo' }), tasks)
    expect(out).toMatchObject({ activity: 'working', taskId: 'v', lastActivity: 'Montando los planos' })
  })

  it('sin ficha de estado todavía (mensaje directo recién llegado) también cuenta', () => {
    expect(effectiveRuntime('nvidia', undefined, { d: task('d', 'nvidia', 'running') })?.activity).toBe('working')
  })

  it('no toca lo que dice el servidor si ya está ocupado, esperando, con error o apagado', () => {
    const tasks = { v: task('v', 'claude', 'running') }
    for (const a of ['thinking', 'working', 'waiting', 'error', 'offline'] as const) {
      const r = rt('claude', a)
      expect(effectiveRuntime('claude', r, tasks)).toBe(r)
    }
  })

  it('libre de verdad (tareas hechas, pendientes o de otro) se queda libre', () => {
    const r = rt('claude', 'idle')
    const tasks = { a: task('a', 'claude', 'done'), b: task('b', 'claude', 'pending'), c: task('c', 'codex', 'running') }
    expect(effectiveRuntime('claude', r, tasks)).toBe(r)
  })

  it('para todo el equipo, los que no cambian siguen siendo el mismo objeto', () => {
    const runtimes = { claude: rt('claude', 'idle'), codex: rt('codex', 'working') }
    expect(effectiveRuntimes(runtimes, {})).toBe(runtimes)
    const out = effectiveRuntimes(runtimes, { v: task('v', 'claude', 'running') })
    expect(out.claude.activity).toBe('working')
    expect(out.codex).toBe(runtimes.codex)
  })
})
