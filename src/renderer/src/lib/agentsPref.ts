// «Agentes» (Ajustes → General → Apariencia, 1 dic 2026, pedido del equipo): el interruptor que enseña u oculta todo lo de
// los agentes en su espacio: la escena 3D, el espacio 2D, la tarjeta «Equipo en vivo» y los controles de vista de la
// barra (3D/2D, la pestaña «Espacio» y la cámara). Encendido de fábrica. Apagado, en su sitio queda el fondo de ondas de
// seda estilo PSP (ui/glass/GlassBackdrop.tsx). Se guarda en este dispositivo, como la Interfaz.
import { useSyncExternalStore } from 'react'

const KEY = 'aicowork.agentes'

const listeners = new Set<() => void>()
let current: boolean | null = null

/** ¿Se enseñan los agentes en el espacio (3D o 2D)? Sí de fábrica. */
export function agentsOn(): boolean {
  if (current !== null) return current
  try {
    current = localStorage.getItem(KEY) !== '0'
  } catch {
    current = true
  }
  return current
}

export function setAgentsOn(on: boolean): void {
  current = on
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, '0')
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  for (const l of listeners) l()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useAgentsOn(): boolean {
  return useSyncExternalStore(subscribe, agentsOn, () => true)
}

/** Solo para pruebas: olvida lo leído para volver a mirar el almacenamiento. */
export function resetAgentsPref(): void {
  current = null
}
