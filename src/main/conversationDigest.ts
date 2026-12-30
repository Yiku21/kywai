// Conversaciones largas: el coordinador y los agentes ven entero solo lo último (HISTORY_MESSAGES); lo de antes se
// perdía. Aquí lo de antes se comprime a un resumen corto que cabe en un presupuesto fijo de caracteres: lo que pediste
// casi entero (ahí están las decisiones) y de cada respuesta solo su primera frase, de lo más nuevo hacia atrás.
// Idea de billion-context (comprimir el contexto para sesiones larguísimas); nada de su código está copiado aquí.
// Es extractivo, sin llamar a ningún modelo: no gasta cuota ni tiempo.

export interface DigestMessage {
  /** Quién lo dijo («Usuario», «Claude»…). */
  who: string
  text: string
  /** Lo escribió el usuario (se guarda más de él). */
  user: boolean
}

/** Cuánto ocupa, como mucho, el resumen de lo de antes. */
export const DIGEST_CHARS = 3500
/** Cuánto ocupa, como mucho, el objetivo inicial anclado literal (Ling-Harness compact-guard). */
export const ANCHOR_MAX_CHARS = 500
const USER_CHARS = 280
const AGENT_CHARS = 180

const flat = (s: string): string => s.replace(/```[\s\S]*?```/g, ' [código] ').replace(/\s+/g, ' ').trim()

function clipAt(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}

/** Recorta conservando principio y final (Ling-Harness tool-results): los errores y conclusiones suelen ir al final. */
export function clipHeadTail(s: string, max: number): string {
  if (s.length <= max) return s
  if (max < 40) return clipAt(s, max)
  const sep = ' … '
  const tailLen = Math.min(Math.floor((max - sep.length) * 0.35), 240)
  const headLen = max - sep.length - tailLen
  const head = s.slice(0, headLen).replace(/\s+\S*$/, '') || s.slice(0, headLen)
  const tail = s.slice(s.length - tailLen).replace(/^\S*\s+/, '') || s.slice(s.length - tailLen)
  return `${head}${sep}${tail}`
}

/** La primera frase de una respuesta (o su principio). */
function firstSentence(s: string): string {
  const m = /^(.{20,}?[.!?…])(\s|$)/.exec(s)
  return clipAt(m ? m[1] : s, AGENT_CHARS)
}

/**
 * Lo de antes de los últimos mensajes, comprimido: líneas «Quién: …» de lo más antiguo a lo más nuevo que caben en
 * `budget` caracteres (se queda con lo más reciente). Si no cabe todo, ancla literal el primer mensaje del usuario
 * (objetivo inicial) para que las conversaciones largas no pierdan la consigna original. Vacío si no hay nada.
 */
export function digestOlder(older: DigestMessage[], budget = DIGEST_CHARS): string[] {
  const lines: string[] = []
  let used = 0
  let skipped = 0
  let firstKept = older.length
  const firstUserIdx = older.findIndex((m) => m.user && flat(m.text).length > 0)
  for (let i = older.length - 1; i >= 0; i--) {
    const m = older[i]
    const text = flat(m.text)
    if (!text) continue
    const line = `${m.who}: ${m.user ? clipAt(text, USER_CHARS) : firstSentence(text)}`
    if (used + line.length > budget) {
      skipped = i + 1 - older.slice(0, i + 1).filter((x) => !flat(x.text)).length
      break
    }
    lines.unshift(line)
    used += line.length + 1
    firstKept = i
  }
  if (!lines.length) return []
  // Compactación fiel (Ling-Harness): si quedaron mensajes antiguos fuera y el primer mensaje del usuario se perdió,
  // anclarlo literal arriba sin pasarse del presupuesto.
  if (skipped > 0 && firstUserIdx >= 0 && firstUserIdx < firstKept) {
    const m = older[firstUserIdx]
    const anchorBudget = Math.min(ANCHOR_MAX_CHARS, Math.floor(budget * 0.35))
    if (anchorBudget >= 40) {
      const prefix = `[Objetivo inicial · ${m.who}]: `
      const anchor = prefix + clipAt(flat(m.text), Math.max(20, anchorBudget - prefix.length))
      let total = lines.reduce((acc, l) => acc + l.length, 0) + Math.max(0, lines.length - 1)
      while (lines.length > 1 && total + anchor.length + 1 > budget) {
        const dropped = lines.shift()!
        total -= dropped.length + 1
        skipped++
      }
      if (total + anchor.length + 1 <= budget) {
        lines.unshift(anchor)
        skipped = Math.max(0, skipped - 1)
      }
    }
  }
  return [
    skipped
      ? `(Lo de antes, resumido; ${skipped} mensaje${skipped === 1 ? '' : 's'} más antiguo${skipped === 1 ? '' : 's'} no caben:)`
      : '(Lo de antes, resumido:)',
    ...lines,
    '(Lo último, entero:)'
  ]
}
