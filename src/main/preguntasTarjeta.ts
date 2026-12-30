// Lo que el tablero pregunta antes de lanzar una tarjeta vaga: dos preguntas como mucho, escritas de antemano (no las
// piensa ningún agente, así que no gastan cuota). Qué le falta a la tarjeta lo dice src/shared/tarjetaVaga.ts.
import type { AgentQuestion, AgentQuestionAnswer } from '@shared/types'
import { answerLine } from '@shared/agentQuestions'
import { MAX_BOARD_TEXT } from '@shared/board'
import { tr } from '@shared/i18n'
import { faltaEnTarjeta } from '@shared/tarjetaVaga'

export function preguntasDeTarjeta(texto: string): AgentQuestion[] {
  switch (faltaEnTarjeta(texto)) {
    case 'referencia':
      return [
        { question: tr('¿De qué parte del proyecto hablas?'), options: [] },
        { question: tr('¿Cómo tiene que quedar?'), options: [] }
      ]
    case 'fallo':
      return [
        { question: tr('¿Qué le pasa ahora?'), options: [{ label: tr('No hace nada') }, { label: tr('Sale un error') }, { label: tr('Se ve mal') }] },
        { question: tr('¿Qué debería pasar?'), options: [] }
      ]
    case 'mejora':
      return [
        {
          question: tr('¿Qué quieres que mejore?'),
          multiple: true,
          options: [{ label: tr('Cómo se ve') }, { label: tr('Que vaya más rápido') }, { label: tr('Que sea más fácil de usar') }]
        },
        { question: tr('¿Hay algo que no se deba tocar?'), options: [] }
      ]
    case 'creacion':
      return [
        { question: tr('¿Para qué es y quién la va a usar?'), options: [] },
        { question: tr('¿Qué es lo primero que tiene que poder hacer?'), options: [] }
      ]
    default:
      return []
  }
}

/** La tarjeta con lo contestado debajo, tal como irá al chat. Lo que se deja en blanco no se escribe. */
export function conRespuestas(texto: string, preguntas: AgentQuestion[], respuestas: AgentQuestionAnswer[]): string {
  const lineas = preguntas.flatMap((q, i) => {
    const a = answerLine(q, respuestas[i])
    return a ? [`${q.question} ${a}`] : []
  })
  return (lineas.length ? `${texto}\n\n${lineas.join('\n')}` : texto).slice(0, MAX_BOARD_TEXT)
}
