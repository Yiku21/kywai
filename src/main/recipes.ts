// Recetas por pasos (idea de LoopForge, de Tencent, MIT; aquí escrita desde cero): una plantilla cuyo texto se parte
// con líneas «---» se hace paso a paso. Cada paso es una petición normal (pasa por Hermes, los agentes y la
// verificación); al terminar, sale una tarjeta para seguir con el siguiente, repetir el paso (con lo que escribas como
// cambios) o parar. Si la plantilla lo dice, sigue sola, salvo cuando un paso falla. La parte que manda y escucha está
// en orchestrator.ts (sendNow, finishRun y answerQuestions); aquí, los textos y la decisión.
import type { AgentQuestion, AgentQuestionAnswer, RecipeState } from '@shared/types'
import { tr } from '@shared/i18n'

/** Lo que ve el usuario en el chat al mandarse un paso. */
export function recipeShown(r: RecipeState): string {
  return tr('Paso {i} de {n} de «{name}»: {step}', { i: r.index + 1, n: r.steps.length, name: r.name, step: oneLine(r.steps[r.index], 160).replace(/@/g, '＠') })
}

/** El encargo del paso para el equipo: solo este paso, sabiendo que hay más antes y después. */
export function recipeRequest(r: RecipeState, feedback?: string): string {
  const n = r.steps.length
  const lines = [
    `Paso ${r.index + 1} de ${n} de la receta «${r.name}».`,
    r.index > 0
      ? 'Los pasos anteriores ya están hechos: mira lo que entregaron en esta conversación y en la carpeta del proyecto, y parte de ahí.'
      : 'Es el primero: después vendrán los demás, uno a uno.',
    r.index < n - 1 ? 'Haz SOLO este paso; no adelantes los siguientes.' : 'Es el último paso.',
    '',
    r.steps[r.index]
  ]
  if (feedback?.trim()) lines.push('', `Este paso se repite. Lo que pidió el usuario al repetirlo: ${feedback.trim()}`)
  return lines.join('\n')
}

/** La tarjeta entre pasos: seguir (recomendada si salió bien), repetir o parar. */
export function recipeQuestion(r: RecipeState, ok: boolean): { text: string; question: AgentQuestion } {
  const i = r.index + 1
  const n = r.steps.length
  const next = oneLine(r.steps[r.index + 1] ?? '', 120)
  return {
    text: ok
      ? tr('Paso {i} de {n} de «{name}» hecho. Revísalo y dime si sigo.', { i, n, name: r.name })
      : i < n
        ? tr('El paso {i} de {n} de «{name}» no salió bien. ¿Lo repito, sigo igualmente o paro?', { i, n, name: r.name })
        : tr('El último paso de «{name}» no salió bien. ¿Lo repito o la doy por terminada así?', { name: r.name }),
    question: {
      question: tr('¿Qué hago con la receta «{name}»?', { name: r.name }),
      options: [
        // En el último paso, «seguir» es darla por terminada así (recipeAnswered la cierra).
        i < n
          ? { label: tr('Seguir con el paso {k}', { k: i + 1 }), detail: next, ...(ok ? { recommended: true } : {}) }
          : { label: tr('Darla por terminada así'), detail: tr('El último paso se queda como está.') },
        { label: tr('Repetir el paso {i}', { i }), detail: tr('Si escribes abajo qué cambiar, se tiene en cuenta.'), ...(ok ? {} : { recommended: true }) },
        // En el último paso sobra: sería lo mismo que darla por terminada.
        ...(i < n ? [{ label: tr('Parar aquí'), detail: tr('Lo hecho se queda; los pasos que faltan no se hacen.') }] : [])
      ]
    }
  }
}

export type RecipeDecision = { action: 'next' } | { action: 'repeat'; feedback?: string } | { action: 'stop' }

/** Qué hacer según tu respuesta a la tarjeta. Si solo escribes, es repetir el paso con esos cambios. */
export function recipeDecision(answers: AgentQuestionAnswer[]): RecipeDecision {
  const a = answers[0]
  if (!a || a.skipped) return { action: 'stop' }
  const text = a.text?.trim() || undefined
  if (a.choice === 0) return { action: 'next' }
  if (a.choice === 2) return { action: 'stop' }
  if (a.choice === 1 || text) return { action: 'repeat', feedback: text }
  return { action: 'stop' }
}

function oneLine(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}
