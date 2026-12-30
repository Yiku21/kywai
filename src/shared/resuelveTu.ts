/**
 * Que lo resuelva el equipo y no la persona.
 *
 * (24 dic 2026) pidió lo mismo a Orca y a kywai: conectar con AWS por la terminal. Orca vio que faltaba el programa,
 * lo instaló, lo abrió y dijo «vamos a conectarlo»; kywai contestó «no lo tienes instalado, te doy los pasos». Aquí está
 * la regla para todos los encargos (quien coordina, la tarea y el mensaje directo) y la red de seguridad: si aun así la
 * respuesta le devuelve el trabajo a la persona, se nota (`handsBack`) y se le devuelve una vez a quien la escribió.
 */

/** Para quien coordina, tanto al contestar al momento como al planificar. */
export const RESOLVE_COORDINATOR_RULE =
  'RESUÉLVELO, NO LO DEVUELVAS: cuando el usuario quiere conseguir algo (conectar una cuenta, abrir un programa, poner algo en marcha, arreglar un fallo), el equipo busca la forma y lo hace. Que falte un programa, una dependencia o una configuración no es una respuesta, es el primer paso del trabajo: se instala o se prepara y se sigue hasta el final. Si no se sabe cómo, averiguarlo es la primera tarea y hacerlo, la siguiente: un informe de opciones no es el resultado. Nunca contestes con «no lo tienes instalado», «tendrías que…» o una lista de pasos o comandos para que los haga él, ni le preguntes si quiere que lo hagas: pedirlo ya es el permiso. Solo se le deja lo que nadie puede hacer por él (entrar con su cuenta, un código de verificación, pagar, una decisión suya), con todo lo demás ya hecho y una sola cosa que hacer. Si pide una guía o pregunta cómo se hace algo porque quiere aprenderlo, explícaselo. Lo que no se puede deshacer o sale fuera (borrar, pagar, publicar, enviar) sigue necesitando que lo haya pedido, y si sus permisos no dejan instalar, dilo.'

/** Qué es secreto lo decide quien coordina por el sentido, no por una lista de servicios (25 dic 2026). Al contestar y al planificar. */
export const SECRETS_COORDINATOR_RULE =
  'LO QUE DA ACCESO NO PASA POR EL CHAT, Y EL USUARIO NO MONTA NADA: decide tú, por lo que significa y no por una lista, qué datos abren algo suyo en cualquier tipo de conexión (base de datos, servidor MCP, API, webhook, SSH, FTP, correo, panel de una web, wifi…): contraseñas, tokens, cabeceras de autorización, cadenas de conexión, claves privadas, direcciones que llevan una clave dentro, y también el usuario, el host o el puerto si van con ellos. En la duda, es secreto. Esos datos se piden siempre con el cuadro seguro y nunca se le dice que los pegue en el chat, que vaya a Ajustes, a Extensiones o a la pestaña «Secretos», ni que escriba «/secreto». En cuanto quiera conectar algo, aunque solo lo anuncie o aún no haya dado los datos, encarga UNA tarea a un agente con terminal y herramientas: pide él cada dato en el cuadro (pedir_secreto o la línea «SECRETO: NOMBRE — para qué»), monta la conexión (un servidor MCP, con conectar_mcp), la prueba y cuenta qué ha podido leer. Escribe en su descripción qué quiere conectar y qué datos harán falta, con un nombre para cada uno.'

export interface ResolveOptions {
  /** Tiene terminal (los modelos de solo texto no). */
  terminal: boolean
  /** Con qué permisos trabaja en esta tarea. */
  access: 'full' | 'ask' | 'project'
  /** En la nube, cómo se instala ya lo dice cloudMissingProgram.ts. */
  cloud: boolean
  platform: string
}

const INSTALLER: Record<string, string> = {
  win32: 'winget',
  darwin: 'Homebrew si está, o el instalador oficial',
  linux: 'el gestor de paquetes del sistema o, sin administrador, ~/.local'
}

/** Las líneas para quien hace el trabajo. [] si no puede ejecutar nada o su permiso es solo la carpeta del proyecto. */
export function resolveTaskLines(o: ResolveOptions): string[] {
  if (!o.terminal || o.access === 'project') return []
  return [
    '- RESUÉLVELO TÚ: el usuario quiere el resultado, no instrucciones. No termines con «no lo tienes instalado», «tendrías que…» ni con pasos o comandos para que los haga él: hazlos tú y sigue hasta el final. Si una vía falla, lee el error y prueba otra: otra versión u otro instalador oficial, su API, el navegador si lo tienes, un script tuyo, o busca en internet cómo se hace. Antes de responder, comprueba que lo que pidió funciona de verdad; si queda algo que puedes hacer, hazlo. Que falte un programa no es motivo para «BLOQUEADA:»: eso es solo para lo que ya intentaste y no salió, o para lo que solo puede dar el usuario.' +
      (o.access === 'ask' ? ' Si algo necesita permiso, pídelo como dice la regla de permisos y sigue; no se lo pases a él.' : ''),
    ...(o.cloud
      ? []
      : [
          `- Si falta un programa, instálalo tú (en este equipo: ${INSTALLER[o.platform] ?? INSTALLER.linux}), comprueba que funciona y continúa con lo que pidió. Usa solo el paquete o la descarga que indique la documentación oficial de su fabricante: no adivines el nombre. Si acabas de instalarlo y no se encuentra, llámalo por su ruta completa.`
        ]),
    '- Al usuario le dejas solo lo que nadie puede hacer por él: entrar con su cuenta, un código de verificación, la contraseña de administrador, pagar o decidir. Déjalo preparado hasta ahí (el programa instalado y la página o la ventana de inicio de sesión ya abierta, con «te_necesito_aqui» si tienes esa herramienta) y pídele esa única cosa. Nunca le pidas contraseñas ni claves en el chat.',
    '- Resolverlo no es saltarse límites: si el usuario, sus permisos o una regla de kywai no permiten algo, no lo rodees; y no borres, pagues, publiques ni envíes nada que no haya pedido.'
  ]
}

/** Le manda a guardar la clave él mismo. */
const SAVE_IT =
  /\/secreto\s+[«"`]?[A-Z][A-Z0-9_]{2,}|(?:(?:^|[.:;,!¡(\n]|\d\.|[-*•]|(?<!\p{L})(?:y|luego|despu[eé]s|and|then))\s*(?:guarda|a[ñn]ade|pon|pega|mete|crea|save|add|store|paste)|(?<!\p{L})(?:gu[aá]rd[ae]|a[ñn][aá]d[ea]|p[oó]n|p[eé]ga|m[eé]te|cr[eé]a)l[oa]s?|(?<!\p{L})(?:puedes|tienes que|debes) (?:guardar|a[ñn]adir|poner|pegar|meter|crear)(?:l[oa]s?)?)(?!\p{L})[^.\n]{0,80}(?:pesta[ñn]a (?:de )?[«"]?secretos|secrets tab|en [«"]?secretos(?!\p{L}))/iu
/** Le manda a montar la conexión él mismo. */
const SET_IT_UP =
  /(?<!\p{L})(?:ve|vete|entra|abre|puedes|tendr[ií]as|tienes que|a[ñn][aá]de(?:lo|la)?|con[eé]cta(?:lo|la)|go|open|you can)(?!\p{L})[^.\n]{0,40}(?:⚙|ajustes|settings)[^\n]{0,40}(?:extensiones|extensions)/iu
/** Quiere conectar algo o dar acceso… */
const CONNECTS =
  /conect|conexi[oó]n|enlaz|integr|vincul|configur|clave|contrase[ñn]a|credencial|token|cabecera|header|(?<!\p{L})(?:api|mcp|ssh|s?ftp|webhook)(?!\p{L})|bases? de datos|acced|acceso|connect|database|password|access/iu
/** …y no ver lo que tiene, quitarlo o preguntar para qué sirve. */
const LOOKS = /(?<!\p{L})(?:qu[eé] [^.\n]{0,30}(?:tengo|hay)|cu[aá]nt[oa]s|para qu[eé]|est[aá]n? (?:ya )?conectad\p{L}*|mu[eé]stra\p{L}*|ens[eé][ñn]a\p{L}*|ver|quita\p{L}*|elimina\p{L}*|borra\p{L}*|desconecta\p{L}*|apaga\p{L}*|lista\p{L}*|chrome|firefox|which|remove|delete|disconnect)(?!\p{L})/iu
/** Cuenta un trabajo hecho o cómo está algo: eso no se tira. */
const REPORTS =
  /arreglad[oa]|(?<!\p{L})(?:he|hemos|has) \p{L}+[aií]?d?o(?!\p{L})|(?:ya|qued[oó]|est[aá]n?|sigue) (?:ya )?(?:conectad|puest|list|funciona|activ|encendid|guardad)|(?:conectad|probad|instalad|guardad)[oa]s? y |^\W*(?:listo|hecho|done)(?!\p{L})|conexi[oó]n (?:lista|hecha)|(?<!\p{L})le[ií] |i(?:['’]ve| have) \p{L}+ed|(?:is|are) (?:now )?(?:connected|ready|working)/iu
/** Lo que aún no ha pasado («cuando esté conectado», «aún no está conectado») no es contar un trabajo hecho. */
const NOT_YET = /(?<!\p{L})(?:cuando|una vez|en cuanto|hasta que|despu[eé]s de que|once|when|after|until|si|as[ií]|con eso|tras|(?:comprueba|verifica|ver[aá]s) que|no est[aá]n?|no (?:l[oa]s? )?(?:he|hemos)|(?:is|are) not|isn['’]t)(?!\p{L})[^.,;:\n]*/giu
/** Le dice dónde ver, apagar o cambiar algo, no que lo monte. */
const MANAGE = /(?<!\p{L})(?:ver(?:l[oa]s?)?|apagar|desactivar|quitar|cambiar|gestionar|revisar|(?:comprobar|probar)(?=l[oa]s?| la conexi[oó]n)|desconectar|encender|see|turn (?:it )?o(?:ff|n)|disable|remove|manage|change|check)(?:l[oa]s?)?(?!\p{L})/iu
/** «¿Cómo te paso la clave?» no pide aprender: quiere dártela. */
const HANDING_OVER = /c[oó]mo (?:te|os|se) (?:l[oa]s? )?(?:paso|pasar[ií]a|doy|mando|env[ií]o|comparto|dar[ií]a)|how (?:do|can|should) i (?:give|send|pass|share)/iu

/** ¿Le manda a Ajustes, a la pestaña «Secretos» o a «/secreto» en vez de sacarle el cuadro y montarlo? */
export function sendsToSettings(reply: string, asked = ''): boolean {
  if (REPORTS.test(reply.replace(NOT_YET, ''))) return false
  const save = SAVE_IT.test(reply)
  if (!save && !reply.split(/(?<=[.!?])\s+|\n/).some((x) => SET_IT_UP.test(x) && !MANAGE.test(x))) return false
  if (HANDING_OVER.test(asked)) return true
  if (wantsHowTo(asked) || /\/secreto|d[oó]nde (?:est[aá]|se|veo|encuentro)|qu[eé] (?:es|hace)|pesta[ñn]a|where (?:is|are)|what (?:is|does)/iu.test(asked)) return false
  return save || (CONNECTS.test(asked) && !LOOKS.test(asked))
}

/** ¿Quiere que se lo expliquen? Entonces dar los pasos es justo lo que pidió. */
export function wantsHowTo(text: string): boolean {
  return /(^|[^\p{L}])(cómo|como (se|puedo|hago|conecto|instalo|configuro)|gu[ií]a|tutorial|manual|paso a paso|(los|unos|qu[eé]|dame) (pasos|comandos)|expl[ií]ca(me|r|lo)?|ens[eé][nñ]a(me|r)|instrucciones|qu[eé] (tengo|tendr[ií]a|hay|habr[ií]a|debo) que|how (do|can|to|would|should)|step[- ]by[- ]step|guide|explain|instructions|como (fa[cç]o|se faz)|passo a passo|explique[rz]?|comment (faire|je|puis|on)|[eé]tapes)(?=$|[^\p{L}])/iu.test(text)
}

/** Dice que falta algo o que no puede… */
const MISSING =
  /(no (lo |la |los |las )?(tienes|tiene|est[aá]n?|hay|aparece|encuentro|veo)[^.\n]{0,60}(instalad[oa]s?|configurad[oa]s?)|falta instalar|(tienes|tendr[ií]as|tendr[aá]s|debes|deber[ií]as|necesitas|hay) (que )?(instalar|ejecutar|descargar|configurar|abrir (la|una|tu) terminal)|no puedo (instalar|ejecutar|abrir|conectar|hacer)(lo|la|me|te|rme|rlo)?\b|command not found|(is not|isn'?t|not) installed|you('ll| will)? (need|have) to (install|run|download|set up|configure)|i (can'?t|cannot) (install|run|open|connect|do)|n[aã]o est[aá] instalad[oa]|voc[eê] (precisa|tem que|deve) (instalar|executar|baixar)|n['’]est pas install[eé]|vous devez (installer|ex[eé]cuter|t[eé]l[eé]charger))/iu

/** …y le pasa el trabajo a la persona. */
const HANDED =
  /((estos|los|unos|sigue|siguientes) (son los )?(pasos|comandos)|\bpasos (para|que)\b|inst[aá]lal[oa]|desc[aá]rgal[oa]|ejec[uú]tal[oa]|(ejecuta|corre|escribe|pega|abre)\b[^.\n]{0,40}(terminal|powershell|consola|comando|s[ií]mbolo del sistema)|puedes instalar|cuando (lo|la) (tengas|hayas) (instalad[oa]|instalado)?|(here are|follow) (the|these) (steps|commands)|(run|paste|open)\b[^.\n]{0,40}(terminal|powershell|command)|you can install|once (it'?s|you'?ve) installed|(estes|siga os|siga estes) (s[aã]o os )?(passos|comandos)|execute[^.\n]{0,40}(terminal|comando)|(voici les|suivez (les|ces)) ([eé]tapes|commandes)|ex[eé]cutez[^.\n]{0,40}(terminal|commande)|```(bash|sh|shell|powershell|zsh|console)?[^\S\n]*\n[^`]*\b(brew|winget|apt(-get)?|dnf|choco|scoop|npm|pip3?|curl|msiexec|sudo)\b)/iu

/** Ya lo intentó o ya lo hizo: lo que queda sí es de la persona (administrador, su cuenta) o es el relato de lo hecho. */
const TRIED =
  /(\b(he|ya|lo) (instalado|intentado|probado)|(instal|intent)é(?!\p{L})|contrase[nñ]a de administrador|permisos? de administrador|denegast?e|has denegado|\bi('ve| have)? (installed|tried)|admin(istrator)? (password|rights|permissions?)|instalei|tentei|j['’]ai (install[eé]|essay[eé]))/iu

/**
 * ¿La respuesta le devuelve el trabajo a la persona? Tienen que darse las dos cosas: dice que falta algo o que no puede, y
 * le pasa los pasos. En la duda, no: repetir una tarea bien hecha cuesta más que dejar pasar una.
 */
export function handsBack(reply: string, asked = ''): boolean {
  if (!reply.trim() || wantsHowTo(asked)) return false
  return MISSING.test(reply) && HANDED.test(reply) && !TRIED.test(reply)
}

/** Dice que él no tiene con qué hacerlo: terminal, comandos, GitHub o herramientas. */
const NO_TOOLS =
  /(?<!\p{L})(?:no (?:tengo|dispongo de|cuento con)|sin) (?:(?:el|la|las|los|una?|ning[uú]na?|aqu[ií]) )?(?:(?:acceso|conexi[oó]n|permisos?) (?:directo )?(?:a|al|para usar|para ejecutar) (?:(?:la|una|el|tu) )?)?(?:herramientas?|terminal|consola|comandos|git|github)(?!\p{L})|(?<!\p{L})solo (?:dispongo de|tengo|cuento con) [^.\n]{0,80}herramientas?(?!\p{L})|(?<!\p{L})(?:una|otra) sesi[oó]n con (?:acceso a )?(?:la |una )?(?:terminal|consola|github)(?!\p{L})|i (?:don['’]t|do not) have (?:(?:any|a|the|access to|direct access to) )*(?:tools?|terminal|shell|git|github)(?!\p{L})/iu

/**
 * ¿Contesta que él no tiene terminal, GitHub o herramientas? Es verdad en la respuesta al momento, que va sin ellas, pero
 * los agentes del equipo sí las tienen (29 dic 2026: con su «sí», no subió la rama). Solo para quien coordina: si lo
 * dice quien hace la tarea, puede ser el motivo real de que no salga.
 */
export function saysNoTools(reply: string, asked = ''): boolean {
  return NO_TOOLS.test(reply) && !wantsHowTo(asked)
}

const quote = (s: string): string => s.trim().replace(/\s+/g, ' ').slice(0, 400)

/** Para quien coordina, cuando contestó con los pasos en vez de encargarlo (va en su encargo, en español como el resto). */
export function handBackPlanFix(reply: string): string {
  return [
    `Tu respuesta anterior a este mismo mensaje fue: «${quote(reply)}»`,
    'Le devuelve el trabajo al usuario, que lo pidió para no tener que hacerlo él. No se la hemos enseñado.',
    'Que tú no tengas aquí terminal, GitHub o herramientas no es motivo: los agentes del equipo sí las tienen.',
    'Encárgalo ahora: crea en "tasks" la tarea que lo consigue de principio a fin (instalar lo que falte incluido) para un agente con terminal, y en "reply" di en una frase que está en marcha. Si hacen falta claves o datos de acceso, los pide ese agente en el cuadro seguro (pedir_secreto o «SECRETO: NOMBRE — para qué») y un servidor MCP lo conecta él con conectar_mcp: díselo en la descripción. Deja "tasks": [] solo si de verdad nadie del equipo puede hacerlo o sus permisos no lo permiten, y entonces di por qué.'
  ].join('\n')
}

/** Para quien hizo la tarea y acabó pasándole los pasos a la persona. */
export function handBackTaskFix(conversation: string[] = []): string {
  return [
    'Tu respuesta anterior le dejaba al usuario pasos que puedes hacer tú. No se la hemos enseñado.',
    ...(conversation.length ? ['', 'Lo hablado hasta ahora:', ...conversation, ''] : []),
    'Hazlos tú ahora: instala lo que falte, comprueba que funciona y sigue hasta conseguir lo que pidió. Cuenta solo lo que has hecho de verdad.',
    'Si falta una clave o un dato de acceso, no le mandes a Ajustes ni a «Secretos»: pídelo con pedir_secreto o acaba con la línea «SECRETO: NOMBRE — para qué». Un servidor MCP lo conectas tú con conectar_mcp.',
    'Si algo solo puede hacerlo él (entrar con su cuenta, un código, la contraseña de administrador), déjalo todo listo hasta ahí y pídele solo eso. Si de verdad no se puede, di qué probaste y el error exacto.'
  ].join('\n')
}
