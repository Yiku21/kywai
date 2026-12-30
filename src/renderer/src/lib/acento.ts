// El color de acento (8 dic 2026: en vez de «Fondo de cristal», un «Color de acento» con circulitos para elegirlo).
// Cambia lo elegido, los botones principales, tus mensajes y la cinta de seda; el fondo sigue en grafito. Se guarda en
// este dispositivo. Los colores de cada acento están en styles/theme-petroleo.css (data-acento en <html>).
import { useSyncExternalStore } from 'react'
import { setGlassWaves } from './glassWaves'

const KEY = 'aicowork.acento'

export type AcentoId = 'cobre' | 'oro' | 'rosa' | 'plata' | 'cromo' | 'cromatico' | 'bronce' | 'petroleo' | 'azul' | 'verde' | 'violeta' | 'grafito'

/** Los acentos que se ofrecen: `muestra` es el círculo de Ajustes y `onda`, el color de la cinta de seda. */
export const ACENTOS: readonly { id: AcentoId; muestra: string; onda: string }[] = [
  // El de fábrica: naranja metalizado (7 dic 2026). Todos son metalizados (8 dic 2026).
  { id: 'cobre', muestra: 'linear-gradient(135deg, #f0bb8a, #b0642f 50%, #7f4520 75%, #a35c2c)', onda: '#c8783e' },
  { id: 'oro', muestra: 'linear-gradient(135deg, #f0d58a, #c9a23e 50%, #9a7720 75%, #b38d30)', onda: '#c9a23e' },
  { id: 'rosa', muestra: 'linear-gradient(135deg, #f3c3b6, #c98572 50%, #9c5b4b 75%, #b36f5e)', onda: '#d18f7e' },
  { id: 'plata', muestra: 'linear-gradient(135deg, #dfe3e8, #8a9099 50%, #5c626b 75%, #747a83)', onda: '#a8afb8' },
  { id: 'cromo', muestra: 'linear-gradient(135deg, #ffffff 0%, #c9cfd6 22%, #5a626c 48%, #f4f6f8 58%, #8a929c 80%, #3d434b)', onda: '#c3cad2' },
  { id: 'cromatico', muestra: 'conic-gradient(from 200deg, #ffffff, #ffc9e3, #c9d8ff, #c4fbe8, #fff0b8, #e6d2ff, #ffffff)', onda: '#d9d2ff' },
  { id: 'bronce', muestra: 'linear-gradient(135deg, #dcae74, #a8743a 50%, #7a5022 75%, #8f6230)', onda: '#b0803f' },
  { id: 'petroleo', muestra: 'linear-gradient(135deg, #7fd0d2, #2f8791 50%, #1d5d66 75%, #277580)', onda: '#4a90a0' },
  { id: 'azul', muestra: 'linear-gradient(135deg, #9cc4ff, #3a78db 50%, #1f4fa6 75%, #2e64c2)', onda: '#207efe' },
  { id: 'verde', muestra: 'linear-gradient(135deg, #8fe0bd, #26a172 50%, #146848 75%, #1d8a60)', onda: '#08ba7d' },
  { id: 'violeta', muestra: 'linear-gradient(135deg, #cdbffb, #8268dd 50%, #5640ad 75%, #6c55c6)', onda: '#8a6ff0' },
  { id: 'grafito', muestra: 'linear-gradient(135deg, #8a8f96, #4a4e55 50%, #2a2d31 75%, #3a3e44)', onda: '#8a8f96' }
]

export const ACENTO_DEFAULT: AcentoId = 'cobre'

export function isAcento(v: unknown): v is AcentoId {
  return ACENTOS.some((a) => a.id === v)
}

let current: AcentoId | null = null
const listeners = new Set<() => void>()

export function acento(): AcentoId {
  if (current) return current
  try {
    const raw = localStorage.getItem(KEY)
    current = isAcento(raw) ? raw : ACENTO_DEFAULT
  } catch {
    current = ACENTO_DEFAULT
  }
  return current
}

/** Lo pone en la página (al arrancar, antes de pintar nada). */
export function applyAcento(id: AcentoId = acento()): void {
  document.documentElement.dataset.acento = id
}

export function setAcento(id: AcentoId): void {
  current = id
  try {
    if (id === ACENTO_DEFAULT) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, id)
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  applyAcento(id)
  // La cinta de seda va del mismo color; quieta, como siempre.
  const a = ACENTOS.find((x) => x.id === id)
  if (a) setGlassWaves({ color: a.onda, speed: 0 })
  for (const l of listeners) l()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useAcento(): AcentoId {
  return useSyncExternalStore(subscribe, acento, acento)
}
