/**
 * La ficha con la que los agentes se pasan el trabajo (24 dic 2026: «que entre ellos hablen en un lenguaje que
 * puedan entender y responder más rápido, y solamente al usuario le hablen en texto»).
 *
 * No es un lenguaje de programación: son unas pocas líneas «CLAVE: dato», siempre las mismas, sin saludos, explicaciones
 * ni títulos. La usan quien trabaja al terminar (si su resultado lo lee otro agente) y quien revisa. A la persona nunca le llega así: kywai la pasa a texto normal sin gastar otra llamada (`fichaATexto`) y la
 * respuesta final la sigue escribiendo quien coordina.
 */
import { tr } from './i18n'

export const FICHA_KEYS = ['HECHO', 'ARCHIVOS', 'DATOS', 'PROBADO', 'FALTA', 'OJO'] as const
export type FichaKey = (typeof FICHA_KEYS)[number]

/** Cómo termina una tarea cuyo resultado lee otro agente (sustituye al estilo del chat). */
export const FICHA_TASK_RULE =
  '- Tu respuesta final la leen otros agentes, no el usuario (a él le escribe quien coordina). Hazla como ficha: como mucho 5 líneas cortas, sin saludos, títulos, tablas ni explicaciones. Claves, y quita las que no apliquen: «HECHO: …» (una frase), «ARCHIVOS: ruta, ruta», «PROBADO: orden → resultado», «FALTA: …», «OJO: …» (solo un riesgo real que el siguiente deba saber). Lo que ya se ve en los archivos no se cuenta: el siguiente los abre. Solo si tu encargo era averiguar algo y no dejas archivo, añade «DATOS: …» con cada regla, formato y valor exacto que haga falta para seguir, separados con «;», una vez cada uno. No repitas la petición ni digas criterio por criterio que se cumple. «Supuse: …», «BLOQUEADA:» y el bloque de preguntas, igual que siempre.'

/** La memoria en una tarea con ficha: lo hecho ya lo dice HECHO, así que no se escribe dos veces. */
export const FICHA_MEMORY_RULE =
  '- Solo si aprendiste algo que servirá en otras peticiones y no está en la ficha ni en la memoria, añade al final «## Para la memoria» con 1 a 3 líneas: «- hecho: …» (cómo funciona algo, un error y su arreglo), «- decisión: …», «- descartado: …» o «- pendiente: …» (si sustituye a una entrada, «- decisión (sustituye m3): …»; si una entrada de un agente está mal o ya no vale, «- quitar m3: por qué»). Lo que anotas vale ya, nadie lo confirma: que sea cierto. No repitas ahí lo que ya pusiste en HECHO: kywai lo apunta solo. Nunca claves, contraseñas ni datos personales.'

/** Cómo responde quien revisa, debajo de la línea del veredicto. */
export const FICHA_VERDICT_RULE =
  'Lo lee otro agente: sin introducción ni explicaciones. Si hay fallos, una línea por fallo, como mucho 5 y en orden de importancia: «- archivo:línea: qué falla → qué cambiar». Solo fallos reales que comprobaste; ninguna suposición. No añadas qué está bien ni cómo lo comprobaste. Si cumple, una sola línea: «PROBADO: qué ejecutaste o leíste».'

/**
 * El criterio lo escribe quien coordina antes de empezar y a veces está mal (un ejemplo mal calculado, un comando que no
 * funciona en este equipo). Al medir la ficha, casi todas las correcciones venían de ahí: el trabajo estaba bien, el autor
 * no podía cumplir y la tarea daba hasta cuatro vueltas.
 */
export const WRONG_CRITERION_RULE =
  '- Manda la petición del usuario. Si el resultado hace lo que él pidió y lo único que no se cumple es el criterio de aceptación o la ficha del proyecto porque están mal escritos (contradicen la petición o los datos del proyecto, traen un ejemplo mal calculado o un comando que en este equipo no puede funcionar aunque lo mismo pasa con el comando correcto), eso no es un fallo del autor y corregir no lo arregla: responde CUMPLE y añade la línea «CRITERIO MAL: qué dice → qué debería decir». Compruébalo antes de decirlo; si tienes dudas de que cumpla lo que pidió el usuario, es FALLOS.'

const LINE = new RegExp(`^\\s*(?:[-*•]\\s+)?(?:\\*\\*|\`)?(${FICHA_KEYS.join('|')})(?:\\*\\*|\`)?\\s*:(?:\\*\\*)?\\s*(.*)$`)

/** Las líneas de la ficha que hay en un texto. Una línea sin clave sigue el dato de la anterior. */
export function parseFicha(text: string): { ficha: Partial<Record<FichaKey, string>>; rest: string } {
  const ficha: Partial<Record<FichaKey, string>> = {}
  const rest: string[] = []
  let key: FichaKey | null = null
  let fence = false
  for (const line of text.split('\n')) {
    const mark = /^\s*```/.test(line)
    const m = fence || mark ? null : LINE.exec(line)
    if (m) {
      key = m[1] as FichaKey
      const v = m[2].trim()
      ficha[key] = ficha[key] ? `${ficha[key]}\n${v}` : v
    } else if (key && !fence && !mark && line.trim() && !/^\s*(#{1,4}\s|Supuse\s*:)/i.test(line)) {
      ficha[key] = `${ficha[key]}\n${line.trimEnd()}`.trim()
    } else {
      key = null
      rest.push(line)
    }
    if (mark) fence = !fence
  }
  return { ficha, rest: rest.join('\n').replace(/\n{3,}/g, '\n\n').trim() }
}

/** La ficha en texto normal para el chat. Lo que no sea una ficha sale tal cual. */
export function fichaATexto(text: string): string {
  const { ficha, rest } = parseFicha(text)
  if (!ficha.HECHO && !ficha.DATOS && !ficha.FALTA) return text
  const labels: Record<Exclude<FichaKey, 'HECHO'>, string> = {
    ARCHIVOS: tr('Archivos'),
    DATOS: tr('Lo que averiguó'),
    PROBADO: tr('Comprobado'),
    FALTA: tr('Falta'),
    OJO: tr('Ten en cuenta')
  }
  const out: string[] = []
  if (ficha.HECHO) out.push(ficha.HECHO)
  for (const k of ['DATOS', 'FALTA', 'OJO', 'PROBADO', 'ARCHIVOS'] as const) {
    const v = ficha[k]
    if (!v) continue
    // Varios datos en una línea, separados por «;»: en lista se leen mejor.
    const parts = k === 'DATOS' ? v.split(/\n|;\s+/).map((p) => p.replace(/^\s*[-*•]\s+/, '').trim()).filter(Boolean) : []
    out.push(parts.length > 1 ? `**${labels[k]}:**\n${parts.map((p) => `- ${p}`).join('\n')}` : `**${labels[k]}:** ${v}`)
  }
  if (rest) out.push(rest)
  return out.join('\n\n')
}
