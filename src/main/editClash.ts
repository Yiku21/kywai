// Aviso al momento cuando dos agentes cambian el mismo archivo a la vez (idea de Blobby, vigía 25 nov 2026). kywai ya
// junta los cambios al terminar (settleChanges en orchestrator.ts) y, si chocan, la tarea vuelve a su agente; pero el
// usuario y los propios agentes no se enteraban hasta el final. Ahora, en cuanto el segundo agente edita un archivo que
// otro está cambiando, sale un aviso en el chat y una nota en la pizarra del equipo (la leen los agentes).
import type { TraceUpdate } from './agents/types'

/**
 * Las rutas que cambia una herramienta de escribir o editar: la primera línea de su cuerpo (Claude, Gemini…) o, en
 * Codex, cada línea «cambiado: ruta» / «nuevo: ruta» (codex.ts). Vacío si no es una edición.
 */
export function editedPathsFromTrace(u: TraceUpdate): string[] {
  if (u.type !== 'tool' || (u.tool !== 'write' && u.tool !== 'edit') || !u.body) return []
  const lines = u.body.split('\n').map((l) => l.trim())
  const codex = lines.map((l) => /^(?:cambiado|nuevo): (.+)$/.exec(l)?.[1]).filter((x): x is string => !!x)
  const out = codex.length ? codex : [lines[0]]
  return out.filter((p) => p && p.length <= 1000 && !/\s{2,}/.test(p) && !/^(?:borrado): /.test(p)).slice(0, 20)
}

export interface Clash {
  file: string
  /** Quien acaba de editarlo y los que ya lo estaban cambiando (tareas que siguen en marcha). */
  by: { taskId: string; agentName: string }
  others: { taskId: string; agentName: string }[]
}

/** Archivos por proyecto → tareas en marcha que los han cambiado (con el nombre de su agente). */
const editing = new Map<string, Map<string, Map<string, string>>>()
/** Avisos ya dados: archivo + pareja de tareas, para no repetirlo en cada edición. */
const warned = new Set<string>()

/**
 * Apunta que una tarea editó un archivo. Devuelve el choque si otra tarea en marcha del mismo proyecto lo había
 * cambiado y aún no se avisó de esa pareja en ese archivo.
 */
export function noteEdit(projectId: string, taskId: string, agentName: string, file: string): Clash | null {
  let files = editing.get(projectId)
  if (!files) editing.set(projectId, (files = new Map()))
  let tasks = files.get(file)
  if (!tasks) files.set(file, (tasks = new Map()))
  tasks.set(taskId, agentName)
  const others = [...tasks].filter(([id]) => id !== taskId).filter(([id]) => !warned.has(`${projectId}|${file}|${[id, taskId].sort().join('|')}`))
  if (!others.length) return null
  for (const [id] of others) warned.add(`${projectId}|${file}|${[id, taskId].sort().join('|')}`)
  return { file, by: { taskId, agentName }, others: others.map(([id, name]) => ({ taskId: id, agentName: name })) }
}

/** Avisos ya dados de choque con agentes de otras personas del equipo (tarea + archivo), uno por pareja. */
const teamWarned = new Set<string>()

/** true la primera vez que esta tarea toca un archivo que tiene en marcha otra persona del equipo (para avisar una vez). */
export function noteTeamClash(taskId: string, file: string): boolean {
  const key = `${taskId}|${file}`
  if (teamWarned.has(key)) return false
  teamWarned.add(key)
  return true
}

/** La tarea terminó (o se paró): sus archivos dejan de contar y sus avisos se olvidan. */
export function releaseEdits(taskId: string): void {
  for (const k of [...teamWarned]) if (k.startsWith(`${taskId}|`)) teamWarned.delete(k)
  for (const [pid, files] of editing) {
    for (const [file, tasks] of files) {
      tasks.delete(taskId)
      if (!tasks.size) files.delete(file)
    }
    if (!files.size) editing.delete(pid)
  }
  for (const k of [...warned]) if (k.split('|').slice(2).includes(taskId)) warned.delete(k)
}
