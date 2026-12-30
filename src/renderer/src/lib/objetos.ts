// Aspecto «Objetos» de los agentes (13 dic 2026): objetos con ojos de Open Bot Avatar (open-bot-avatar, MIT, de
// Dominik Scholz). Cada agente es un objeto (una bombilla, un cohete, una taza…) con su color, y su cara cambia con lo
// que hace: los seis estados del motor (en reposo, pensando, trabajando, esperando, bloqueado, terminado) son los
// mismos que los de kywai. Los dibujos de assets/objetos/*.json son la galería del proyecto (también MIT).
import { examples, validateAvatar, type AvatarDefinition, type AvatarMood, type AvatarState } from 'open-bot-avatar'
import { create } from 'zustand'
import type { AgentConfig } from '@shared/types'
import { OBJETO_ACABADOS, type ObjetoAcabado } from '@shared/agentFigure'
import { plushFor } from './plush'

const GALLERY = import.meta.glob('@/assets/objetos/*.json', { eager: true, import: 'default' }) as Record<string, unknown>

/** Todos los objetos: los del paquete y los de la galería, por id. Los que no pasan la comprobación se quedan fuera. */
export const OBJETOS: Record<string, AvatarDefinition> = (() => {
  const all: Record<string, AvatarDefinition> = {}
  for (const def of examples) all[def.id] = def
  for (const raw of Object.values(GALLERY)) {
    const r = validateAvatar(raw)
    if (r.ok) all[r.value.id] = r.value
  }
  return all
})()

/** Objeto de cada peluche conocido (el mismo agente que reconoce plushFor): así cada motor tiene siempre el suyo. */
const BY_PLUSH: Record<string, string> = {
  cotorra: 'chat',
  hermes: 'chat',
  kywai: 'sprout',
  claude: 'brain',
  codex: 'controller',
  gemini: 'star',
  qwen: 'cloud',
  muse: 'palette',
  becario: 'egg',
  local: 'mug',
  deepseek: 'rocket',
  'deepseek-harness': 'rocket',
  copilot: 'shield',
  kimi: 'bunny',
  grok: 'magnifier',
  junie: 'book',
  forge: 'barbell'
}

/** Los que se reparten entre los demás agentes (por su id, siempre el mismo para cada uno). */
const POOL = ['lightbulb', 'mug', 'ghost', 'cat', 'camera', 'paint-brush', 'watering-can', 'witch-hat', 'bull', 'colors', 'egg', 'book']

/** Color de la cotorra coordinadora (el peluche verde de kywai). */
export const COORDINATOR_COLOR = '#3fae6c'

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

type Who = Pick<AgentConfig, 'name'> & Partial<Pick<AgentConfig, 'id' | 'color' | 'avatar' | 'provider' | 'isSubagent' | 'specialty' | 'figure'>>

/** El objeto de un agente, o el de un peluche concreto (`key`, la cotorra es «cotorra»). */
export function objetoFor(agent: Who, key?: string): AvatarDefinition {
  // El que eligió en su ficha («Aspecto de …») va por delante.
  const chosen = key ? undefined : agent.figure?.objeto
  if (chosen && OBJETOS[chosen]) return OBJETOS[chosen]
  const k = key ?? plushFor(agent).key
  const own = BY_PLUSH[k]
  const pool = POOL.filter((id) => OBJETOS[id])
  const id = own && OBJETOS[own] ? own : pool[hash(agent.id || agent.name || '?') % pool.length]!
  return OBJETOS[id] ?? examples[0]!
}

/** Lo que hace el agente (las poses de kywai: reposo, trabaja, piensa…) → estado y ánimo del objeto. */
export function objetoState(pose: string | undefined): { state: AvatarState; mood: AvatarMood } {
  switch (pose) {
    case 'trabaja':
    case 'coordina':
      return { state: 'working', mood: 'neutral' }
    case 'piensa':
      return { state: 'thinking', mood: 'neutral' }
    // «Esperando» entorna los ojos: sirve también para cansado y dormido.
    case 'espera':
    case 'cansado':
    case 'duerme':
      return { state: 'waiting', mood: 'neutral' }
    // «Bloqueado» se vuelve un «!»: te necesita o algo falló.
    case 'te-necesita':
    case 'error':
      return { state: 'blocked', mood: 'neutral' }
    case 'celebra':
      return { state: 'done', mood: 'happy' }
    case 'contento':
    case 'carino':
      return { state: 'idle', mood: 'happy' }
    default:
      return { state: 'idle', mood: 'neutral' }
  }
}

/** Ojos oscuros sobre colores claros y claros sobre los oscuros, para que siempre se vean. */
export function objetoEyeColor(color: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return '#151515'
  const n = parseInt(m[1]!, 16)
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
  return lum < 0.32 ? '#f4f4f2' : '#151515'
}

/** Color del objeto de un agente: el elegido en su ficha o, si no, el del agente. */
export function objetoColor(agent: Who, fallback = '#5b7fe5'): string {
  return agent.figure?.color || agent.color || fallback
}

/** Acabado de los objetos: liso, afelpado (pelo) o cristal. Por dispositivo, como el aspecto; cada agente puede llevar el suyo. */
export type { ObjetoAcabado }
export const ACABADOS: ObjetoAcabado[] = [...OBJETO_ACABADOS]

/** Nombre de cada objeto en el selector (los ids vienen en inglés de open-bot-avatar). */
export const OBJETO_NOMBRE: Record<string, string> = {
  controller: 'Mando',
  barbell: 'Pesa',
  mug: 'Taza',
  lightbulb: 'Bombilla',
  chat: 'Bocadillo',
  sprout: 'Brote',
  'watering-can': 'Regadera',
  book: 'Libro',
  brain: 'Cerebro',
  bull: 'Toro',
  bunny: 'Conejo',
  camera: 'Cámara',
  cat: 'Gato',
  cloud: 'Nube',
  colors: 'Colores',
  egg: 'Huevo',
  ghost: 'Fantasma',
  magnifier: 'Lupa',
  'paint-brush': 'Pincel',
  palette: 'Paleta',
  rocket: 'Cohete',
  shield: 'Escudo',
  star: 'Estrella',
  'witch-hat': 'Sombrero de bruja'
}
const KEY = 'aicowork.agentes.objetos.acabado'

export function parseAcabado(v: string | null): ObjetoAcabado {
  return v && (ACABADOS as string[]).includes(v) ? (v as ObjetoAcabado) : 'afelpado'
}

export const useObjetoAcabado = create<{ acabado: ObjetoAcabado; setAcabado(a: ObjetoAcabado): void }>((set) => ({
  acabado: (() => {
    try {
      return parseAcabado(localStorage.getItem(KEY))
    } catch {
      return 'afelpado'
    }
  })(),
  setAcabado(acabado) {
    try {
      localStorage.setItem(KEY, acabado)
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
    set({ acabado })
  }
}))
