// Una petición termina y quien coordina redacta su respuesta final (puede tardar un minuto). Si mientras tanto el usuario
// escribe «dame un resumen rápido», contestaba a la vez sin saber lo que él mismo estaba a punto de decir, y salían dos
// resúmenes seguidos con dos preguntas distintas (29 dic 2026). Aquí se apunta qué cierre se está escribiendo en cada
// conversación, para que el mensaje nuevo lo espere y quien coordina decida si ya queda contestado.

interface Cierre {
  done: Promise<void>
  text: string
  /** Cuándo salió (0: aún se está escribiendo). */
  at: number
}

const cierres = new Map<string, Cierre>()

/** Lo más que espera un mensaje nuevo a que salga la respuesta final de lo anterior. */
export const ESPERA_CIERRE_MS = 90_000

/** Empieza a escribirse la respuesta final en esa conversación. `fin` con lo que salió en el chat ('' si no salió nada). */
export function anunciarCierre(conversationId: string): { fin(text: string): void } {
  let resolve = (): void => {}
  const c: Cierre = { done: new Promise<void>((r) => (resolve = r)), text: '', at: 0 }
  cierres.set(conversationId, c)
  return {
    fin(text) {
      if (c.at) return
      c.at = Date.now()
      c.text = text
      if (!text && cierres.get(conversationId) === c) cierres.delete(conversationId)
      resolve()
    }
  }
}

/** La respuesta final que salió en esa conversación después de `desde` (esperándola si se está escribiendo), o ''. */
export async function cierreDesde(conversationId: string, desde: number, esperaMs = ESPERA_CIERRE_MS): Promise<string> {
  const c = cierres.get(conversationId)
  if (!c) return ''
  if (!c.at) {
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([c.done, new Promise<void>((r) => (timer = setTimeout(r, esperaMs)))])
    clearTimeout(timer)
  }
  return c.at >= desde ? c.text : ''
}

const MARCA = 'YA_CONTESTADO'
const LINEA = new RegExp(`(?:^|\\n)[^\\p{L}\\n]*${MARCA}\\b[^\\n]*`, 'gu')

/** Lo que se le dice a quien coordina cuando su respuesta final salió justo después del mensaje que va a contestar. */
export function justSaidLines(text: string | undefined): string[] {
  if (!text) return []
  return [
    '',
    '## Lo que acabas de responder',
    'Mientras el usuario escribía este mensaje salió en el chat esta respuesta tuya, y la está leyendo debajo de su mensaje:',
    '«««',
    text.length > 6000 ? `${text.slice(0, 6000)}…` : text,
    '»»»',
    `Si con eso ya queda contestado lo que pide (un resumen, cómo va, qué se hizo), no lo repitas con otras palabras ni hagas otra pregunta: contesta solo ${MARCA}. Si pide algo más, responde solo a eso, sin repetir lo de arriba.`
  ]
}

/** El texto sin la marca, que nunca se enseña ('' si no había nada más). */
export function sinYaContestado(text: string): string {
  return text.includes(MARCA) ? text.replace(LINEA, '').trim() : text
}
