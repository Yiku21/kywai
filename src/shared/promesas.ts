/**
 * «Vale, voy a lanzar un agente»… y no lanza nada (24 dic 2026: «solo te dice que está haciéndolo, pero no hace
 * nada. No verifica»). Quien coordina contesta con texto y hace cosas con su plan: si el texto promete y el plan está
 * vacío, no hay nadie trabajando. Esto solo reconoce la promesa; lo que hay detrás lo comprueba quien llama (el motor en
 * planRun, la llamada en liveVoice.ts) con lo que kywai sabe de verdad.
 */

/** Espera a la persona, o depende de que ella quiera: no ha prometido nada todavía. */
const NOT_NOW =
  /let me know|(?<!\p{L})(?:si (?:quieres|quiere|prefieres|necesitas|te parece|me |lo |hace falta)|cuando (?:me|quieras|lo tengas|puedas|digas)|en cuanto (?:me|lo tengas|puedas)|d[ií]me|necesito que|if you|when you|once you|as soon as you|se (?:voc[eê]|quiser)|quando (?:voc[eê]|quiser)|si (?:tu|vous)|quand (?:tu|vous))(?!\p{L})/iu

/** Hablar no es trabajar: «te voy a explicar», «voy a ser sincero». */
const TALK =
  '(?:te |le |os |les )?(?:explic|cont|dec|resum|ser(?!\\p{L})|estar(?!\\p{L})|respond|contest|record|esper|necesit|poder|seguir aqu|dar(?:te|le) (?:mi|un|una|la) (?:opini|consej|idea|respuest)|colg|desped|explain|tell|be(?!\\p{L})|need|answer|wait|say|dizer|expli|dire|r[ée]pond)'

const LEAD = "(?<!\\p{L})(?:(?:voy|vamos) (?:(?:ya|ahora|ahora mismo) )?a |vou |je vais |i['’]ll |i will |i(?:['’]m| am) going to |let me |proced(?:o|er[eé]) a |paso a )"
const INTENT = new RegExp(`${LEAD}(?!${TALK})\\p{L}+`, 'iu')

/** Se pone con ello ahora. */
const START =
  /(?<!\p{L})(?:me pongo (?:con|a|en|manos)|nos ponemos (?:con|a|en|manos)|manos a la obra|me encargo|nos encargamos|ahora (?:mismo )?(?:lo|la|los|las|te lo|te la) \p{L}+o|(?:lo|la|los|las) (?:hago|lanzo|preparo|reviso|busco|arreglo|creo|pongo en marcha) (?:ahora|ya|enseguida|en un momento)|(?:lanzo|pongo|asigno|mando) (?:a )?(?:un |una |otro |al |el |varios )?(?:agente|agentes|equipo)|(?:se lo|lo|la) (?:paso|encargo|asigno|mando) (?:a|al)|dame (?:un momento|un segundo|unos minutos)|on it|i(?:['’]m| am) on it|je m['’]en occupe|vou cuidar|give me a (?:moment|second|minute)|我(?:这就|马上|现在就)|मैं अभी (?:करता|करती|शुरू))(?!\p{L})/iu

/** Dice que ya hay alguien trabajando, o que avisará al acabar: solo es verdad si hay algo en marcha. */
const RUNNING =
  /(?<!\p{L})(?:(?:he|ya he|hemos) (?:lanzado|puesto en marcha|asignado|encargado)|ya (?:lanc[eé]|encargu[eé]|asign[eé])|estoy (?:en ello|con ello|lanzando|preparando|trabajando|revisando|buscando|creando|arreglando|haci[eé]ndolo)|estamos (?:en ello|con ello|trabajando|prepar[aá]ndolo)|(?:el equipo|el agente|un agente|claude|codex|gemini|hermes) (?:ya )?(?:est[aá] (?:trabajando|en ello|con ello)|se (?:pone|encarga|ocupa))|(?:te|os) (?:aviso|avisar[eé]|digo|cuento) (?:cuando|en cuanto) (?:termin|acab|est[eé]|lo tenga|haya)\p{L}*|(?:i(?:['’]ve| have) (?:launched|started|assigned)|i(?:['’]m| am) (?:working|launching) on|the (?:team|agent) is working|i['’]ll let you know (?:when|once) (?:it|they)))(?!\p{L})/iu

/**
 * Qué promete el texto: `start` (se pone ahora con algo), `running` (dice que ya hay trabajo en marcha) o null. Lo que
 * acaba en pregunta espera respuesta y no promete; en la duda, null.
 */
export function workPromise(text: string): 'start' | 'running' | null {
  // Lo que va entre comillas o en código lo dice otro («voy a hacerlo» como ejemplo de una frase).
  const clean = text.replace(/```[\s\S]*?```|`[^`]*`|«[^»]*»|"[^"\n]*"|“[^”]*”/g, ' ').replace(/[*_]+/g, '').trim()
  if (!clean || /[?？]\s*$/u.test(clean)) return null
  let running = false
  for (const s of clean.split(/(?<=[.!?…。！？])\s*|\n+/u)) {
    if (!s.trim() || /[?？]\s*$/u.test(s) || NOT_NOW.test(s)) continue
    if (RUNNING.test(s)) running = true
    else if (START.test(s) || INTENT.test(s)) return 'start'
  }
  return running ? 'running' : null
}

/** ¿Promete algo que no tiene nada detrás? `working`: hay otro trabajo en marcha (el «te aviso cuando acabe» es verdad). */
export function emptyPromise(text: string, working: boolean): boolean {
  const p = workPromise(text)
  return p === 'start' || (p === 'running' && !working)
}

/** Dice que pone a un agente con ello: mirar algo con una herramienta no lo cumple. */
export function promisesAgent(text: string): boolean {
  return workPromise(text) === 'start' && /(?<!\p{L})(?:agentes?|equipo|agents?|team|equipe|équipe)(?!\p{L})/iu.test(text)
}

/** Lo que se le dice a quien coordina, una vez, para que lo encargue de verdad (va en su encargo, en español). */
export function promiseFix(reply: string): string {
  return [
    `Tu respuesta anterior a este mismo mensaje fue: «${reply.trim().replace(/\s+/g, ' ').slice(0, 400)}»`,
    'kywai la ha comprobado antes de enseñarla: dice que te pones con ello o que hay alguien trabajando, y no has encargado nada. Nadie está haciendo nada. No se la hemos enseñado.',
    'Decirlo no lo pone en marcha: solo cuenta lo que va en este JSON. Responde otra vez, eligiendo lo que toque:',
    '- Si el usuario quiere que se haga algo, encárgalo ahora (en "tasks", "command", "addTo", "toHilo", "hilos"… lo que corresponda).',
    '- Si no se puede hacer, dilo claro y di por qué. Si te falta un dato, pregúntalo en "questions".',
    '- Si solo había que contestar, contesta con el contenido, sin decir que vas a hacer algo.'
  ].join('\n')
}
