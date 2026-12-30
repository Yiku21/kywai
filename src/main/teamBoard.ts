// Pizarra del equipo: avisos cortos entre las tareas que trabajan a la vez en un mismo proyecto (las de una petición
// y las de otros chats del proyecto que siguen en marcha). Siempre encendida, en todos los chats.
//
// Sin pizarra, dos agentes que trabajan en paralelo van a ciegas hasta el final: uno cambia un archivo o decide
// cómo se llama una función y el otro se entera cuando ya ha chocado (y el verificador pide una corrección). Con
// ella, cada uno apunta al momento lo que afecta a los demás («cambio src/api.ts», «la ruta es /v2/pagos») y lee lo
// de los compañeros antes de tocar algo compartido. No es una charla libre entre agentes (cada mensaje sería otra
// llamada entera a un CLI): es un tablón donde se deja una frase y se sigue trabajando.
//
// Vive en memoria: las notas de una petición se borran cuando termina. La usan las herramientas MCP de kywai
// «pizarra_escribir» y «pizarra_leer» (coworkMcp.ts), el encargo de cada tarea (lo apuntado hasta entonces) y
// completeTask, que apunta solo quién terminó y con qué archivos.

export interface BoardNote {
  /** Número de la nota (crece siempre), para leer solo las nuevas. */
  n: number
  at: number
  projectId: string
  runId: string
  taskId: string
  taskTitle: string
  agentName: string
  text: string
  /** La apuntó kywai al terminar la tarea (no el agente). */
  auto?: boolean
  /**
   * Objeción («pizarra_objetar»): el agente no está de acuerdo con algo de un compañero (un dato, un supuesto, una
   * decisión). El compañero la ve al leer la pizarra y quien coordina la resuelve antes de la respuesta final.
   */
  objection?: boolean
  /** Número de la nota a la que objeta, si la dijo. */
  replyTo?: number
}

/** Notas por proyecto, como mucho; las más viejas se caen. */
export const MAX_BOARD_NOTES = 40
/** Largo de cada nota. */
export const MAX_NOTE_CHARS = 400
/** Notas que puede escribir una tarea (que no la convierta en un chat). */
export const MAX_NOTES_PER_TASK = 8

let next = 1
const notes: BoardNote[] = []
/**
 * Lo que ha escrito cada tarea (cuántas notas y qué textos), aparte de las notas que se ven: cuando la pizarra se
 * llena y se caen las viejas, una tarea no recupera su cupo ni puede repetir lo que ya dijo. Se borra con su petición.
 */
const written = new Map<string, { runId: string; count: number; texts: Set<string> }>()

/**
 * Apunta una nota en la pizarra del proyecto. Devuelve la nota, o null si estaba vacía, repetida o si la tarea ya
 * apuntó bastantes. Los espacios se juntan y el texto se corta a MAX_NOTE_CHARS.
 */
export function addBoardNote(note: Omit<BoardNote, 'n' | 'at'>, now = Date.now()): BoardNote | null {
  const text = note.text.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_CHARS)
  if (text.length < 3) return null
  const w = written.get(note.taskId) ?? { runId: note.runId, count: 0, texts: new Set<string>() }
  if (w.texts.has(text)) return null
  if (!note.auto && w.count >= MAX_NOTES_PER_TASK) return null
  w.texts.add(text)
  if (!note.auto) w.count++
  written.set(note.taskId, w)
  const saved: BoardNote = { ...note, text, n: next++, at: now }
  notes.push(saved)
  const mine = notes.filter((x) => x.projectId === note.projectId)
  if (mine.length > MAX_BOARD_NOTES) {
    const drop = new Set(mine.slice(0, mine.length - MAX_BOARD_NOTES))
    for (let i = notes.length - 1; i >= 0; i--) if (drop.has(notes[i])) notes.splice(i, 1)
  }
  return saved
}

/** Notas del proyecto que no son de `exceptTaskId`, con número mayor que `after`. */
export function boardNotes(projectId: string, opts: { exceptTaskId?: string; after?: number } = {}): BoardNote[] {
  return notes.filter((x) => x.projectId === projectId && x.taskId !== opts.exceptTaskId && x.n > (opts.after ?? 0))
}

/** Una línea por nota, para el encargo de una tarea o la respuesta de «pizarra_leer». */
export function boardLines(list: BoardNote[], runId?: string): string[] {
  return list.map(
    (x) =>
      `- [${x.n}] ${x.agentName} («${x.taskTitle}»${runId && x.runId !== runId ? ', otro chat' : ''})${x.objection ? ` OBJETA${x.replyTo ? ` a la nota ${x.replyTo}` : ''}` : ''}: ${x.text}`
  )
}

/** Objeciones apuntadas en una petición (para que quien coordina las resuelva en la respuesta final). */
export function runObjections(runId: string): BoardNote[] {
  return notes.filter((x) => x.runId === runId && x.objection)
}

/** Borra las notas de una petición (al terminar). */
export function clearBoard(runId: string): void {
  for (let i = notes.length - 1; i >= 0; i--) if (notes[i].runId === runId) notes.splice(i, 1)
  for (const [taskId, w] of written) if (w.runId === runId) written.delete(taskId)
}
