// «Tu día» (22 nov 2026; idea de Herald OS): al abrir kywai, una tarjeta con lo que importa hoy. Junta, de TODOS los
// proyectos, las rutinas que se lanzan hoy, lo que terminaron o no pudieron hacer los agentes mientras no estabas y el
// chat en el que te quedaste. Lo que espera tu sí («Te necesita») lo pone la interfaz con su propia bandeja.
// Solo lee: no carga en memoria proyectos sin novedades ni cambia nada.
import type { DayBrief, DayBriefRoutine, DayBriefTask, ProjectState, ProjectSummary, Routine } from '@shared/types'
import { nextRoutineRun } from '@shared/routines'
import { getProject, listProjects, projectHasRoutines } from './projects'

/** Como mucho, cuántas cosas de cada lista llegan a la tarjeta (el resto se cuenta). */
const MAX_ITEMS = 4
/** Proyectos que se miran para «mientras no estabas» (los más recientes). */
const MAX_PROJECTS = 8

/** Fin del día local de `now` (23:59:59.999). */
export function endOfDay(now: number): number {
  const d = new Date(now)
  d.setHours(23, 59, 59, 999)
  return d.getTime()
}

/** Las rutinas activas de un proyecto que se lanzan entre ahora y el fin del día. */
export function routinesToday(project: Pick<ProjectSummary, 'id' | 'name'>, routines: Routine[], now: number): DayBriefRoutine[] {
  const end = endOfDay(now)
  const out: DayBriefRoutine[] = []
  for (const r of routines) {
    if (!r.enabled) continue
    const at = nextRoutineRun(r)
    if (at === null || at > end || at < now - 60_000) continue
    out.push({ projectId: project.id, projectName: project.name, name: r.name, at })
  }
  return out
}

/** Las tareas de un proyecto que acabaron (bien o mal) después de `since`, la más reciente primero. */
export function tasksSince(project: Pick<ProjectSummary, 'id' | 'name'>, state: Pick<ProjectState, 'tasks'>, since: number): DayBriefTask[] {
  const out: DayBriefTask[] = []
  for (const t of state.tasks ?? []) {
    if (t.status !== 'done' && t.status !== 'failed') continue
    const at = t.finishedAt ?? 0
    if (!at || at <= since) continue
    out.push({ projectId: project.id, projectName: project.name, title: t.title, ok: t.status === 'done', at })
  }
  return out.sort((a, b) => b.at - a.at)
}

export interface DayBriefInput {
  projects: ProjectSummary[]
  /** El estado de un proyecto (solo se pide para los que tienen novedades o rutinas). */
  load: (id: string) => Pick<ProjectState, 'tasks' | 'routines' | 'conversation'> | null
  hasRoutines: (id: string) => boolean
  since: number
  now: number
}

/** La tarjeta con los datos ya leídos (sin disco: así se prueba). */
export function buildDayBrief({ projects, load, hasRoutines, since, now }: DayBriefInput): DayBrief {
  const routines: DayBriefRoutine[] = []
  const done: DayBriefTask[] = []
  const recent = [...projects].sort((a, b) => b.updatedAt - a.updatedAt)
  const cache = new Map<string, ReturnType<DayBriefInput['load']>>()
  const get = (id: string): ReturnType<DayBriefInput['load']> => {
    if (!cache.has(id)) {
      let st: ReturnType<DayBriefInput['load']> = null
      try {
        st = load(id)
      } catch {
        st = null
      }
      cache.set(id, st)
    }
    return cache.get(id) ?? null
  }
  for (const p of recent) {
    if (!hasRoutines(p.id)) continue
    const st = get(p.id)
    if (st?.routines?.length) routines.push(...routinesToday(p, st.routines, now))
  }
  if (since > 0) {
    for (const p of recent.filter((p) => p.updatedAt > since).slice(0, MAX_PROJECTS)) {
      const st = get(p.id)
      if (st) done.push(...tasksSince(p, st, since))
    }
  }
  done.sort((a, b) => b.at - a.at)
  routines.sort((a, b) => a.at - b.at)
  const last = recent[0]
  const lastState = last ? get(last.id) : null
  return {
    now,
    since,
    routines: routines.slice(0, MAX_ITEMS),
    routinesTotal: routines.length,
    done: done.slice(0, MAX_ITEMS),
    doneOk: done.filter((t) => t.ok).length,
    doneFailed: done.filter((t) => !t.ok).length,
    ...(last ? { resume: { projectId: last.id, projectName: last.name, chatTitle: lastState?.conversation?.title || '', at: last.updatedAt } } : {})
  }
}

/** «Tu día» con los proyectos de este equipo. `since` = la última vez que abriste kywai (0 si no se sabe). */
export function dayBrief(since: unknown, now = Date.now()): DayBrief {
  const from = typeof since === 'number' && Number.isFinite(since) && since > 0 && since < now ? since : 0
  return buildDayBrief({ projects: listProjects(), load: (id) => getProject(id), hasRoutines: projectHasRoutines, since: from, now })
}
