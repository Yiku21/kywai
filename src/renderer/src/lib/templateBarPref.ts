// «Atajos sobre el chat» (29 nov 2026, pedido del equipo): la fila de plantillas de tareas (Review PR, Find bugs…) que
// había encima del cuadro de escribir ahora viene OCULTA de fábrica para dar más sitio al chat. Se vuelve a mostrar
// desde Ajustes → Apariencia. Se guarda en este dispositivo, como la Interfaz. Las órdenes con «/» no dependen de esto.
import { useSyncExternalStore } from 'react'

const KEY = 'aicowork.templateBar.v1'

const listeners = new Set<() => void>()
let current: boolean | null = null

/** ¿Se muestra la fila de plantillas sobre el chat? Apagada de fábrica. */
export function templateBarShown(): boolean {
  if (current !== null) return current
  try {
    current = localStorage.getItem(KEY) === '1'
  } catch {
    current = false
  }
  return current
}

export function setTemplateBarShown(on: boolean): void {
  current = on
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  for (const l of listeners) l()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useTemplateBarShown(): boolean {
  return useSyncExternalStore(subscribe, templateBarShown, () => false)
}

/** Solo para pruebas: olvida lo leído para volver a mirar el almacenamiento. */
export function resetTemplateBarPref(): void {
  current = null
}
