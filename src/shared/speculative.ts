// «Turbo local»: decodificación especulativa para el agente local (idea de HyperQwen y DFlash, vídeo de andycufari,
// 21 nov 2026; aquí sin copiar su código). Un modelo pequeño de la misma familia adivina los siguientes tokens y el
// grande solo los confirma de golpe: si acierta, salen varios tokens por cada pasada del grande; si falla, se descartan
// y sigue el grande. La respuesta es la misma que sin turbo, solo que más rápida (en código, donde el pequeño acierta
// mucho, de 1,5 a 3 veces en un equipo normal; el 9x del vídeo es con vLLM en una tarjeta de 24 GB).
//
// LM Studio ya lo trae: basta con mandarle el modelo borrador en cada petición («draft_model»). Aquí se elige ese
// borrador entre los modelos descargados. Ollama todavía no lo admite.

import { paramsFromId } from './modelAdvisor'

/** El modelo grande tiene que tener al menos esto (en miles de millones) para que el turbo compense. */
export const TURBO_MIN_MAIN_B = 7
/** El borrador, como mucho esto y como mucho la cuarta parte del grande. */
export const TURBO_MAX_DRAFT_B = 4

/**
 * La familia de un modelo (los que comparten vocabulario y pueden hacer de borrador unos de otros), sin el tamaño ni la
 * cuantización. «qwen/qwen3-14b» → «qwen3», «qwen2.5-coder-7b-instruct» → «qwen2.5-coder», «llama-3.2-1b-instruct» →
 * «llama-3», «gemma-3-12b-it» → «gemma-3». null si no es de una familia conocida.
 */
export function modelFamily(id: string): string | null {
  const name = id.toLowerCase().split('@')[0].split('/').pop() ?? ''
  if (/embed|vision|-vl\b|vl-|whisper|tts/.test(name)) return null
  const rules: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
    [/qwen2\.5[-_]coder/, 'qwen2.5-coder'],
    [/qwen2\.5/, 'qwen2.5'],
    [/qwen3(?:\.\d+)?[-_]coder/, 'qwen3-coder'],
    [/qwen(3(?:\.\d+)?)/, (m) => `qwen${m[1]}`],
    [/llama[-_]?3(?:\.\d+)?/, 'llama-3'],
    [/gemma[-_]?(\d+)/, (m) => `gemma-${m[1]}`],
    [/deepseek[-_]r1[-_]distill[-_]qwen/, 'qwen2.5'],
    [/deepseek[-_]r1[-_]distill[-_]llama/, 'llama-3'],
    [/granite[-_]?(\d+(?:\.\d+)?)/, (m) => `granite-${m[1]}`]
  ]
  for (const [re, fam] of rules) {
    const m = re.exec(name)
    if (m) return typeof fam === 'string' ? fam : fam(m)
  }
  return null
}

/**
 * El borrador para un modelo, de los descargados: misma familia, pequeño (como mucho TURBO_MAX_DRAFT_B y la cuarta
 * parte del grande) y, de los que valen, el más cercano a 1B (el punto dulce: acierta mucho y casi no tarda).
 * null si el grande es pequeño, no se sabe su familia o no hay ninguno que sirva.
 */
export function pickDraftModel(main: string, available: string[]): string | null {
  const fam = modelFamily(main)
  const mainB = paramsFromId(main)
  if (!fam || mainB === null || mainB < TURBO_MIN_MAIN_B) return null
  let best: { id: string; d: number } | null = null
  for (const id of available) {
    if (id === main || modelFamily(id) !== fam) continue
    const b = paramsFromId(id)
    if (b === null || b > TURBO_MAX_DRAFT_B || b > mainB / 4) continue
    const d = Math.abs(Math.log(b / 1))
    if (!best || d < best.d) best = { id, d }
  }
  return best?.id ?? null
}

/** Qué borrador descargar para un modelo sin ninguno (la sugerencia de Ajustes), o null si no compensa. */
export function suggestedDraft(main: string): string | null {
  const fam = modelFamily(main)
  const b = paramsFromId(main)
  if (!fam || b === null || b < TURBO_MIN_MAIN_B) return null
  const pick: Record<string, string> = {
    qwen3: 'qwen3-0.6b',
    'qwen3-coder': 'qwen3-0.6b',
    'qwen2.5': 'qwen2.5-0.5b-instruct',
    'qwen2.5-coder': 'qwen2.5-coder-0.5b-instruct',
    'llama-3': 'llama-3.2-1b-instruct',
    'gemma-3': 'gemma-3-1b-it'
  }
  return pick[fam] ?? null
}
