import type { AgentId, AgentRuntime, Task } from '@shared/types'

/**
 * Lo que de verdad hace un agente, para dibujarlo en el espacio 3D y 2D. El servidor deja al agente «libre» en
 * algunos tramos en los que su tarea sigue en marcha: kywai monta el vídeo, graba las voces, espera a que repases el
 * guion, reintenta tras un error pasajero… El chat enseña la tarea «Trabajando» y el espacio lo enseñaba en reposo
 * (o dormido). Si el agente figura libre y tiene una tarea en marcha, se le ve trabajando en ella, con lo último que
 * hace. Desconectado, con error o esperando a otro no se toca: eso ya lo dice el servidor.
 */
export function effectiveRuntime(agentId: AgentId, rt: AgentRuntime | undefined, tasks: Record<string, Task>): AgentRuntime | undefined {
  if (rt && rt.activity !== 'idle') return rt
  const task = runningTaskOf(agentId, tasks)
  if (!task) return rt
  return {
    ...(rt ?? { agentId, location: 'station' as const }),
    activity: 'working',
    taskId: task.id,
    lastActivity: task.lastActivity || rt?.lastActivity,
    lastActivityAt: rt?.lastActivityAt ?? task.startedAt
  }
}

/** La tarea en marcha más reciente de un agente (o nada). */
export function runningTaskOf(agentId: AgentId, tasks: Record<string, Task>): Task | undefined {
  let best: Task | undefined
  for (const t of Object.values(tasks)) {
    if (t.status !== 'running' || t.agentId !== agentId) continue
    if (!best || (t.startedAt ?? 0) > (best.startedAt ?? 0)) best = t
  }
  return best
}

/** effectiveRuntime para todo el equipo (los que no cambian conservan el mismo objeto). */
export function effectiveRuntimes(runtimes: Record<AgentId, AgentRuntime>, tasks: Record<string, Task>): Record<AgentId, AgentRuntime> {
  let out: Record<AgentId, AgentRuntime> | null = null
  for (const t of Object.values(tasks)) {
    if (t.status !== 'running' || (out ?? runtimes)[t.agentId]?.activity === 'working') continue
    const rt = effectiveRuntime(t.agentId, runtimes[t.agentId], tasks)
    if (rt && rt !== runtimes[t.agentId]) (out ??= { ...runtimes })[t.agentId] = rt
  }
  return out ?? runtimes
}
