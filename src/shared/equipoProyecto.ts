// «Equipo» de un proyecto (31 dic 2026): qué agentes trabajan en él, qué papel hacen, con qué, quién los relevaría y cómo
// están ahora. Todo sale de lo que ya pasó en sus tareas: nada se reparte ni se releva desde aquí. Sin React ni disco.
import type { AgentConfig, AgentId, InboxItem, InboxKind, Task } from './types'

export type PapelDeEquipo = 'build' | 'review' | 'test' | 'coordinate'
/** needs: espera algo de ti; working: trabaja en este proyecto; waiting: tiene tareas en cola; off: no puede trabajar. */
export type EstadoDeEquipo = 'needs' | 'working' | 'waiting' | 'off' | 'free'

export interface RelevoVisto {
  taskId: string
  title: string
  from: AgentId
  to: AgentId
  at: number
  /** Por qué pasó («Era de Codex y pasó a Claude: sin cuota»). */
  why?: string
}

export interface MiembroDeEquipo {
  agentId: AgentId
  papeles: PapelDeEquipo[]
  estado: EstadoDeEquipo
  /** La tarea que hace, la que espera o el aviso que te necesita. */
  que?: { title: string; taskId?: string; inboxId?: string }
  /** Por qué no puede trabajar. */
  motivo?: string
  /** Está ocupado en otro proyecto. */
  fuera?: boolean
  hechas: number
  /** Habilidades que recibió en tareas de este proyecto. */
  habilidades: string[]
  herramientas: HerramientasDeAgente
  /** Quién seguiría ahora si este se queda sin cuota o falla. null: nadie puede. Sin él, no se releva (solo coordina). */
  relevo?: AgentId | null
}

export interface HerramientasDeAgente {
  /** Lee y cambia archivos y usa la terminal (si no, solo escribe texto). */
  archivos: boolean
  navegador: boolean
  /** Extensiones MCP que le llegan, por su nombre. */
  extensiones: string[]
}

export interface EquipoDeProyecto {
  miembros: MiembroDeEquipo[]
  /** Lo que te espera y no es de un agente concreto (un plan por aprobar). */
  avisos: { inboxId: string; title: string }[]
  relevos: RelevoVisto[]
}

export interface DatosDeEquipo {
  agents: AgentConfig[]
  /** Las del proyecto, de todas sus conversaciones. */
  tasks: Task[]
  inbox: InboxItem[]
  motivo(a: AgentConfig): string | null
  fuera(id: AgentId): boolean
  herramientas(a: AgentConfig): HerramientasDeAgente
  relevo(a: AgentConfig, t?: Task): AgentId | null
}

/** Avisos que piden una respuesta. Los que solo cuentan algo (un mensaje, un recordatorio) no cuentan. */
const PIDEN: readonly InboxKind[] = ['plan', 'stalled', 'question', 'verify-failed', 'conflict', 'failed', 'paused', 'budget', 'blocked', 'permission', 'secret', 'mac-permission', 'shared-request']
export const pideRespuesta = (i: Pick<InboxItem, 'kind' | 'resolvedAt' | 'dismissedAt' | 'archivedAt'>): boolean =>
  PIDEN.includes(i.kind) && !i.resolvedAt && !i.dismissedAt && !i.archivedAt

const ES_PRUEBA = /\b(pruebas?|tests?|testear|probar|e2e|qa)\b/i
const ORDEN: Record<EstadoDeEquipo, number> = { needs: 0, working: 1, waiting: 2, free: 3, off: 4 }
const RELEVOS_A_LA_VISTA = 8

export function equipoDeProyecto(d: DatosDeEquipo): EquipoDeProyecto {
  const base = new Map(d.agents.filter((a) => !a.isSubagent).map((a) => [a.id, a]))
  // Un ayudante o una copia trabaja por su agente.
  const dueno = (t: Task): AgentId => (base.has(t.agentId) ? t.agentId : (t.assignedBy ?? t.agentId))
  const byId = new Map(d.tasks.map((t) => [t.id, t]))
  const miembros: MiembroDeEquipo[] = []
  const abiertos = d.inbox.filter(pideRespuesta)
  const deQuien = (i: InboxItem): AgentId | undefined => {
    const t = i.taskId ? byId.get(i.taskId) : undefined
    return i.agentId ?? (t && dueno(t))
  }
  for (const a of base.values()) {
    const suyas = d.tasks.filter((t) => dueno(t) === a.id)
    const reviso = d.tasks.some((t) => t.verification?.by === a.id)
    if (!a.enabled && !suyas.length && !reviso) continue
    const papeles: PapelDeEquipo[] = []
    if (a.plannerOnly) papeles.push('coordinate')
    if (suyas.some((t) => !ES_PRUEBA.test(t.title))) papeles.push('build')
    if (reviso) papeles.push('review')
    if (suyas.some((t) => ES_PRUEBA.test(t.title))) papeles.push('test')

    const aviso = abiertos.find((i) => deQuien(i) === a.id)
    const enMarcha = suyas.find((t) => t.status === 'running')
    const enCola = suyas.find((t) => t.status === 'pending' || t.status === 'blocked')
    const motivo = a.enabled ? d.motivo(a) : null
    const estado: EstadoDeEquipo = aviso ? 'needs' : enMarcha ? 'working' : !a.enabled || motivo ? 'off' : enCola ? 'waiting' : 'free'
    const tarea = enMarcha ?? enCola
    miembros.push({
      agentId: a.id,
      papeles,
      estado,
      ...(aviso ? { que: { title: aviso.title, inboxId: aviso.id, ...(aviso.taskId ? { taskId: aviso.taskId } : {}) } } : tarea ? { que: { title: tarea.title, taskId: tarea.id } } : {}),
      ...(motivo ? { motivo } : {}),
      ...(!enMarcha && d.fuera(a.id) ? { fuera: true } : {}),
      hechas: suyas.filter((t) => t.status === 'done').length,
      habilidades: [...new Set(suyas.flatMap((t) => t.skills ?? []))],
      herramientas: d.herramientas(a),
      ...(a.plannerOnly ? {} : { relevo: d.relevo(a, tarea) })
    })
  }
  miembros.sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || Number(b.papeles.length > 0) - Number(a.papeles.length > 0) || b.hechas - a.hechas)
  const avisos = abiertos.filter((i) => !miembros.some((m) => m.agentId === deQuien(i))).map((i) => ({ inboxId: i.id, title: i.title }))
  const relevos = d.tasks
    .filter((t) => t.passedFrom && t.passedFrom !== dueno(t))
    .map((t): RelevoVisto => ({ taskId: t.id, title: t.title, from: t.passedFrom!, to: dueno(t), at: t.startedAt ?? t.createdAt, ...(t.why ? { why: t.why } : {}) }))
    .sort((a, b) => b.at - a.at)
    .slice(0, RELEVOS_A_LA_VISTA)
  return { miembros, avisos, relevos }
}
