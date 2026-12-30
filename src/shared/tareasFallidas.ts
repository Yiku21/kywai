// Las tareas que fallaron: las cuenta la barra de abajo («1 tarea falló hoy») y las enseña la ventana que se abre al
// pulsarla. El número y la lista salen de aquí para que no digan cosas distintas.
import type { Task } from './types'

const DIA_MS = 24 * 3_600_000

/** Cuándo falló (o lo último que se supo de ella). */
export const falloEn = (t: Task): number => t.finishedAt ?? t.lastActivityAt ?? 0

/** Las que fallaron, de la más reciente a la más antigua; `desde` deja fuera las anteriores. */
export function tareasFallidas(tasks: Iterable<Task>, desde = 0): Task[] {
  return [...tasks].filter((t) => t.status === 'failed' && falloEn(t) >= desde).sort((a, b) => falloEn(b) - falloEn(a))
}

/** Las de las últimas 24 horas. */
export const fallidasDeHoy = (tasks: Iterable<Task>, now = Date.now()): Task[] => tareasFallidas(tasks, now - DIA_MS)

/** Por qué falló: su error o, si no lo dejó, lo que dijo quien la revisó. */
export function motivoDelFallo(t: Task): string | undefined {
  return t.error?.trim() || t.verification?.notes?.trim() || undefined
}
