import type { LocalEngine, LocalEngineStatus } from './types'

/** Los motores locales, en el orden en que se ofrecen. */
export const LOCAL_ENGINES: readonly LocalEngine[] = ['lmstudio', 'ollama', 'colibri']

/** Nombre visible de cada motor local. */
export const LOCAL_ENGINE_LABEL: Record<LocalEngine, string> = { lmstudio: 'LM Studio', ollama: 'Ollama', colibri: 'Colibri' }

/** El agente corre en un motor local de este equipo (LM Studio, Ollama o Colibri). */
export function isLocalEngine(provider: unknown): provider is LocalEngine {
  return provider === 'ollama' || provider === 'lmstudio' || provider === 'colibri'
}

/** El servidor que kywai le pone a AirLLM (airllm.ts): compatible con OpenAI, solo en este equipo. */
export const AIRLLM_PORT = 8011
export const AIRLLM_URL = `http://127.0.0.1:${AIRLLM_PORT}`

/**
 * Strata (github.com/Niko1221/Strata, MIT): programa que corre modelos Qwen en la tarjeta gráfica del equipo y sirve una
 * API compatible con OpenAI y con Anthropic en este puerto. Como AirLLM, se usa por la dirección de Colibri; y Claude
 * Code puede hablar con él directamente (agente «Claude Code + Strata»).
 */
export const STRATA_PORT = 8080
export const STRATA_URL = `http://127.0.0.1:${STRATA_PORT}`

/**
 * Lo que se puede elegir para el agente «Modelo local»: los tres motores y AirLLM, que no es un motor propio sino una
 * librería a la que kywai pone un servidor y se usa por la dirección de Colibri (como llama.cpp o Jan).
 */
export type LocalChoice = LocalEngine | 'airllm' | 'strata'
export const LOCAL_CHOICES: readonly LocalChoice[] = ['ollama', 'lmstudio', 'strata', 'colibri', 'airllm']
export const LOCAL_CHOICE_LABEL: Record<LocalChoice, string> = { ollama: 'Ollama', lmstudio: 'LM Studio', colibri: 'Colibri', airllm: 'AirLLM', strata: 'Strata' }

/** Las opciones que no son un motor propio: su servidor se usa por la dirección de Colibri. */
export function choiceUrl(choice: LocalChoice): string | null {
  return choice === 'airllm' ? AIRLLM_URL : choice === 'strata' ? STRATA_URL : null
}

/** Para qué va bien cada motor, en una línea (se enseña al elegir con qué corre el agente «Modelo local»). */
export const LOCAL_ENGINE_BLURB: Record<LocalChoice, string> = {
  ollama: 'El más sencillo: kywai lo instala y descarga solo el modelo que le va bien a tu equipo.',
  lmstudio: 'Programa con ventana y catálogo de modelos; en un Mac con chip Apple va muy rápido (MLX).',
  colibri: 'Para modelos gigantes que no caben en memoria: los lee del disco. Más lento y la instalación baja 19 GB o más.',
  strata: 'Modelos Qwen rápidos en tu tarjeta gráfica (NVIDIA, AMD o Mac con chip Apple), gratis y sin cuenta. Sirve también a Claude Code.',
  airllm: 'Modelos grandes con poca memoria de la tarjeta gráfica, capa a capa. Muy lento y sin herramientas; necesita NVIDIA o un Mac con chip Apple.'
}

/** Por qué kywai recomienda un motor a este equipo. */
export type EngineReason = 'ready' | 'installed' | 'simple'

export const ENGINE_REASON_TEXT: Record<EngineReason, string> = {
  ready: 'Ya lo tienes funcionando con modelos.',
  installed: 'Ya está instalado en tu equipo.',
  simple: 'Es el único que kywai deja listo de principio a fin: lo instala y baja el modelo que cabe en tu equipo.'
}

/**
 * El motor que mejor encaja con el equipo: el que ya funciona con modelos, si no el que ya está instalado, y si no hay
 * ninguno, Ollama: es el único en el que kywai también baja el modelo que cabe en el equipo (en LM Studio se elige en su
 * propio catálogo). Colibri nunca se recomienda de entrada: es para modelos gigantes y su instalación es muy larga.
 */
export function recommendLocalEngine(engines: readonly Pick<LocalEngineStatus, 'engine' | 'installed' | 'running' | 'models'>[] = []): { engine: LocalEngine; reason: EngineReason } {
  const ready = LOCAL_ENGINES.find((en) => engines.some((e) => e.engine === en && e.running && e.models.length > 0))
  if (ready) return { engine: ready, reason: 'ready' }
  // Instalado (o encendido sin modelos): mejor que instalar otro programa.
  const has = (['ollama', 'lmstudio', 'colibri'] as const).find((en) => engines.some((e) => e.engine === en && (e.installed || e.running)))
  if (has) return { engine: has, reason: 'installed' }
  return { engine: 'ollama', reason: 'simple' }
}

/** Lo que el equipo puede prestar a kywai cloud por el puente (deviceBridge.ts): los motores de texto. */
// OmniRoute (la pasarela de modelos de Hermes, omniroute.ts) tampoco es un motor local: llega a la nube igual, para que
// el Hermes del espacio use el OmniRoute de tu equipo (con tus suscripciones y claves, que no salen de él).
export type BridgeEngine = LocalEngine | 'omniroute'
export const BRIDGE_ENGINES: readonly BridgeEngine[] = [...LOCAL_ENGINES, 'omniroute']
export const BRIDGE_ENGINE_LABEL: Record<BridgeEngine, string> = { ...LOCAL_ENGINE_LABEL, omniroute: 'OmniRoute' }

export function isBridgeEngine(v: unknown): v is BridgeEngine {
  return isLocalEngine(v) || v === 'omniroute'
}

/**
 * Deja una dirección de servidor compatible con OpenAI como «http://host:puerto» (sin «/v1» ni barra final), o null
 * si no vale. Sin esquema se supone http.
 */
export function cleanLocalUrl(raw: string): string | null {
  let v = raw.trim()
  if (!v) return null
  if (!/^https?:\/\//i.test(v)) v = `http://${v}`
  let u: URL
  try {
    u = new URL(v)
  } catch {
    return null
  }
  if (u.username || u.password || u.search || u.hash) return null
  const path = u.pathname.replace(/\/+$/, '').replace(/\/v1$/, '')
  if (path) return null
  return `${u.protocol}//${u.host}`
}
