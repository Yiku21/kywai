// El espacio de los agentes se puede ver en 3D (la escena de Three.js) o en 2D (el mismo tema dibujado, con los agentes
// como ilustraciones animadas). El 2D gasta mucho menos (no usa WebGL) y se edita cambiando imágenes en
// assets/espacio2d/. Se cambia con el botón 3D / 2D de la cabecera del espacio y se recuerda en cada dispositivo.
// Sin elegir nunca: siempre 3D. El 2D queda solo para quien lo elija con el botón (o si el equipo no puede con WebGL).
import { useSyncExternalStore } from 'react'

export type SpaceMode = '3d' | '2d'

const KEY = 'aicowork.espacio.modo'
const listeners = new Set<() => void>()

export interface DeviceHints {
  cores?: number
  memoryGb?: number
  touchSmall?: boolean
  /** false si el equipo no puede abrir WebGL (sin tarjeta gráfica o con ella desactivada): ahí el 3D no se ve. */
  webgl?: boolean
}

/** El modo de partida si nunca se eligió: siempre 3D (el 2D es una opción para quien la quiera), salvo sin WebGL. */
export function defaultSpaceMode(h: DeviceHints): SpaceMode {
  return h.webgl === false ? '2d' : '3d'
}

function hasWebGL(): boolean | undefined {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return undefined
  }
}

function deviceHints(): DeviceHints {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number }
    return {
      cores: nav.hardwareConcurrency || undefined,
      memoryGb: nav.deviceMemory,
      touchSmall: matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900,
      webgl: hasWebGL()
    }
  } catch {
    return {}
  }
}

/**
 * Lo que se enseña al abrir: lo elegido, salvo que se eligiera el 3D y este equipo ahora no pueda abrirlo (sin tarjeta
 * gráfica, escritorio remoto, el sistema la desactivó tras un fallo). Ahí se enseña el 2D sin tocar lo elegido, y
 * `forced` lo dice para avisar. Antes se intentaba el 3D igual y toda la ventana se quedaba en blanco.
 */
export function startSpaceMode(stored: string | null, h: DeviceHints): { mode: SpaceMode; forced: boolean } {
  if (stored === '2d') return { mode: '2d', forced: false }
  if (stored === '3d') return h.webgl === false ? { mode: '2d', forced: true } : { mode: '3d', forced: false }
  return { mode: defaultSpaceMode(h), forced: false }
}

/** true si se eligió el 3D pero al abrir no se pudo y se enseña el 2D (lo lee el aviso del espacio). */
let forced2d = false

function read(): SpaceMode {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(KEY)
  } catch {
    /* sin almacenamiento */
  }
  const start = startSpaceMode(stored, deviceHints())
  forced2d = start.forced
  return start.mode
}

let current: SpaceMode | null = null

/** ¿Se abrió en 2D porque este equipo no pudo con el 3D que estaba elegido? */
export function spaceModeForced(): boolean {
  spaceMode()
  return forced2d
}

export function spaceMode(): SpaceMode {
  if (current == null) current = read()
  return current
}

export function setSpaceMode(mode: SpaceMode): void {
  current = mode
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* dura hasta cerrar */
  }
  listeners.forEach((l) => l())
}

/**
 * Cambia la vista solo hasta cerrar la app, sin tocar lo elegido: cuando el 3D falla se enseña el 2D, y la próxima vez
 * se vuelve a intentar el 3D (el fallo puede ser pasajero).
 */
export function showSpaceModeForNow(mode: SpaceMode): void {
  current = mode
  listeners.forEach((l) => l())
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useSpaceMode(): SpaceMode {
  return useSyncExternalStore(subscribe, spaceMode, spaceMode)
}
