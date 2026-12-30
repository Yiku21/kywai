// Dos interruptores por proyecto (pestaña Memoria, junto a «Código escueto»), ENCENDIDOS de fábrica:
//  - «Respuestas para TDAH»: la forma de contestar de la habilidad I Have ADHD (ayghri/i-have-adhd, MIT): lo que se
//    puede hacer ya en la primera línea, pasos numerados, un solo tema y sin rodeos.
//  - «Repetir lo que entendí»: la idea de In your own words (backnotprop/pstack, MIT): antes de actuar, el agente dice
//    con sus palabras qué quiere lograr el usuario, pero solo cuando la petición es larga o ambigua y en una línea.
// Las dos habilidades siguen en el paquete (con /i-have-adhd y /in-your-own-words a mano); aquí van como reglas cortas
// en los encargos, igual que GOLDEN_RULES, para que funcionen sin escribir la orden. Ver adhdModeOf y restateModeOf
// en memory.ts: solo un `false` guardado significa «apagado»; un proyecto sin valor las tiene encendidas.

export function adhdPromptLines(on: boolean): string[] {
  if (!on) return []
  return [
    '',
    '## Respuestas para TDAH (el usuario las tiene encendidas en este proyecto)',
    'Da forma a lo que le contestas para que una persona con TDAH pueda actuar con ello: poca memoria de trabajo, empezar cuesta y los logros enterrados no se ven.',
    '- La primera línea es lo que puede hacer ya (una acción, una ruta, una orden), antes del contexto.',
    '- Si hay más de un paso, lista numerada: un paso por línea, los mínimos, sin «y luego» dos veces.',
    '- Si queda algo abierto, termina con UNA acción concreta que se haga en menos de 2 minutos.',
    '- Un solo tema: si ves otro asunto, termina el primero y ofrece el segundo como pregunta aparte al final.',
    '- Repite el estado («paso 3 de 5 hecho; sigue: …») y da tiempos concretos («unos 15 minutos»), no «un poco de trabajo».',
    '- Enseña lo que ya funciona y cómo probarlo, sin esconderlo en un resumen. Los errores, con su causa y su arreglo, sin «ay» ni «parece que hay un problema».',
    '- Listas largas: agrupa y pon primero lo más importante, con unos 5 elementos visibles por grupo; no quites lo que importa.',
    '- Sin preámbulo («claro», «voy a…»), sin recapitular lo hecho y sin despedidas («espero que ayude»): empieza por la respuesta y acaba al terminarla.',
    '- Excepciones: si el usuario pide que le expliques algo, explícalo entero (con títulos para poder hojearlo); antes de algo destructivo, pide confirmación; si la petición es de verdad ambigua, haz UNA pregunta corta. Los formatos que kywai exige («BLOQUEADA:», «Supuse:», «Para la memoria», el veredicto) mandan sobre estas reglas.',
    '- Si el usuario escribe «stop adhd mode» o «modo normal» en este chat (mira la conversación reciente) y no ha vuelto a pedirlas, no apliques estas reglas en este chat.'
  ]
}

/** Lo mismo en pocas palabras, para la respuesta al momento: se paga en cada mensaje, hasta en un «ok». */
export function adhdShortLines(on: boolean): string[] {
  if (!on) return []
  return [
    '',
    '## Respuestas para TDAH (el usuario las tiene encendidas en este proyecto)',
    'La primera línea es la respuesta o lo que puede hacer ya, sin preámbulo ni despedida. Varios pasos: lista numerada y corta, con tiempos concretos. Un solo tema. Si su petición deja algo abierto, termina con UNA acción de menos de 2 minutos; en un saludo o una respuesta cerrada, nada. Si pide una explicación, dásela entera. Si en este chat escribió «stop adhd mode» o «modo normal», no apliques esto.'
  ]
}

export function restatePromptLines(on: boolean): string[] {
  if (!on) return []
  return [
    '',
    '## Repetir lo que entendí (el usuario lo tiene encendido)',
    '- Solo si la petición del usuario es larga (más de unas 5 líneas) o ambigua, empieza tu respuesta con UNA o DOS frases cortas: «Entendí: …» (escribe «Entendí:» tal cual, aunque respondas en otro idioma) con tus palabras: qué quiere lograr y qué problema resuelve. Si lo entendiste mal, que el usuario pueda corregirte de un vistazo. Después sigue con la respuesta o el trabajo, sin esperar.',
    '- Una sola vez por petición: no la pongas en consultas rápidas ni en peticiones cortas y claras, ni la repitas en cada mensaje de la misma conversación, ni la alargues a un párrafo.',
    '- Si lo que vas a enseñar es un plan para su visto bueno, el plan ya cuenta lo que has entendido: no pongas además esta frase.'
  ]
}

/**
 * La petición es larga: más de unas 5 líneas o un párrafo largo. Solo entonces se le pide al coordinador el «Entendí:»
 * (20 dic 2026: lo ponía en CADA respuesta, hasta en «dame las opciones y yo decido»).
 */
export function isLongRequest(text: string): boolean {
  const t = text.trim()
  return t.split('\n').filter((l) => l.trim()).length > 5 || t.length > 400
}

/**
 * Quita el «Entendí: …» del principio de una respuesta a una petición corta. Es la frase hasta el primer salto de
 * párrafo (o la primera o dos frases si viene todo seguido). Si no queda nada detrás, se deja como estaba.
 */
export function withoutRestate(reply: string): string {
  const m = /^\s*(?:\*\*|__)?\s*Entend[ií]\s*:?\s*(?:\*\*|__)?\s*:?/i.exec(reply)
  if (!m) return reply
  const rest = reply.slice(m[0].length)
  const para = rest.search(/\n\s*\n/)
  let after: string
  if (para >= 0) after = rest.slice(para)
  else {
    // Todo en un párrafo: la frase de «Entendí» acaba en el primer punto seguido de espacio.
    const dot = /[.!?](\s+)(?=\S)/.exec(rest)
    after = dot ? rest.slice(dot.index + 1) : ''
  }
  after = after.trim()
  return after ? after : reply
}
