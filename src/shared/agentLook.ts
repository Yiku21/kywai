// «Crea tu agente»: el aspecto propio de cada agente en el estilo «líquido» de kywai (gominola translúcida con brillo
// por dentro, borde irisado y ojos grandes). El usuario elige piezas de una plantilla (forma, color, ojos, boca,
// dibujo y complemento) y Meshy dibuja el personaje con la imagen de estilo de kywai como referencia; luego saca sus
// 8 expresiones a partir de esa misma imagen, para que sea siempre el mismo personaje. Vale para cualquier agente,
// también los que se añadan en el futuro, sin dibujar nada a mano.

/** Las 8 expresiones que se guardan de cada agente (la primera es el propio personaje). */
export const LOOK_STATES = ['reposo', 'trabaja', 'piensa', 'te-necesita', 'celebra', 'error', 'cansado', 'duerme'] as const
export type LookState = (typeof LOOK_STATES)[number]

export interface LookChoices {
  shape: string
  color: string
  eyes: string
  mouth: string
  pattern: string
  extra: string
  /** Algo más que quiera el usuario, con sus palabras (opcional, corto). */
  detail?: string
}

/** Lo que se guarda en la configuración del agente. Las imágenes están en la carpeta de datos (aspecto-agentes/<id>/). */
export interface AgentLookSaved {
  choices: LookChoices
  /** Cuándo se hizo (para que las imágenes nuevas no salgan de la caché). */
  version: number
  /** Expresiones que hay hechas (al menos «reposo»). */
  states: LookState[]
  /** Tiene modelo 3D (modelo.glb). */
  model3d?: boolean
  /** Número del diseño compartido con la comunidad (espera revisión o ya está en la galería). */
  shared?: number
  /** Diseños anteriores, el más nuevo primero, para volver a uno sin gastar (aspecto-agentes/<id>.anteriores/<version>/). */
  previous?: LookPrevious[]
}

/** Un diseño anterior que se puede recuperar. */
export type LookPrevious = Omit<AgentLookSaved, 'previous'>

/** Un diseño de la galería de la comunidad (lo sirve el portal de kywai Cloud). */
export interface CommunityLook {
  id: number
  nombre: string
  piezas: Record<string, string>
  estados: LookState[]
  /** Permiso del portal para ver sus imágenes (caduca a las 24 h). */
  firma?: string
}

/** La galería de la comunidad y la dirección de sus imágenes («<base>/<id>/<estado>.png»). */
export interface CommunityGallery {
  base: string
  designs: CommunityLook[]
}

/** Cuántos diseños anteriores se guardan por agente. */
export const LOOK_HISTORY = 8

/** Carpeta (dentro de la dirección de las imágenes) de los diseños anteriores. */
export const LOOK_PREVIOUS_DIR = 'anteriores'

/** Cómo va lo que hace Meshy para un agente. */
export interface LookJob {
  agentId: string
  kind: 'image' | '3d'
  /** Qué está haciendo, en español (se traduce en la interfaz). */
  step: 'personaje' | 'expresiones' | 'modelo' | 'hecho' | 'error'
  /** Expresiones hechas de las 8. */
  done: number
  total: number
  error?: string
  startedAt: number
}

/** Lo que sabe el editor: el trabajo en marcha, quién paga y, en kywai Cloud, lo que queda gratis del agente. */
export interface LookStatus {
  job: LookJob | null
  hasKey: boolean
  /** own: la clave de Meshy del usuario · kywai: lo paga kywai Cloud con cupo gratis. */
  payer: 'own' | 'kywai' | null
  free: {
    looksLeft: number
    modelsLeft: number
    looksFree: number
    modelsFree: number
    /** Créditos kywai que quedan y lo que cuesta cada cosa pasado lo gratis (portales de kywai Cloud desde el 19 nov 2026). */
    credits?: number
    lookPrice?: number
    modelPrice?: number
  } | null
  /** Se puede compartir con la comunidad (hace falta kywai Cloud). */
  canShare?: boolean
}

export interface LookOption {
  id: string
  /** Nombre que ve el usuario (en español; se traduce con t()). */
  label: string
  /** Cómo se le pide a Meshy (en inglés). */
  prompt: string
}

export interface LookColor extends LookOption {
  hex: string
}

const o = (id: string, label: string, prompt: string): LookOption => ({ id, label, prompt })

export const LOOK_SHAPES: LookOption[] = [
  o('redonda', 'Redonda', 'round sphere'),
  o('cubo', 'Cubo blando', 'soft rounded cube'),
  o('gota', 'Gota', 'water drop'),
  o('huevo', 'Huevo', 'egg'),
  o('corazon', 'Corazón', 'heart'),
  o('estrella', 'Estrella', 'chubby five-point star'),
  o('nube', 'Nube', 'fluffy cloud'),
  o('fantasma', 'Fantasma', 'little ghost'),
  o('capsula', 'Cápsula', 'tall capsule pill'),
  o('alubia', 'Alubia', 'bean'),
  o('pera', 'Pera', 'pear'),
  o('luna', 'Luna', 'crescent moon'),
  o('flor', 'Flor', 'five-petal flower'),
  o('triangulo', 'Triángulo', 'soft rounded triangle'),
  o('hexagono', 'Hexágono', 'soft rounded hexagon'),
  o('gema', 'Gema', 'faceted gem with rounded edges'),
  o('seta', 'Seta', 'mushroom'),
  o('campana', 'Campana', 'bell'),
  o('bombilla', 'Bombilla', 'light bulb'),
  o('malvavisco', 'Malvavisco', 'marshmallow')
]

const c = (id: string, label: string, hex: string, prompt: string): LookColor => ({ id, label, hex, prompt })

export const LOOK_COLORS: LookColor[] = [
  c('azul', 'Azul', '#2f6bff', 'vivid blue'),
  c('celeste', 'Celeste', '#5cc8ff', 'sky blue'),
  c('turquesa', 'Turquesa', '#14c8c8', 'turquoise'),
  c('menta', 'Menta', '#7fe3c4', 'mint green'),
  c('verde', 'Verde', '#22c55e', 'emerald green'),
  c('lima', 'Lima', '#b6e636', 'lime green'),
  c('amarillo', 'Amarillo', '#ffd23f', 'sunny yellow'),
  c('ambar', 'Ámbar', '#ffae2b', 'amber'),
  c('naranja', 'Naranja', '#ff7a1a', 'orange'),
  c('coral', 'Coral', '#ff6f61', 'coral'),
  c('rojo', 'Rojo', '#ef3b36', 'cherry red'),
  c('frambuesa', 'Frambuesa', '#e2336b', 'raspberry'),
  c('rosa', 'Rosa', '#ff8fc7', 'soft pink'),
  c('fucsia', 'Fucsia', '#ff3fb4', 'hot pink'),
  c('lila', 'Lila', '#c79bff', 'lilac'),
  c('violeta', 'Violeta', '#8a4dff', 'violet'),
  c('indigo', 'Índigo', '#4b4bd8', 'indigo'),
  c('lavanda', 'Lavanda', '#a9b4ff', 'lavender'),
  c('melocoton', 'Melocotón', '#ffb48f', 'peach'),
  c('arena', 'Arena', '#e3c79a', 'sand beige'),
  c('perla', 'Perla', '#dfe4ec', 'pearl white'),
  c('grafito', 'Grafito', '#4a4f5c', 'smoky graphite'),
  c('hielo', 'Hielo', '#d6f4ff', 'icy clear'),
  c('arcoiris', 'Arcoíris', '#ff9ad5', 'rainbow gradient')
]

export const LOOK_EYES: LookOption[] = [
  o('grandes', 'Grandes', 'big round glossy eyes'),
  o('ovalados', 'Ovalados', 'tall oval glossy eyes'),
  o('pequenos', 'Pequeños', 'small shiny bead eyes'),
  o('pestanas', 'Con pestañas', 'big glossy eyes with cute eyelashes'),
  o('estrellas', 'Con estrellas', 'sparkly eyes with little star highlights'),
  o('dormilones', 'Dormilones', 'relaxed half-lidded eyes'),
  o('anime', 'Anime', 'huge anime eyes with two highlights each'),
  o('ciclope', 'Un solo ojo', 'a single big glossy cyclops eye')
]

export const LOOK_MOUTHS: LookOption[] = [
  o('sonrisa', 'Sonrisa', 'a small smile'),
  o('abierta', 'Muy contento', 'a big open happy smile'),
  o('gato', 'Gatuna', 'a cat-like :3 mouth'),
  o('colmillo', 'Con colmillo', 'a smile with one tiny fang'),
  o('o', 'Sorpresa', 'a small round "o" mouth'),
  o('lengua', 'Lengua fuera', 'a playful mouth sticking its tongue out'),
  o('ninguna', 'Sin boca', 'no mouth')
]

export const LOOK_PATTERNS: LookOption[] = [
  o('liso', 'Liso', ''),
  o('lunares', 'Lunares', 'with soft polka dots inside the jelly'),
  o('rayas', 'Rayas', 'with soft stripes inside the jelly'),
  o('manchas', 'Manchas', 'with soft spots like a cow inside the jelly'),
  o('degradado', 'Degradado', 'with a two-tone gradient from top to bottom'),
  o('purpurina', 'Purpurina', 'with floating glitter inside'),
  o('burbujas', 'Burbujas', 'with tiny bubbles floating inside'),
  o('estrellitas', 'Estrellitas', 'with tiny glowing stars inside')
]

export const LOOK_EXTRAS: LookOption[] = [
  o('ninguno', 'Ninguno', ''),
  o('gorra', 'Gorra', 'wearing a small baseball cap'),
  o('corona', 'Corona', 'wearing a tiny golden crown'),
  o('gorro', 'Gorro de lana', 'wearing a cozy knitted beanie'),
  o('auriculares', 'Auriculares', 'wearing big headphones'),
  o('gafas', 'Gafas', 'wearing round glasses'),
  o('gato', 'Orejas de gato', 'with little cat ears'),
  o('cuernos', 'Cuernos', 'with two tiny soft horns'),
  o('aureola', 'Aureola', 'with a glowing halo above'),
  o('helice', 'Hélice', 'with a little propeller cap'),
  o('lazo', 'Lazo', 'wearing a ribbon bow'),
  o('flor', 'Flor', 'with a small flower on top'),
  o('brote', 'Brote', 'with a tiny green sprout on top'),
  o('antena', 'Antena', 'with a little antenna with a glowing ball'),
  o('bufanda', 'Bufanda', 'wearing a cozy scarf'),
  o('mago', 'Sombrero de mago', 'wearing a small wizard hat')
]

export const LOOK_PARTS = {
  shape: LOOK_SHAPES,
  color: LOOK_COLORS,
  eyes: LOOK_EYES,
  mouth: LOOK_MOUTHS,
  pattern: LOOK_PATTERNS,
  extra: LOOK_EXTRAS
} as const

/** Largo máximo de «Algo más». */
export const LOOK_DETAIL_MAX = 160

function pick<T extends LookOption>(list: T[], id: string | undefined): T {
  return list.find((x) => x.id === id) ?? list[0]
}

/** Las elecciones válidas (lo que no exista se cambia por la primera opción). null si no es un objeto. */
export function cleanChoices(raw: unknown): LookChoices | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const s = (k: string): string | undefined => (typeof r[k] === 'string' ? (r[k] as string) : undefined)
  const detail = (s('detail') ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LOOK_DETAIL_MAX)
  return {
    shape: pick(LOOK_SHAPES, s('shape')).id,
    color: pick(LOOK_COLORS, s('color')).id,
    eyes: pick(LOOK_EYES, s('eyes')).id,
    mouth: pick(LOOK_MOUTHS, s('mouth')).id,
    pattern: pick(LOOK_PATTERNS, s('pattern')).id,
    extra: pick(LOOK_EXTRAS, s('extra')).id,
    ...(detail ? { detail } : {})
  }
}

/** Número fijo sacado del nombre (FNV-1a), para que cada agente empiece con su propio aspecto. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** El aspecto con el que empieza un agente en el editor: sale de su nombre, así cada uno es distinto. */
export function defaultChoices(name: string): LookChoices {
  let h = hash(name.trim().toLowerCase() || 'kywai')
  const next = (n: number): number => {
    const v = h % n
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
    return v
  }
  return {
    shape: LOOK_SHAPES[next(LOOK_SHAPES.length)].id,
    color: LOOK_COLORS[next(LOOK_COLORS.length)].id,
    eyes: LOOK_EYES[next(4)].id,
    mouth: LOOK_MOUTHS[next(4)].id,
    pattern: 'liso',
    extra: LOOK_EXTRAS[next(LOOK_EXTRAS.length)].id
  }
}

/** «Sorpréndeme»: una combinación al azar (`rand` da números de 0 a 1). */
export function randomChoices(rand: () => number = Math.random): LookChoices {
  const any = <T extends LookOption>(list: T[]): string => list[Math.min(list.length - 1, Math.floor(rand() * list.length))].id
  return {
    shape: any(LOOK_SHAPES),
    color: any(LOOK_COLORS),
    eyes: any(LOOK_EYES),
    mouth: any(LOOK_MOUTHS),
    pattern: rand() < 0.5 ? 'liso' : any(LOOK_PATTERNS),
    extra: any(LOOK_EXTRAS)
  }
}

/** Cuántas combinaciones hay (sin contar «Algo más»). */
export const LOOK_COMBINATIONS = Object.values(LOOK_PARTS).reduce((n, list) => n * list.length, 1)

/** El estilo de kywai, tal como se le describe a Meshy junto a la imagen de referencia. */
const STYLE =
  'Using the exact same art style, material and rendering as the reference image (glossy translucent liquid jelly with a soft inner glow, ' +
  'iridescent rainbow rim light, subtle caustics, big cute glossy eyes, clean high-end 3D render)'

/** El encargo a Meshy para dibujar el personaje (la expresión «reposo»). */
export function lookPrompt(choices: LookChoices): string {
  const shape = pick(LOOK_SHAPES, choices.shape).prompt
  const color = pick(LOOK_COLORS, choices.color).prompt
  const eyes = pick(LOOK_EYES, choices.eyes).prompt
  const mouth = pick(LOOK_MOUTHS, choices.mouth).prompt
  const pattern = pick(LOOK_PATTERNS, choices.pattern).prompt
  const extra = pick(LOOK_EXTRAS, choices.extra).prompt
  const parts = [`a ${shape}-shaped body in ${color}`, pattern, `with ${eyes} and ${mouth}`, extra].filter(Boolean)
  const detail = choices.detail ? ` Extra detail: ${choices.detail}.` : ''
  return (
    `${STYLE}, create ONE new cute character: ${parts.join(', ')}. No arms, no legs, no text.${detail} ` +
    'Friendly calm expression. Centered, full body, front view, plain background.'
  )
}

const EXPRESSION: Record<Exclude<LookState, 'reposo'>, string> = {
  trabaja: 'focused and concentrated, eyes squeezed like > <, determined little mouth',
  piensa: 'thinking: looking up to one side, one eyebrow raised, a small question mark floating next to it',
  'te-necesita': 'worried and asking for help: big pleading eyes, worried eyebrows, a small sweat drop and a small exclamation mark next to it',
  celebra: 'celebrating: happy closed arc eyes, a big open smile, a few confetti pieces around it',
  error: 'upset: eyes shaped like × ×, angry eyebrows, a small frown',
  cansado: 'tired: heavy half-closed eyelids, a small flat mouth',
  duerme: 'asleep: closed eyes drawn as curved lines, peaceful, a small "Zz" floating above'
}

/** El encargo a Meshy para cambiar solo la cara del personaje ya hecho. */
export function expressionPrompt(state: Exclude<LookState, 'reposo'>): string {
  return (
    'Keep EXACTLY the same character, shape, accessories, colors, material, lighting and framing. ' +
    `Only change the facial expression to: ${EXPRESSION[state]}.`
  )
}

/** La expresión que enseña un agente según lo que hace (las poses del espacio 2D). */
export function lookStateFor(pose: string): LookState {
  if (pose === 'espera') return 'piensa'
  return (LOOK_STATES as readonly string[]).includes(pose) ? (pose as LookState) : 'reposo'
}

/** La expresión más parecida que tenga hecha el agente (si falta una, la de reposo). */
export function availableState(look: Pick<AgentLookSaved, 'states'>, want: LookState): LookState {
  return look.states.includes(want) ? want : 'reposo'
}

/** Nombre del archivo de cada expresión y del modelo 3D en aspecto-agentes/<id>/. */
export const lookFile = (state: LookState): string => `${state}.png`
export const LOOK_MODEL_FILE = 'modelo.glb'

/** Lo que se puede pedir por la dirección de las imágenes (evita que se lea otra cosa de la carpeta). */
export function isLookFile(name: string): boolean {
  return name === LOOK_MODEL_FILE || (LOOK_STATES as readonly string[]).some((s) => lookFile(s as LookState) === name)
}
