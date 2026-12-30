/**
 * No parar a medias (24 dic 2026; idea de Friday, reimplementada): un agente a veces termina su turno diciendo lo que va a
 * hacer («Ahora voy a pasar las pruebas.») o con pasos de su propio plan sin hacer. Ya sabe qué sigue: en vez de dar la
 * tarea por acabada, kywai le dice que siga, en su misma conversación. En la duda se deja terminar: equivocarse cuesta
 * una vuelta de más.
 */

/** Veces que se le pide seguir en una tarea. */
export const KEEP_GOING_MAX = 2
/** Con menos de esta parte del plan hecha se le pregunta (muchos olvidan tachar el último paso). */
const PLAN_DONE = 0.75

const LEAD = '(?:(?:ok(?:ay)?|vale|bien|perfecto|listo|entendido|ahora|luego|despu[eé]s|primero|entonces|a continuaci[oó]n|now|next|first|then|so|alright|great)[,.:]?\\s+)*'
const INTENT = new RegExp(
  `^${LEAD}(?:(?:voy|vamos) a\\s|paso a\\s|procedo a\\s|proceder[eé] a\\s|empiezo (?:a|por|con)\\s|sigo con\\s|contin[uú]o con\\s|let me\\s|let's\\s|i'll\\s|i will\\s|i'm going to\\s|i am going to\\s|vou\\s|je vais\\s)`,
  'i'
)
/** Lo que parece una promesa y no lo es, o que espera a algo de fuera: no se ha parado, ha acabado o está esperando. */
const NOT_NOW =
  /let me know|i'll be (?:here|happy|glad)|\bav[ií]sa(?:me|nos)\b|\bd[ií](?:me|nos)\b|\bsi (?:quieres|quiere|prefieres|necesitas|te parece|me dices|lo pides)\b|\bif you\b|\bcuando\b|\ben cuanto\b|\bwhen\b|\bonce\b|\bas soon as\b|\bhasta que\b|\buntil\b|\besperar?\b|\bwait\b|a dejarlo|leave (?:it|this)/i

/** ¿Lo último que dice es lo que va a hacer, y no lo hizo? */
export function announcesWork(text: string): boolean {
  const last = text.trim().split(/\n+/).at(-1)?.replace(/[*_`]+/g, '').trim() ?? ''
  if (!last || /[?¿]/.test(last)) return false
  const sentence = last.split(/(?<=[.!…])\s+/).at(-1) ?? last
  return INTENT.test(sentence) && !NOT_NOW.test(sentence)
}

/** Por qué se le pide seguir, o null si se le deja terminar. `plan` es la parte de su plan que dio por hecha (0 a 1). */
export function stoppedHalfway(text: string, plan: number | null | undefined): 'anuncia' | 'plan' | null {
  if (announcesWork(text)) return 'anuncia'
  // Con 0 no hizo ni el primero: no llevaba la cuenta. Y si pregunta algo, espera respuesta.
  if (plan != null && plan > 0 && plan < PLAN_DONE && !/[?¿]/.test(text.trim().split(/\n+/).at(-1) ?? '')) return 'plan'
  return null
}

export function keepGoingFix(why: 'anuncia' | 'plan'): string {
  return [
    why === 'anuncia'
      ? 'Terminaste tu turno diciendo lo que ibas a hacer, sin hacerlo. Hazlo ahora y sigue hasta acabar la tarea entera.'
      : 'Terminaste tu turno con pasos de tu propio plan sin hacer. Haz los que faltan y sigue hasta acabar la tarea entera.',
    'Si en realidad ya estaba todo hecho, no lo repitas. En los dos casos, acaba con tu respuesta final completa (la anterior no se ha enseñado).'
  ].join('\n')
}
