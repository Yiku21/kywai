// Catálogo de agentes que se pueden añadir a kywai y cómo se construye uno nuevo (aspecto, estación, ficha).
// kywai no es solo para los agentes de fábrica: es una plataforma donde conectas los que ya pagas.
import type { AddAgentInput, AgentConfig, CliAgentSpec, ProviderKind, RobotAvatar, StationConfig } from './types'
import { DEFAULT_AGENTS, DEFAULT_STATIONS, KYWAI_AGENT } from './defaults'
import { GENERIC_CATALOG } from './agentCatalogData'
import { isAccountProvider } from './accounts'

export interface CatalogEntry {
  id: string
  name: string
  /** Qué hace (una frase). */
  summary: string
  /** Con qué cuenta o suscripción funciona. */
  account: string
  /**
   * builtin: tiene adaptador propio (lee su salida estructurada, cuotas, herramientas…).
   * cli: cualquier programa de terminal que atiende un encargo y devuelve texto.
   */
  kind: 'builtin' | 'cli'
  /** Su forma de lanzarlo está comprobada con su documentación. Si no, se avisa de que puede necesitar ajustes. */
  verified: boolean
  /** Se puede añadir más de una vez (modelos locales). */
  repeatable?: boolean
  /**
   * Necesita la cuenta kywai (el Agente kywai): sale en kywai Cloud y en la app del equipo (enlazando la cuenta), y
   * solo si el portal tiene el modelo encendido.
   */
  needsKywai?: boolean
  color: string
  role: string
  strengths: string[]
  avoid?: string[]
  /** builtin: el agente de fábrica que sirve de plantilla. */
  template?: string
  cli?: CliAgentSpec
  /** Una frase corta a la vista en la tarjeta (por ejemplo, que deja archivos en el proyecto). Sin jerga. */
  note?: string
  /** Lo técnico (versiones, ajustes, rarezas): sale plegado en «Más detalles», no a la vista. */
  details?: string
  /**
   * Cómo se puede usar gratis (sin suscripción de pago), si se puede: una frase con el límite y la condición.
   * Sale como etiqueta «Gratis» en el catálogo y en el asistente. Comprobado en sus páginas oficiales en nov. de 2026.
   */
  free?: string
  /** Modelo con el que empieza al añadirlo (por ejemplo, uno gratuito cuando el suyo por defecto es de pago). */
  model?: string
  modelLabel?: string
  /**
   * Varias entradas que son el mismo modelo con distintos programas (por ejemplo, DeepSeek con Claude Code, Aider o
   * su agente propio) salen en el catálogo como UNA tarjeta con un selector dentro. `name` es el título de esa tarjeta
   * y `option` el nombre del programa en el selector. La primera del catálogo es la que sale elegida por defecto.
   * Cada una sigue siendo su propia entrada: quien ya tenga una añadida no nota nada.
   */
  family?: { name: string; option: string }
}

/** Los agentes con adaptador propio: salen de los de fábrica. */
const BUILTINS: CatalogEntry[] = [
  {
    id: 'hermes',
    name: 'Hermes',
    summary: 'Coordinador: planifica y reparte el trabajo entre los demás, con memoria entre sesiones.',
    account: 'Necesita un proveedor de modelos (OmniRoute, Nous Portal, OpenRouter u otra cuenta).',
    free: 'Gratis con una clave de OpenRouter y sus modelos «:free»: unas 50 peticiones al día (1000 si alguna vez compraste 10 $ de saldo).',
    kind: 'builtin',
    verified: true,
    template: 'hermes',
    color: '#ffe6ba',
    role: '',
    strengths: []
  },
  {
    id: 'claude',
    name: 'Claude',
    summary: 'Diseño, textos y código de calidad.',
    account: 'Con tu suscripción de Claude (Pro o Max).',
    kind: 'builtin',
    verified: true,
    template: 'claude',
    color: '#ff7a1f',
    role: '',
    strengths: []
  },
  {
    id: 'codex',
    name: 'Codex',
    summary: 'Programación y tareas técnicas; el único que genera imágenes.',
    account: 'Con tu cuenta de ChatGPT.',
    kind: 'builtin',
    verified: true,
    template: 'codex',
    color: '#21c07c',
    role: '',
    strengths: []
  },
  {
    id: 'gemini',
    name: 'Gemini',
    summary: 'Análisis, investigación y documentos largos.',
    account: 'Con una clave de API de Google AI Studio (gratis) o una cuenta de empresa de Gemini Code Assist. Desde junio de 2026, las cuentas personales de Google usan Antigravity CLI.',
    free: 'Gratis con una clave de API de Google AI Studio: sin tarjeta, solo modelos Flash y unas 250 peticiones al día. Google usa lo que le envías para mejorar sus productos.',
    kind: 'builtin',
    verified: true,
    template: 'gemini',
    color: '#2a7bff',
    role: '',
    strengths: []
  },
  {
    // El agente local de fábrica: Ollama, LM Studio o Colibri. En kywai cloud corre en el equipo de la persona, que
    // presta sus modelos desde la app de escritorio (deviceBridge.ts).
    id: 'qwen',
    name: 'Modelo local',
    summary: 'Un modelo que corre en tu propio equipo (Ollama, LM Studio o Colibri): privado y sin cuota.',
    account: 'Sin cuenta: usa los modelos de tu PC. En kywai cloud, pulsa «Usar los modelos de este ordenador» en Modelos → Modelos locales de la app de escritorio.',
    free: 'Gratis: corre en tu equipo, sin clave ni cuota.',
    kind: 'builtin',
    verified: true,
    template: 'qwen',
    color: '#8a55ff',
    role: '',
    strengths: []
  },
  {
    // El modelo propio de kywai (agents/kywai.ts): en kywai Cloud viene incluido; en la app del equipo, con la cuenta kywai.
    id: 'kywai',
    name: 'Agente kywai',
    summary: 'El modelo propio de kywai: rápido, para tareas cortas y acotadas, sin conectar ninguna clave.',
    account: 'Sin clave: se paga con los créditos de tu cuenta kywai (1 crédito cada 20 respuestas).',
    kind: 'builtin',
    verified: true,
    needsKywai: true,
    template: 'kywai',
    color: '#f5a524',
    role: '',
    strengths: []
  },
  {
    id: 'muse',
    name: 'Muse',
    summary: 'Vídeos y refuerzo cuando los demás no tienen cuota.',
    account: 'Con tu suscripción de Muse Code (cuenta de Meta).',
    kind: 'builtin',
    verified: true,
    template: 'muse',
    color: '#8fb4ff',
    role: '',
    strengths: []
  }
]

export const AGENT_CATALOG: CatalogEntry[] = [...BUILTINS, ...GENERIC_CATALOG]

export function catalogEntry(id: string): CatalogEntry | undefined {
  return AGENT_CATALOG.find((e) => e.id === id)
}

// ---------- Aspecto de un agente nuevo ----------

const BODIES: RobotAvatar['body'][] = ['capsule', 'egg', 'blob', 'cube', 'dome', 'bulb']
const ACCESSORIES: RobotAvatar['accessory'][] = ['ears', 'antenna', 'tuft', 'vents', 'halo', 'none']
const EYES: RobotAvatar['eyes'][] = ['round', 'pill', 'arc', 'chevron', 'dots', 'wave']

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Un robot propio para cada agente nuevo, siempre el mismo para el mismo identificador. */
export function generatedAvatar(id: string, color: string): RobotAvatar {
  const h = hash(id)
  return {
    body: BODIES[h % BODIES.length],
    accessory: ACCESSORIES[(h >> 3) % ACCESSORIES.length],
    eyes: EYES[(h >> 6) % EYES.length],
    logo: 'none',
    eyeColor: color,
    accentColor: '#2b3550',
    trimColor: '#9fb2d4'
  }
}

const PALETTE = ['#e0526b', '#d99a2b', '#6cc24a', '#3fb8c9', '#7a6ff0', '#c86bd6', '#e8743b', '#4fa3e0', '#9bbf3b', '#d8567e']

export function generatedColor(id: string): string {
  return PALETTE[hash(id) % PALETTE.length]
}

// ---------- Estaciones ----------

/** Lugares libres del espacio digital para las estaciones nuevas (entre las de fábrica y las zonas). */
const FREE_SPOTS: [number, number][] = [
  [-3.6, -8.2],
  [-9.4, -5.6],
  [9.6, -5.4],
  [9.8, 2.2],
  [-3.4, 8.2],
  [4.6, 8.4],
  [-9.6, 1.9],
  [0, -10.6],
  [-11.6, -2.4],
  [11.8, -1.8]
]

/** Una estación en un sitio libre (sin pisar a las que ya hay). */
export function allocateStation(existing: StationConfig[], id: string, label: string): StationConfig {
  const free = (p: [number, number]): boolean => existing.every((s) => Math.hypot(s.position[0] - p[0], s.position[1] - p[1]) > 3.4)
  let position = FREE_SPOTS.find(free)
  if (!position) {
    // Más agentes que huecos preparados: en un anillo más grande, dando vueltas hasta encontrar sitio.
    for (let r = 13; !position && r < 30; r += 3.2) {
      for (let a = 0; a < 360 && !position; a += 24) {
        const p: [number, number] = [Math.round(r * Math.cos((a * Math.PI) / 180) * 10) / 10, Math.round(r * Math.sin((a * Math.PI) / 180) * 10) / 10]
        if (free(p)) position = p
      }
    }
  }
  return { id, label, position: position ?? [0, -12] }
}

// ---------- Construir un agente ----------

function uniqueId(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export interface BuiltAgent {
  agent: AgentConfig
  /** Estación que hay que crear (si el agente de fábrica ya tiene la suya, no hace falta). */
  station?: StationConfig
}

/**
 * Construye el agente que se pide (del catálogo o a medida), con identificador libre, aspecto y estación.
 * `existingAgents` y `existingStations` son los que ya hay en la configuración.
 */
export function buildAgent(input: AddAgentInput, existingAgents: AgentConfig[], existingStations: StationConfig[]): BuiltAgent {
  const taken = new Set(existingAgents.map((a) => a.id))
  if (input.accountOf) return buildAccountAgent(input.accountOf, input.name, existingAgents, existingStations)
  const entry = input.presetId ? catalogEntry(input.presetId) : undefined
  if (input.presetId && !entry) throw new Error('Ese agente no está en el catálogo')

  // Agente con adaptador propio: se recupera el de fábrica tal cual (con su estación y su aspecto).
  if (entry?.kind === 'builtin' && entry.template) {
    const def = [...DEFAULT_AGENTS, KYWAI_AGENT].find((a) => a.id === entry.template)
    if (!def) throw new Error('Plantilla no encontrada')
    if (taken.has(def.id)) throw new Error(`${def.name} ya está en tu equipo`)
    // Su estación de fábrica, si se quitó junto con él; el que no es de fábrica (Agente kywai) estrena una en un sitio libre.
    const factory = existingStations.some((s) => s.id === def.stationId) ? undefined : (DEFAULT_STATIONS.find((s) => s.id === def.stationId) ?? allocateStation(existingStations, def.stationId, 'kywai'))
    return { agent: { ...clone(def), name: input.name?.trim() || def.name, enabled: true }, ...(factory ? { station: clone(factory) } : {}) }
  }

  const spec: CliAgentSpec | undefined = entry?.cli ? clone(entry.cli) : input.custom ? ({ versionArgs: ['--version'], ...clone(input.custom) } as CliAgentSpec) : undefined
  if (!spec) throw new Error('Falta indicar qué agente añadir')
  if (!/^[\w.-]+$/.test(spec.command)) throw new Error('El nombre del programa solo puede llevar letras, números, punto, guion y guion bajo')
  if (!['stdin', 'file', 'arg'].includes(spec.promptVia)) throw new Error('promptVia no válido')

  const name = (input.name?.trim() || entry?.name || spec.command).slice(0, 40)
  const slug = (entry?.id ?? spec.command).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agente'
  const id = uniqueId(slug, taken)
  const color = entry?.color ?? generatedColor(id)
  const stationId = `st-${id}`
  const station = allocateStation(existingStations, stationId, name.length > 14 ? 'Agente' : name)
  const provider: ProviderKind = 'cli'
  const agent: AgentConfig = {
    id,
    name,
    provider,
    model: entry?.model ?? '',
    modelLabel: entry?.modelLabel ?? 'Auto',
    color,
    avatar: generatedAvatar(id, color),
    stationId,
    role: entry?.role ?? 'Agente conectado: trabaja con tu propia suscripción',
    strengths: entry ? [...entry.strengths] : [],
    ...(entry?.avoid ? { avoid: [...entry.avoid] } : {}),
    enabled: true,
    cli: { ...spec, ...(entry ? { presetId: entry.id } : {}) }
  }
  return { agent, station }
}

// ---------- Otra cuenta ----------

/** Letras para los nombres de las cuentas nuevas: «Claude B», «Claude C»… (el de siempre sería la A). */
const ACCOUNT_LETTERS = 'BCDEFGHIJKLMNOPQRSTUVWXYZ'

/**
 * Otra cuenta de Claude, Codex o Gemini: el mismo agente de fábrica (modelos, ficha y lo que se le da bien) con su
 * propio identificador, nombre, color, robot, estación, grupo de cuota y carpeta de sesión (accountId = su id).
 */
export function buildAccountAgent(
  provider: 'claude' | 'codex' | 'gemini',
  name: string | undefined,
  existingAgents: AgentConfig[],
  existingStations: StationConfig[]
): BuiltAgent {
  if (!isAccountProvider(provider)) throw new Error('Ese agente no admite otra cuenta')
  const def = DEFAULT_AGENTS.find((a) => a.provider === provider)
  if (!def) throw new Error('Plantilla no encontrada')
  const taken = new Set(existingAgents.map((a) => a.id))
  const id = uniqueId(`${def.id}-cuenta`, taken)
  const others = existingAgents.filter((a) => a.provider === provider && a.accountId).length
  const letter = ACCOUNT_LETTERS[Math.min(others, ACCOUNT_LETTERS.length - 1)]
  const fullName = (name?.trim() || `${def.name} ${letter}`).slice(0, 40)
  const color = shiftHue(def.color, 40 + others * 35)
  const stationId = `st-${id}`
  const station = allocateStation(existingStations, stationId, fullName.length > 14 ? 'Agente' : fullName)
  const base = clone(def)
  // Su propio grupo de cuota (lo crea la configuración al guardar): la de la otra cuenta no es la de siempre.
  delete base.quotaGroupId
  const agent: AgentConfig = {
    ...base,
    id,
    name: fullName,
    color,
    // El mismo robot que el de siempre (se reconoce de qué programa es) con otro color de ojos.
    avatar: { ...(base.avatar ?? generatedAvatar(id, color)), eyeColor: color },
    stationId,
    enabled: true,
    plannerOnly: undefined,
    accountId: id
  }
  return { agent, station }
}

/** El mismo color con el tono girado (para distinguir la otra cuenta del de siempre). */
export function shiftHue(hex: string, degrees: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  let h = 0
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + degrees + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * sat
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const mm = l - c / 2
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const to = (v: number): string => Math.round((v + mm) * 255).toString(16).padStart(2, '0')
  return `#${to(rr)}${to(gg)}${to(bb)}`
}
