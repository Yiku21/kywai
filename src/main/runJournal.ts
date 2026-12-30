import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Registro de trabajo en marcha: qué peticiones estaban vivas en este momento. Una petición se apunta al empezar y se
 * borra al terminar, al cancelarla o al pausarla tú. Si kywai se cierra o se cae con trabajo a medias, la entrada se
 * queda en el disco: al volver a arrancar, es la lista de lo que hay que retomar solo (ver resumeAfterRestart en el
 * orquestador). El trabajo en sí (mensajes, tareas, resultados) sigue en el proyecto: aquí solo va el índice.
 */
export interface JournalEntry {
  runId: string
  projectId: string
  startedAt: number
  /** Seguía preparando el plan (aún sin tareas). */
  planning: boolean
  /** Una petición normal del chat: si se cortó planificando, se puede volver a planificar tal cual. */
  plain: boolean
  /** Cuántas veces se ha retomado sola tras un reinicio: a la tercera, si se corta otra vez, espera a que tú decidas. */
  resumed?: number
}

/** Pasado este tiempo, lo que quedó a medias ya no se retoma solo: espera en «Te necesita». */
export const JOURNAL_MAX_AGE_MS = 12 * 60 * 60 * 1000

/** Cuántas veces se retoma sola la misma petición: un trabajo que tumbe la app no la deja reiniciándose sin fin. */
export const JOURNAL_MAX_RESUMES = 3

let file = ''
let entries = new Map<string, JournalEntry>()

export function initRunJournal(workspaceRoot: string): void {
  file = join(workspaceRoot, 'active-runs.json')
  entries = new Map()
  try {
    if (!existsSync(file)) return
    const j = JSON.parse(readFileSync(file, 'utf8')) as { runs?: unknown }
    for (const raw of Array.isArray(j.runs) ? j.runs : []) {
      const e = raw as Partial<JournalEntry>
      if (!e || typeof e.runId !== 'string' || typeof e.projectId !== 'string') continue
      entries.set(e.runId, {
        runId: e.runId,
        projectId: e.projectId,
        startedAt: typeof e.startedAt === 'number' ? e.startedAt : 0,
        planning: e.planning === true,
        plain: e.plain === true,
        // Hasta la 1.436 era un sí o no.
        ...(typeof e.resumed === 'number' && e.resumed > 0 ? { resumed: e.resumed } : (e.resumed as unknown) === true ? { resumed: 1 } : {})
      })
    }
  } catch {
    entries = new Map()
  }
}

function save(): void {
  if (!file) return
  try {
    mkdirSync(dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify({ runs: [...entries.values()] }, null, 2))
    renameSync(tmp, file)
  } catch (e) {
    console.warn('[cowork] no se pudo guardar el registro de trabajo en marcha', e)
  }
}

/** Una petición empieza (o se retoma): queda apuntada. Si ya estaba, conserva cuántas veces se retomó sola. */
export function journalStart(e: Omit<JournalEntry, 'startedAt' | 'resumed'>): void {
  const prev = entries.get(e.runId)
  entries.set(e.runId, { ...e, startedAt: prev?.startedAt ?? Date.now(), ...(prev?.resumed ? { resumed: prev.resumed } : {}) })
  save()
}

/** Ya tiene plan: si se corta ahora, lo que se retoma son sus tareas. */
export function journalPlanned(runId: string): void {
  const e = entries.get(runId)
  if (!e || !e.planning) return
  e.planning = false
  save()
}

/** Terminó, la cancelaste o la pausaste: deja de estar apuntada. */
export function journalEnd(runId: string): void {
  if (entries.delete(runId)) save()
}

/** Se va a retomar sola: se cuenta, para no hacerlo sin fin. */
export function journalMarkResumed(runId: string): void {
  const e = entries.get(runId)
  if (!e) return
  e.resumed = (e.resumed ?? 0) + 1
  save()
}

export function journalEntries(): JournalEntry[] {
  return [...entries.values()].map((e) => ({ ...e }))
}
