// Los avisos de estado de un agente que no cuenta sus herramientas una a una (Hermes, Aider…: «Trabajando», «OmniRoute
// no responde: sigue con…») salen en el chat como pasos. Nadie avisaba de que acababan y se quedaban en «En marcha…»
// para siempre (30 dic 2026): cada uno termina cuando empieza el siguiente, y el último, con la tarea.
import type { TraceUpdate } from './agents/types'

export interface ActivitySteps {
  /** Empieza un paso (y da por hecho el anterior). */
  step(text: string): void
  /** Acaba el paso abierto, si lo hay. */
  close(ok?: boolean): void
}

export function activitySteps(push: (u: TraceUpdate) => void): ActivitySteps {
  let n = 0
  let open: string | null = null
  const close = (ok = true): void => {
    if (!open) return
    push({ type: 'result', id: open, ok })
    open = null
  }
  return {
    step(text) {
      close()
      open = `actividad-${++n}`
      push({ type: 'tool', id: open, tool: 'other', title: text })
    },
    close
  }
}
