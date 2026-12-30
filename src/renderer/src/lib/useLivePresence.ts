import { useEffect, useMemo, useState } from 'react'
import { derivePresence, deriveIdle, scopeRuntimes, scopeTasks, type AgentPresence, type IdleAgent } from '@shared/livePresence'
import type { Task } from '@shared/types'
import { useCowork, useData } from '@/store/cowork'
import { effectiveRuntimes } from './agentBusy'
import { actionLabel } from './progress'
import { serverNow } from './serverClock'

/**
 * Quién está trabajando, pensando o esperando ahora mismo (ver shared/livePresence.ts), puesto al día cada segundo
 * mientras haya alguien (los «hace 8 s» y el aviso de «callado» corren solos). Sin nadie activo no hay reloj.
 *
 * Solo cuenta lo del proyecto y el chat que se están mirando: al cambiar de uno a otro, el equipo cambia solo. En la
 * demo (que no tiene chats) sale todo el equipo.
 * `idle`: los agentes activados que ahora no trabajan, con su último paso en este chat si lo hubo.
 */
export function useLivePresence(): { presence: AgentPresence[]; idle: IdleAgent[]; tasks: Record<string, Task>; now: number } {
  const demo = useCowork((st) => st.mode === 'demo')
  const agents = useData((d) => d.agents)
  const order = useData((d) => d.agentOrder)
  const runtimes = useData((d) => d.runtimes)
  const allTasks = useData((d) => d.tasks)
  const messages = useData((d) => d.messages)
  const activeRunIds = useData((d) => d.activeRunIds)
  const [now, setNow] = useState(() => serverNow())
  const tasks = useMemo(() => (demo ? allTasks : scopeTasks(allTasks, messages, activeRunIds)), [demo, allTasks, messages, activeRunIds])
  const live = useMemo(() => {
    const seen = effectiveRuntimes(runtimes, tasks)
    return demo ? seen : scopeRuntimes(seen, tasks, activeRunIds.length > 0)
  }, [demo, runtimes, tasks, activeRunIds])
  const presence = useMemo(
    () => derivePresence({ agents, runtimes: live, tasks, now, label: (task) => actionLabel(task) }),
    // `now` entra: el estado «callado» depende de la hora.
    [agents, live, tasks, now]
  )
  const idle = useMemo(() => deriveIdle(agents, order, presence, tasks), [agents, order, presence, tasks])
  const active = presence.length > 0
  useEffect(() => {
    if (!active) return
    setNow(serverNow())
    const id = window.setInterval(() => setNow(serverNow()), 1000)
    return () => window.clearInterval(id)
  }, [active])
  return { presence, idle, tasks, now }
}
