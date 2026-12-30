import type { Task } from '@shared/types'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { irAlChatDelAviso } from '../header/irAlAviso'

/** Abre las tareas que fallaron: con una, la tarea; con varias, la lista para elegir. */
export function abrirFallidas(tasks: Task[], cuales: 'hoy' | 'todas'): void {
  if (tasks.length === 1) useCowork.getState().openTrace(tasks[0].id)
  else if (tasks.length) useCowork.setState({ fallidasOpen: cuales })
}

/** La conversación de una tarea: puede ser un hilo y no la que está abierta. */
async function conversacionDe(task: Task): Promise<string | undefined> {
  const st = useCowork.getState()
  const known = st.runConversations[task.runId]
  if (known) return known
  if (st.live.messages.some((m) => m.runId === task.runId)) return st.live.conversation?.id
  // Un espacio de la nube con una versión anterior no sabe contestar: se abre el proyecto.
  return (await api?.conversationOfRun?.(task.projectId, task.runId).catch(() => null)) ?? undefined
}

/** Lleva al chat donde se pidió la tarea, estés donde estés, y baja a lo último que se dijo de ella. */
export async function irAlChatDeLaTarea(task: Task): Promise<void> {
  await irAlChatDelAviso({ projectId: task.projectId, conversationId: await conversacionDe(task) })
  const { messages } = useCowork.getState().live
  const suyo = messages.findLast((m) => m.taskIds?.includes(task.id)) ?? messages.findLast((m) => m.runId === task.runId)
  if (suyo) useCowork.setState({ focusMessage: { id: suyo.id, terms: [], nonce: Date.now() } })
}
