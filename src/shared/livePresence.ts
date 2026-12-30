import type { AgentConfig, AgentId, AgentRuntime, Task } from './types'

/**
 * «Equipo en vivo»: ver a los agentes trabajando a la vez, cada uno con su color y su nombre, y dónde está cada uno
 * ahora mismo (el archivo que edita, el terminal, la web, pensando, esperando). Todo sale de lo que los agentes ya
 * cuentan (`AgentRuntime`, `Task.lastActivity`, `Task.lastFile` y `Task.trail`): no gasta modelo, no usa servidor y
 * **no inventa movimiento**: un cursor solo está donde el agente de verdad está tocando algo.
 *
 * Este módulo es la parte pura (sin React) y sirve igual al escritorio, a Órbita y al iPhone (que repiten la misma
 * lógica con las mismas reglas).
 */

/** Qué está haciendo un agente, para ponerle cursor. */
export type PresenceKind = 'edit' | 'read' | 'command' | 'web' | 'computer' | 'think' | 'wait' | 'other'
/** `quiet` = trabaja pero lleva rato sin contar nada (suele estar razonando). */
export type PresenceState = 'working' | 'thinking' | 'waiting' | 'quiet'

export interface AgentPresence {
  agentId: AgentId
  taskId?: string
  name: string
  /** Color de su cursor (el del agente; nunca morado). */
  color: string
  state: PresenceState
  kind: PresenceKind
  /** Su última acción, ya traducida («Editando src/pagos.ts»). */
  action: string | null
  /** Archivo donde tiene el cursor (solo si edita o lee uno). */
  file: string | null
  /** Hora (del servidor) de su última acción real. */
  since: number | null
  /** Si espera a otro agente, su nombre. */
  waitingFor?: string
}

/** Colores de kywai para los cursores (azul, verde y naranja primero; el resto, sin morado). */
export const PRESENCE_COLORS = ['#207efe', '#08ba7d', '#fe7c13', '#e5484d', '#14b8c8', '#f5b301'] as const

/** Lleva sin informar de nada más de esto: se pinta «callado». */
export const PRESENCE_QUIET_MS = 30_000
/** Un archivo tocado hace menos de esto sigue «en juego» en el escenario. */
export const PRESENCE_WINDOW_MS = 60_000
/** Filas que cabe enseñar a la vez. */
export const STAGE_MAX_ROWS = 6

/** Tono (0–360) de un color #rrggbb, o null si no se entiende. */
export function hueOf(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  const r = (n >> 16) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (d < 0.08) return null // gris: sin tono
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return (h * 60 + 360) % 360
}

/** Color de la letra sobre un fondo `hex`: blanco, o casi negro si el fondo es claro (el de Hermes es crema). */
export function inkFor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const lin = (v: number): number => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  const l = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return l > 0.4 ? '#10131a' : '#ffffff'
}

/** Morado y magenta (tonos 245–335): los colores de kywai nunca los usan. */
export function isPurple(hex: string): boolean {
  const h = hueOf(hex)
  return h !== null && h >= 245 && h <= 335
}

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

/** Dos colores tan parecidos que en pantalla se confunden (distancia en RGB). */
export function nearColors(a: string, b: string): boolean {
  const x = rgbOf(a)
  const y = rgbOf(b)
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 80
}

/**
 * Colores de los cursores: el de cada agente, salvo que sea morado o ya se parezca al de otro agente a la vez: entonces
 * el primero libre de la paleta de kywai. Mismo agente → mismo color mientras el reparto no cambie.
 */
export function assignColors(wanted: { id: string; color?: string }[]): Record<string, string> {
  const out: Record<string, string> = {}
  const used: string[] = []
  const taken = (c: string): boolean => used.some((u) => nearColors(u, c))
  const free = (): string => PRESENCE_COLORS.find((c) => !taken(c)) ?? PRESENCE_COLORS[used.length % PRESENCE_COLORS.length]
  // Primero los que ya traen un color bueno (el primero que lo pide se lo queda); después, a los demás, uno libre.
  for (const w of wanted) {
    const c = w.color?.toLowerCase()
    if (c && /^#[0-9a-f]{6}$/.test(c) && !isPurple(c) && !taken(c)) {
      used.push(c)
      out[w.id] = c
    }
  }
  for (const w of wanted) {
    if (out[w.id]) continue
    const pick = free()
    used.push(pick)
    out[w.id] = pick
  }
  return out
}

const READ_RE = /^(leyendo|reading|lendo|lecture)/i
const COMMAND_RE = /^(ejecutando|running|executando|exécution|ejecutar)/i
const WEB_RE = /\b(web|internet)\b|navegador_|\bnavegando\b|\bbrowser\b|\bbrowsing\b/i
/** Las herramientas «ordenador_…» de kywai (computerControl.ts): el agente usa el equipo o un programa como una persona. */
const COMPUTER_RE = /ordenador_|\bcomputer[ _-]?use\b/i

/**
 * Qué clase de acción es una frase de `lastActivity` («Editando src/a.ts», «Ejecutando: npm test»…). Con archivo
 * conocido y la frase acabada en su nombre, es editar (o leer): así no depende del idioma del motor.
 */
export function classifyActivity(text: string | undefined | null, lastFile?: string | null): PresenceKind {
  const tx = (text ?? '').trim()
  if (!tx) return 'other'
  if (READ_RE.test(tx)) return lastFile ? 'read' : 'other'
  if (COMPUTER_RE.test(tx)) return 'computer'
  if (COMMAND_RE.test(tx)) return 'command'
  if (WEB_RE.test(tx)) return 'web'
  if (lastFile) {
    const base = lastFile.split(/[\\/]/).pop() ?? lastFile
    if (tx.endsWith(base) || tx.endsWith(lastFile)) return 'edit'
  }
  return 'other'
}

export interface PresenceInput {
  agents: Record<string, AgentConfig | undefined>
  /** Los de `effectiveRuntimes` (con el agente «libre» pero con tarea en marcha ya contado como trabajando). */
  runtimes: Record<string, AgentRuntime | undefined>
  tasks: Record<string, Task | undefined>
  now: number
  /** Su última acción traducida (renderer: `actionLabel`). Sin él, el texto tal cual. */
  label?: (task: Task) => string | null
}

/** Quién está trabajando, pensando o esperando ahora mismo, en un orden estable (el que empezó antes, primero). */
export function derivePresence(input: PresenceInput): AgentPresence[] {
  const { agents, runtimes, tasks, now } = input
  const rows: { rt: AgentRuntime; agent: AgentConfig; task?: Task; order: number }[] = []
  for (const rt of Object.values(runtimes)) {
    if (!rt || (rt.activity !== 'working' && rt.activity !== 'thinking' && rt.activity !== 'waiting')) continue
    const agent = agents[rt.agentId]
    if (!agent) continue
    const task = rt.taskId ? tasks[rt.taskId] : undefined
    rows.push({ rt, agent, task: task && task.status === 'running' ? task : undefined, order: task?.startedAt ?? rt.lastActivityAt ?? 0 })
  }
  rows.sort((a, b) => a.order - b.order || (a.agent.id < b.agent.id ? -1 : 1))
  const colors = assignColors(rows.map((r) => ({ id: r.agent.id, color: r.agent.color })))
  return rows.map(({ rt, agent, task }) => {
    const since = task?.lastActivityAt ?? rt.lastActivityAt ?? null
    const silent = rt.activity === 'working' && since != null && now - since > PRESENCE_QUIET_MS
    const state: PresenceState = rt.activity === 'waiting' ? 'waiting' : rt.activity === 'thinking' ? 'thinking' : silent ? 'quiet' : 'working'
    const raw = task?.lastActivity ?? rt.lastActivity
    let kind: PresenceKind = state === 'waiting' ? 'wait' : state === 'thinking' ? 'think' : classifyActivity(raw, task?.lastFile)
    const file = task?.lastFile ?? task?.trail?.[0]?.path ?? null
    if ((kind === 'edit' || kind === 'read') && !file) kind = 'other'
    return {
      agentId: agent.id,
      ...(task ? { taskId: task.id } : {}),
      name: agent.name,
      color: colors[agent.id],
      state,
      kind,
      action: (task && input.label ? input.label(task) : raw) ?? null,
      file: kind === 'edit' || kind === 'read' ? file : null,
      since,
      ...(rt.waitingFor && agents[rt.waitingFor] ? { waitingFor: agents[rt.waitingFor]!.name } : {})
    }
  })
}

/**
 * Sitios del escenario donde sale el cursor del agente: solo cuando maneja algo a la vista, como lo haría una persona
 * (una página web o el equipo y sus programas). Pensar, esperar o lanzar comandos no ponen cursor: eso ya lo dice la
 * tira de arriba.
 */
export type StageSpot = 'web' | 'computer'

export interface StageRow {
  /** `f:<ruta>` para un archivo o `@web`, `@computer`. */
  key: string
  kind: 'file' | StageSpot
  /** Ruta del archivo (solo en filas de archivo). */
  path?: string
  /** Agentes con el cursor aquí ahora. */
  cursors: AgentId[]
  /** Agentes que tocaron este archivo hace poco pero ahora están en otro sitio. */
  touched: AgentId[]
  /** Dos o más agentes distintos están en este archivo a la vez o lo tocaron hace poco. */
  clash: boolean
  /** Última vez (hora del servidor) que alguien lo tocó. */
  at: number
}

function spotOf(kind: PresenceKind): StageSpot | null {
  return kind === 'web' ? 'web' : kind === 'computer' ? 'computer' : null
}

/** Lo que va en cada fila del escenario, ordenado por lo más reciente (usa `stableRows` para que no salten). */
export function buildStage(presence: AgentPresence[], tasks: Record<string, Task | undefined>, now: number, windowMs = PRESENCE_WINDOW_MS, maxRows = STAGE_MAX_ROWS): StageRow[] {
  const map = new Map<string, StageRow>()
  const row = (key: string, kind: StageRow['kind'], path?: string): StageRow => {
    let r = map.get(key)
    if (!r) map.set(key, (r = { key, kind, ...(path ? { path } : {}), cursors: [], touched: [], clash: false, at: 0 }))
    return r
  }
  for (const p of presence) {
    const task = p.taskId ? tasks[p.taskId] : undefined
    for (const f of task?.trail ?? []) {
      if (now - f.at > windowMs) continue
      const r = row(`f:${normPath(f.path)}`, 'file', f.path)
      if (!r.touched.includes(p.agentId)) r.touched.push(p.agentId)
      r.at = Math.max(r.at, f.at)
    }
  }
  for (const p of presence) {
    if (p.file) {
      const r = row(`f:${normPath(p.file)}`, 'file', p.file)
      r.cursors.push(p.agentId)
      r.touched = r.touched.filter((id) => id !== p.agentId)
      r.at = Math.max(r.at, p.since ?? now)
    } else {
      const spot = spotOf(p.kind)
      if (!spot) continue
      const r = row(`@${spot}`, spot)
      r.cursors.push(p.agentId)
      r.at = Math.max(r.at, p.since ?? now)
    }
  }
  const all = [...map.values()]
  for (const r of all) if (r.kind === 'file') r.clash = new Set([...r.cursors, ...r.touched]).size >= 2
  all.sort((a, b) => Number(b.cursors.length > 0) - Number(a.cursors.length > 0) || b.at - a.at || (a.key < b.key ? -1 : 1))
  return all.slice(0, maxRows)
}

/** Mantiene el orden de antes (las filas que siguen no saltan) y pone las nuevas al final. */
export function stableRows(prev: string[], rows: StageRow[]): StageRow[] {
  const by = new Map(rows.map((r) => [r.key, r]))
  const out: StageRow[] = []
  for (const k of prev) {
    const r = by.get(k)
    if (r) {
      out.push(r)
      by.delete(k)
    }
  }
  for (const r of rows) if (by.has(r.key)) out.push(r)
  return out
}

/** Una ruta comparable: sin `./` al principio ni barras invertidas. */
export function normPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '')
}

export interface FileWatcher {
  agentId: AgentId
  name: string
  color: string
  kind: PresenceKind
  /** `now` = tiene el cursor en el archivo; `recent` = lo tocó hace poco. */
  mode: 'now' | 'recent'
}

/** Los agentes que están en un archivo (o lo acaban de tocar): para el cursor sobre el visor de archivos. */
export function fileWatchers(presence: AgentPresence[], tasks: Record<string, Task | undefined>, relPath: string, now: number, windowMs = PRESENCE_WINDOW_MS): FileWatcher[] {
  const want = normPath(relPath)
  const out: FileWatcher[] = []
  for (const p of presence) {
    if (p.file && normPath(p.file) === want) {
      out.push({ agentId: p.agentId, name: p.name, color: p.color, kind: p.kind, mode: 'now' })
      continue
    }
    const task = p.taskId ? tasks[p.taskId] : undefined
    if (task?.trail?.some((f) => normPath(f.path) === want && now - f.at <= windowMs)) out.push({ agentId: p.agentId, name: p.name, color: p.color, kind: p.kind, mode: 'recent' })
  }
  return out
}

/** Frase corta del estado de un agente (sin traducir: la interfaz le pone `t()`): clave de texto para «verbo». */
export function presenceVerb(p: Pick<AgentPresence, 'kind' | 'state'>): 'Editando' | 'Leyendo' | 'Ejecutando' | 'En la web' | 'En el equipo' | 'Pensando' | 'Esperando' | 'Trabajando' {
  if (p.state === 'waiting') return 'Esperando'
  if (p.state === 'thinking' || p.state === 'quiet') return 'Pensando'
  switch (p.kind) {
    case 'edit':
      return 'Editando'
    case 'read':
      return 'Leyendo'
    case 'command':
      return 'Ejecutando'
    case 'web':
      return 'En la web'
    case 'computer':
      return 'En el equipo'
    default:
      return 'Trabajando'
  }
}

/**
 * Pestaña «En vivo» del panel del espacio: se ve lo del proyecto y el chat que estás mirando, no lo de otros. Las
 * tareas de un chat son las de sus mensajes (por petición o por tarea) más las de las peticiones que siguen en marcha.
 */
export function scopeTasks(
  tasks: Record<string, Task>,
  messages: ReadonlyArray<{ runId?: string; taskIds?: string[] }>,
  activeRunIds: readonly string[]
): Record<string, Task> {
  const runs = new Set<string>(activeRunIds)
  const ids = new Set<string>()
  for (const m of messages) {
    if (m.runId) runs.add(m.runId)
    for (const id of m.taskIds ?? []) ids.add(id)
  }
  const out: Record<string, Task> = {}
  for (const [id, t] of Object.entries(tasks)) if (runs.has(t.runId) || ids.has(id)) out[id] = t
  return out
}

/**
 * Los agentes que trabajan en ESTE chat: los que tienen su tarea entre las de `scoped`. Un agente sin tarea (el
 * coordinador pensando el plan) cuenta solo si el chat tiene una petición en marcha. Los runtimes son de todo el
 * equipo: sin esto saldrían también los que trabajan en otro proyecto o en otro chat.
 */
export function scopeRuntimes(runtimes: Record<AgentId, AgentRuntime>, scoped: Record<string, Task>, runActive: boolean): Record<AgentId, AgentRuntime> {
  let out: Record<AgentId, AgentRuntime> | null = null
  for (const [id, rt] of Object.entries(runtimes)) {
    if (!rt) continue
    const mine = rt.taskId ? Object.hasOwn(scoped, rt.taskId) : runActive
    if (mine) continue
    out ??= { ...runtimes }
    delete out[id]
  }
  return out ?? runtimes
}

/** Un agente del equipo que ahora no trabaja en este chat: con su último paso en él, si lo tuvo. */
export interface IdleAgent {
  agentId: AgentId
  name: string
  color: string
  /** Su tarea más reciente en este chat (para enseñar su último paso). */
  taskId?: string
  /** Cuándo (hora del servidor) terminó o hizo lo último en ella. */
  at?: number
  /** Cómo acabó esa tarea. */
  status?: Task['status']
}

/** Los agentes activados que no están trabajando ahora: primero los que ya hicieron algo en este chat (el más reciente, primero). */
export function deriveIdle(agents: Record<AgentId, AgentConfig>, order: readonly AgentId[], presence: readonly AgentPresence[], tasks: Record<string, Task>): IdleAgent[] {
  const busy = new Set(presence.map((p) => p.agentId))
  const latest = new Map<AgentId, Task>()
  const when = (t: Task): number => t.finishedAt ?? t.lastActivityAt ?? t.startedAt ?? t.createdAt ?? 0
  for (const t of Object.values(tasks)) {
    const prev = latest.get(t.agentId)
    if (!prev || when(t) > when(prev)) latest.set(t.agentId, t)
  }
  const ids = [...new Set([...order, ...Object.keys(agents)])]
  const out: IdleAgent[] = []
  for (const id of ids) {
    const a = agents[id]
    if (!a || !a.enabled || busy.has(id)) continue
    const t = latest.get(id)
    out.push({ agentId: id, name: a.name, color: a.color, ...(t ? { taskId: t.id, at: when(t), status: t.status } : {}) })
  }
  return out.sort((x, y) => (y.at ?? -1) - (x.at ?? -1))
}
