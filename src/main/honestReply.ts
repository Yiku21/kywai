/**
 * Estados honestos en el chat: lo que dice el mensaje de quien coordina frente a lo que pasa de verdad.
 *
 * Quien coordina escribe su mensaje ANTES de que el equipo trabaje, y a veces lo escribe como si ya estuviera hecho
 * («Listo, aquí tienes el vídeo») cuando la tarea acaba de empezar, espera tu visto bueno o ni siquiera existe. Aquí
 * se compara, sin llamar a ningún modelo, lo que afirma con lo que respalda ese mensaje:
 *
 *  - Hay trabajo en marcha (tareas recién repartidas, una imagen dibujándose, un vídeo montándose, un plan que espera
 *    tu visto bueno u otro encargo del proyecto que sigue trabajando) y el mensaje lo da por terminado: se le añade la
 *    marca «⏳ Aún en marcha…» con lo que falta de verdad. La marca siempre es cierta: solo sale si hay algo en marcha.
 *  - No hay nada en marcha ni adjunto y el mensaje dice entregar un archivo («aquí tienes la imagen»): el motor se lo
 *    devuelve una vez a quien coordina (replyFixRequest) para que lo adjunte, lo encargue o diga claro que no se puede;
 *    si insiste, el mensaje sale con «⚠ En esta respuesta no hay nada adjunto…» (emptyLine).
 *
 * La voz en directo hace lo mismo con su marca (renderer/lib/liveVoice.ts); el resultado de cada tarea lo mira el
 * comprobador de entregas (deliveryCheck.ts).
 */
import { tr } from '@shared/i18n'
import { claimsDone } from '@shared/liveVoice'
import { workPromise } from '@shared/promesas'
import { deliveryClaims, type DeliveryClaim, type DeliveryProblem } from './deliveryCheck'

/** Entre «aquí tienes» y lo que dice entregar, como mucho estos caracteres: solo cuenta la promesa directa. */
export const REPLY_NEAR = 30

/** Lo que respalda el mensaje de quien coordina en el momento de enviarlo. */
export interface ReplyBacking {
  /** Tareas que salen de este mensaje (recién repartidas o propuestas). */
  tasks: number
  /** El plan espera tu visto bueno: todavía no ha empezado nada. */
  waiting?: boolean
  /** Órdenes de kywai que quien coordina lanza ahora por este mensaje (una presentación, un diseño, una revisión de seguridad…). */
  commands?: number
  /** Añadidos a una tarea que ya estaba en marcha. */
  additions?: number
  /** Otros encargos del proyecto que siguen trabajando: «Título» (Agente). */
  others?: string[]
}

/** Lo que el mensaje dice entregar, solo si lo afirma de forma directa («aquí tienes la imagen», «está en informe.pdf»). */
export function replyClaims(reply: string): DeliveryClaim[] {
  return deliveryClaims(reply, { near: REPLY_NEAR })
}

/** El mensaje da algo por terminado o entregado. */
export function claimsFinished(reply: string): boolean {
  return claimsDone(reply) || replyClaims(reply).length > 0
}

/**
 * La marca «⏳» que corresponde a lo que hay en marcha, o '' si no hay nada. No mira el mensaje: decir si hace falta
 * es cosa de honestReply.
 */
export function pendingLine(b: ReplyBacking): string {
  if (b.waiting && b.tasks > 0) return tr('⏳ Aún sin empezar: el equipo espera tu visto bueno al plan.')
  if (b.tasks > 0) {
    return b.tasks === 1
      ? tr('⏳ Aún en marcha: el equipo acaba de empezar (1 tarea). El resultado sale aquí cuando esté.')
      : tr('⏳ Aún en marcha: el equipo acaba de empezar ({n} tareas). El resultado sale aquí cuando esté.', { n: b.tasks })
  }
  if (b.commands) return tr('⏳ Aún en marcha: acabo de lanzarlo y el resultado sale aquí cuando esté.')
  if (b.additions) return tr('⏳ Aún en marcha: se lo he pasado a quien ya estaba con ello; el resultado sale aquí cuando termine.')
  if (b.others?.length) return tr('⏳ Aún en marcha: {list}. Te aviso aquí cuando termine.', { list: b.others.slice(0, 3).join('; ') })
  return ''
}

/**
 * El mensaje tal como debe salir en el chat: igual, o con la marca «⏳» debajo si da por hecho algo que sigue en marcha.
 * Con archivos adjuntos y nada pendiente, un «aquí la tienes» es verdad y no se toca.
 */
export function honestReply(reply: string, b: ReplyBacking): string {
  const text = reply.trim()
  if (!text || text.includes('⏳')) return reply
  const line = pendingLine(b)
  // «Me pongo con ello» con el plan esperando tu visto bueno tampoco es verdad: no empieza hasta que lo apruebes.
  if (!line || !(claimsFinished(text) || (b.waiting && b.tasks > 0 && workPromise(text)))) return reply
  return `${text}\n\n${line}`
}

const KIND: Record<DeliveryClaim['kind'], string> = { image: 'una imagen', video: 'un vídeo', audio: 'un audio', document: 'un documento', file: 'un archivo' }

const whatOf = (p: DeliveryProblem): string => (p.path ? `«${p.path}»` : tr(KIND[p.kind]))

/** El aviso cuando, tras devolvérselo, el mensaje sigue diciendo que entrega algo y no hay nada detrás. */
export function emptyLine(missing: DeliveryProblem[]): string {
  const list = [...new Set(missing.map(whatOf))].slice(0, 4).join(', ')
  return tr('⚠ En esta respuesta no hay nada adjunto ni ningún trabajo en marcha (kywai lo comprobó). Si esperabas {list}, pídelo otra vez y el equipo lo hace.', { list })
}

/** El aviso cuando, tras devolvérselo, el mensaje sigue prometiendo un trabajo que nadie ha empezado. */
export function idleLine(): string {
  return tr('⚠ No hay ningún trabajo en marcha por este mensaje (kywai lo comprobó). Pídelo otra vez, a ser posible diciendo qué resultado quieres.')
}

/**
 * Lo que se le dice a quien coordina para que rehaga su respuesta (va en su encargo, en español como el resto): tiene
 * tres salidas de verdad, y ninguna es repetir «aquí tienes».
 */
export function replyFixRequest(reply: string, missing: DeliveryProblem[]): string {
  const lines = missing.map((p) => {
    const what = p.path ? `«${p.path}»` : KIND[p.kind]
    const why = p.path ? (p.fault === 'missing' ? 'no existe en el proyecto' : 'está vacío o dañado') : 'tu respuesta no adjunta ni encarga nada así'
    return `- ${what}: ${why}${p.quote ? ` (escribiste: «${p.quote}»)` : ''}`
  })
  return [
    `Tu respuesta anterior a este mismo mensaje fue: «${reply.trim().replace(/\s+/g, ' ').slice(0, 400)}»`,
    'kywai la ha comprobado antes de enseñarla y da por entregado algo que no lleva nada detrás:',
    ...lines,
    '',
    'El usuario solo ve lo que va en este JSON: lo que escribes en "reply" no crea ni adjunta nada. Responde otra vez, eligiendo lo que toque:',
    '- Si eso ya existe en el proyecto, pon su ruta en "files" y kywai lo adjunta (entonces sí vale «aquí lo tienes»).',
    '- Si hay que hacerlo, encárgalo de verdad (en "tasks") y en "reply" di que está en marcha, no que ya está.',
    '- Si no se puede hacer aquí, dilo claro: qué falta y qué alternativa hay.',
    'No repitas «aquí tienes», «te dejo» ni «ya está» sin una de esas tres cosas.'
  ].join('\n')
}
