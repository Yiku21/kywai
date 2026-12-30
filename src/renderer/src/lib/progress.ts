import type { AgentRuntime, Task } from '@shared/types'
import { t } from '@/lib/i18n'
import { serverNow } from './serverClock'

/**
 * Progreso de una tarea. `real` = viene de la lista de pasos del agente y `pct` es su porcentaje. Si el agente no
 * informa de sus pasos no se inventa un porcentaje (una barra que sube sola y se queda en el 95 % engaña): `pct` es 0
 * y se enseña cuánto lleva (`elapsedMs`) y cuánto suelen tardar las parecidas (`expectedMs`), con un brillo que
 * recorre la barra para que se vea que sigue vivo.
 */
export interface TaskProgress {
  pct: number
  real: boolean
  elapsedMs: number
  expectedMs: number
}

export const REAL_HINT = t('Progreso real: pasos completados de la lista de trabajo del agente')
export const ESTIMATE_HINT = t('Este agente no informa de sus pasos: se ve cuánto lleva, sin inventar un porcentaje')

/** «45 s», «4 min», «1 h 05». */
export function shortClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

/** Explicación de una tarea sin progreso real: cuánto lleva y cuánto suelen tardar las parecidas. */
export function progressHint(p: TaskProgress): string {
  if (p.real) return REAL_HINT
  return t('Lleva {elapsed}; las tareas parecidas suelen tardar unos {expected}. {hint}', { elapsed: shortClock(p.elapsedMs), expected: shortClock(p.expectedMs), hint: ESTIMATE_HINT })
}

/** Duración por defecto (s) cuando aún no hay historial. */
const DEFAULT_SECONDS: Record<Task['difficulty'], number> = { easy: 60, medium: 180, hard: 420 }
const SILENT_MS = 30_000

const isBecario = (t: Task): boolean => /-becario-\d+$/.test(t.agentId)
const baseAgent = (id: string): string => id.replace(/-becario-\d+$/, '')

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Duración esperada (ms) según tareas parecidas ya terminadas en el proyecto. */
export function expectedDuration(task: Task, history: Iterable<Task>): number {
  const finished: Task[] = []
  for (const h of history) if (h.id !== task.id && h.status === 'done' && h.startedAt && h.finishedAt) finished.push(h)
  const dur = (h: Task): number => h.finishedAt! - h.startedAt!
  const same = finished.filter(
    (h) => baseAgent(h.agentId) === baseAgent(task.agentId) && isBecario(h) === isBecario(task) && h.difficulty === task.difficulty
  )
  const similar = finished.filter((h) => h.difficulty === task.difficulty)
  const pool = same.length ? same : similar.length >= 2 ? similar : []
  if (pool.length) return Math.min(30 * 60_000, Math.max(10_000, median(pool.map(dur))))
  return (DEFAULT_SECONDS[task.difficulty] ?? 180) * (isBecario(task) ? 0.6 : 1) * 1000
}

/** Progreso de una tarea: real si el agente lo informa; si no, estimado. null si no ha empezado. */
export function taskProgress(task: Task, history: Iterable<Task>, now = serverNow()): TaskProgress | null {
  const elapsedMs = Math.max(0, now - (task.startedAt ?? now))
  const expectedMs = task.status === 'running' ? expectedDuration(task, history) : 0
  if (task.status === 'done') return { pct: 100, real: true, elapsedMs, expectedMs }
  if (task.status !== 'running') return null
  if (task.progress != null) return { pct: Math.round(Math.min(0.99, Math.max(0, task.progress)) * 100), real: true, elapsedMs, expectedMs }
  return { pct: 0, real: false, elapsedMs, expectedMs }
}

/** «37%» si es real; si no, cuánto lleva («4 min»). */
export function progressText(p: TaskProgress): string {
  return p.real ? `${p.pct}%` : shortClock(p.elapsedMs)
}

/** Cuánto lleva el agente sin contar nada nuevo mientras trabaja (ms), o 0 si no está trabajando. */
export function quietFor(rt: AgentRuntime | undefined, now = serverNow()): number {
  if (!rt || (rt.activity !== 'working' && rt.activity !== 'thinking') || !rt.lastActivityAt) return 0
  return Math.max(0, now - rt.lastActivityAt)
}

/** «8 s», «4 min» para decir hace cuánto. */
function agoClock(ms: number): string {
  const m = Math.floor(ms / 60_000)
  return m < 1 ? `${Math.max(0, Math.floor(ms / 1000))} s` : `${m} min`
}

/** La última acción real de la tarea con el archivo entero: «Editando src/pagos.ts». null si aún no hizo nada. */
export function actionLabel(task: Pick<Task, 'lastActivity' | 'lastFile'>): string | null {
  if (!task.lastActivity) return null
  let text = t(task.lastActivity)
  const file = task.lastFile
  const base = file ? file.split(/[\\/]/).pop() : undefined
  // «Editando pagos.ts» → «Editando src/pagos.ts»: la ruta dice de qué pagos.ts se trata.
  if (file && base && base !== file && text.endsWith(base)) text = text.slice(0, text.length - base.length) + file
  return text
}

/**
 * Lo que hace ahora la tarea y hace cuánto: «Editando src/pagos.ts · hace 8 s». Sale de los pasos que el agente ya
 * cuenta (no gasta nada del modelo). null si aún no ha hecho nada que contar.
 */
export function liveAction(task: Pick<Task, 'lastActivity' | 'lastActivityAt' | 'lastFile'>, now = serverNow()): string | null {
  const text = actionLabel(task)
  if (!text) return null
  return task.lastActivityAt ? t('{action} · hace {time}', { action: text, time: agoClock(Math.max(0, now - task.lastActivityAt)) }) : text
}

/**
 * Frase para cuando el agente lleva un rato callado (30 s o más): dice cuánto y qué suele estar haciendo, para que
 * no parezca atascado. Los CLI no avisan mientras piensan ni mientras escriben un archivo largo de una vez (medido:
 * Codex estuvo 4 min 41 s escribiendo un documento de 43 KB sin ningún aviso). Con `last` (su última acción real)
 * dice también qué estaba haciendo antes de callarse. null si no hace falta.
 */
export function quietText(ms: number, last?: string | null): string | null {
  if (ms < SILENT_MS) return null
  const base = t('Pensando o escribiendo algo largo · sin novedades desde hace {time}', { time: agoClock(ms) })
  return last ? `${base} · ${t('última acción: {action}', { action: last })}` : base
}

/** Una tarea «Lista» cuyos archivos volvieron a cambiar: «Reabierta: #7 volvió a tocar src/pagos.ts». */
export function reopenedText(task: Pick<Task, 'reopened'>): string | null {
  const r = task.reopened
  if (!r) return null
  return r.by != null ? t('Reabierta: #{n} volvió a tocar {file}', { n: r.by, file: r.file }) : t('Reabierta: se volvió a tocar {file}', { file: r.file })
}

/** El agente lleva un rato sin informar nada (suele estar razonando). */
export function isSilent(rt: AgentRuntime | undefined, now = serverNow()): boolean {
  if (!rt || (rt.activity !== 'working' && rt.activity !== 'thinking')) return false
  return !!rt.lastActivityAt && now - rt.lastActivityAt > SILENT_MS
}
