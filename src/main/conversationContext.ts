// Lo que se habló, listo para quien coordina y para cada agente (24 dic 2026: «le pide una cosa, siguen hablando y
// al rato le pide otra relacionada y dice que no tiene información, cuando hace cuatro mensajes estaba hablando de eso»).
// El trabajo se hace en hilos, cada uno su propia conversación, y al chat principal solo volvía una línea; además los
// avisos de la app gastaban el sitio de los mensajes y de una respuesta larga solo llegaba el principio. Aquí está lo
// puro: qué mensajes van enteros, cómo se recortan y cómo se cuenta lo de las otras conversaciones de la misma familia.
import type { ChatMessage } from '@shared/types'

/** Mensajes hablados (tuyos, del equipo o por voz) que van enteros; los avisos de la app no gastan de estos. */
export const HISTORY_MESSAGES = 12
/** Caracteres de cada uno. */
export const HISTORY_CHARS = 1500
/** Los últimos, de los que casi siempre se está hablando, llevan más. */
const FRESH_MESSAGES = 4
const FRESH_CHARS = 4000
/** Avisos de la app que acompañan a esos mensajes: los más recientes y cortos. */
const NOTICES = 4
const NOTICE_CHARS = 300

/** Cuánto ocupa, como mucho, lo de las otras conversaciones (los hilos de este chat, o el chat del que nació este hilo). */
export const FAMILY_CHARS = 8000
/** La más reciente lleva más detalle que las demás. */
const FAMILY_FIRST_CHARS = 4000
const FAMILY_NEXT_CHARS = 1500
const FAMILY_USER_CHARS = 500
const FAMILY_AGENT_CHARS = 1800

/** ¿Es parte de lo hablado? Una llamada con kywai se guarda como mensaje del sistema, pero es conversación. */
export function isTalk(m: ChatMessage): boolean {
  return m.author.type !== 'system' || !!m.liveTranscript
}

/** Recorta por el medio: el dato que importa de una respuesta larga (la conclusión, el último punto) suele ir al final. */
export function clipMiddle(s: string, max: number): string {
  const t = s.trim()
  if (t.length <= max) return t
  const tail = Math.floor(max * 0.4)
  return `${t.slice(0, max - tail - 5).trimEnd()} […] ${t.slice(-tail).trimStart()}`
}

/** El texto de un mensaje con los archivos que llevaba: «el PDF que te mandé» no estaba en ninguna parte. */
export function textWithFiles(m: ChatMessage, max = Infinity): string {
  const files = (m.attachments ?? []).map((a) => `${a.name} (${a.relPath})`)
  const text = max === Infinity ? m.text.trim() : clipMiddle(m.text, max)
  return [text, files.length ? `[Archivos adjuntos: ${files.join(', ')}]` : ''].filter(Boolean).join('\n')
}

/** ¿Tiene algo que contar? */
export const hasContent = (m: ChatMessage): boolean => !!m.text.trim() || !!m.attachments?.length

/** Separa lo último (con HISTORY_MESSAGES mensajes hablados) de lo de antes. */
export function splitRecent(all: ChatMessage[]): { older: ChatMessage[]; recent: ChatMessage[] } {
  let talk = 0
  let at = all.length
  while (at > 0 && talk < HISTORY_MESSAGES) if (isTalk(all[--at])) talk++
  return { older: all.slice(0, at), recent: all.slice(at) }
}

/** Lo último, un mensaje por línea. `tight`: para un modelo con poco contexto. */
export function recentLines(recent: ChatMessage[], who: (m: ChatMessage) => string, extra: (m: ChatMessage) => string = () => '', tight = false): string[] {
  const talk = recent.filter(isTalk)
  const fresh = new Set(tight ? [] : talk.slice(-FRESH_MESSAGES))
  const notices = new Set(recent.filter((m) => !isTalk(m)).slice(-NOTICES))
  return recent
    .filter((m) => isTalk(m) || notices.has(m))
    .map((m) => `${who(m)}: ${textWithFiles(m, !isTalk(m) ? NOTICE_CHARS : fresh.has(m) ? FRESH_CHARS : HISTORY_CHARS)}${extra(m)}`)
}

/** Otra conversación de la misma familia: un hilo de este chat, o el chat principal visto desde un hilo. */
export interface FamilyChat {
  conversationId?: string
  title: string
  /** Cómo va («trabajando», «terminado»…): lo que sigue en marcha no se da por hecho. */
  state: string
  /** Dónde quedaron sus cambios (rama y PR). Lo dice un aviso de la app, que no cuenta como hablado. */
  delivered?: string
  messages: ChatMessage[]
}

/**
 * Lo hablado y hecho en las otras conversaciones, de la más antigua a la más reciente. `chats` llega con la más reciente
 * primero: es la que más sitio tiene. De cada una va siempre lo primero que se pidió y, detrás, lo último.
 */
export function familyLines(chats: FamilyChat[], who: (m: ChatMessage) => string, budget = FAMILY_CHARS): string[] {
  const blocks: string[][] = []
  let left = budget
  for (const c of chats) {
    const talk = c.messages.filter((m) => isTalk(m) && hasContent(m) && m.proposal?.status !== 'rejected')
    if (!talk.length) continue
    const cap = Math.min(left, blocks.length ? FAMILY_NEXT_CHARS : FAMILY_FIRST_CHARS)
    if (cap < 300) break
    const head = [`### «${c.title}» (${c.state})`, ...(c.delivered ? [c.delivered] : [])].join('\n')
    const line = (m: ChatMessage, max: number): string => `${who(m)}: ${textWithFiles(m, Math.min(max, m.author.type === 'user' ? FAMILY_USER_CHARS : FAMILY_AGENT_CHARS))}`
    const first = line(talk[0], cap)
    let used = head.length + first.length
    const last: string[] = []
    let i = talk.length - 1
    for (; i > 0; i--) {
      const room = cap - used
      if (room < 120) break
      const l = line(talk[i], room - 40)
      if (l.length > room) break
      last.unshift(l)
      used += l.length + 1
    }
    blocks.unshift([head, first, ...(i > 0 ? ['(…)'] : []), ...last])
    left -= used
  }
  return blocks.flat()
}
