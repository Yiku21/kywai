// Los hilos del proyecto abierto (conversaciones hijas del chat principal), al día con los avisos de «conversations.updated»
// y con cada tarea que empieza o acaba (para que «quién trabaja ahora» no se quede en el primero hasta el final).
//
// La lista es una para todos: la usan el panel, la cabecera y cada mensaje con tarjetas de hilos, y antes cada uno la
// pedía por su cuenta con cada aviso (un chat con 30 tarjetas, 30 peticiones iguales a la vez).
import { useEffect } from 'react'
import { create } from 'zustand'
import type { ConversationSummary } from '@shared/types'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'

const NONE: ConversationSummary[] = []
/** Las tareas cambian de estado a ráfagas: por ellas se pide la lista como mucho una vez por segundo. */
const TASKS_MS = 1000

const useLists = create<Record<string, ConversationSummary[]>>(() => ({}))

/** Mantiene al día los hilos de un proyecto mientras alguien los mire. Devuelve cómo pararlo. */
function watch(projectId: string): () => void {
  let alive = true
  let asked = 0
  let timer: number | undefined
  const load = (): void => {
    const n = ++asked
    void api?.listConversations(projectId).then(
      (all) => {
        // Solo vale la última petición: una respuesta vieja que llega tarde no pisa a la nueva.
        if (alive && n === asked) useLists.setState({ [projectId]: Array.isArray(all) ? all.filter((c) => !!c.hilo) : NONE })
      },
      () => undefined
    )
  }
  const off = useCowork.subscribe((st, prev) => {
    if (st.conversationsTick !== prev.conversationsTick) return load()
    if (st.taskStatusTick === prev.taskStatusTick || timer !== undefined) return
    timer = window.setTimeout(() => {
      timer = undefined
      load()
    }, TASKS_MS)
  })
  load()
  return () => {
    alive = false
    off()
    window.clearTimeout(timer)
    useLists.setState((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== projectId)), true)
  }
}

const watching = new Map<string, { users: number; stop: () => void }>()

export function useHilos(projectId: string | undefined): ConversationSummary[] {
  const on = useCowork((st) => st.config.hilos !== false)
  const wanted = api && projectId && on ? projectId : undefined
  useEffect(() => {
    if (!wanted) return
    let w = watching.get(wanted)
    if (!w) watching.set(wanted, (w = { users: 0, stop: watch(wanted) }))
    const mine = w
    mine.users++
    return () => {
      if (--mine.users) return
      watching.delete(wanted)
      mine.stop()
    }
  }, [wanted])
  return useLists((all) => (wanted ? all[wanted] : undefined) ?? NONE)
}
