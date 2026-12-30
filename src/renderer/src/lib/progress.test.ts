import { describe, expect, it } from 'vitest'
import type { AgentRuntime } from '@shared/types'
import { actionLabel, liveAction, quietFor, quietText, reopenedText } from './progress'

describe('agente callado', () => {
  const rt = (activity: AgentRuntime['activity'], lastActivityAt?: number): AgentRuntime => ({ agentId: 'codex', activity, lastActivityAt }) as AgentRuntime
  it('dice cuánto lleva sin novedades mientras trabaja, a partir de 30 s', () => {
    expect(quietFor(rt('working', 1000), 1000 + 281_000)).toBe(281_000)
    expect(quietText(281_000)).toBe('Pensando o escribiendo algo largo · sin novedades desde hace 4 min')
    expect(quietText(45_000)).toBe('Pensando o escribiendo algo largo · sin novedades desde hace 45 s')
    expect(quietText(10_000)).toBeNull()
    // Parado o sin dato: no hay nada que contar.
    expect(quietFor(rt('idle', 1000), 999_999)).toBe(0)
    expect(quietFor(rt('working'), 999_999)).toBe(0)
  })
})

describe('qué hace el agente en vivo', () => {
  it('dice el archivo entero y hace cuánto', () => {
    const task = { lastActivity: 'Editando pagos.ts', lastActivityAt: 10_000, lastFile: 'src/pagos.ts' }
    expect(actionLabel(task)).toBe('Editando src/pagos.ts')
    expect(liveAction(task, 18_000)).toBe('Editando src/pagos.ts · hace 8 s')
    expect(liveAction(task, 10_000 + 125_000)).toBe('Editando src/pagos.ts · hace 2 min')
  })
  it('sin archivo o sin hora no inventa nada', () => {
    expect(liveAction({ lastActivity: 'Ejecutando un comando', lastActivityAt: 5_000 }, 7_000)).toBe('Ejecutando un comando · hace 2 s')
    expect(liveAction({ lastActivity: 'Editando a.ts, b.ts', lastFile: 'src/c.ts' }, 7_000)).toBe('Editando a.ts, b.ts')
    expect(liveAction({}, 7_000)).toBeNull()
  })
  it('el aviso de silencio nombra la última acción real', () => {
    expect(quietText(45_000, 'Editando src/pagos.ts')).toBe('Pensando o escribiendo algo largo · sin novedades desde hace 45 s · última acción: Editando src/pagos.ts')
    expect(quietText(10_000, 'Editando src/pagos.ts')).toBeNull()
  })
  it('una tarea «Lista» tocada de nuevo se ve reabierta', () => {
    expect(reopenedText({ reopened: { at: 1, file: 'src/pagos.ts', by: 7 } })).toBe('Reabierta: #7 volvió a tocar src/pagos.ts')
    expect(reopenedText({ reopened: { at: 1, file: 'src/pagos.ts' } })).toBe('Reabierta: se volvió a tocar src/pagos.ts')
    expect(reopenedText({})).toBeNull()
  })
})
