/**
 * Bucles en cualquier agente (24 dic 2026). Claude Code y Hermes ya los cortan con sus ganchos (outputSqueeze.ts) y los
 * modelos locales con stuckWatch.ts; los demás (Codex, Gemini, los CLI del catálogo) solo dejaban un aviso en el registro.
 * Aquí se mira lo que van contando sus pasos. Arreglar y volver a probar no es un bucle: solo cuenta la misma orden que
 * falla con la MISMA salida, o el mismo paso exacto una y otra vez sin nada en medio.
 */

/** Lo que se mira de cada paso (los demás avisos del registro no cuentan). */
export type LoopStep =
  | { type: 'tool'; id?: string; tool: string; title: string; body?: string }
  | { type: 'result'; id: string; ok: boolean; output?: string }
  | { type: 'thinking' | 'text' | 'note' }

/** La misma orden fallando igual, veces seguidas. */
export const SAME_FAIL_LIMIT = 4
/** El mismo paso exacto, veces seguidas, sin hacer nada más entre medias. */
export const SAME_STEP_LIMIT = 8

const norm = (s: string | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim()
/** Esperar a algo de fuera (una compilación, un servidor) es repetir a propósito. */
const WAITING = /\bsleep\b|\bwatch\b|\bwait|\bStart-Sleep\b|\bgh (?:run|pr checks)\b|\bstatus\b|\blogs?\b|\bcurl\b|\bps\b/i

export class LoopWatch {
  private open = new Map<string, string>()
  private fail = { key: '', n: 0 }
  private step = { key: '', n: 0 }

  /** Apunta un paso. Devuelve la orden que repite cuando ya es un bucle; si no, null. */
  see(u: LoopStep): string | null {
    if (u.type === 'tool') {
      const what = norm(u.body) || norm(u.title)
      if (u.tool === 'command' && u.id) this.open.set(u.id, what)
      const key = `${u.tool}|${what}`
      this.step = key === this.step.key ? { key, n: this.step.n + 1 } : { key, n: 1 }
      // Editar dos veces el mismo archivo tiene el mismo título y no es repetir: solo órdenes y búsquedas.
      const counts = u.tool === 'command' || u.tool === 'search' || u.tool === 'web'
      return counts && this.step.n >= SAME_STEP_LIMIT && !WAITING.test(what) ? what : null
    }
    if (u.type !== 'result') return null
    const what = this.open.get(u.id)
    if (what === undefined) return null
    this.open.delete(u.id)
    if (u.ok) {
      // Que otra orden salga bien (ls, git diff) no quita el atasco; que salga la suya, sí.
      if (this.fail.key.startsWith(`${what}\n`)) this.fail = { key: '', n: 0 }
      return null
    }
    // Los números (tiempos, ids) cambian de una vez a otra aunque el fallo sea el mismo.
    const key = `${what}\n${norm(u.output).replace(/\d+/g, '#').slice(-1500)}`
    this.fail = key === this.fail.key ? { key, n: this.fail.n + 1 } : { key, n: 1 }
    return this.fail.n >= SAME_FAIL_LIMIT && !WAITING.test(what) ? what : null
  }
}

export function loopFix(what: string): string {
  return [
    `kywai te paró porque repetías lo mismo sin avanzar: «${what.slice(0, 300)}».`,
    'No lo repitas igual. Mira por qué falla de verdad (lee el error entero y el código que toca) y prueba otra vía. Si solo esa parte no sale, apártala, termina el resto y di al final qué quedó y por qué.',
    'Lo que ya hiciste sigue en la carpeta: compruébalo y continúa desde ahí.'
  ].join('\n')
}
