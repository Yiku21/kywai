// Los datos de la vista «Equipo» y del «Resumen de mañana», sacados de lo que kywai ya tiene. Solo lee.
import { MCP_AGENT_KINDS, type McpAgentKind } from '@shared/extensions'
import { equipoDeProyecto, type EquipoDeProyecto } from '@shared/equipoProyecto'
import { todayUsage } from '@shared/todayUsage'
import type { AgentConfig } from '@shared/types'
import { hasKywaiBrowser, isTextOnly } from './agents'
import { getConfig } from './config'
import { projectTasksSince } from './conversations'
import { listInbox } from './inbox'
import { listMcp } from './extensions'
import { memoryOf } from './memory'
import { allAgents, offlineReason, relayPreview, tasks } from './orchestrator'
import * as store from './projects'
import type { DatosDeResumen } from './resumenManana'
import { usageRuns } from './usageLog'

/** Lo que cuenta para los papeles y los relevos de la vista «Equipo». */
const EQUIPO_MS = 30 * 86_400_000

export function equipoDelProyecto(projectId: string, now = Date.now()): EquipoDeProyecto {
  const mcp = listMcp()
  const ocupados = new Set([...tasks.values()].filter((t) => t.status === 'running' && t.projectId !== projectId).flatMap((t) => [t.agentId, ...(t.assignedBy ? [t.assignedBy] : [])]))
  const agents = getConfig().agents
  return equipoDeProyecto({
    agents,
    tasks: projectTasksSince(projectId, now - EQUIPO_MS),
    inbox: listInbox().filter((i) => i.projectId === projectId),
    motivo: offlineReason,
    fuera: (id) => ocupados.has(id),
    herramientas: (a: AgentConfig) => ({
      archivos: !isTextOnly(a.provider),
      navegador: hasKywaiBrowser(a.provider),
      extensiones: MCP_AGENT_KINDS.includes(a.provider as McpAgentKind) ? mcp.filter((m) => m.agents.includes(a.provider as McpAgentKind)).map((m) => m.title || m.id) : []
    }),
    relevo: (a, t) => relayPreview(a, t)?.id ?? null
  })
}

export function datosDeResumen(desde: number, now: number): DatosDeResumen {
  const tareas: DatosDeResumen['tareas'] = []
  let notas = 0
  for (const p of store.listProjects()) {
    // Un proyecto sin cambios no se carga: no hizo nada desde entonces.
    if (p.updatedAt < desde) continue
    try {
      for (const task of projectTasksSince(p.id, desde)) if ((task.finishedAt ?? 0) >= desde) tareas.push({ projectName: p.name, task })
      notas += memoryOf(p.id).filter((e) => e.privateTo && e.by !== 'user' && e.status !== 'superseded').length
    } catch {
      /* un proyecto que no se puede leer no quita el resto */
    }
  }
  return { tareas, inbox: listInbox(), notas, gasto: todayUsage(usageRuns(), now, getConfig().costs, desde) }
}
