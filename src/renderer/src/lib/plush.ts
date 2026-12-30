// Aspecto «Peluche»: cabezas de robot de fieltro, una distinta para cada agente principal (assets/peluche/<clave>.webp,
// pintadas con Meshy a partir de una misma receta) y cuatro blancas que se tiñen con el color de cualquier otro agente.
// El dibujo no lleva ojos: se pintan encima (lib/PlushAvatar.tsx en el chat, las fichas y el 2D; scene/plushCard.ts en
// el 3D) para que miren al puntero, parpadeen y cambien de expresión. La técnica (dibujo troceado + ojos aparte) viene
// de AnyModelBot (MIT); los dibujos son de kywai.
import type { AgentConfig } from '@shared/types'

/**
 * Medidas de cada dibujo en % del cuadrado (0–100): `v` es el visor negro (x0, y0, x1, y1), donde van los ojos; `top`,
 * dónde empieza la cabeza (lo de arriba es el adorno, que se balancea aparte).
 */
export interface PlushGeo {
  v: [number, number, number, number]
  top: number
}

export const PLUSH: Record<string, PlushGeo> = {
  claude: { v: [21.6, 46.9, 78.3, 79.1], top: 34.5 },
  codex: { v: [21.7, 47.6, 79.2, 76.9], top: 33.5 },
  gemini: { v: [22.5, 44.8, 77.5, 79.4], top: 33.5 },
  // La diadema de Hermes forma parte del casco, sin penacho móvil.
  hermes: { v: [22.7, 48.1, 76.3, 77.0], top: 12 },
  cotorra: { v: [22.4, 46.8, 77.7, 77.7], top: 33.7 },
  qwen: { v: [21.2, 45.3, 80.7, 79.3], top: 34.7 },
  muse: { v: [26.5, 52.5, 75.2, 79.0], top: 38.1 },
  becario: { v: [22.5, 47.5, 77.5, 78.0], top: 34.6 },
  local: { v: [19.5, 46.8, 80.9, 77.5], top: 33.5 },
  deepseek: { v: [19.8, 51.9, 80.0, 80.5], top: 40.6 },
  kimi: { v: [23.1, 40.8, 76.9, 72.6], top: 24.3 },
  grok: { v: [23.0, 46.3, 77.0, 76.2], top: 33.2 },
  copilot: { v: [21.6, 46.0, 79.5, 77.8], top: 33.0 },
  cursor: { v: [21.1, 47.3, 79.1, 74.5], top: 30.2 },
  openhands: { v: [21.3, 48.2, 78.8, 77.6], top: 36.7 },
  nvidia: { v: [22.5, 45.7, 76.3, 79.5], top: 35.2 },
  antigravity: { v: [21.5, 42.7, 78.2, 72.2], top: 27.2 },
  aider: { v: [21.6, 50.2, 78.6, 80.2], top: 38.7 },
  kilo: { v: [21.0, 46.5, 79.1, 74.2], top: 30.5 },
  goose: { v: [24.1, 51.7, 76.6, 79.2], top: 39.8 },
  amp: { v: [22.0, 45.1, 78.0, 77.3], top: 29.3 },
  mistral: { v: [20.2, 41.4, 79.8, 76.5], top: 29.4 },
  openclaw: { v: [22.0, 46.1, 77.9, 75.1], top: 31.4 },
  // Peluches de los agentes del catálogo que salían con su logo (3 dic 2026, pedido por el equipo): hechos con Nano Banana 2
  // en RunPod a partir de los de Kimi y Copilot, con el visor vacío (los ojos los pone PlushAvatar).
  junie: { v: [19.8, 40.9, 79.9, 73.4], top: 22.7 },
  letta: { v: [19.0, 42.2, 81.0, 78.6], top: 28.9 },
  kiro: { v: [20.3, 39.1, 79.4, 77.9], top: 25.0 },
  qoder: { v: [19.0, 41.7, 80.7, 78.4], top: 25.0 },
  auggie: { v: [19.0, 41.7, 80.5, 78.6], top: 24.2 },
  rovodev: { v: [18.8, 40.6, 81.0, 77.9], top: 25.8 },
  'open-interpreter': { v: [21.0, 38.0, 79.0, 79.0], top: 24.7 },
  forge: { v: [17.7, 39.3, 81.0, 78.6], top: 28.1 },
  minimax: { v: [18.8, 36.7, 81.2, 74.7], top: 19.5 },
  'deepseek-harness': { v: [19.3, 50.5, 80.5, 82.3], top: 37.2 },
  opencode: { v: [20.3, 44.5, 79.4, 79.2], top: 27.9 },
  gptme: { v: [21.5, 44.5, 79.0, 78.5], top: 28.9 },
  cline: { v: [18.2, 43.8, 81.5, 79.2], top: 28.1 },
  crush: { v: [21.9, 41.4, 78.1, 73.7], top: 24.2 },
  continue: { v: [20.6, 44.0, 78.9, 80.7], top: 30.2 },
  droid: { v: [19.0, 43.2, 80.7, 78.9], top: 27.3 },
  // El Agente kywai (el modelo propio de kywai Cloud): juguete de vinilo blanco con el visor grande, orejas azul y verde
  // y tres aros entrelazados con los colores del logo.
  kywai: { v: [22.4, 36.3, 77.3, 83.2], top: 27.3 },
  base1: { v: [21.2, 47.4, 78.9, 77.0], top: 36.8 },
  base2: { v: [23.3, 47.2, 77.0, 75.6], top: 29.0 },
  base3: { v: [23.1, 48.6, 77.3, 80.4], top: 39.0 },
  base4: { v: [19.0, 47.1, 80.6, 79.3], top: 35.2 }
}

function folder(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]))
}
/** Dos tamaños de cada dibujo: 384 px y 128 px (el pequeño para listas: el pelo no sale dentado al reducir). */
const IMAGES = folder(import.meta.glob('@/assets/peluche/*.webp', { eager: true, import: 'default' }) as Record<string, string>)

/** Dirección del dibujo de un peluche para pintarlo a `px` píxeles de pantalla. */
export function plushImage(key: string, px = 384): string | undefined {
  return (px <= 64 && IMAGES[`${key}@128`]) || IMAGES[key]
}

/** Los blancos que se tiñen con el color del agente cuando no tiene peluche propio. */
export const PLUSH_BASES = ['base1', 'base2', 'base3', 'base4'] as const

/**
 * Quién lleva qué peluche, por palabras de su id o su nombre. El orden importa: «Claude Code + DeepSeek» es DeepSeek
 * (el modelo que hay detrás), así que Claude va al final.
 */
const BY_WORD: Array<[RegExp, string]> = [
  [/deepseek.?harness/, 'deepseek-harness'],
  [/deepseek|codewhale/, 'deepseek'],
  [/junie/, 'junie'],
  [/letta/, 'letta'],
  [/kiro/, 'kiro'],
  [/qoder/, 'qoder'],
  [/auggie|augment/, 'auggie'],
  [/rovo/, 'rovodev'],
  [/open.?interpreter/, 'open-interpreter'],
  [/forge/, 'forge'],
  [/minimax/, 'minimax'],
  [/kimi/, 'kimi'],
  [/grok/, 'grok'],
  [/copilot/, 'copilot'],
  [/cursor/, 'cursor'],
  [/openhands/, 'openhands'],
  [/antigravity/, 'antigravity'],
  [/nvidia|nemotron|(^|[^a-z])nim([^a-z]|$)/, 'nvidia'],
  [/opencode/, 'opencode'],
  [/gptme/, 'gptme'],
  [/cline/, 'cline'],
  [/crush/, 'crush'],
  [/(^|[^a-z])continue([^a-z]|$)/, 'continue'],
  [/droid|factory/, 'droid'],
  [/aider/, 'aider'],
  [/kilo/, 'kilo'],
  [/goose/, 'goose'],
  [/(^|[^a-z])amp([^a-z]|$)/, 'amp'],
  [/mistral/, 'mistral'],
  [/openclaw/, 'openclaw'],
  [/ollama|lm ?studio|lmstudio|colibri|airllm|local/, 'local'],
  [/qwen/, 'qwen'],
  [/muse/, 'muse'],
  [/gemini/, 'gemini'],
  [/codex|openai/, 'codex'],
  [/hermes/, 'hermes'],
  [/claude/, 'claude']
]

/** Peluche por el logo del avatar, antes que por el nombre (un agente renombrado sigue siendo quien es). */
const BY_LOGO: Record<string, string> = {
  claude: 'claude',
  openai: 'codex',
  gemini: 'gemini',
  qwen: 'qwen',
  muse: 'muse',
  hermes: 'hermes',
  becario: 'becario',
  local: 'local'
}

/** Logo de los agentes de serie que no traen avatar propio (los demás proveedores no dicen nada del aspecto). */
const BY_PROVIDER: Record<string, string> = { claude: 'claude', codex: 'openai', gemini: 'gemini', qwen: 'qwen', muse: 'muse', hermes: 'hermes', ollama: 'local', lmstudio: 'local', colibri: 'local' }

type Who = Pick<AgentConfig, 'name'> & Partial<Pick<AgentConfig, 'id' | 'color' | 'avatar' | 'provider' | 'isSubagent' | 'specialty'>>

/** Hermes mantiene su identidad cuando firma como coordinador. Los especialistas y becarios llevan la suya. */
export function isHermesRobot(agent: Who): boolean {
  return agent.provider === 'hermes' && !agent.specialty && !agent.isSubagent
}

export interface PlushPick {
  key: string
  /** Color con el que se tiñe un peluche blanco (solo los de base). */
  tint?: string
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** El peluche de un agente: el suyo si lo tiene; si no, uno blanco (siempre el mismo para él) teñido con su color. */
export function plushFor(agent: Who): PlushPick {
  if (agent.isSubagent) return { key: 'becario' }
  // Un especialista de la bienvenida («Leo SEO») es él, no su motor: peluche blanco con el color de su oficio.
  if (agent.specialty) return { key: PLUSH_BASES[hash(agent.id || agent.name || '?') % PLUSH_BASES.length], tint: agent.color || '#5b7fe5' }
  // El Agente kywai se reconoce por su proveedor, no por el nombre: la cotorra que coordina también se llama «kywai».
  if (isHermesRobot(agent)) return { key: 'hermes' }
  if (agent.provider === 'kywai') return { key: 'kywai' }
  const text = `${agent.id ?? ''} ${agent.name}`.toLowerCase()
  // Los agentes de catálogo que van con otro modelo detrás («Claude Code + DeepSeek») se reconocen por el nombre.
  for (const [re, key] of BY_WORD.slice(0, -5)) if (re.test(text)) return { key }
  const logo = agent.avatar?.logo ?? (agent.provider ? BY_PROVIDER[agent.provider] : undefined)
  if (logo && BY_LOGO[logo]) return { key: BY_LOGO[logo] }
  for (const [re, key] of BY_WORD.slice(-5)) if (re.test(text)) return { key }
  return { key: PLUSH_BASES[hash(agent.id || agent.name || '?') % PLUSH_BASES.length], tint: agent.color || '#5b7fe5' }
}

/** Caras que saben poner los ojos (las mismas en el chat, el 2D y el 3D). */
export type PlushFace = 'open' | 'happy' | 'closed' | 'think' | 'focus' | 'heart' | 'x' | 'wide' | 'tired'

/** Detalle que sale alrededor de la cabeza (solo si el dibujo es grande). */
export type PlushFx = 'think' | 'bang' | 'zzz' | 'burst' | 'hearts' | null

export interface PlushMood {
  face: PlushFace
  fx: PlushFx
  /** Movimiento del cuerpo: respira, salta, tiembla, se ladea pensando o se va cayendo de sueño. */
  move: 'breathe' | 'hop' | 'shake' | 'ponder' | 'doze' | 'busy'
  /** Los ojos se quedan quietos (no siguen el puntero). */
  still?: boolean
}

/** Pose del agente (reposo, trabaja, piensa…, las de «Crea tu agente» y el 2D) → cara, detalle y movimiento. */
export function plushMood(pose: string | undefined): PlushMood {
  switch (pose) {
    case 'trabaja':
    case 'coordina':
      return { face: 'focus', fx: null, move: 'busy' }
    case 'piensa':
      return { face: 'think', fx: 'think', move: 'ponder', still: true }
    case 'espera':
      return { face: 'open', fx: null, move: 'breathe' }
    case 'te-necesita':
      return { face: 'wide', fx: 'bang', move: 'hop' }
    case 'celebra':
      return { face: 'happy', fx: 'burst', move: 'hop', still: true }
    case 'error':
      return { face: 'x', fx: null, move: 'shake', still: true }
    case 'cansado':
      return { face: 'tired', fx: null, move: 'doze' }
    case 'duerme':
      return { face: 'closed', fx: 'zzz', move: 'doze', still: true }
    case 'carino':
      return { face: 'heart', fx: 'hearts', move: 'hop', still: true }
    case 'contento':
      return { face: 'happy', fx: null, move: 'hop', still: true }
    default:
      return { face: 'open', fx: null, move: 'breathe' }
  }
}

export interface EyeStroke {
  d: string
  /** Relleno (true) o trazo (false) de grosor `w`. */
  fill: boolean
  w?: number
  /** Color propio (el corazón es rosa); sin él, el de los ojos. */
  color?: string
}

/**
 * Los dos ojos de una cara, en coordenadas del dibujo (0–100). `lx`/`ly` (−1…1) es hacia dónde miran y `open` (0–1)
 * cuánto están abiertos (parpadeo).
 */
export function plushEyes(geo: PlushGeo, face: PlushFace, lx = 0, ly = 0, open = 1): EyeStroke[] {
  const [x0, y0, x1, y1] = geo.v
  const w = x1 - x0
  const h = y1 - y0
  const cx0 = (x0 + x1) / 2 + lx * w * 0.08
  const cy = (y0 + y1) / 2 + ly * h * 0.12
  const r = h * 0.15
  const n = (v: number): string => v.toFixed(2)
  const out: EyeStroke[] = []
  for (const side of [-1, 1]) {
    const cx = cx0 + side * w * 0.2
    switch (face) {
      case 'happy':
        out.push({ d: `M${n(cx - r)} ${n(cy + r * 0.35)}Q${n(cx)} ${n(cy - r * 1.3)} ${n(cx + r)} ${n(cy + r * 0.35)}`, fill: false, w: r * 0.55 })
        break
      case 'closed':
        out.push({ d: `M${n(cx - r)} ${n(cy - r * 0.1)}Q${n(cx)} ${n(cy + r * 0.8)} ${n(cx + r)} ${n(cy - r * 0.1)}`, fill: false, w: r * 0.45 })
        break
      case 'think':
      case 'focus': {
        // Entornados: rayitas gruesas (pensar) o «> <» concentrado (trabajar).
        if (face === 'think') {
          out.push({ d: `M${n(cx - r)} ${n(cy)}H${n(cx + r)}`, fill: false, w: r * 0.7 })
        } else {
          const k = r * 0.75
          out.push({ d: `M${n(cx - side * k)} ${n(cy - k)}L${n(cx + side * k * 0.6)} ${n(cy)}L${n(cx - side * k)} ${n(cy + k)}`, fill: false, w: r * 0.5 })
        }
        break
      }
      case 'heart': {
        const k = r * 1.1
        out.push({
          d: `M${n(cx)} ${n(cy + k)}C${n(cx - k * 1.7)} ${n(cy)} ${n(cx - k)} ${n(cy - k * 1.35)} ${n(cx)} ${n(cy - k * 0.45)}C${n(cx + k)} ${n(cy - k * 1.35)} ${n(cx + k * 1.7)} ${n(cy)} ${n(cx)} ${n(cy + k)}Z`,
          fill: true,
          color: '#ff7aa8'
        })
        break
      }
      case 'x': {
        const k = r * 0.8
        out.push({ d: `M${n(cx - k)} ${n(cy - k)}L${n(cx + k)} ${n(cy + k)}M${n(cx + k)} ${n(cy - k)}L${n(cx - k)} ${n(cy + k)}`, fill: false, w: r * 0.45, color: '#ff6b7a' })
        break
      }
      case 'tired': {
        // Párpado medio caído: media píldora.
        const hh = r * 1.1
        out.push({ d: `M${n(cx - r * 0.8)} ${n(cy)}H${n(cx + r * 0.8)}V${n(cy + hh * 0.5)}Q${n(cx)} ${n(cy + hh)} ${n(cx - r * 0.8)} ${n(cy + hh * 0.5)}Z`, fill: true })
        break
      }
      default: {
        // Abiertos: píldoras verticales; «te necesita» las pone más grandes.
        const big = face === 'wide' ? 1.25 : 1
        const ew = r * 1.5 * big
        const eh = Math.max(r * 0.2, r * 2.1 * big * open)
        const rr = Math.min(ew / 2, eh / 2)
        out.push({ d: roundRect(cx - ew / 2, cy - eh / 2, ew, eh, rr), fill: true })
      }
    }
  }
  return out
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const n = (v: number): string => v.toFixed(2)
  return `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`
}

/** Color de los ojos de cada peluche (luz cálida en los cálidos, fría en los fríos). */
export function plushEyeColor(key: string): string {
  return EYE[key] ?? '#e8f6ff'
}

const EYE: Record<string, string> = {
  claude: '#ffd9a8',
  nvidia: '#dcffb0',
  codex: '#c5ffd9',
  gemini: '#cfe6ff',
  hermes: '#ffdc78',
  cotorra: '#f4ffb8',
  qwen: '#efdcff',
  muse: '#cfeeff',
  becario: '#fff2b0',
  local: '#fff1d6',
  deepseek: '#cfe0ff',
  kimi: '#fff1a8',
  grok: '#e6ecf5',
  copilot: '#ead9ff',
  cursor: '#e9f1ff',
  openhands: '#fff3c2',
  antigravity: '#cdeaff',
  aider: '#d4ffe6',
  kilo: '#fff5b8',
  goose: '#ffe2c2',
  amp: '#ffe08a',
  mistral: '#ffd7a8',
  openclaw: '#ffd0c8'
}

/** Rubor de las mejillas: el color de los ojos tirando a rosa. */
export const PLUSH_BLUSH = '#ff8f8f'
