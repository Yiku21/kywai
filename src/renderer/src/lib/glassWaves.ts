// Las ondas del fondo de cristal (ui/glass/GlassBackdrop.tsx), a gusto de cada usuario: la velocidad (0 = quietas) y el
// color. Se guardan en este dispositivo, como «Ajustar el vidrio». Solo se usan colores de kywai por defecto; el
// selector de color deja elegir cualquier otro.
import { useSyncExternalStore } from 'react'

const KEY = 'aicowork.glassWaves'

export interface GlassWaves {
  /** Velocidad relativa: 0 = quietas, 1 = normal, 2 = el doble. */
  speed: number
  /** Color de las ondas, #rrggbb. */
  color: string
}

// El de fábrica es el petróleo del estilo de kywai (7 dic 2026, maqueta «AF» que eligió el equipo).
// Quietas de fábrica (7 dic 2026: «el fondo se mueve»): se pueden animar en Ajustes con «Velocidad».
export const WAVES_DEFAULT: GlassWaves = { speed: 0, color: '#c8783e' }
export const WAVES_MAX_SPEED = 2

const HEX = /^#[0-9a-f]{6}$/i

export function parseGlassWaves(raw: unknown): GlassWaves {
  const out: GlassWaves = { ...WAVES_DEFAULT }
  if (!raw || typeof raw !== 'object') return out
  const r = raw as Record<string, unknown>
  if (typeof r.speed === 'number' && Number.isFinite(r.speed)) out.speed = Math.min(WAVES_MAX_SPEED, Math.max(0, r.speed))
  if (typeof r.color === 'string' && HEX.test(r.color)) out.color = r.color.toLowerCase()
  return out
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const mix = (c: [number, number, number], to: [number, number, number], k: number): [number, number, number] => [
  Math.round(c[0] + (to[0] - c[0]) * k),
  Math.round(c[1] + (to[1] - c[1]) * k),
  Math.round(c[2] + (to[2] - c[2]) * k)
]

/**
 * El fondo (liso, fijo en cada apariencia) y los dos tonos de la cinta de seda: `wave` sale del color elegido y `alt`
 * es el mismo algo más azul; la cinta pasa de uno a otro, como en la maqueta AF.
 */
export function wavePalette(hex: string, oscuro = true): { top: string; bot: string; wave: [number, number, number]; alt: [number, number, number]; oscuro: boolean } {
  const c = rgb(HEX.test(hex) ? hex : WAVES_DEFAULT.color)
  // La segunda hebra: el mismo color, más claro (antes tiraba a azul).
  const alt = mix(c, [255, 240, 225], 0.35)
  // El fondo es liso y tranquilo, como la maqueta AF: un gris azulado casi blanco en claro y un grafito neutro en oscuro (sin azul).
  if (!oscuro) return { top: 'rgb(245 246 247)', bot: 'rgb(236 237 239)', wave: mix(c, [255, 255, 255], 0.1), alt: mix(alt, [255, 255, 255], 0.15), oscuro }
  return { top: 'rgb(24 25 28)', bot: 'rgb(17 18 20)', wave: mix(c, [255, 222, 190], 0.45), alt: mix(alt, [255, 255, 255], 0.5), oscuro }
}

const listeners = new Set<() => void>()
let current: GlassWaves | null = null

export function glassWaves(): GlassWaves {
  if (current) return current
  try {
    const raw = localStorage.getItem(KEY)
    current = parseGlassWaves(raw ? JSON.parse(raw) : null)
  } catch {
    current = { ...WAVES_DEFAULT }
  }
  return current
}

export function setGlassWaves(change: Partial<GlassWaves> | null): void {
  current = change ? parseGlassWaves({ ...glassWaves(), ...change }) : { ...WAVES_DEFAULT }
  try {
    if (change) localStorage.setItem(KEY, JSON.stringify(current))
    else localStorage.removeItem(KEY)
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  for (const l of listeners) l()
}

export function isDefaultWaves(w: GlassWaves): boolean {
  return Math.abs(w.speed - WAVES_DEFAULT.speed) < 0.001 && w.color === WAVES_DEFAULT.color
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function onWavesChange(fn: () => void): () => void {
  return subscribe(fn)
}

export function useGlassWaves(): GlassWaves {
  return useSyncExternalStore(subscribe, glassWaves, glassWaves)
}
