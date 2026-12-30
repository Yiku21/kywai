// Una tarea terminada es UN mensaje de resultado (27 dic 2026: el informe salía entero, luego resumido y otra vez al
// preguntar por él). Si el usuario pregunta por un resultado que ya está en el chat, quien coordina contesta en una frase
// y deja una marca con el título de la tarea; kywai la cambia por un botón que lleva al mensaje original.
import type { ChatMessage, MessageAbout } from '@shared/types'

const MARK = 'VER_RESULTADO'
/** Así empieza la marca que llevan en «Conversación reciente» los mensajes con un resultado. */
export const RESULT_TAG = '[resultado de «'
const MARK_LINE = new RegExp(`(?:^|\\n)[^\\p{L}\\n]*${MARK}\\b[^\\n]*`, 'gu')

/** La regla para quien coordina, tanto al contestar al momento como en el plan. */
export const RESULT_RULE =
  `Si pregunta qué dijo, qué hizo o qué entregó el equipo y ese resultado ya está en la conversación (lleva la marca «${RESULT_TAG}…»]»), no lo vuelvas a resumir: contesta en UNA frase con lo principal y escribe, sola en la última línea, «${MARK}: título de la tarea», con el título tal como sale en la marca; kywai la cambia por un botón que lleva al resultado. Si pide un dato concreto o más detalle, dale justo eso y pon también la línea.`

/** Lo que lleva delante un mensaje con el resultado de una tarea, para que quien coordina pueda señalarlo. */
export function resultTag(m: ChatMessage): string {
  return m.work?.status === 'done' && m.text.trim() ? ` ${RESULT_TAG}${m.work.title}»]` : ''
}

/** Separa la marca del texto. La marca nunca se enseña, apunte a algo o no. */
export function takeResultRef(text: string): { text: string; title: string } {
  const lines = text.match(MARK_LINE)
  if (!lines) return { text, title: '' }
  const title = lines[lines.length - 1].slice(lines[lines.length - 1].indexOf(MARK) + MARK.length).replace(/^[\s*:]+|[\s*_`]+$/g, '').replace(/^«([\s\S]*)»\.?$/, '$1')
  return { text: text.replace(MARK_LINE, '').trim(), title: title.trim() }
}

const words = (s: string): string[] =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** De 0 a 1: cuántas palabras comparten los dos títulos (el modelo a veces lo copia con algún cambio). */
function likeness(a: string, b: string): number {
  const x = new Set(words(a))
  const y = new Set(words(b))
  if (!x.size || !y.size) return 0
  return [...x].filter((w) => y.has(w)).length / Math.max(x.size, y.size)
}

/**
 * El mensaje al que se refiere la marca, buscando por orden en cada conversación (la de ahora primero). Si el informe de
 * la tarea quedó plegado bajo la respuesta final, se va a la respuesta final. null si no hay ninguno que se le parezca:
 * mejor sin botón que llevando a otro sitio.
 */
export function findResult(title: string, chats: { conversationId?: string; messages: ChatMessage[] }[]): MessageAbout | null {
  if (!title) return null
  for (const c of chats) {
    let best: { m: ChatMessage; score: number } | null = null
    for (const m of c.messages) {
      if (!resultTag(m)) continue
      const score = likeness(title, m.work!.title)
      // A igualdad, el más reciente.
      if (score >= 0.6 && (!best || score >= best.score)) best = { m, score }
    }
    if (!best) continue
    const { m } = best
    const final = m.work!.folded ? c.messages.findLast((x) => x.runId === m.runId && x.author.type === 'agent' && !x.work && !!x.text.trim() && !x.taskIds?.length) : undefined
    return { messageId: (final ?? m).id, title: m.work!.title, ...(c.conversationId ? { conversationId: c.conversationId } : {}) }
  }
  return null
}
