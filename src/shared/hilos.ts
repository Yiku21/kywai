// Hilos del chat principal: lo puro (tipos, límites, estado, lectura del plan y orden de la barra lateral).
// El motor está en src/main/hilos.ts y el guardado en conversations.ts. Ver el apartado «Hilos» del MANUAL.
import type { ChatMessage, ConversationSummary, Task } from './types'

/**
 * Cómo va un hilo, de lo más urgente a lo menos:
 * - te_necesita: espera tu respuesta (un permiso, una pregunta, un plan, una tarea bloqueada);
 * - trabajando: el equipo está en ello;
 * - fallo: lo último que se pidió en él no salió;
 * - listo: terminó y queda por mirar;
 * - resuelto: ya no queda nada pendiente y lo diste por cerrado (se esconde de la lista).
 */
export type HiloState = 'te_necesita' | 'trabajando' | 'fallo' | 'listo' | 'resuelto'

/** Lo que se guarda con la conversación de un hilo. */
export interface HiloInfo {
  /** La conversación del chat principal de la que nació (para volver a ella con un clic). */
  parentId?: string
  /** El encargo: qué hay que conseguir y cuándo está hecho. */
  goal: string
  /** Mensajes del chat principal que el coordinador (o tú) eligió para este hilo; el hilo no hereda el resto. */
  attachedMessageIds: string[]
  /** Esos mensajes son lo hablado antes: el equipo los lee como conversación, sin copiarlos en el encargo. */
  asContext?: boolean
  /** El agente que se pidió para este hilo, si se pidió uno. */
  agentId?: string
  /** Lo pediste tú por su nombre: no se cambia por otro sin tu permiso. */
  agentPinned?: boolean
  resolved?: boolean
  resolvedAt?: number
  createdAt: number
  /** Quién lo abrió. */
  by: 'coordinador' | 'usuario'
  /**
   * Hilos (sus conversaciones) que tienen que terminar antes de que este empiece (mejora 4, 25 dic). Mientras quede
   * alguno, el hilo está abierto pero sin empezar; al terminar todos, arranca con sus resultados delante.
   */
  waitsFor?: string[]
  /** La rama con los cambios del hilo (mejora 6). */
  branch?: string
  /** Su PR (o la página para crearlo, si no hay `gh`). */
  prUrl?: string
  /** El PR que ya cerró el hilo al fusionarse: si se reabre, ese PR no vuelve a cerrarlo. */
  mergedPr?: string
  /** Veces que el hilo volvió a trabajar porque fallaban las comprobaciones del PR (tope 2). */
  ciFixes?: number
  /** Tareas cuyos cambios ya están en la rama del hilo (para no perder ni repetir ninguna). */
  delivered?: string[]
  /** La petición que arregla las comprobaciones del PR (si no cambia nada, se dice). */
  ciFixRun?: string
  /** La petición cuyos cambios no salieron porque tocan un archivo de un parche que espera permiso. */
  retenido?: string
  /** Esperaba a otros y no llegó a empezar: cuando le escribas, lleva su encargo delante. */
  notStarted?: boolean
  /** Salió de otro hilo porque era otro tema: de cuál y con qué mensaje (el aviso de allí y «Hacerlo aquí»). */
  fromHilo?: { conversationId: string; messageId?: string }
  /**
   * Mensajes que otro hilo le mandó con «espera»: le llegan cuando termine `after`. Guardados aquí (no en memoria) para
   * que no se pierdan al reiniciar kywai, y aparte de su propia espera: este hilo puede estar trabajando mientras tanto.
   */
  queued?: Array<{ id?: string; after: string; text: string; attachmentIds?: string[] }>
}

/** Un agente que trabaja en un hilo: qué partes lleva, quién las revisa y por qué lo eligieron (mejora 2, 25 dic). */
export interface HiloMember {
  agentId: string
  /** Títulos de sus tareas en lo último que se pidió al hilo. */
  parts: string[]
  /** Alguna de ellas está corriendo ahora. */
  working: boolean
  /** Las partes que está haciendo ahora mismo (con copias suyas pueden ser varias a la vez). */
  now?: string[]
  /** Quien revisó (o revisa) su trabajo, si lo revisó otro agente. */
  reviewer?: string
  /** Por qué la lleva él, si kywai cambió el agente que puso el orquestador. */
  why?: string
  /** A quién sustituye, si una de sus partes empezó siendo de otro agente. */
  instead?: string
}

/** Lo que ve la interfaz de cada hilo en la lista de conversaciones. */
export interface HiloSummary extends HiloInfo {
  state: HiloState
  /** El equipo del hilo en su última petición (vacío si aún no tiene tareas). */
  team?: HiloMember[]
  /** Con «te necesita»: qué espera de ti, en una línea (la pregunta, el permiso o el plan), para verlo sin abrirlo. */
  need?: HiloNeed
}

/**
 * El equipo de un hilo: los agentes de lo último que se pidió en él, en el orden de sus tareas, con sus partes, quién
 * revisa y por qué los eligieron. Sin consultas rápidas ni tareas canceladas, que no son trabajo del equipo.
 */
export function hiloTeamOf(tasks: Task[]): HiloMember[] {
  const lastRun = [...tasks].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0]?.runId
  const mine = tasks.filter((t) => t.runId === lastRun && !t.quick && t.status !== 'cancelled')
  const out = new Map<string, HiloMember>()
  for (const t of mine) {
    const m = out.get(t.agentId) ?? { agentId: t.agentId, parts: [], working: false }
    if (!m.parts.includes(t.title)) m.parts.push(t.title)
    if (t.status === 'running') {
      m.working = true
      m.now = [...(m.now ?? []), t.title]
    }
    if (!m.reviewer && t.verification?.by && t.verification.by !== t.agentId) m.reviewer = t.verification.by
    if (!m.why && t.why) m.why = t.why
    if (!m.instead && t.passedFrom) m.instead = t.passedFrom
    out.set(t.agentId, m)
  }
  return [...out.values()]
}

/** Lo que se pide para abrir un hilo a mano (sin botón en la interfaz desde 1.473.0). */
export interface HiloCreateInput {
  projectId: string
  title: string
  brief: string
  /** Mensajes del chat desde el que se abre (sus ids) que viajan con el encargo. */
  attachedMessageIds?: string[]
  /** Chat principal del que nace (por defecto, la conversación abierta). */
  parentId?: string
  /** Agente pedido por su nombre (queda fijado). */
  agentId?: string
}

/** Cómo va hoy el chat, medido sobre lo que ya hay guardado: el «antes» con el que se compara cuando los hilos estén (F0). */
export interface HiloBaseline {
  /** Días mirados hacia atrás. */
  days: number
  /** Peticiones tuyas que tuvieron alguna respuesta. */
  requests: number
  /** Mensajes del equipo que salieron en el chat por cada petición. */
  messagesPerRequest: { avg: number; p50: number; p90: number }
  /** Del mensaje tuyo a la primera señal visible del equipo, en milisegundos (0 si no hay datos). */
  firstSignalMs: { p50: number; p90: number }
  /** Peticiones sin ninguna señal. */
  withoutSignal: number
  /** Avisos de «Te necesita» por hora en las horas en que hubo alguno. */
  noticesPerHour: { avg: number; peak: number }
  /** Avisos totales del periodo. */
  notices: number
}

/** Topes de un hilo (los números iniciales de la propuesta; ver MANUAL). */
export const HILO_LIMITS = {
  /** Caracteres del título. */
  title: 48,
  /** Caracteres del encargo. */
  brief: 1500,
  /** Mensajes del chat principal que pueden ir con el encargo. */
  attach: 8,
  /** Caracteres de cada mensaje adjunto. */
  attachChars: 4000,
  /**
   * Hilos que el coordinador abre con un solo mensaje tuyo. Eran 3; desde los turnos por hilo (25 dic 2026) cada hilo
   * activo tiene su turno garantizado, así que caben más sin que uno grande deje esperando a los demás.
   */
  perMessage: 6,
  /** Hilos de un proyecto que se enseñan a quien coordina para que decida a cuál va un mensaje. */
  shownToCoordinator: 8,
  /** Hilos que quien coordina puede proponer sin abrir (vista 4). */
  proposed: 3
} as const

/** Título de un hilo: una línea, sin comillas ni punto final, cortado en una palabra. */
export function cleanHiloTitle(raw: unknown): string {
  let s = (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim()
  // Comillas, adornos y puntuación del principio y del final, en cualquier orden («Título».).
  s = s.replace(/^["'«“`*#\-–—\s]+/, '').replace(/["'»”`*.:;,\s]+$/, '').trim()
  if (s.length <= HILO_LIMITS.title) return s
  const cut = s.slice(0, HILO_LIMITS.title)
  const sp = cut.lastIndexOf(' ')
  return (sp > HILO_LIMITS.title * 0.5 ? cut.slice(0, sp) : cut).replace(/[.:;,\s]+$/, '')
}

/** El encargo de un hilo, en un texto sin más de HILO_LIMITS.brief caracteres. */
export function cleanHiloBrief(raw: unknown): string {
  const s = (typeof raw === 'string' ? raw : '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return s.length <= HILO_LIMITS.brief ? s : `${s.slice(0, HILO_LIMITS.brief - 1).trimEnd()}…`
}

/** Lo que el coordinador pide abrir: un título, el encargo, los mensajes que lleva y, si quiere, el agente. */
export interface PlanHilo {
  title: string
  brief: string
  /** Ids de mensajes del chat principal (como mucho HILO_LIMITS.attach). */
  attach: string[]
  agent?: string
  /**
   * Las tareas del hilo, ya repartidas por quien coordina (mejora 3, 25 dic): el hilo empieza con ellas, sin volver a
   * planificar. Sin ellas, el hilo planifica desde su encargo como antes. Crudas: las valida el orquestador.
   */
  tasks?: unknown[]
  /** Otros hilos de este mismo plan que tienen que terminar antes (su número, desde 1, o su título). */
  after?: string[]
}

/** Un mensaje tuyo que continúa un hilo abierto: se le reenvía tal cual lo escribiste (el coordinador solo elige a cuál). */
export interface PlanToHilo {
  /** El id del hilo (el de su conversación) que le enseñaron. */
  hilo: string
}

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v ? [v] : [])

/** Los hilos que pide el plan, limpios: título con sentido, encargo y adjuntos únicos. */
export function parsePlanHilos(v: unknown): PlanHilo[] {
  const out: PlanHilo[] = []
  for (const x of asList(v)) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const title = cleanHiloTitle(r.title ?? r.titulo)
    const brief = cleanHiloBrief(r.brief ?? r.goal ?? r.encargo)
    if (!title || !brief) continue
    const attach = [...new Set(asList(r.attach ?? r.adjuntos).filter((m): m is string => typeof m === 'string' && !!m.trim()).map((m) => m.trim()))].slice(0, HILO_LIMITS.attach)
    const agent = typeof r.agent === 'string' && r.agent.trim() ? r.agent.trim().slice(0, 60) : undefined
    const tasks = Array.isArray(r.tasks) && r.tasks.length ? r.tasks.slice(0, 12) : undefined
    const after = [...new Set(asList(r.after ?? r.espera ?? r.dependsOn).map((x) => (typeof x === 'number' ? String(x) : typeof x === 'string' ? x.trim() : '')).filter(Boolean))].slice(0, HILO_LIMITS.perMessage)
    out.push({ title, brief, attach, ...(agent ? { agent } : {}), ...(tasks ? { tasks } : {}), ...(after.length ? { after } : {}) })
  }
  return out.slice(0, HILO_LIMITS.perMessage)
}

/**
 * Un hilo que propone quien coordina sin abrirlo (vista 4, 26 dic 2026): algo que el usuario no pidió pero que haría
 * falta enseguida. Sale en el chat como «Hilos que propongo» con «Iniciar»; `startedId` es su hilo, una vez iniciado.
 */
export interface ProposedHilo {
  title: string
  brief: string
  startedId?: string
}

/** Los hilos que propone el plan, limpios (como mucho 3, sin títulos repetidos ni los que ya abre). */
export function parseProposedHilos(v: unknown, opened: string[] = []): ProposedHilo[] {
  const norm = (x: string): string => x.toLocaleLowerCase().replace(/[«»"'.]/g, '').trim()
  const taken = new Set(opened.map(norm))
  const out: ProposedHilo[] = []
  for (const x of asList(v)) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const title = cleanHiloTitle(r.title ?? r.titulo)
    const brief = cleanHiloBrief(r.brief ?? r.goal ?? r.encargo)
    if (!title || !brief || taken.has(norm(title))) continue
    taken.add(norm(title))
    out.push({ title, brief })
  }
  return out.slice(0, HILO_LIMITS.proposed)
}

/**
 * Lo que sale de un hilo porque es otro tema (26 dic 2026, «Cambio de tema dentro de un hilo»): el mismo
 * orquestador que planifica el hilo lo decide en esa misma respuesta, sin otra llamada. `texto` es el trozo literal del
 * mensaje que se va; `hilo`, un hilo abierto del mismo chat al que va, o '' para uno nuevo hijo del chat principal;
 * `tasks`, sus tareas ya repartidas; `espera`, si necesita que este hilo termine antes.
 */
export interface PlanFuera {
  texto: string
  hilo: string
  title: string
  brief: string
  tasks: unknown[]
  espera: boolean
}

/** Las partes del mensaje que salen del hilo, limpias (como mucho las de un mensaje, sin título ni encargo, fuera). */
export function parseFuera(v: unknown): PlanFuera[] {
  const out: PlanFuera[] = []
  for (const x of asList(v)) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const title = cleanHiloTitle(r.title ?? r.titulo)
    const brief = cleanHiloBrief(r.brief ?? r.encargo ?? r.goal)
    if (!title || !brief) continue
    const texto = typeof r.texto === 'string' ? r.texto.trim().slice(0, 8000) : typeof r.text === 'string' ? r.text.trim().slice(0, 8000) : ''
    const hilo = typeof r.hilo === 'string' ? r.hilo.trim() : ''
    const tasks = Array.isArray(r.tasks) ? r.tasks.slice(0, 12) : []
    out.push({ texto, hilo, title, brief, tasks, espera: r.espera === true })
  }
  return out.slice(0, HILO_LIMITS.perMessage)
}

/** A qué hilos abiertos va el mensaje del usuario (ids sin repetir). */
export function parseToHilo(v: unknown): PlanToHilo[] {
  const out: PlanToHilo[] = []
  for (const x of asList(v)) {
    const id = typeof x === 'string' ? x : x && typeof x === 'object' ? String((x as Record<string, unknown>).hilo ?? (x as Record<string, unknown>).id ?? '') : ''
    const hilo = id.trim()
    if (hilo && !out.some((o) => o.hilo === hilo)) out.push({ hilo })
  }
  return out.slice(0, HILO_LIMITS.perMessage)
}

/**
 * El estado de un hilo a partir de lo que tiene dentro. `busy` lo sabe el motor (algo en marcha que aún no dejó
 * huella en las tareas, como un plan que se está escribiendo).
 */
export function hiloStateOf(input: { resolved?: boolean; busy?: boolean; tasks: Task[]; messages: ChatMessage[] }): HiloState {
  if (input.resolved) return 'resuelto'
  const { tasks, messages } = input
  if (tasks.some((t) => t.needsYou)) return 'te_necesita'
  // El cuadro de una clave, solo mientras alguien la espera (uno de antes de reiniciar ya no para nada).
  if (messages.some((m) => m.secretAsk?.state === 'pending') && tasks.some((t) => t.status === 'running')) return 'te_necesita'
  const last = messages[messages.length - 1]
  if (messages.some((m) => m.proposal?.status === 'pending') || (last?.questions && !last.questions.answered) || messages.some((m) => m.permission?.state === 'pending')) {
    return 'te_necesita'
  }
  if (input.busy || tasks.some((t) => t.status === 'running' || t.status === 'pending' || t.status === 'blocked')) return 'trabajando'
  // Lo último que se pidió: las tareas de su petición más reciente.
  const lastRun = [...tasks].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0]?.runId
  const ofLast = lastRun ? tasks.filter((t) => t.runId === lastRun) : []
  if (ofLast.length && ofLast.every((t) => t.status === 'failed' || t.status === 'cancelled')) return 'fallo'
  return 'listo'
}

/** Qué espera un hilo de ti: de qué tipo es y, si lo hay, su texto en una línea. */
export interface HiloNeed {
  kind: 'pregunta' | 'permiso' | 'plan' | 'clave' | 'bloqueo'
  text?: string
}

/**
 * Qué espera un hilo de ti, para el panel de hilos (vista 1, 26 dic): la pregunta abierta, el permiso, el plan por
 * aprobar, la clave o lo que dijo el agente al bloquearse. Nada si no espera nada.
 */
export function hiloNeedOf(tasks: Task[], messages: ChatMessage[]): HiloNeed | undefined {
  const line = (x: string | undefined): string | undefined => {
    const one = (x ?? '').replace(/\s+/g, ' ').trim()
    return !one ? undefined : one.length > 140 ? `${one.slice(0, 139)}…` : one
  }
  const with_ = (kind: HiloNeed['kind'], text?: string): HiloNeed => {
    const t = line(text)
    return t ? { kind, text: t } : { kind }
  }
  const last = messages[messages.length - 1]
  if (last?.questions && !last.questions.answered) return with_('pregunta', last.questions.items[0]?.question)
  const perm = [...messages].reverse().find((m) => m.permission?.state === 'pending')
  if (perm) return with_('permiso', perm.text)
  if (messages.some((m) => m.proposal?.status === 'pending')) return { kind: 'plan' }
  if (messages.some((m) => m.secretAsk?.state === 'pending')) return { kind: 'clave' }
  const blocked = tasks.find((t) => t.needsYou)
  if (blocked) return with_('bloqueo', blocked.blockedNote?.text || blocked.title)
  return undefined
}

/** Los grupos del panel de hilos, en el orden de la maqueta que eligió el equipo (26 dic 2026). */
export type HiloGroup = 'listo' | 'te_necesita' | 'trabajando' | 'espera' | 'fallo' | 'resuelto'
export const HILO_GROUPS: HiloGroup[] = ['listo', 'te_necesita', 'trabajando', 'espera', 'fallo', 'resuelto']

/**
 * En qué grupo va un hilo: uno que trabaja pero aún espera a otros hilos va en «Espera a otros hilos»; uno que esperaba
 * y no llegó a empezar (falló lo que esperaba o se cerró kywai), en «Parados», no en «Listo».
 */
export function hiloGroupOf(h: Pick<HiloSummary, 'state' | 'waitsFor' | 'resolved' | 'notStarted'>): HiloGroup {
  if (h.resolved || h.state === 'resuelto') return 'resuelto'
  if (h.state === 'trabajando' && h.waitsFor?.length) return 'espera'
  if (h.notStarted && h.state === 'listo') return 'fallo'
  return h.state
}

/**
 * Los hilos de un chat repartidos por grupo: cada grupo de lo más reciente a lo más antiguo; de los resueltos, solo los
 * `resolvedMax` últimos (los demás siguen en el historial).
 */
export function hilosByGroup(list: ConversationSummary[], parentId: string | undefined, resolvedMax = 5): Record<HiloGroup, ConversationSummary[]> {
  const out: Record<HiloGroup, ConversationSummary[]> = { listo: [], te_necesita: [], trabajando: [], espera: [], fallo: [], resuelto: [] }
  if (!parentId) return out
  for (const c of list) if (c.hilo && c.hilo.parentId === parentId) out[hiloGroupOf(c.hilo)].push(c)
  for (const g of HILO_GROUPS) {
    out[g].sort((a, b) => (g === 'resuelto' ? (b.hilo!.resolvedAt ?? b.updatedAt) - (a.hilo!.resolvedAt ?? a.updatedAt) : b.updatedAt - a.updatedAt))
  }
  out.resuelto = out.resuelto.slice(0, resolvedMax)
  return out
}

/**
 * Las tres secciones del panel de hilos, como en Claude Projects (27 dic 2026): «Esperando tu respuesta» (te
 * necesita o queda por revisar), «Trabajando» (también el que espera a otro hilo) y «Sin actividad» (parados y
 * resueltos). Cada fila lleva su grupo para el punto de estado y la línea de debajo.
 */
export type HiloSection = 'te_espera' | 'trabajando' | 'sin_actividad'
export const HILO_SECTIONS: { key: HiloSection; groups: HiloGroup[] }[] = [
  { key: 'te_espera', groups: ['te_necesita', 'listo'] },
  { key: 'trabajando', groups: ['trabajando', 'espera'] },
  { key: 'sin_actividad', groups: ['fallo', 'resuelto'] }
]

/** Los hilos de un chat por sección, con su grupo; `query` filtra por el título (sin mayúsculas ni acentos). */
export function hiloSections(
  list: ConversationSummary[],
  parentId: string | undefined,
  query = ''
): { key: HiloSection; items: { c: ConversationSummary; group: HiloGroup }[] }[] {
  const by = hilosByGroup(list, parentId)
  const fold = (x: string): string => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const q = fold(query.trim())
  return HILO_SECTIONS.map(({ key, groups }) => ({
    key,
    items: groups.flatMap((group) => by[group].filter((c) => !q || fold(c.title).includes(q)).map((c) => ({ c, group })))
  }))
}

/** El número de un PR de GitHub a partir de su dirección («#1128»), o '' si no lo es. */
export function prNumber(url: string | undefined): string {
  const m = url ? /\/pull\/(\d+)/.exec(url) : null
  return m ? `#${m[1]}` : ''
}

/** Hilos que se enseñan: los vivos (no resueltos), los que esperan antes. */
export function liveHilos(list: ConversationSummary[]): ConversationSummary[] {
  const rank: Record<HiloState, number> = { te_necesita: 0, trabajando: 1, fallo: 2, listo: 3, resuelto: 9 }
  return list
    .filter((c) => c.hilo && !c.hilo.resolved)
    .sort((a, b) => rank[a.hilo!.state] - rank[b.hilo!.state] || b.updatedAt - a.updatedAt)
}

/**
 * La lista de la barra lateral con los hilos colgando de su chat: cada conversación normal seguida de sus hilos vivos
 * (los resueltos no salen). Un hilo cuyo chat de origen ya no está sale suelto, donde le toca por fecha.
 */
export function withHilos(list: ConversationSummary[]): Array<{ c: ConversationSummary; depth: 0 | 1 }> {
  const parents = new Set(list.filter((c) => !c.hilo).map((c) => c.id))
  const kids = new Map<string, ConversationSummary[]>()
  for (const c of list) {
    if (!c.hilo || c.hilo.resolved) continue
    const p = c.hilo.parentId && parents.has(c.hilo.parentId) ? c.hilo.parentId : ''
    if (p) kids.set(p, [...(kids.get(p) ?? []), c])
  }
  const out: Array<{ c: ConversationSummary; depth: 0 | 1 }> = []
  for (const c of list) {
    if (c.hilo) {
      if (c.hilo.resolved) continue
      if (!c.hilo.parentId || !parents.has(c.hilo.parentId)) out.push({ c, depth: 0 })
      continue
    }
    out.push({ c, depth: 0 })
    for (const k of liveHilos(kids.get(c.id) ?? [])) out.push({ c: k, depth: 1 })
  }
  return out
}

/**
 * El primer mensaje de un hilo: el encargo y, debajo, los mensajes del chat principal elegidos, copiados tal cual
 * (cada uno cortado a HILO_LIMITS.attachChars). `labels` pone el nombre de quien habló y los textos fijos.
 */
export function buildHiloText(goal: string, attached: Array<{ who: string; text: string }>, heading: string): string {
  const parts = [cleanHiloBrief(goal)]
  const quoted = attached
    .map((m) => ({ who: m.who, text: m.text.trim() }))
    .filter((m) => m.text)
    .slice(0, HILO_LIMITS.attach)
    .map((m) => `— ${m.who}: ${m.text.length > HILO_LIMITS.attachChars ? `${m.text.slice(0, HILO_LIMITS.attachChars)}…` : m.text}`)
  if (quoted.length) parts.push(`${heading}\n${quoted.join('\n')}`)
  return parts.join('\n\n')
}

/**
 * A qué hilos del mismo plan espera cada uno (mejora 4): `after` con su número (desde 1) o su título. Solo vale esperar
 * a uno que va ANTES en la lista, así no puede haber esperas en círculo; lo demás se ignora. Devuelve, por hilo, los
 * índices de los que espera.
 */
export function hiloWaitIndexes(hilos: Array<Pick<PlanHilo, 'title' | 'after'>>): number[][] {
  const norm = (x: string): string => x.toLocaleLowerCase().replace(/[«»"'.]/g, '').trim()
  return hilos.map((h, i) => {
    const out = new Set<number>()
    for (const ref of h.after ?? []) {
      const n = /^\d+$/.test(ref) ? Number(ref) - 1 : hilos.findIndex((o) => norm(o.title) === norm(ref))
      if (n >= 0 && n < i) out.add(n)
    }
    return [...out].sort((a, b) => a - b)
  })
}

/**
 * Un aviso de hilos del chat principal (terminó, falló o te necesita), lo diga el sistema o quien coordina: no es una
 * respuesta a tu petición ni una pregunta, así que no cuenta como contexto, ni tapa una tarjeta abierta.
 */
export function isHiloNotice(m: { author: { type: string }; coordinated?: boolean; hilos?: Array<{ conversationId?: string; done?: unknown; note?: string }> }): boolean {
  return (m.author.type === 'system' || (m.author.type === 'agent' && !!m.coordinated)) && !!m.hilos?.length && m.hilos.some((h) => !!h.done && !!h.note)
}
