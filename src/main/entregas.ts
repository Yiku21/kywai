// Lo que entrega un agente, entero de principio a fin (26 dic 2026: un integrador recibió los requisitos y las
// pruebas sin su final, y en el chat dos respuestas acababan a media palabra). Antes el resultado se guardaba ya cortado
// a 6000 caracteres, así que nadie podía recuperar el resto. Ahora se guarda y se enseña entero; solo se recorta al
// pasarlo a un modelo donde no cabe, por el medio y diciendo cuánto falta.
import { tr } from '@shared/i18n'

/** Tope de seguridad de lo guardado: ninguna respuesta normal llega; un programa que escupe registros sin parar, sí. */
export const KEEP_CHARS = 200_000
/** Lo que cabe, entre todas, de las entregas que se pasan a un agente. */
export const HANDOFF_CHARS = 120_000
/** Lo mismo para un modelo local, que tiene mucha menos memoria. */
export const HANDOFF_CHARS_SMALL = 24_000
/** Las entregas dentro de la petición de otra ronda: viajan en cada tarea nueva, así que ocupan menos. */
export const ROUND_CHARS = 60_000

/** Quita el centro y deja `note` en su sitio: el principio y la conclusión son lo que más importa. */
function cutMiddle(text: string, max: number, note: (missing: number, total: number) => string): string {
  const t = text.trim()
  if (t.length <= max) return t
  const room = Math.max(0, max - note(t.length, t.length).length - 4)
  const tail = Math.floor(room * 0.4)
  const head = room - tail
  return `${t.slice(0, head).trimEnd()}\n\n${note(t.length - room, t.length)}\n\n${tail ? t.slice(-tail).trimStart() : ''}`
}

/** Para otro agente: tiene que saber que le falta un trozo y no darlo por completo. */
export function forAgent(text: string | undefined, max: number): string {
  return cutMiddle(text ?? '', max, (n, total) => `[…kywai recortó aquí ${n} de ${total} caracteres porque no cabían: esta entrega NO está completa. Si necesitas ese trozo, dilo; no lo inventes ni digas que faltaba en el original…]`)
}

/** Para guardar y para el chat: entero, salvo que pase del tope de seguridad. */
export function keepWhole(text: string | undefined, max = KEEP_CHARS): string {
  return cutMiddle(text ?? '', max, (n, total) => `*${tr('[Respuesta demasiado larga: aquí faltan {n} de {total} caracteres]', { n, total })}*`)
}

/** Reparte `budget` entre las entregas: las cortas van enteras y las largas se quedan con lo que sobra, a partes iguales. */
export function shareOut(texts: (string | undefined)[], budget: number): string[] {
  const clean = texts.map((t) => (t ?? '').trim())
  const max = new Array<number>(clean.length).fill(0)
  let left = budget
  const order = clean.map((_, i) => i).sort((a, b) => clean[a].length - clean[b].length)
  order.forEach((i, at) => {
    max[i] = Math.min(clean[i].length, Math.floor(left / (order.length - at)))
    left -= max[i]
  })
  return clean.map((t, i) => forAgent(t, max[i]))
}
