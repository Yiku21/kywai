// Qué modelo local le cabe a un equipo. Antes de elegir modelo, kywai mira la memoria (RAM, VRAM de la tarjeta
// NVIDIA o memoria unificada de Apple Silicon) y el disco libre del equipo donde va a correr, y recomienda el más
// capaz que además lea y escriba deprisa en él (modelSpeed.ts). Lo usan el agente local en este equipo y, en kywai cloud, el equipo que presta sus
// modelos (que manda estos datos por el puente).

import { estimateSpeed, speedPoints, type ModelSpeed } from './modelSpeed'

export interface HardwareGpu {
  /**
   * nvidia: VRAM propia; amd: una Radeon con la que trabaja Ollama (VRAM propia, o memoria unificada en Ryzen AI Max);
   * apple: memoria unificada (la RAM); other: el resto (Ollama casi siempre usa la CPU).
   */
  kind: 'nvidia' | 'amd' | 'apple' | 'other'
  name: string
  vramGB?: number
}

export interface HardwareInfo {
  platform: string
  arch: string
  cpu: string
  cores: number
  ramGB: number
  freeDiskGB?: number
  gpu?: HardwareGpu
}

/** Un modelo de Ollama que kywai sabe recomendar (tamaños con la cuantización de fábrica, Q4). */
export interface AdvisorModel {
  id: string
  /** Lo que ocupa la descarga. */
  downloadGB: number
  /** Memoria que necesita para ir bien con un contexto de trabajo. */
  needGB: number
  /** Mezcla de expertos: solo trabaja una parte a la vez, así que va rápido incluso sin tarjeta gráfica. */
  moe?: boolean
  /** Mezcla de expertos: qué parte del modelo trabaja en cada token (3 de 35 mil millones → 0.09). */
  active?: number
  /**
   * Inteligencia para trabajar con herramientas y código, de 0 a 100. Es el orden de kywai (familia, tamaño y pruebas
   * publicadas), no una nota oficial: solo sirve para comparar los de esta lista entre sí.
   */
  smart: number
  /** Solo en Apple Silicon (Ollama lo sirve con MLX): en otros equipos no se ofrece. */
  appleOnly?: boolean
  /**
   * Solo si la persona lo elige: kywai nunca lo recomienda solo (un modelo sin filtros de seguridad, o uno que solo
   * sirve para una cosa, como programar). Sale como una opción más para descargar, con `pick` al lado del nombre.
   */
  optIn?: boolean
  /** Lo que se dice al lado del nombre en la opción para descargar («sin filtros», «para programar»). */
  pick?: string
  /** Nombre para enseñar cuando el id es largo (los de Hugging Face). */
  label?: string
  note: string
}

/** SuperQwen 3.8 27B en GGUF, tal y como lo baja Ollama desde Hugging Face. */
export const SUPERQWEN_ID = 'hf.co/Jiunsong/SuperQwen3.8-27b-abliterated-GGUF:Q4_K_M'

/** Mellum 2.1 Instruct de JetBrains en su GGUF oficial, tal y como lo baja Ollama desde Hugging Face. */
export const MELLUM_ID = 'hf.co/JetBrains/Mellum2.1-12B-A2.5B-Instruct-GGUF:Q4_K_M'

/** Modelos sin filtros de seguridad («abliterated», «uncensored»): kywai nunca los sugiere por su cuenta. */
export const UNFILTERED_RE = /abliterat|uncensored|obliterat/i

/**
 * De menos a más capaz. Tamaños de la biblioteca de Ollama (dic 2026); `needGB` cuenta además el contexto de trabajo.
 * Todos usan herramientas, que es lo que necesita un agente.
 */
export const ADVISOR_MODELS: readonly AdvisorModel[] = [
  { id: 'qwen3:1.7b', label: 'Qwen3 1.7B', downloadGB: 1.4, needGB: 3, smart: 18, note: 'Muy ligero: respuestas cortas y tareas sencillas' },
  { id: 'qwen3.5:4b', label: 'Qwen3.5 4B', downloadGB: 3.4, needGB: 5, smart: 38, note: 'Ligero: bien para resumir y tareas pequeñas' },
  { id: 'qwen3.5:9b', label: 'Qwen3.5 9B', downloadGB: 6.6, needGB: 7.6, smart: 54, note: 'Equilibrado: buen uso de herramientas' },
  // Mellum 2.1 Instruct (JetBrains, Apache 2.0, 26 nov 2026; vigía ronda 8): 12B con solo 2,5B activos, sin pensar en voz
  // alta, 40,4 % en SWE-bench Verified (cifra de JetBrains). Es mezcla de expertos: rápido incluso sin tarjeta gráfica.
  // GGUF oficial Q4_K_M (8,1 GB); Ollama lo baja desde Hugging Face. Solo sabe bien inglés y código: kywai no lo
  // recomienda solo, sale como opción «para programar».
  { id: MELLUM_ID, label: 'Mellum 2.1 12B', downloadGB: 8.1, needGB: 10, moe: true, active: 0.21, smart: 55, optIn: true, pick: 'para programar', note: 'Rápido para programar: mezcla de expertos, va bien sin tarjeta gráfica' },
  { id: 'gemma4:12b', label: 'Gemma 4 12B', downloadGB: 7.7, needGB: 10, smart: 58, note: 'Muy capaz: código y tareas largas' },
  { id: 'gpt-oss:20b', label: 'gpt-oss 20B', downloadGB: 14, needGB: 15, moe: true, active: 0.17, smart: 62, note: 'Razona bien y va muy rápido (mezcla de expertos)' },
  { id: 'gemma4:26b', label: 'Gemma 4 26B', downloadGB: 18, needGB: 20, moe: true, active: 0.15, smart: 72, note: 'Grande y rápido (mezcla de expertos)' },
  // Inkling 2 Mini (Thinking Machines, Apache 2.0, 20 nov 2026): 26B con 3,4B activos, 1M de contexto y el mejor en
  // código de los abiertos de menos de 100B. Pide un Mac con 32 GB o más.
  { id: 'inkling-2-mini', label: 'Inkling 2 Mini', downloadGB: 20, needGB: 21, moe: true, active: 0.13, smart: 78, appleOnly: true, note: 'El mejor para programar en un Mac de 32 GB o más' },
  { id: 'qwen3.6:27b', label: 'Qwen3.6 27B', downloadGB: 18, needGB: 21, smart: 80, note: 'De los más capaces: necesita una tarjeta potente' },
  { id: 'qwen3.6:35b', label: 'Qwen3.6 35B', downloadGB: 23, needGB: 26, moe: true, active: 0.09, smart: 79, note: 'Muy capaz y muy rápido (mezcla de expertos): necesita mucha memoria' },
  // SuperQwen 3.8 27B (Jiunsong, Apache-2.0): Qwen3.8-27B «abliterado», sin la negativa de seguridad, en GGUF Q4_K_M
  // (16,6 GB). Lo pidió el equipo (23 nov 2026). Solo se baja si la persona lo elige: nunca es el recomendado.
  { id: SUPERQWEN_ID, label: 'SuperQwen 3.8 27B', downloadGB: 16.6, needGB: 20, smart: 80, optIn: true, pick: 'sin filtros', note: 'SuperQwen 3.8 27B: sin filtros de seguridad (responde a todo); solo si lo eliges' }
]

/** Los que kywai recomendaba antes: ya no se ofrecen, pero quien los pida los puede seguir bajando desde la nube. */
const RETIRED_MODELS: readonly string[] = ['qwen3:4b', 'qwen3:8b', 'qwen3:14b', 'qwen3:30b', 'qwen3:32b']

/** El nombre corto de un modelo para enseñarlo (el de la lista si lo tiene; si no, su id). */
export function modelLabelOf(id: string): string {
  return ADVISOR_MODELS.find((m) => m.id === id)?.label ?? id
}

/**
 * El nombre del agente local según su modelo: «inkling-2-mini-colibri» → «Inkling 2 Mini», «qwen3:14b» → «Qwen3 14B».
 * Los modelos que kywai conoce usan su nombre de la lista; en el resto se arregla el id (sin el dueño de Hugging Face
 * ni el sufijo del programa que lo sirve). Cabe en los 24 caracteres que admite el nombre de un agente.
 */
export function localAgentName(model: string): string {
  const known = modelLabelOf(model)
  if (known !== model) return known.slice(0, 24)
  const id = (model.split('/').pop() ?? model).split('@')[0].replace(/[-_](colibri|gguf|mlx)$/i, '')
  const [base, tag] = id.split(':')
  const size = /^\d+(\.\d+)?b$/i
  const word = (w: string): string => (size.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))
  const pretty = base.split(/[-_]+/).filter(Boolean).map(word).join(' ')
  const name = `${pretty}${tag && tag !== 'latest' ? ` ${size.test(tag) ? tag.toUpperCase() : tag}` : ''}`.trim()
  return (name || model).slice(0, 24)
}

export function isAdvisorModel(id: unknown): id is string {
  return typeof id === 'string' && (ADVISOR_MODELS.some((m) => m.id === id) || RETIRED_MODELS.includes(id))
}

/** Memoria que pide Gall para servir Inkling 2 Mini en un Mac. */
export const GALL_MIN_RAM_GB = 24
export const GALL_URL = 'https://github.com/ltrgoddard/gall'

export type ModelFit = 'recommended' | 'fits' | 'slow' | 'tooBig' | 'noDisk'

export interface ModelOption {
  model: AdvisorModel
  fit: ModelFit
  /** Lo que tardaría aquí en leer y en escribir (aproximado; sin dato si no cabe). */
  speed?: ModelSpeed
}

export interface ModelAdvice {
  /** Dónde correrá: en la tarjeta gráfica, en la memoria unificada de Apple o en la CPU (más lento). */
  runsOn: 'gpu' | 'apple' | 'cpu'
  /** Memoria que kywai calcula que puede usar el modelo sin ahogar el equipo. */
  budgetGB: number
  recommended: AdvisorModel | null
  options: ModelOption[]
  /** El equipo va muy justo: mejor un agente en la nube para tareas grandes. */
  weak: boolean
  /**
   * Mac de 24 GB o más al que Inkling 2 Mini no le cabe con Ollama: con la app Gall (ltrgoddard/gall, MIT), que lo
   * sirve comprimido y suelta la memoria entre respuestas, sí.
   */
  gall: boolean
}

const round1 = (n: number): number => Math.round(n * 10) / 10

/** Memoria para el modelo y en qué parte del equipo correrá. */
function budget(hw: HardwareInfo): { runsOn: ModelAdvice['runsOn']; gb: number } {
  // Apple Silicon: macOS deja a la GPU unos 2/3 de la memoria unificada (3/4 con 64 GB o más).
  if (hw.gpu?.kind === 'apple') return { runsOn: 'apple', gb: round1(hw.ramGB * (hw.ramGB >= 64 ? 0.75 : 0.66)) }
  const cpu = round1(Math.max(0, hw.ramGB * 0.6 - 1))
  // Ryzen AI Max: la tarjeta va dentro del procesador y usa la RAM del equipo; el BIOS le aparta un trozo como «VRAM» y el
  // resto lo toma prestado (hasta la mitad).
  if (hw.gpu?.kind === 'amd' && UNIFIED_AMD_RE.test(hw.gpu.name)) return { runsOn: 'gpu', gb: round1(Math.max((hw.gpu.vramGB ?? 0) * 0.95, hw.ramGB * 0.5)) }
  // NVIDIA y Radeon: todo en la tarjeta (lo que no cabe se reparte con la CPU y va mucho más lento).
  const vram = (hw.gpu?.kind === 'nvidia' || hw.gpu?.kind === 'amd') && hw.gpu.vramGB ? round1(hw.gpu.vramGB * 0.95) : 0
  return vram >= 5 ? { runsOn: 'gpu', gb: vram } : { runsOn: 'cpu', gb: cpu }
}

/** Radeon 8040S, 8050S y 8060S: las de los Ryzen AI Max. */
const UNIFIED_AMD_RE = /\b80[456]0s\b/i

/** Por debajo de esto (tokens por segundo al escribir) se avisa como lento: cada tarea se hace larga. */
export const SLOW_WRITE = 8

export function adviseModel(hw: HardwareInfo): ModelAdvice {
  const { runsOn, gb } = budget(hw)
  const disk = hw.freeDiskGB
  const options: ModelOption[] = ADVISOR_MODELS.filter((m) => !m.appleOnly || runsOn === 'apple').map((model) => {
    if (model.needGB > gb) return { model, fit: 'tooBig' as const }
    const speed = estimateSpeed(model, hw, runsOn)
    if (disk !== undefined && model.downloadGB + 2 > disk) return { model, fit: 'noDisk' as const, speed }
    return { model, fit: speed.write < SLOW_WRITE ? ('slow' as const) : ('fits' as const), speed }
  })
  // El mejor equilibrio de los que van con soltura: inteligencia más lo que suma o quita su velocidad al leer y escribir
  // en este equipo (un modelo algo menos listo que contesta el triple de rápido puede ganar).
  let pick: ModelOption | undefined
  let best = -Infinity
  for (const o of options) {
    if (o.fit !== 'fits' || o.model.optIn || !o.speed) continue
    const points = o.model.smart + speedPoints(o.speed)
    if (points > best) [pick, best] = [o, points]
  }
  if (pick) pick.fit = 'recommended'
  const inkling = options.find((o) => o.model.id === 'inkling-2-mini')
  const gall = runsOn === 'apple' && hw.ramGB >= GALL_MIN_RAM_GB && inkling?.fit === 'tooBig'
  return { runsOn, budgetGB: gb, recommended: pick?.model ?? null, options, weak: gb < 5, gall }
}

/** Miles de millones de parámetros que dice el nombre («gemma-4-12b-it» → 12, «qwen3:30b-a3b» → 30), o null. */
export function paramsFromId(id: string): number | null {
  const m = /(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)b(?![a-z])/i.exec(id.toLowerCase())
  const n = m ? Number(m[1]) : NaN
  return Number.isFinite(n) && n > 0 && n < 2000 ? n : null
}

/**
 * Cómo le va a este equipo un modelo cualquiera ya descargado (de LM Studio, Ollama o Colibri), por el tamaño que dice
 * su nombre. Con la cuantización habitual (Q4) ocupa unos 0,6 GB por cada mil millones de parámetros, más el contexto.
 * null si el nombre no dice el tamaño.
 */
export function fitOfModel(id: string, hw: HardwareInfo): Exclude<ModelFit, 'recommended' | 'noDisk'> | null {
  const { runsOn, gb } = budget(hw)
  const known = ADVISOR_MODELS.find((m) => m.id === id || `${m.id}:latest` === id)
  if (known) return known.needGB > gb ? 'tooBig' : estimateSpeed(known, hw, runsOn).write < SLOW_WRITE ? 'slow' : 'fits'
  const b = paramsFromId(id)
  if (b === null) return null
  const need = b * 0.6 + 1.5
  if (need > gb) return 'tooBig'
  // En la CPU, los densos de más de 8B van lentos (los de mezcla de expertos, «a3b», no).
  if (runsOn === 'cpu' && b > 8 && !/a\d+(\.\d+)?b/i.test(id)) return 'slow'
  return 'fits'
}

/** De una lista de modelos ya descargados, el más capaz que le va bien a este equipo (la sugerencia, no una obligación). */
export function suggestInstalled(ids: string[], hw: HardwareInfo): string | null {
  let best: { id: string; b: number } | null = null
  for (const id of ids) {
    // Un modelo sin filtros de seguridad solo se usa si la persona lo elige: nunca se sugiere.
    if (UNFILTERED_RE.test(id) || fitOfModel(id, hw) !== 'fits') continue
    const b = paramsFromId(id) ?? 0
    if (!best || b > best.b) best = { id, b }
  }
  return best?.id ?? null
}

/** «16 GB de RAM · NVIDIA RTX 4070 (12 GB)» para enseñarlo en una línea. */
export function hardwareSummary(hw: HardwareInfo, t: (s: string, v?: Record<string, string | number>) => string): string {
  const parts = [t('{n} GB de RAM', { n: Math.round(hw.ramGB) })]
  if (hw.gpu?.kind === 'apple') parts.push(t('{chip} (memoria unificada)', { chip: hw.gpu.name }))
  else if (hw.gpu?.kind === 'nvidia' || hw.gpu?.kind === 'amd') parts.push(hw.gpu.vramGB ? `${hw.gpu.name} (${Math.round(hw.gpu.vramGB)} GB)` : hw.gpu.name)
  else if (hw.gpu) parts.push(hw.gpu.name)
  else parts.push(t('sin tarjeta gráfica dedicada'))
  if (hw.freeDiskGB !== undefined) parts.push(t('{n} GB libres', { n: Math.round(hw.freeDiskGB) }))
  return parts.join(' · ')
}

/** Valida lo que manda un equipo sobre su hardware (lo que no encaja se descarta). */
export function parseHardware(input: unknown): HardwareInfo | undefined {
  if (!input || typeof input !== 'object') return undefined
  const r = input as Record<string, unknown>
  const num = (v: unknown, max: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined)
  const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[^\w .,:()@+\-/®™]/g, '').trim().slice(0, max) : '')
  const ramGB = num(r.ramGB, 4096)
  if (!ramGB) return undefined
  const freeDiskGB = num(r.freeDiskGB, 1_000_000)
  let gpu: HardwareGpu | undefined
  const g = r.gpu && typeof r.gpu === 'object' ? (r.gpu as Record<string, unknown>) : null
  if (g && (g.kind === 'nvidia' || g.kind === 'amd' || g.kind === 'apple' || g.kind === 'other') && text(g.name, 80)) {
    const vramGB = num(g.vramGB, 1024)
    gpu = { kind: g.kind, name: text(g.name, 80), ...(vramGB ? { vramGB } : {}) }
  }
  return {
    platform: text(r.platform, 20) || 'desconocido',
    arch: text(r.arch, 20),
    cpu: text(r.cpu, 80),
    cores: Math.round(num(r.cores, 1024) ?? 0),
    ramGB,
    ...(freeDiskGB !== undefined ? { freeDiskGB } : {}),
    ...(gpu ? { gpu } : {})
  }
}
