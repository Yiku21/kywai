// «/exportar-entrenamiento» (15 dic 2026, el equipo eligió que kywai se mejore solo, también ajustando su propio modelo con la
// GPU de Colab). Junta, de TUS proyectos y solo en tu equipo, los ejemplos buenos para enseñar al Agente kywai a
// responder como te gusta: cada respuesta que marcaste con 👍 junto a lo que pediste. Las que marcaste con 👎 van aparte
// (para enseñarle lo que NO debe hacer, si el cuaderno lo usa).
//
// Privacidad: no sale nada del equipo. Se escriben dos archivos JSONL en la carpeta de trabajo del proyecto y eres tú
// quien decide si los subes a Colab (docs/colab/ajustar-agente-kywai.ipynb). Antes de escribirlos se tapan claves,
// tokens, tarjetas, correos y teléfonos, y se quita la sección «Para la memoria». Nunca se mezclan datos de otras personas:
// esto solo lee los proyectos de este kywai.
import type { ChatMessage } from '@shared/types'
import { maskSecrets } from './memoryGuard'

export const TRAINING_DIR = '.ai-cowork/entrenamiento'
/** Lo que cabe de cada lado (una respuesta muy larga enseña poco y pesa mucho). */
const MAX_CHARS = 6000
const MIN_CHARS = 2

/** «/exportar-entrenamiento» (también «/datos-entrenamiento», «/entrenamiento»). */
export function parseTrainingExport(text: string): boolean {
  return /^\/(?:exportar-entrenamiento|datos-entrenamiento|entrenamiento)\s*$/i.test(text.trim())
}

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g
const PHONE = /(?<![\w/])\+?\d[\d\s().-]{7,}\d(?![\w/])/g
const MEMORY_SECTION = /^\s{0,3}(?:#{1,4}\s*|\*\*)para la memoria\b[\s\S]*$/im

/** El texto listo para entrenar: sin claves, correos ni teléfonos, sin «Para la memoria» y recortado. */
export function cleanForTraining(text: string): string {
  const masked = maskSecrets((text ?? '').replace(MEMORY_SECTION, '')).text
  return masked.replace(EMAIL, '[correo]').replace(PHONE, '[teléfono]').trim().slice(0, MAX_CHARS)
}

export interface TrainingExample {
  messages: { role: 'user' | 'assistant'; content: string }[]
}

/**
 * Los pares (lo que pediste → la respuesta valorada) de un chat. 👍 → `good` (para el ajuste normal), 👎 → `bad`.
 * La petición es el último mensaje tuyo de esa misma petición (runId) antes de la respuesta.
 */
export function trainingPairs(messages: ChatMessage[]): { good: TrainingExample[]; bad: TrainingExample[] } {
  const good: TrainingExample[] = []
  const bad: TrainingExample[] = []
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    if (!m.rating || m.author.type !== 'agent' || !m.runId) continue
    let ask: ChatMessage | undefined
    for (let j = i - 1; j >= 0; j--) {
      const u = messages[j]
      if (u.author.type === 'user' && u.runId === m.runId) {
        ask = u
        break
      }
    }
    if (!ask) continue
    const user = cleanForTraining(ask.text)
    const assistant = cleanForTraining(m.text)
    if (user.length < MIN_CHARS || assistant.length < MIN_CHARS) continue
    const ex: TrainingExample = { messages: [{ role: 'user', content: user }, { role: 'assistant', content: assistant }] }
    ;(m.rating === 'up' ? good : bad).push(ex)
  }
  return { good, bad }
}

/** Un ejemplo por línea (JSONL), como lo leen las librerías de ajuste (trl, Unsloth). */
export const toJsonl = (list: TrainingExample[]): string => list.map((x) => JSON.stringify(x)).join('\n') + (list.length ? '\n' : '')
