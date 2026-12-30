import { useEffect, useMemo, useRef } from 'react'
import { pastSteps, screenFor, type LiveScreen, type PastStep } from '@shared/liveScreen'
import type { AgentPresence } from '@shared/livePresence'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { useLivePresence } from './useLivePresence'

export interface AgentScreen {
  presence: AgentPresence
  /** Lo que hace ahora (su último paso real), o null si aún no hay ninguno. */
  screen: LiveScreen | null
  /** Lo que ya hizo en esta tarea, en orden. */
  past: PastStep[]
}

/**
 * Una pantalla por agente que trabaja en el chat que se está mirando: su último paso real (archivo que escribe, comando
 * que ejecuta…). Los que no hacen nada o esperan su turno no salen (15 dic 2026). Lo nuevo llega por
 * los eventos de la tarea (store.liveTrace); lo que pasó antes de abrir el panel se pide una vez a su registro.
 */
export function useLiveScreens(): { screens: AgentScreen[]; waiting: string[]; now: number } {
  // Solo los que trabajan: quien espera su turno sale cuando empieza.
  const all = useLivePresence()
  const now = all.now
  const waiting = useMemo(() => all.presence.filter((p) => p.state === 'waiting').map((p) => p.name), [all.presence])
  const presence = useMemo(() => all.presence.filter((p) => p.state !== 'waiting'), [all.presence])
  const liveTrace = useCowork((st) => st.liveTrace)
  const mode = useCowork((st) => st.mode)
  const asking = useRef(new Set<string>())

  // Lo que falta de la tarea de cada uno que trabaja se pide una vez a su registro. Si
  // el almacén lo suelta (guarda solo las 12 tareas más recientes), se vuelve a pedir al hacer falta.
  useEffect(() => {
    if (!api || mode !== 'live') return
    const ids = presence.map((p) => p.taskId)
    for (const id of ids) {
      if (!id || asking.current.has(id) || useCowork.getState().liveTrace[id]) continue
      asking.current.add(id)
      api.getTaskTrace(id).then(
        (list) => {
          asking.current.delete(id)
          useCowork.getState().seedLiveTrace(id, list)
        },
        // Sin respuesta: se reintenta pasados unos segundos, no cada segundo.
        () => void window.setTimeout(() => asking.current.delete(id), 10_000)
      )
    }
  }, [presence, mode])

  const screens = presence.map((p) => ({
    presence: p,
    screen: p.taskId ? screenFor(liveTrace[p.taskId] ?? [], true) : null,
    past: p.taskId ? pastSteps(liveTrace[p.taskId] ?? []) : []
  }))
  return { screens, waiting, now }
}

/** Si hay alguien del equipo en marcha (trabajando o esperando su turno en la misma petición). Sin nadie, «En vivo» no se ofrece. */
export function useAlguienEnMarcha(): boolean {
  return useLivePresence().presence.length > 0
}
