/**
 * Seguir hasta cumplir lo que pidió el usuario.
 *
 * (24 dic 2026): «que no solo ofrezca una solución, sino que la haga y la cumpla hasta el final; que busque la manera,
 * los métodos, las conexiones, las instalaciones…». Había tres sitios donde kywai se paraba antes de tiempo: un agente se
 * daba por bloqueado y se preguntaba al usuario, el plan alternativo se buscaba una sola vez, y al acabar las tareas se
 * daba por hecho que la petición estaba cumplida. Todo lleva tope: insistir sin fin gastaría la cuota para nada.
 */

/** Veces que se busca otro plan cuando algo falla. */
export const OTHER_WAY_ROUNDS = 2
/** Rondas de más cuando todo acabó pero lo pedido aún no está conseguido. */
export const FINISH_ROUNDS = 2

/**
 * ¿Lo que falta solo lo puede dar el usuario (su cuenta, una clave, un dato, pagar, decidir) o ya lo denegó? Entonces no
 * se insiste: se le pide. En la duda, sí: preguntarle es más barato que dar vueltas o rodear un «no».
 */
export function onlyUserCan(text: string): boolean {
  return /(contrase[nñ]a|\bclaves?\b|credencial|api[ _-]?key|password|\btokens?\b|c[oó]digo de (verificaci[oó]n|acceso|un solo uso)|\b2fa\b|captcha|(iniciar|inicie|inicies|inicio de) sesi[oó]n|(entrar|entre|entres|acceso) (con|en|a) (su|tu|la) cuenta|autoriza|\bpermisos?\b|administrador|deneg|no (lo )?permit|prohib|\bpag(o|ar|ue|ues)\b|tarjeta|suscripci[oó]n|\bsaldo\b|decisi[oó]n|\bdecid[aei]|\beleg|\belij|confirm|(me )?falta (saber|que (el usuario|t[uú]|me)|(el|la|los|las|un|una|tu|su) (nombre|direcci[oó]n|correo|enlace|url|dato|datos|informaci[oó]n|archivo|documento|foto|imagen|tel[eé]fono|n[uú]mero))|log ?in|sign in|permission|denied|payment)/iu.test(text)
}

/** Para el agente que se dio por bloqueado: que pruebe otro camino antes de rendirse. */
export function unblockFix(said: string): string {
  return [
    `Te diste por bloqueado: «${said.trim().replace(/\s+/g, ' ').slice(0, 600)}»`,
    'No se lo hemos enseñado al usuario. Busca otra manera de conseguir lo mismo y hazla: instala o descarga lo que falte de su fuente oficial, usa otra herramienta, la API, el navegador si lo tienes o un script tuyo, y busca en internet cómo se resuelve ese error exacto. No repitas lo que ya falló.',
    'No rodees un permiso, un límite de kywai ni algo que el usuario haya negado, y no pagues, borres, publiques ni envíes nada que no haya pedido.',
    'Si después de intentarlo sigue sin poder hacerse, o si solo depende del usuario, empieza otra vez con «BLOQUEADA:» y di qué probaste, el error exacto y la única cosa que necesitas.'
  ].join('\n')
}

/** Para quien coordina, al cerrar: que mire si lo pedido está conseguido y no solo si las tareas acabaron. */
export function finishRule(): string {
  return 'ANTES DE CONTESTAR, comprueba que lo que pidió el usuario está CONSEGUIDO de verdad con lo que hay arriba, no solo que las tareas acabaran. Si falta algo que pidió y el equipo puede hacerlo (quedó en una lista de opciones o de pasos, falta instalar, conectar, ejecutar o comprobar algo), no escribas la respuesta final: responde solo «FALTA:» y, en una o dos frases, qué falta; el equipo seguirá al momento. No lo uses para mejoras que no pidió, para la siguiente fase de un trabajo por fases, para algo que solo puede hacer o decidir él, ni para borrar, pagar, publicar o enviar algo que no haya pedido: en esos casos escribe la respuesta normal.'
}

/** Lo que falta, si quien coordina contestó «FALTA: …»; null si es una respuesta normal. */
export function unfinishedReason(text: string): string | null {
  const m = /^[\s>*_#`]*FALTA\s*:\s*([\s\S]+)/.exec(text)
  const why = m?.[1].replace(/^[*_`\s]+/, '').replace(/\s+/g, ' ').trim()
  if (!why) return null
  return /[.!?…]$/.test(why) ? why : `${why}.`
}

/** El encargo de la ronda siguiente, con lo hecho delante. */
export function continueRequest(userText: string, results: string[], missing: string): string {
  return [
    userText,
    '',
    '## Lo que ya está hecho (no lo repitas)',
    ...results,
    '',
    '## Lo que falta para cumplir lo que pidió',
    missing,
    '',
    'Encarga ahora lo que falta, hasta que quede conseguido y comprobado. Si solo depende del usuario o de verdad no se puede, no crees tareas: di en "reply" qué se consiguió, qué se probó y la única cosa que necesitas de él. No pongas "after".'
  ].join('\n')
}

/**
 * Con «El orquestador lee cada mensaje» encendido, no se decide con la lista de onlyUserCan: quien coordina lee el
 * bloqueo y dice si solo el usuario puede resolverlo o si el equipo puede seguir (24 dic 2026: nada de filtros por
 * palabras, tampoco sobre lo que escriben los agentes).
 */
export function blockJudgePrompt(userText: string, said: string): string {
  return [
    'Un agente de tu equipo se dio por bloqueado en una tarea de esta petición.',
    `Petición del usuario: «${userText.trim().slice(0, 1500)}»`,
    `Lo que dijo el agente: «${said.trim().replace(/\s+/g, ' ').slice(0, 1500)}»`,
    'Decide tú: ¿lo que falta SOLO lo puede dar o decidir el usuario (su cuenta, una clave, un código, un dato suyo, pagar, elegir, un permiso, o algo que ya negó)? ¿O el equipo puede seguir por otro camino (otra herramienta, instalar algo, otro agente, otro enfoque)?',
    'Cumple el alma de kywai: claves y contraseñas van por el cuadro seguro, y pagar o lo que pueda afectarle en su dinero, su seguridad o su trabajo lo confirma él. Eso es del usuario.',
    'En la duda, es del usuario. Responde solo «USUARIO» o «EQUIPO», sin nada más.'
  ].join('\n')
}

/** Lee la respuesta de blockJudgePrompt: true = solo el usuario, false = el equipo sigue, null = no se entendió. */
export function blockJudgeResult(text: string): boolean | null {
  const m = /\b(USUARIO|EQUIPO|USER|TEAM)\b/i.exec(text)
  if (!m) return null
  return /^(usuario|user)$/i.test(m[1])
}
