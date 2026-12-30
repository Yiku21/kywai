/**
 * Lo que se le dice a un agente que corre en kywai cloud sobre el PC del usuario.
 *
 * (30 nov 2026): el agente contestaba «esta sesión corre en kywai Cloud, un servidor Linux remoto, y desde ahí no
 * puedo entrar en tu navegador… no tengo acceso a tu Windows», aunque «ordenador_…» existe y kywai sí maneja el PC por
 * el puente. Causa: las herramientas solo se dan si la app de escritorio avisa de que tiene «Ratón y teclado» encendido,
 * y entonces el encargo del agente llevaba una frase sobre el PC; sin PC conectado, ni herramientas ni ninguna frase:
 * el agente solo veía un servidor Linux. En una consulta rápida (sin herramientas) tampoco sabía que, en la nube,
 * «ACTUAR:» también sirve para manejar el PC.
 *
 * Segunda causa (30 nov, con el PC conectado y «Ratón y teclado» encendido): un MENSAJE DIRECTO a un agente (y su
 * segundo intento tras «ACTUAR:») va sin el servidor de kywai, así que no tenía «ordenador_…» aunque el PC estuviera
 * ahí. Ahora, si el mensaje pide manejar el PC o el navegador del usuario y hay un PC conectado, ese mensaje lleva las
 * herramientas (needsComputerControl).
 *
 * Aquí está la nota, en español como el resto del encargo.
 */

/**
 * ¿El mensaje pide manejar el PC, el navegador o la pantalla del usuario? («abre mi navegador», «controla mi PC»,
 * «haz clic en…», «my screen»). Si es así, un mensaje directo lleva las herramientas «ordenador_…» (arrancarlas tarda).
 */
export function needsComputerControl(text: string): boolean {
  return /\b(mi|tu|su)\s+(pc|ordenador|computadora|computador|windows|mac|port[aá]til|navegador|pantalla|escritorio)\b|\b(my|your)\s+(pc|computer|windows|mac|laptop|browser|screen|desktop)\b|\b(controla\w*|maneja\w*|manejar|usa\w*|abre|abrir|entra\w*|mira\w*)\b[^.\n]{0,40}\b(pc|ordenador|computadora|navegador|pantalla)\b|rat[oó]n|teclado|haz (un )?clic|\bclic\b|\bclick\b/i.test(text)
}

export interface CloudPcs {
  /** Los equipos del usuario con «Ratón y teclado» encendido y conectados ahora («Windows · PC-Salon»). */
  list: string[]
  /** El equipo desde el que escribe el usuario, si lo es uno de la lista. */
  here?: string
}

/**
 * Las líneas para el encargo de un agente en kywai cloud.
 *  - 'task' (una tarea): con PC conectado ya lo explica la línea de «ordenador_…», así que no se repite; sin PC conectado,
 *    qué decir y qué pedirle al usuario.
 *  - 'quick' (consulta rápida, sin herramientas): con PC conectado, que conteste «ACTUAR:»; sin él, lo mismo que en una tarea.
 *  - 'direct' (mensaje directo que pide manejar el PC): con PC conectado ya lleva «ordenador_…», que las use; sin él, lo
 *    mismo que en una tarea.
 */
export function cloudComputerNote(pcs: CloudPcs, mode: 'task' | 'quick' | 'direct'): string[] {
  if (pcs.list.length) {
    if (mode === 'task') return []
    if (mode === 'direct') {
      return [
        `- Estás en kywai cloud (un servidor), pero tienes las herramientas «ordenador_…» para manejar el ordenador del usuario (${pcs.list.join(', ')}): su pantalla, su navegador y sus programas. Si te lo pide, úsalas y NO digas que no tienes acceso a su PC. «ordenador_ayuda» explica los argumentos; explica cada acción en «motivo».`
      ]
    }
    return [
      `- Estás en kywai cloud (un servidor), pero kywai SÍ puede manejar el ordenador del usuario (${pcs.list.join(', ')}): su pantalla, su navegador y sus programas. Si te pide algo ahí, NO digas que no tienes acceso ni que corres en un servidor: responde solo «ACTUAR:» y, en una frase, lo que hay que hacer en su PC, y kywai lo pasa a una tarea que lo maneja con las herramientas «ordenador_…».`
    ]
  }
  return [
    '- Estás en kywai cloud: un servidor, no el PC del usuario, y desde aquí no ves su pantalla ni su navegador. kywai sí puede manejar el PC del usuario cuando la app de escritorio de kywai está abierta en él con «Ratón y teclado» encendido, y ahora ningún equipo suyo lo tiene. Si te pide algo en su PC o en su navegador, NO digas «no tengo acceso a tu Windows» ni que es imposible: di en una frase que para eso tiene que abrir la app de escritorio de kywai en ese equipo y encender «Conectar kywai cloud con este PC» (⚙ → Ajustes → Este PC), y que luego te lo pida otra vez. Lo que se pueda hacer en una web, hazlo con el navegador de kywai si lo tienes.'
  ]
}
