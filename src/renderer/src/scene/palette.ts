// Apariencia del espacio digital: la Ciudad digital, oscura ('clasico') y clara ('marfil'), y la Oficina, de día
// ('oficina') y de noche ('sede'), que tiene su propio entorno (worlds/corporateWorlds.ts). Quién elige cuál: lib/theme.ts.
// Al cambiar de tema el mundo se vuelve a montar (los materiales leen la paleta al crearse) y los compartidos se repintan con onPalette.
import type { ThemeId } from '@/lib/theme'
import type { WorldStyle } from './worlds/models'

export const FOG_NEAR = 28
export const FOG_FAR = 62

type V3 = [number, number, number]

export interface ScenePalette {
  /** Entorno y plataformas propios (worlds/): la Oficina. Sin él, la Ciudad digital. */
  world?: WorldStyle
  /** Tema claro: los brillos se mezclan normal (sumados, sobre un fondo claro, no se verían). */
  light: boolean
  bg: string
  fog: string
  /** Suelo: losas (de A a B), juntas, losas encendidas, resplandor bajo el proyecto y hacia los lados. */
  floorA: V3
  floorB: V3
  floorLine: V3
  floorTile: V3
  floorGlow: V3
  floorSide: V3
  /** Ciudad: fachadas (de A a B), ventanas, ventanas lejanas, cornisas y tejados. */
  cityA: V3
  cityB: V3
  windows: [V3, V3, V3]
  windowDim: V3
  edges: [V3, V3]
  roof: V3
  /** Acentos: principal (en el clásico, azul), secundario (violeta) y terciario (cian). */
  primary: string
  secondary: string
  accent: string
  /** Cuerpos de estaciones, núcleo y zonas. */
  body: string
  bodyTop: string
  /** Aro de las estaciones, su borde bajo y el acento en reposo. */
  rim: string
  rimLow: string
  idle: string
  lights: {
    sky: string
    ground: string
    hemi: number
    ambient: string
    ambientI: number
    key: string
    keyI: number
    fill: string
    fillI: number
    env: [string, string, string, string]
  }
  /** Fuerza del viñeteado de los bordes (en claro, poco). */
  vignette: number
  /** Tinta del texto de los paneles holográficos (blanco; en los temas claros, oscura para que se lea). */
  ink?: V3
  /** Paneles de las zonas como cristal esmerilado (opacidad del fondo y su color). */
  frost?: { opacity: number; color: V3 }
  /** Fuerza del bloom (1 normal): más en los temas de luces. */
  bloom?: number
}

const CLASSIC: ScenePalette = {
  light: false,
  bg: '#04051a',
  fog: '#06071e',
  floorA: [0.016, 0.02, 0.058],
  floorB: [0.03, 0.036, 0.09],
  floorLine: [0.2, 0.32, 0.95],
  floorTile: [0.25, 0.3, 1.0],
  floorGlow: [0.06, 0.16, 0.5],
  floorSide: [0.12, 0.05, 0.3],
  cityA: [0.014, 0.017, 0.05],
  cityB: [0.035, 0.042, 0.11],
  windows: [
    [0.35, 0.95, 1.0],
    [0.62, 0.42, 1.0],
    [0.28, 0.5, 1.0]
  ],
  windowDim: [0.3, 0.48, 1.0],
  edges: [
    [0.25, 0.45, 1.0],
    [0.55, 0.35, 1.0]
  ],
  roof: [0.02, 0.03, 0.08],
  primary: '#3f7bff',
  secondary: '#8b5cff',
  accent: '#38d6ff',
  body: '#131733',
  bodyTop: '#1a2045',
  rim: '#4f8dff',
  rimLow: '#4f7dff',
  idle: '#5f8fb8',
  lights: {
    sky: '#3a3f9e',
    ground: '#05061a',
    hemi: 0.8,
    ambient: '#9aa6ff',
    ambientI: 0.22,
    key: '#dfe4ff',
    keyI: 1.15,
    fill: '#7c6bff',
    fillI: 0.4,
    env: ['#d8efff', '#4a6dff', '#8b6bff', '#9a6bff']
  },
  vignette: 0.55
}

// ---------- Colores en sRGB (como se escriben en CSS) ----------

const rgbOf = (hex: string): V3 => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255) as V3
}
const hexOf = (c: V3): string => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
const mixRgb = (a: V3, b: V3, t: number): V3 => a.map((v, i) => v + (b[i] - v) * t) as V3
const mixHex = (a: string, b: string, t: number): string => hexOf(mixRgb(rgbOf(a), rgbOf(b), t))

function hslOf([r, g, b]: V3): { h: number; s: number; l: number } {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s, l }
}

/** Un tema a partir de sus colores base: el borde bajo de las estaciones y el acento en reposo se derivan. */
function theme(p: Omit<ScenePalette, 'rimLow' | 'idle'>): ScenePalette {
  return { ...p, rimLow: p.rim, idle: mixHex(p.primary, p.body, 0.45) }
}

export const PALETTES: Record<ThemeId, ScenePalette> = {
  // Oficina: planta diáfana de día, blanco, gris acero y un azul de empresa.
  oficina: { ...CLASSIC, world: 'oficina', light: true, bloom: 0.25, vignette: 0.14,
    bg: '#e3e9ef', fog: '#e3e9ef', primary: '#2f6fe4', secondary: '#64748b', accent: '#0ea5e9',
    body: '#e6eaee', bodyTop: '#ffffff', rim: '#2f6fe4', rimLow: '#9ba5af', idle: '#8ea3bd',
    ink: [0.1, 0.13, 0.18], frost: { opacity: 0.9, color: [0.95, 0.96, 0.98] },
    lights: { sky: '#f4f8ff', ground: '#aab1b9', hemi: 1.25, ambient: '#ffffff', ambientI: 0.6,
      key: '#fff6ea', keyI: 2.0, fill: '#d2e1ff', fillI: 0.75, env: ['#ffffff', '#dbe6f5', '#b9c9de', '#8a96a6'] } },
  // Sede central: planta alta de un rascacielos de noche, azul marino, nogal y latón.
  sede: { ...CLASSIC, world: 'sede', light: false, bloom: 0.8, vignette: 0.4,
    bg: '#0a111d', fog: '#0c1422', primary: '#c8a86a', secondary: '#7f93ad', accent: '#e9d3a4',
    body: '#1b2230', bodyTop: '#273142', rim: '#c8a86a', rimLow: '#8a7448', idle: '#8f8a7c',
    frost: { opacity: 0.82, color: [0.07, 0.09, 0.13] },
    lights: { sky: '#53627e', ground: '#0b0f16', hemi: 0.75, ambient: '#c9d4ea', ambientI: 0.25,
      key: '#ffe2b8', keyI: 1.45, fill: '#6f8fc8', fillI: 0.55, env: ['#fff1d8', '#c8a86a', '#7f93ad', '#1b2230'] } },
  clasico: CLASSIC,
  // Claro y cálido: suelo de piedra, ciudad blanca con ventanas doradas, circuitos verdes y aros dorados.
  marfil: theme({
    light: true,
    bg: '#ece7dc',
    fog: '#e8e2d5',
    floorA: [0.86, 0.84, 0.78],
    floorB: [0.91, 0.89, 0.83],
    floorLine: [-1.6, -1.0, -1.4],
    floorTile: [0.3, 0.3, 0.2],
    floorGlow: [0.06, 0.06, 0.03],
    floorSide: [-0.06, -0.04, -0.06],
    cityA: [0.8, 0.78, 0.72],
    cityB: [0.94, 0.92, 0.87],
    windows: [
      [0.92, 0.72, 0.38],
      [0.48, 0.66, 0.54],
      [0.96, 0.84, 0.55]
    ],
    windowDim: [0.74, 0.72, 0.66],
    edges: [
      [0.76, 0.6, 0.32],
      [0.42, 0.62, 0.48]
    ],
    roof: [0.04, 0.04, 0.03],
    primary: '#2f8f68',
    secondary: '#c49a4a',
    accent: '#3fae84',
    body: '#d6cfbf',
    bodyTop: '#ebe5d8',
    rim: '#c49a4a',
    lights: {
      sky: '#fffaf0',
      ground: '#bfb6a2',
      hemi: 1.0,
      ambient: '#ffffff',
      ambientI: 0.55,
      key: '#fff6e6',
      keyI: 1.3,
      fill: '#cfe6da',
      fillI: 0.4,
      env: ['#ffffff', '#e8dcc0', '#cfe8da', '#d9cdb4']
    },
    vignette: 0.18,
    ink: [0.02, 0.16, 0.1]
  })
}

/** La paleta del tema actual (se cambia con setScenePalette antes de montar el mundo). */
export let palette: ScenePalette = CLASSIC

const listeners = new Set<(p: ScenePalette) => void>()

/** Repinta materiales compartidos (creados una vez al cargar el módulo) con cada paleta, también la actual. */
export function onPalette(fn: (p: ScenePalette) => void): void {
  listeners.add(fn)
  fn(palette)
}

export function setScenePalette(id: ThemeId): void {
  const next = PALETTES[id]
  if (next === palette) return
  palette = next
  listeners.forEach((fn) => fn(next))
}

/**
 * Un color de la escena clásica pasado al tema actual: los azules al principal, los violetas al secundario, los cian
 * al terciario (con la misma claridad relativa) y los cuerpos oscuros al de las estaciones. Los demás tonos (verde,
 * rojo, los colores de cada agente) se quedan. En el clásico devuelve el mismo color.
 */
export function tone(hex: string): string {
  const p = palette
  if (p === CLASSIC) return hex
  const src = rgbOf(hex)
  const { h, l } = hslOf(src)
  if (l < 0.2) return mixHex(p.body, p.bodyTop, Math.min(1, Math.max(0, (l - 0.09) / 0.09)))
  if (h < 185 || h > 275) return hex
  const target = h < 212 ? p.accent : h < 240 ? p.primary : p.secondary
  const ref = hslOf(rgbOf(target)).l
  // Los tonos claros se acercan al blanco; en un tema claro, al revés (sobre marfil el blanco no se ve).
  if (l > ref) return mixHex(target, p.light ? '#24302a' : '#ffffff', ((l - ref) / (1 - ref)) * (p.light ? 0.4 : 1))
  return mixHex(target, '#000000', (ref - l) / ref)
}

/**
 * La Ciudad digital de noche: su mismo cielo, niebla y luces, pero oscuros y con luz de luna fría. No hay ningún filtro
 * encima de la imagen: lo oscuro sale de bajar las luces, y lo que tiene luz propia (neón, ventanas, que sube con
 * NightGlow) destaca por contraste.
 */
export function nightOf(p: ScenePalette): { bg: string; fog: string; lights: ScenePalette['lights'] } {
  const L = p.lights, dark = 0.78
  return {
    bg: mixHex(p.bg, '#02040a', dark), fog: mixHex(p.fog, '#03060c', dark),
    lights: { sky: mixHex(L.sky, '#1b2540', 0.75), ground: mixHex(L.ground, '#000000', 0.7), hemi: L.hemi * 0.22,
      ambient: mixHex(L.ambient, '#8ea2d8', 0.55), ambientI: L.ambientI * 0.3, key: mixHex(L.key, '#a9bcff', 0.7), keyI: L.keyI * 0.24,
      fill: mixHex(L.fill, '#4f6bb0', 0.45), fillI: L.fillI * 0.35, env: L.env.map((c) => mixHex(c, '#0a0f1c', 0.7)) as [string, string, string, string] }
  }
}
