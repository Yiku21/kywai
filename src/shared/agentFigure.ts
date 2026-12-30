// Lo que se elige para el dibujo de un agente en su ficha: color y acabado (galaxia, neón…), su objeto y, de cuando los
// agentes eran «Formas animadas», la forma o el personaje propio que tuvieran guardado (se valida y se conserva).

/**
 * Las formas que se pueden guardar. Ya no se dibujan (el aspecto es el peluche o el objeto), pero los agentes que tenían
 * una la conservan guardada con su color y su acabado. Las 12 primeras son las de siempre y van en
 * este orden a propósito: un agente sin forma elegida recibe una de ellas (figureOf), así que añadir formas nuevas
 * no le cambia el aspecto a nadie. Las nuevas van detrás.
 */
export const FIGURE_SHAPES = [
  'gota', 'bola', 'capsula', 'cubo', 'osito', 'flecha', 'nube', 'gato', 'conejo', 'flor', 'diamante', 'antena',
  // Geométricas
  'huevo', 'cilindro', 'trapecio', 'piramide', 'estrella', 'corazon', 'cristal', 'engranaje', 'burbujas',
  // Animales
  'rana', 'buho', 'pulpo', 'medusa', 'cangrejo', 'ballena', 'murcielago', 'bicho', 'arana', 'erizo',
  // Criaturas
  'fantasma', 'alien', 'monstruo',
  // Objetos
  'sol', 'tele', 'cascos', 'satelite', 'dron'
] as const
export type FigureShape = (typeof FIGURE_SHAPES)[number]

/** Las formas de siempre: de ellas sale la de un agente que no ha elegido ninguna. */
const FIGURE_AUTO: readonly FigureShape[] = FIGURE_SHAPES.slice(0, 12)

/** Lo que se guarda en la ficha del agente. */
export interface AgentFigure {
  shape: FigureShape
  /** Color del cuerpo (#rrggbb). Sin él, el color del agente. */
  color?: string
  /** Personaje propio de Avatar Lab (el contenido de su .avatar.json). Si está, va por delante de la forma. */
  character?: Record<string, unknown>
  /** Textura del cuerpo (peluche, punto, madera, metal…). Sin ella, color liso. */
  texture?: FigureTexture
  /** Con el aspecto «Objetos»: el objeto que es (id de lib/objetos.ts). Sin él, el que le toca por su motor. */
  objeto?: string
  /** Con el aspecto «Objetos»: su acabado. Sin él, el elegido en Ajustes → Apariencia. */
  objetoAcabado?: ObjetoAcabado
}

/** Acabados de los objetos (aspecto «Objetos»): liso, afelpado (pelo) o cristal. */
export const OBJETO_ACABADOS = ['liso', 'afelpado', 'cristal'] as const
export type ObjetoAcabado = (typeof OBJETO_ACABADOS)[number]
const OBJETO_ID = /^[a-z0-9][a-z0-9-]{0,39}$/

/**
 * Texturas para el cuerpo de las formas (en vez de un color liso): materiales con relieve sobre el color del agente,
 * con el mismo volumen y las mismas animaciones. Su receta está en renderer/src/lib/figureTexture.ts. Van agrupadas
 * como en el selector: tejidos, naturales y brillantes.
 */
export const FIGURE_TEXTURES = [
  'liso',
  'gominola', 'lunares', 'rayas', 'corazones', 'burbujas', 'purpurina', 'estrellitas', 'confeti', 'espiral',
  'desenfoque', 'degradado', 'holografico', 'perla', 'galaxia', 'neon', 'metalizado', 'cristal', 'terciopelo'
] as const
export type FigureTexture = (typeof FIGURE_TEXTURES)[number]

/** Tamaño máximo del personaje propio (en caracteres de JSON). Los de Avatar Lab ocupan 1–6 KB. */
export const FIGURE_CHARACTER_MAX = 24_000

const HEX = /^#[0-9a-f]{6}$/i

/** El mismo texto da siempre el mismo número (para elegir la forma de un agente sin forma guardada). */
function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Color en el formato que pide el motor: # y seis cifras en minúsculas. */
export function figureColor(c: string | undefined, fallback = '#5b7fe5'): string {
  if (c && HEX.test(c)) return c.toLowerCase()
  if (c && /^#[0-9a-f]{3}$/i.test(c)) return `#${c.slice(1).replace(/./g, (x) => x + x)}`.toLowerCase()
  return fallback
}

/**
 * Formas fijas de los agentes de fábrica que, sacadas del nombre, coincidían: Claude y Codex salían los dos como un
 * cubo (y así salían también en los vídeos). Claude es una gota naranja con la punta ladeada (como su aspecto clásico); Codex sigue de cubo.
 */
const BUILTIN_SHAPES: Partial<Record<string, FigureShape>> = { claude: 'gota', codex: 'cubo' }

/** La forma que tiene un agente: la que eligió o, si no eligió, una sacada de su nombre (siempre la misma). */
export function figureOf(agent: { id?: string; name: string; color?: string; figure?: AgentFigure }): AgentFigure {
  if (agent.figure) return { ...agent.figure, color: figureColor(agent.figure.color ?? agent.color) }
  const shape = (agent.id && BUILTIN_SHAPES[agent.id]) || FIGURE_AUTO[hash(`${agent.name} ${agent.id ?? ''}`) % FIGURE_AUTO.length]
  return { shape, color: figureColor(agent.color) }
}

/** Comprueba lo que llega de fuera (interfaz, web) antes de guardarlo. null si no vale. */
export function cleanFigure(input: unknown): AgentFigure | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const o = input as Record<string, unknown>
  if (typeof o.shape !== 'string' || !(FIGURE_SHAPES as readonly string[]).includes(o.shape)) return null
  const out: AgentFigure = { shape: o.shape as FigureShape }
  if (o.color !== undefined) {
    if (typeof o.color !== 'string' || !HEX.test(o.color)) return null
    out.color = o.color.toLowerCase()
  }
  if (o.texture !== undefined) {
    if (typeof o.texture !== 'string' || !(FIGURE_TEXTURES as readonly string[]).includes(o.texture)) return null
    if (o.texture !== 'liso') out.texture = o.texture as FigureTexture
  }
  if (o.objeto !== undefined) {
    if (typeof o.objeto !== 'string' || !OBJETO_ID.test(o.objeto)) return null
    out.objeto = o.objeto
  }
  if (o.objetoAcabado !== undefined) {
    if (typeof o.objetoAcabado !== 'string' || !(OBJETO_ACABADOS as readonly string[]).includes(o.objetoAcabado)) return null
    out.objetoAcabado = o.objetoAcabado as ObjetoAcabado
  }
  if (o.character !== undefined) {
    let text: string
    try {
      text = JSON.stringify(o.character)
    } catch {
      return null
    }
    if (typeof text !== 'string' || text.length > FIGURE_CHARACTER_MAX) return null
    const c = sanitizeCharacter(o.character)
    if (!c.ok) return null
    out.character = c.value
  }
  return out
}

// ── Personaje propio de Avatar Lab ────────────────────────────────────────────────────────────────────────────────
// El motor trae su propio validador, pero compila el esquema con `new Function`, que la política de seguridad de la
// ventana de kywai no deja. Así que aquí se rehace el personaje solo con los campos que conocemos, con sus límites
// (los del formato de Avatar Lab): lo que sale siempre es un personaje válido para el motor y nada más.

const SURFACES = ['sphere', 'capsule', 'cube', 'diamond', 'cylinder', 'cone', 'trapezoid', 'mickey', 'cursor'] as const
const NOSES = ['inverted-triangle', 'ellipse', 'rounded'] as const
const MOUTHS = ['curve', 'ellipse', 'rounded', 'rounded-triangle'] as const

type Obj = Record<string, unknown>
class Bad extends Error {}

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
function obj(v: unknown, where: string): Obj {
  if (!isObj(v)) throw new Bad(`${where}: falta o no es un objeto`)
  return v
}
function num(v: unknown, where: string, min: number, max: number, minExclusive = false): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Bad(`${where}: tiene que ser un número`)
  if (v < min || v > max || (minExclusive && v === min)) throw new Bad(`${where}: fuera de ${min}…${max}`)
  return v
}
function optNum(o: Obj, key: string, where: string, min: number, max: number): Obj {
  return o[key] === undefined ? {} : { [key]: num(o[key], `${where}/${key}`, min, max) }
}
function hex(v: unknown, where: string): string {
  if (typeof v !== 'string' || !HEX.test(v)) throw new Bad(`${where}: tiene que ser un color #rrggbb`)
  return v.toLowerCase()
}
function oneOf<T extends string>(v: unknown, list: readonly T[], where: string): T {
  if (typeof v !== 'string' || !(list as readonly string[]).includes(v)) throw new Bad(`${where}: no es uno de ${list.join(', ')}`)
  return v as T
}
function vec(v: unknown, where: string, limit: number): [number, number, number] {
  if (!Array.isArray(v) || v.length !== 3) throw new Bad(`${where}: tiene que ser [x, y, z]`)
  return [num(v[0], `${where}/0`, -limit, limit), num(v[1], `${where}/1`, -limit, limit), num(v[2], `${where}/2`, -limit, limit)]
}
function surface(v: unknown, where: string, primary: boolean): Obj {
  const o = obj(v, where)
  const type = oneOf(o.type, SURFACES, `${where}/type`)
  if (!primary && (type === 'mickey' || type === 'cursor')) throw new Bad(`${where}/type: «${type}» solo vale para el cuerpo principal`)
  return {
    type,
    width: num(o.width, `${where}/width`, 0, 1000, true),
    height: num(o.height, `${where}/height`, 0, 1000, true),
    depth: num(o.depth, `${where}/depth`, 0, 1000, true),
    roundness: num(o.roundness, `${where}/roundness`, 0, 5),
    ...optNum(o, 'morphRoundness', where, 0, 2),
    ...optNum(o, 'tipRoundness', where, 0, 2),
    ...optNum(o, 'baseRoundness', where, 0, 2),
    ...optNum(o, 'topScale', where, 0.05, 1.5),
    ...optNum(o, 'bottomScale', where, 0.05, 1.5)
  }
}
function feature(v: unknown, where: string, shapes: readonly string[], mouth: boolean): Obj {
  const o = obj(v, where)
  if (typeof o.enabled !== 'boolean') throw new Bad(`${where}/enabled: tiene que ser true o false`)
  return {
    enabled: o.enabled,
    shape: oneOf(o.shape, shapes, `${where}/shape`),
    ...(mouth ? { curve: num(o.curve, `${where}/curve`, -100, 100) } : optNum(o, 'roundness', where, 0, 100)),
    width: num(o.width, `${where}/width`, 0, 300),
    height: num(o.height, `${where}/height`, 0, 300),
    x: num(o.x, `${where}/x`, -300, 300),
    y: num(o.y, `${where}/y`, -300, 300),
    angle: num(o.angle, `${where}/angle`, -360, 360)
  }
}

/**
 * Rehace un personaje de Avatar Lab (contenido de su .avatar.json) solo con los campos del formato y dentro de sus
 * límites. Devuelve el primer problema si no vale (el formato antiguo de la versión 0 no se admite: hay que
 * exportarlo de nuevo).
 */
export function sanitizeCharacter(input: unknown): { ok: true; value: Record<string, unknown> } | { ok: false; problem: string } {
  try {
    const c = obj(input, 'personaje')
    if (c.schema !== undefined) throw new Bad('es del formato antiguo: ábrelo en Avatar Lab y expórtalo de nuevo')
    const body = obj(c.body, '/body')
    if (!Array.isArray(body.nodes)) throw new Bad('/body/nodes: tiene que ser una lista (aunque esté vacía)')
    if (body.nodes.length > 16) throw new Bad('/body/nodes: como mucho 16 piezas')
    const nodes = body.nodes.map((n, i) => {
      const w = `/body/nodes/${i}`
      const o = obj(n, w)
      return {
        surface: surface(o.surface, `${w}/surface`, false),
        position: vec(o.position, `${w}/position`, 10000),
        rotation: vec(o.rotation, `${w}/rotation`, 360),
        ...(o.color !== undefined ? { color: hex(o.color, `${w}/color`) } : {}),
        ...(o.followsHead !== undefined ? { followsHead: o.followsHead === true } : {})
      }
    })
    const colors = obj(c.colors, '/colors')
    const face = obj(c.face, '/face')
    const eyes = obj(face.eyes, '/face/eyes')
    const style = c.style === undefined ? undefined : obj(c.style, '/style')
    const outline = style?.outline === undefined ? undefined : obj(style.outline, '/style/outline')
    const value: Record<string, unknown> = {
      ...(typeof c.name === 'string' ? { name: c.name.slice(0, 120) } : {}),
      body: { primary: surface(body.primary, '/body/primary', true), nodes },
      colors: { body: hex(colors.body, '/colors/body'), eyes: hex(colors.eyes, '/colors/eyes') },
      ...(outline
        ? {
            style: {
              outline: {
                enabled: outline.enabled === true,
                color: hex(outline.color, '/style/outline/color'),
                width: num(outline.width, '/style/outline/width', 0, 24),
                opacity: num(outline.opacity, '/style/outline/opacity', 0, 1)
              }
            }
          }
        : {}),
      face: {
        eyes: {
          width: num(eyes.width, '/face/eyes/width', 0.1, 4),
          height: num(eyes.height, '/face/eyes/height', 0.1, 4),
          gap: num(eyes.gap, '/face/eyes/gap', 0, 4),
          shiftY: num(eyes.shiftY, '/face/eyes/shiftY', -1, 1)
        },
        ...(face.nose !== undefined ? { nose: feature(face.nose, '/face/nose', NOSES, false) } : {}),
        ...(face.mouth !== undefined ? { mouth: feature(face.mouth, '/face/mouth', MOUTHS, true) } : {}),
        perspective: num(face.perspective, '/face/perspective', 0, 10)
      }
    }
    return { ok: true, value }
  } catch (e) {
    if (e instanceof Bad) return { ok: false, problem: e.message }
    throw e
  }
}
