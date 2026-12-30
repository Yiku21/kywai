import { describe, expect, it } from 'vitest'
import type { ProjectSummary, Routine, Task } from '@shared/types'
import { buildDayBrief, endOfDay, routinesToday, tasksSince } from './dayBrief'

const at = (h: number, m = 0): number => new Date(2026, 10, 22, h, m).getTime()
const project = (id: string, updatedAt: number): ProjectSummary => ({ id, name: `Proyecto ${id}`, dir: `/p/${id}`, createdAt: 0, updatedAt })
const routine = (over: Partial<Routine>): Routine => ({
  id: 'r1', name: 'Informe', request: 'Haz el informe', enabled: true, trigger: { type: 'daily', time: '18:00' },
  createdAt: at(1), updatedAt: at(1), scheduleFrom: at(1), runs: [], ...over
})
const task = (over: Partial<Task>): Task => ({
  id: 't', projectId: 'a', runId: 'r', title: 'Tarea', description: '', agentId: 'claude', dependsOn: [], status: 'done',
  difficulty: 'medium', createdAt: 0, artifactIds: [], ...over
}) as Task

describe('Tu día', () => {
  it('el día acaba a las 23:59 de la hora local', () => {
    expect(new Date(endOfDay(at(9))).getHours()).toBe(23)
  })

  it('solo cuenta las rutinas activas que se lanzan de aquí al final del día', () => {
    const p = project('a', at(8))
    const list = routinesToday(p, [
      routine({ id: '1', name: 'Hoy' }),
      routine({ id: '2', name: 'Apagada', enabled: false }),
      routine({ id: '3', name: 'Webhook', trigger: { type: 'webhook' } as Routine['trigger'] }),
      routine({ id: '4', name: 'Mañana', trigger: { type: 'once', date: '2026-11-23', time: '09:00' } })
    ], at(9))
    expect(list.map((r) => r.name)).toEqual(['Hoy'])
    expect(new Date(list[0].at).getHours()).toBe(18)
    expect(list[0]).toMatchObject({ projectId: 'a', projectName: 'Proyecto a' })
  })

  it('«mientras no estabas» son las tareas acabadas después de la última visita, la más reciente primero', () => {
    const list = tasksSince(project('a', at(9)), {
      tasks: [
        task({ title: 'Antes', finishedAt: at(6) }),
        task({ title: 'Bien', finishedAt: at(8) }),
        task({ title: 'Mal', status: 'failed', finishedAt: at(8, 30) }),
        task({ title: 'En marcha', status: 'running' })
      ]
    }, at(7))
    expect(list.map((t) => [t.title, t.ok])).toEqual([['Mal', false], ['Bien', true]])
  })

  it('junta todos los proyectos, no abre los que no tienen novedades y dice dónde te quedaste', () => {
    const opened: string[] = []
    const brief = buildDayBrief({
      projects: [project('viejo', at(5)), project('nuevo', at(8, 45)), project('rutinas', at(4))],
      load: (id) => {
        opened.push(id)
        if (id === 'nuevo') return { tasks: [task({ title: 'Web lista', finishedAt: at(8, 40) })], conversation: { id: 'c', title: 'La web', createdAt: 0 } }
        if (id === 'rutinas') return { tasks: [], routines: [routine({})] }
        return { tasks: [task({ title: 'Vieja', finishedAt: at(5) })] }
      },
      hasRoutines: (id) => id === 'rutinas',
      since: at(7),
      now: at(9)
    })
    expect(opened.sort()).toEqual(['nuevo', 'rutinas'])
    expect(brief.doneOk).toBe(1)
    expect(brief.done[0]).toMatchObject({ title: 'Web lista', projectName: 'Proyecto nuevo' })
    expect(brief.routinesTotal).toBe(1)
    expect(brief.resume).toMatchObject({ projectId: 'nuevo', chatTitle: 'La web' })
  })

  it('sin la última visita no cuenta «mientras no estabas»', () => {
    const brief = buildDayBrief({ projects: [project('a', at(8))], load: () => ({ tasks: [task({ finishedAt: at(8) })] }), hasRoutines: () => false, since: 0, now: at(9) })
    expect(brief.doneOk + brief.doneFailed).toBe(0)
  })

  it('un proyecto que no se puede leer no rompe la tarjeta', () => {
    const brief = buildDayBrief({
      projects: [project('roto', at(8))],
      load: () => {
        throw new Error('no')
      },
      hasRoutines: () => true,
      since: at(7),
      now: at(9)
    })
    expect(brief.done).toEqual([])
    expect(brief.resume).toMatchObject({ projectId: 'roto', chatTitle: '' })
  })
})
