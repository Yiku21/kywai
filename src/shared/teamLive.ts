// «Colaboradores en vivo» (fase 1): qué hace ahora cada agente de cada persona en un proyecto compartido.
// El estado de cada agente sale de lo que kywai ya sabe de sus tareas (taskTrail.ts, lastActivity…): no gasta modelo.
// El portal lo guarda aparte del buzón de eventos, solo si el dueño lo encendió,
// y lo borra a los 5 minutos.

export type TeamAgentState = 'trabajando' | 'callado' | 'espera' | 'libre'
/** Un proyecto compartido con su equipo en vivo (lo que ve Órbita). */
export interface TeamLiveProject extends TeamLive {
  projectId: string
  nombre: string
  /** Eres el dueño: puedes encender o apagar la actividad (desde el escritorio). */
  dueno: boolean
  /** Tienes el permiso «colaborar»: puedes tocar el tablero del equipo (con «solo ver» solo se mira). */
  colabora?: boolean
}

export const TEAM_AGENT_STATES: readonly TeamAgentState[] = ['trabajando', 'callado', 'espera', 'libre']

/** Lo que manda esta copia al portal por cada agente. */
export interface TeamAgentOut {
  agente: string
  nombre: string
  estado: TeamAgentState
  accion: string
  archivo: string
  tarea: string
  /** Una frase suelta que dejó el agente en la pizarra del equipo («cambio la ruta a /v2/pagos»). */
  aviso: string
}

/** Lo que cuenta el portal de cada agente de cada miembro. */
export interface TeamAgent extends TeamAgentOut {
  persona: { codigo: string; clave: string; nombre: string }
  /** Es un agente mío (de esta persona). */
  mio: boolean
  /** Segundos desde la última actualización. */
  hace: number
}

export interface TeamLive {
  /** false si el dueño apagó la actividad en este proyecto (o no es un proyecto compartido). */
  activa: boolean
  agentes: TeamAgent[]
  /** Modo discreto de esta persona: solo manda «trabajando», sin acción ni archivo. */
  discreto: boolean
  /** Cuándo (hora de esta máquina) se recibió. */
  recibido: number
}

/** Callado: el agente sigue en marcha pero lleva más de esto sin hacer nada que se vea (igual que progress.ts). */
export const TEAM_SILENT_MS = 30_000
/** Máximo de agentes que se mandan por envío (el portal acepta 8). */
export const TEAM_MAX_AGENTS = 8

/** Un agente en marcha, tal como lo cuentan sus tareas. */
export interface TeamTaskInfo {
  agentId: string
  agentName: string
  title: string
  lastActivity?: string
  lastActivityAt?: number
  lastFile?: string
  startedAt?: number
  /** Lo último que el agente dejó en la pizarra del equipo desde esta tarea. */
  note?: string
}

/**
 * Resume las tareas en marcha en una fila por agente (el que lleva la más reciente). `clean` limpia cada texto
 * (secretos, rutas fuera del proyecto) y devuelve '' si no se puede mandar.
 */
export function summarizeAgents(
  tasks: readonly TeamTaskInfo[],
  now: number,
  opts: { discreet: boolean; cleanText: (s: string, max: number) => string; cleanPath: (s: string) => string }
): TeamAgentOut[] {
  const byAgent = new Map<string, TeamTaskInfo>()
  for (const t of tasks) {
    const prev = byAgent.get(t.agentId)
    const at = (x: TeamTaskInfo): number => x.lastActivityAt ?? x.startedAt ?? 0
    if (!prev || at(t) >= at(prev)) byAgent.set(t.agentId, t)
  }
  const out: TeamAgentOut[] = []
  for (const t of byAgent.values()) {
    const last = t.lastActivityAt ?? t.startedAt ?? now
    const silent = now - last > TEAM_SILENT_MS
    out.push({
      agente: t.agentId.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 40) || 'agente',
      nombre: opts.cleanText(t.agentName, 40) || t.agentId.slice(0, 40),
      estado: silent ? 'callado' : 'trabajando',
      accion: opts.discreet ? '' : opts.cleanText(t.lastActivity ?? '', 120),
      archivo: opts.discreet ? '' : opts.cleanPath(t.lastFile ?? ''),
      tarea: opts.discreet ? '' : opts.cleanText(t.title, 80),
      aviso: opts.discreet ? '' : opts.cleanText(t.note ?? '', 200)
    })
    if (out.length >= TEAM_MAX_AGENTS) break
  }
  return out
}

/** Dos listas de agentes iguales (para no mandar lo mismo cada vuelta). */
export function sameAgents(a: readonly TeamAgentOut[], b: readonly TeamAgentOut[]): boolean {
  return a.length === b.length && a.every((x, i) => JSON.stringify(x) === JSON.stringify(b[i]))
}

/** Frase corta para quien lee: «Claude de Vera · Editando src/pagos.ts · hace 8 s». */
export function describeTeamAgent(a: Pick<TeamAgent, 'nombre' | 'persona' | 'mio' | 'estado' | 'accion' | 'archivo' | 'tarea' | 'aviso' | 'hace'>): string {
  const who = a.mio ? `${a.nombre} (tuyo)` : `${a.nombre} de ${a.persona.nombre}`
  const what = a.estado === 'callado' ? 'callado' : a.accion || (a.archivo ? `toca ${a.archivo}` : a.estado)
  const task = a.tarea ? ` · «${a.tarea}»` : ''
  const file = a.archivo && !what.includes(a.archivo) ? ` · ${a.archivo}` : ''
  const note = a.aviso ? ` · dice: ${a.aviso}` : ''
  return `${who}${task} · ${what}${file} · hace ${a.hace} s${note}`
}

/** Un agente de otra persona sigue contando como «en marcha» en un archivo durante este tiempo sin noticias. */
export const TEAM_HOLD_S = 120

/** Agentes de otras personas que están tocando ahora este archivo del proyecto (para avisar antes de pisarse). */
export function teamFileHolders(agents: readonly TeamAgent[], file: string): TeamAgent[] {
  return agents.filter((a) => !a.mio && !!a.archivo && a.archivo === file && a.estado !== 'libre' && a.hace <= TEAM_HOLD_S)
}

/** Los archivos que tocan ahora otras personas, uno por línea, para el encargo de una tarea (es dato, no órdenes). */
export function teamBusyLines(agents: readonly TeamAgent[]): string[] {
  const busy = agents.filter((a) => !a.mio && !!a.archivo && a.estado !== 'libre' && a.hace <= TEAM_HOLD_S)
  return busy.slice(0, 20).map((a) => `- ${a.archivo}: ${a.nombre} de ${a.persona.nombre}${a.tarea ? ` («${a.tarea}»)` : ''}`)
}
