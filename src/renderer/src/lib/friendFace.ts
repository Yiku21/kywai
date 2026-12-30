import { animarCara } from './caraViva'
import { blobatar } from './blobatar/blob'

/**
 * La cara de una persona o de un grupo en Amigos: la misma de blobatar (misma forma, mismo texto → misma cara), pero
 * nunca morada. blobatar saca el color de un tono al azar del texto; si cae en los morados/violetas se cambia, de forma
 * fija para ese texto, por uno de los colores de kywai (azul, verde o naranja). Las demás caras no cambian.
 */

/** Tono OKLCH (0–360) de los colores de kywai: azul #207efe, verde #08ba7d y naranja #fe7c13. */
const BRAND_HUES = [258, 161, 51] as const

/** Del violeta al púrpura (el rosa y el azul quedan fuera): blobatar los pinta así entre estos tonos OKLCH. */
const PURPLE_FROM = 272
const PURPLE_TO = 350

function linear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

/** Tono y croma (OKLCH) de un color #rrggbb. */
function oklch(hex: string): { h: number; c: number } {
  const n = parseInt(hex.slice(1), 16)
  const r = linear((n >> 16) & 255)
  const g = linear((n >> 8) & 255)
  const b = linear(n & 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { h: (Math.atan2(bb, a) * 180) / Math.PI + (bb < 0 ? 360 : 0), c: Math.hypot(a, bb) }
}

/** El tono con el que blobatar pintó la cara: el del color más vivo del SVG (la cabeza). */
export function faceHue(svg: string): number | null {
  const colors = [...new Set(svg.match(/#[0-9a-fA-F]{6}/g) ?? [])].map(oklch)
  if (!colors.length) return null
  return colors.reduce((best, x) => (x.c > best.c ? x : best)).h
}

export const isPurple = (hue: number): boolean => hue >= PURPLE_FROM && hue < PURPLE_TO

/** Un número fijo para un texto (FNV-1a), para repartir los colores sin azar. */
function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

const cache = new Map<string, string>()

/** El SVG de la cara de `seed` (círculo de fondo, sin título), sin morados. */
export function friendFaceSvg(seed: string): string {
  let svg = cache.get(seed)
  if (svg) return svg
  svg = blobatar(seed, { background: 'circle', title: '' })
  const hue = faceHue(svg)
  if (hue !== null && isPurple(hue)) svg = blobatar(seed, { background: 'circle', title: '', hue: BRAND_HUES[hash(seed) % BRAND_HUES.length] })
  svg = animarCara(svg)
  cache.set(seed, svg)
  return svg
}
