// «Tu ordenador» en vivo: qué agente lo maneja y cómo se para. «Parar» (en el chat, diciendo «para» o cogiendo el ratón)
// corta las tareas que usan el ordenador: quedan pausadas, se pueden reanudar y cualquier acción que llegue después se
// rechaza.

interface Live {
  runId?: string
  /** Llegó de kywai cloud por «Este PC». */
  remote?: boolean
}

/** Lo parado se rechaza durante este tiempo (lo que aún llegue de esa tarea). */
const STOPPED_MS = 5 * 60_000
/** Las acciones rechazadas por «Parar» llevan esta marca (la nube la reconoce y para su tarea). */
export const STOPPED_MARK = 'KYWAI_PARADO'

const live = new Map<string, Live>()
const stopped = new Map<string, number>()
let stopHook: ((runId: string) => void) | null = null

/** El motor dice qué hacer al pulsar «Parar» (pausar esa ejecución). */
export function onComputerStop(fn: (runId: string) => void): void {
  stopHook = fn
}

/** kywai cloud: la persona pulsó «Parar» en su PC; se pausa aquí la tarea que lo usaba. */
export function remoteStopped(runId: string): void {
  try {
    stopHook?.(runId)
  } catch (e) {
    console.warn('[ordenador] no se pudo parar la tarea', e)
  }
}

const keyOf = (runId?: string, agentName?: string): string => runId ?? `sin-tarea:${agentName ?? ''}`

/** ¿Se paró esta ejecución? (sus acciones ya no se hacen). */
export function computerStopped(runId?: string, agentName?: string): boolean {
  const k = keyOf(runId, agentName)
  const at = stopped.get(k)
  if (at === undefined) return false
  if (Date.now() - at > STOPPED_MS) {
    stopped.delete(k)
    return false
  }
  return true
}

/** Un agente va a dar un paso en tu ordenador. */
export function computerStep(p: { agentName: string; runId?: string; remote?: boolean }): void {
  live.set(keyOf(p.runId, p.agentName), { ...(p.runId ? { runId: p.runId } : {}), ...(p.remote ? { remote: true } : {}) })
}

/** La ejecución terminó: ya no usa el ordenador. */
export function computerRunEnded(runId: string): void {
  live.delete(keyOf(runId))
}

/** «Parar»: corta todo lo que usa el ordenador ahora mismo. */
export function stopComputer(): void {
  const now = Date.now()
  for (const [k, l] of live) {
    stopped.set(k, now)
    if (l.runId && !l.remote) {
      try {
        stopHook?.(l.runId)
      } catch (e) {
        console.warn('[ordenador] no se pudo parar la tarea', e)
      }
    }
  }
  live.clear()
}
