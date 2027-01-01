import { describe, expect, it } from 'vitest'
import type { AgentConfig, InboxItem, Task } from './types'
import { equipoDeProyecto, type DatosDeEquipo } from './equipoProyecto'

const agente = (id: string, extra: Partial<AgentConfig> = {}): AgentConfig =>
  ({ id, name: id, provider: 'claude', model: '', modelLabel: '', color: '#207efe', stationId: 's', role: '', strengths: [], enabled: true, ...extra }) as AgentConfig
const tarea = (id: string, agentId: string, extra: Partial<Task> = {}): Task =>
  ({ id, projectId: 'p', runId: 'r', title: `Tarea ${id}`, description: '', agentId, dependsOn: [], status: 'done', difficulty: 'medium', createdAt: 1, artifactIds: [], ...extra }) as Task
const datos = (d: Partial<DatosDeEquipo>): DatosDeEquipo => ({
  agents: [], tasks: [], inbox: [], motivo: () => null, fuera: () => false, herramientas: () => ({ archivos: true, navegador: false, extensiones: [] }), relevo: () => null, ...d
})

describe('equipo del proyecto', () => {
  it('el papel sale de lo que cada uno hizo: construir, revisar y probar', () => {
    const e = equipoDeProyecto(datos({
      agents: [agente('codex'), agente('claude'), agente('gemini')],
      tasks: [
        tarea('1', 'codex', { verification: { by: 'claude', byName: 'Claude', status: 'passed', ok: true, fixes: 0 } as Task['verification'], skills: ['api', 'api'] }),
        tarea('2', 'gemini', { title: 'Escribir pruebas del carrito' })
      ]
    }))
    const de = (id: string) => e.miembros.find((m) => m.agentId === id)!
    expect(de('codex').papeles).toEqual(['build'])
    expect(de('codex').habilidades).toEqual(['api'])
    expect(de('claude').papeles).toEqual(['review'])
    expect(de('gemini').papeles).toEqual(['test'])
  })

  it('ordena por quién te necesita, quién trabaja, quién espera y quién está libre o no puede', () => {
    const e = equipoDeProyecto(datos({
      agents: ['libre', 'sinCuota', 'espera', 'trabaja', 'pregunta'].map((x) => agente(x)),
      tasks: [tarea('1', 'trabaja', { status: 'running' }), tarea('2', 'espera', { status: 'blocked' }), tarea('3', 'pregunta', { status: 'running' })],
      inbox: [{ id: 'i', kind: 'question', title: '¿Qué base de datos?', taskId: '3', actions: [], createdAt: 1 } as InboxItem, { id: 'j', kind: 'message', title: 'Hola', agentId: 'libre', actions: [], createdAt: 1 } as InboxItem],
      motivo: (a) => (a.id === 'sinCuota' ? 'Sin cuota' : null)
    }))
    expect(e.miembros.map((m) => [m.agentId, m.estado])).toEqual([['pregunta', 'needs'], ['trabaja', 'working'], ['espera', 'waiting'], ['libre', 'free'], ['sinCuota', 'off']])
    expect(e.miembros[0]!.que).toMatchObject({ title: '¿Qué base de datos?', inboxId: 'i' })
  })

  it('enseña los relevos y cuenta a los ayudantes con su agente', () => {
    const e = equipoDeProyecto(datos({
      agents: [agente('codex'), agente('claude')],
      tasks: [tarea('1', 'claude-becario-1', { assignedBy: 'claude', status: 'running', passedFrom: 'codex', why: 'Era de codex y pasó a claude: sin cuota', startedAt: 9 })],
      relevo: (a) => (a.id === 'claude' ? 'codex' : 'claude')
    }))
    expect(e.relevos).toEqual([{ taskId: '1', title: 'Tarea 1', from: 'codex', to: 'claude', at: 9, why: 'Era de codex y pasó a claude: sin cuota' }])
    expect(e.miembros[0]).toMatchObject({ agentId: 'claude', estado: 'working', relevo: 'codex' })
  })

  it('un plan por aprobar no es de ningún agente, pero también te espera', () => {
    const e = equipoDeProyecto(datos({
      agents: [agente('claude')],
      inbox: [{ id: 'p', kind: 'plan', title: 'Claude propone un plan', actions: [], createdAt: 1 } as InboxItem, { id: 'v', kind: 'plan', title: 'Viejo', actions: [], createdAt: 1, resolvedAt: 2 } as InboxItem]
    }))
    expect(e.avisos).toEqual([{ inboxId: 'p', title: 'Claude propone un plan' }])
    expect(e.miembros[0]!.estado).toBe('free')
  })
})
