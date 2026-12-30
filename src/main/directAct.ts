/**
 * «ACTUAR: …» en un mensaje directo.
 *
 * Una consulta rápida que en realidad pide hacer algo responde «ACTUAR: <qué hay que hacer>» y el motor la pasa a una
 * tarea con permiso para actuar (actNeed, orchestrator.ts). Pero el agente retoma su sesión del CLI en los mensajes
 * directos de después, con esa regla aún dentro, y contesta lo mismo a «sí, procede»: en un mensaje directo nadie lo
 * convertía en trabajo y la misma frase salía una y otra vez en el chat (c0b58621, 29 nov 2026).
 *
 * Aquí está lo que no necesita el motor: el encargo que se le devuelve al agente (una vez, en una sesión limpia y con
 * lo hablado delante, porque la anterior es la que lo mantiene atascado) y el aviso honesto si aun así lo repite.
 */
import { tr } from '@shared/i18n'

/**
 * Qué hacer con la respuesta de un mensaje directo: `need` es lo que devolvió actNeed (null si no empieza por «ACTUAR:»).
 *  - 'none': respuesta normal, no se toca.
 *  - 'retry': primer «ACTUAR:»: se le devuelve una vez para que lo haga de verdad.
 *  - 'stop': ya se le devolvió y repite: se para y se avisa (nunca una tercera vuelta).
 */
export function directActStep(need: string | null, asked: boolean): 'none' | 'retry' | 'stop' {
  if (need === null) return 'none'
  return asked ? 'stop' : 'retry'
}

/** Cuánto del encargo y de lo hablado cabe en el segundo intento. */
const NEED_MAX = 500

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Lo que lleva el encargo en el segundo intento: el usuario ya autorizó, así que hay que hacerlo ahora con las
 * herramientas. Si de verdad no se puede, tiene una salida honrada y concreta (qué le falta), no repetir «ACTUAR:».
 */
export function directActFix(need: string, conversation: string[] = []): string {
  const what = oneLine(need).slice(0, NEED_MAX)
  return [
    'El usuario ya te ha dado permiso para hacer esto: no hace falta confirmarlo otra vez.',
    `Lo que hay que hacer: ${what || 'lo que te pidió el usuario en su último mensaje'}`,
    ...(conversation.length ? ['', 'Lo hablado hasta ahora (para que sepas de qué va; no empiezas de cero):', ...conversation] : []),
    '',
    'Hazlo ahora con tus herramientas y cuenta lo que has hecho de verdad, con rutas, enlaces o resultados que se puedan comprobar.',
    'NO contestes «ACTUAR:»: eso era la regla de una consulta rápida y aquí no vale, así que repetirlo no hace nada.',
    'Si no puedes hacerlo (te falta una herramienta, un acceso o un dato), NO lo dejes como hecho: di en una frase qué te lo impide y qué necesitas del usuario. Una respuesta sincera vale; un encargo repetido, no.'
  ].join('\n')
}

/** Lo que se le dice al usuario cuando el agente devolvió otra vez el encargo en lugar de hacerlo. */
export function directActStuck(agentName: string, need: string): string {
  const what = oneLine(need).slice(0, NEED_MAX)
  return tr(
    '{name} no ha llegado a hacerlo: devolvió el mismo encargo («{what}») en lugar de ejecutarlo, incluso después de pedírselo otra vez con tu permiso y sin el historial atascado. No repito la pregunta: no sé qué se lo impide, porque no lo ha dicho. Prueba con otro agente o dime qué le falta (una herramienta, un acceso o un dato).',
    { name: agentName, what: what || '…' }
  )
}
