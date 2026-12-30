// «Equipo en vivo»: ver a los agentes trabajando a la vez, con su cursor y su nombre (ver shared/livePresence.ts).
// Dos preferencias de este dispositivo: si se enseña (encendido de serie) y si la tarjeta está plegada a la tira de
// nombres. Se guardan en localStorage; sin almacenamiento duran hasta cerrar la app.
import { useSyncExternalStore } from 'react'

const KEY_ON = 'aicowork.equipoEnVivo'
const KEY_FOLDED = 'aicowork.equipoEnVivo.plegado'

interface Prefs {
  on: boolean
  folded: boolean
}

function load(): Prefs {
  try {
    return { on: localStorage.getItem(KEY_ON) !== '0', folded: localStorage.getItem(KEY_FOLDED) === '1' }
  } catch {
    return { on: true, folded: false }
  }
}

let current: Prefs | null = null
const listeners = new Set<() => void>()

function prefs(): Prefs {
  return (current ??= load())
}

function save(next: Prefs): void {
  current = next
  try {
    localStorage.setItem(KEY_ON, next.on ? '1' : '0')
    localStorage.setItem(KEY_FOLDED, next.folded ? '1' : '0')
  } catch {
    /* dura hasta cerrar */
  }
  listeners.forEach((l) => l())
}

export function setLivePresenceOn(on: boolean): void {
  save({ ...prefs(), on })
}

export function setLivePresenceFolded(folded: boolean): void {
  save({ ...prefs(), folded })
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** ¿Se enseña el equipo en vivo? (de serie, sí). */
export function useLivePresenceOn(): boolean {
  return useSyncExternalStore(subscribe, () => prefs().on, () => true)
}

/** ¿La tarjeta está plegada a la tira de nombres? */
export function useLivePresenceFolded(): boolean {
  return useSyncExternalStore(subscribe, () => prefs().folded, () => false)
}
