import { wantsHowTo } from './resuelveTu'

/**
 * «Escríbela en el cuadro seguro»… y no sale ningún cuadro (24 dic 2026, dos veces). El cuadro solo lo abre la
 * línea «SECRETO: …» o la herramienta pedir_secreto: si el texto lo anuncia, o pide la clave en el chat, y no trae
 * ninguna de las dos, la persona se queda esperando. Esto solo reconoce esa respuesta; quien llama comprueba que de
 * verdad no hay un cuadro abierto, se la devuelve una vez a quien la escribió y, si insiste, abre el cuadro él.
 */

const SECRET =
  '(?:contrase[ñn]as?|passwords?|passphrase|claves? (?:(?:de (?:la )?)?api|secretas?|de acceso|privadas?)|clave(?= (?:de|del|para) |\\s*[.,;:!?)]|\\s*$| y )|api[ _-]?keys?|(?:access|secret)[ _-]?keys?|tokens?|credenciales|credentials|c[oó]digos? (?:de (?:verificaci[oó]n|autorizaci[oó]n|acceso|un solo uso)|que (?:te|le) (?:da|d[eé]|muestra|muestre))|senhas?|mot de passe|mots de passe)'
const BOX = new RegExp(
  `(?<!\\p{L})(?:(?:cuadro|recuadro|tarjeta|casilla)(?: de texto| de di[aá]logo)? (?:segur[oa]|cifrad[oa]|de (?:seguridad|secretos|contrase[ñn]as|claves))|(?:secure|encrypted) (?:box|field|prompt|input)|(?:quadro|caixa) segur[oa]|(?:champ|cadre|encadr[eé]) s[eé]curis[eé]|(?:re)?cuadro (?:para|donde)[^.\\n]{0,40}(?:${SECRET}|clave|token)|(?:${SECRET}|clave|token) (?:aqu[ií] )?en el (?:re)?cuadro)(?!\\p{L})|安全(?:输入)?框|सुरक्षित बॉक्स`,
  'iu'
)
/** Lo ofrece o manda usarlo (no solo lo nombra: «he arreglado el cuadro seguro»). */
const OFFERS =
  /(?<!\p{L})(?:(?:est[aá]|tienes|is|aparece|sale)[^.\n]{0,20} (?:en (?:tu )?pantalla|on (?:your|the) screen)|aqu[ií] (?:lo )?tienes|(?:va|voy|vamos) a (?:abrir|mostrar|lanzar|sacar|poner)\p{L}*|(?:abriendo|lanzando)(?:te|lo)?|deber[ií]a (?:aparecer|salir)\p{L}*|should (?:appear|open|pop)|agente (?:\p{L}+ ){0,2}(?:abre|lanza|muestra)|te (?:\p{L}+ )?(?:lanzo|lanza|paso|saco|abro|abren?|abrir[eéaá]n?|abr[ií]|pide|pedir[aá]n?|he abierto|sale|saldr[aá]|aparece\p{L}*|aparecer[aá]|muestro|mostrar[eé]|ense[ñn]o|ense[ñn]ar[eé]|pido|pedir[eé]|pongo|dejo)|se (?:te )?(?:abre|abrir[aá])|est[aá] [^.\n]{0,40}abiert[oa]|(?:lo|la|los|las) (?:pegas|metes|escribes)|puedes meter|m[eé]te\p{L}*|usa(?:lo)?|(?:ver[aá]s|tienes|aparecer[aá]|saldr[aá])|(?:escr[ií]b|p[eé]ga|introd[uú]|compl[eé]ta|rell[eé]na|gu[aá]rda)(?!\p{L}*(?:[ia]?ste|steis|d[oa]s?)(?!\p{L}))\p{L}*|p[aá]sa(?:me|nos|la|lo|r)\p{L}*|pon(?:la|lo|las|los|me|melo|mela)|(?:paste|type|enter|write|fill|put|opening|will open|open(?:ed)?)|(?:cole|digite|escreva)|(?:collez|[eé]crivez|saisissez))(?!\p{L})|填写|粘贴|लिख/iu
const NOT_BOX = /(?<!\p{L})(?:no|sin|not|don['’]t|n[aã]o) (?:\p{L}+ ){0,3}(?:falta|necesari[oa]|necesit\p{L}*|need\p{L}*|sali[oó]|ha salido|se abri[oó]|precis\p{L}*)(?!\p{L})/iu

/** Entre el verbo y la clave solo cabe esto: «Dime si quieres que añada la contraseña» no pide ninguna. */
const DET = '(?:(?:tu|tus|su|sus|la|las|el|los|un|una|your|the|a|an|usuario|user|username|correo|email|y|and|o|or|nueva|new|sua|seu|ton|ta|le|votre) ){0,4}'
/** La pide para sí, en el chat. «Escribe tu contraseña y pulsa Entrar» son instrucciones de uso, no una petición. */
const GIVE = new RegExp(
  `(?<!\\p{L})(?:(?:p[aá]sa|p[eé]ga|da|env[ií]a|manda|comparte|facil[ií]ta|ind[ií]ca|proporci[oó]na|di|escr[ií]be)(?:me|nos)|(?:me|nos) (?:pasas|das|env[ií]as|mandas|facilitas|puedes (?:pasar|dar|enviar|mandar)|hacen? falta)|(?:puedes|podr[ií]as) (?:pasar|dar|enviar|mandar|facilitar|compartir)(?:me|nos)|necesito(?: que (?:me )?(?:pases|des|env[ií]es|mandes|introduzcas|escribas|pongas|pegues|facilites|compartas))?|necesitamos|(?:(?:me|nos|solo|s[oó]lo|ya solo) )?faltan?|cu[aá]l es|(?:send|give|tell) (?:me|us)|(?:paste|share)(?: me| us)?|provide(?: (?:me|us)(?: with)?)?|i need|what(?:['’]s| is)(?= (?:your|the) )|me (?:passe|envie|mande)|(?:donne|envoie)[sz]?-moi) (?:your (?:[\\p{L}\\p{N}.]+ ){1,2}|${DET})${SECRET}(?!\\p{L}| (?:field|input|form|as a header|in the header|para terminar|en \\d|reset|manager|m[ií]nim|m[aá]s |de color|de dise[ñn]o))`,
  'iu'
)
/** «Pega tu clave en Ajustes y pulsa Guardar», «falta la contraseña en el formulario»: habla de la web, no se la pide. */
const ABOUT_IT = /(?<!\p{L})(?:paste|pega|provide) [^\n]{0,60}(?:settings|config|ajustes|and (?:click|press|save)|y (?:pulsa|guarda))|faltan? [^\n]{0,60}(?:formulario|\.env|he a[ñn]adido)/iu
const HERE = new RegExp(`(?<!\\p{L})(?:escr[ií]be|pega|pon|deja|type|paste) (?:(?:aqu[ií]|here|en (?:el|este) chat) ${DET}${SECRET}|${DET}${SECRET}(?!\\p{L})[^.\\n]{0,20} (?:aqu[ií]|here|en (?:el|este) chat|in (?:the|this) chat))(?!\\p{L})`, 'iu')
const NEGATED = /(?<!\p{L})(?:no|ni|nunca|never|not|nor|don['’]t|n[aã]o|nem)\s*$/iu
/** «Introduce tu contraseña de Gmail» y nada más: es para él. Con «… y pulsa Entrar» son instrucciones. */
const TYPE = new RegExp(`^[^\\p{L}]*(?:introduce|escribe|ingresa|enter) ${DET}${SECRET}(?: (?:de|del|para|for|of) [^.,\\n]{1,40})?[^\\p{L}]*$`, 'iu')
const asked1 = (re: RegExp, s: string): boolean => {
  const m = re.exec(s)
  if (!m || NEGATED.test(s.slice(0, m.index))) return false
  if (!/clave$/iu.test(m[0])) return true
  // «Clave» a secas también es otra cosa («la clave para vender más»): vale si se la pide a él o si dice de qué servicio es.
  const rest = s.slice(m.index + m[0].length)
  if (/^\s+(?:de|del|para)\s/iu.test(rest)) return /^\s+(?:de|del|para)\s+(?:(?:la|el|tu|su|cuenta|de)\s+)*\p{Lu}/u.test(rest)
  return /^(?:\p{L}+(?:me|nos)|(?:me|nos) \p{L}+|(?:puedes|podr[ií]as) \p{L}+|necesito)(?!\p{L})/iu.test(m[0])
}
/** Pidió un texto: lo que pone ahí se lo dice a otro («necesitamos la contraseña de su WordPress», en un correo). */
const WRITING = /(?<!\p{L})(?:red[aá]cta|trad[uú]c)\p{L}*|(?<!\p{L})(?:escr[ií]b|haz|crea|prepara|dame|manda|env[ií]a|write|draft)\p{L}* (?:un|una|el|la|a|an|the) (?:\p{L}+ )?(?:post|correo|email|mail|mensaje|whatsapp|sms|texto|cuento|historia|gui[oó]n|art[ií]culo|carta|anuncio|respuesta|message|letter|story|article)(?!\p{L})|(?<!\p{L})(?:escr[ií]be|resp[oó]nde|contesta)les? /iu
/** Así empieza un mensaje para otro. «Necesito tu contraseña de Gmail», a secas, es para quien pidió mandar el correo. */
const GREETS = /^[^\p{L}]*(?:hola|buen[oa]s|estimad|querid|hi|hello|dear)(?!\p{L}{3})/iu
/** «La clave que usted escribió en el cuadro», «the key you put in the secure box»: cuenta lo que ya hizo. */
const USED = /(?<!\p{L})(?:que|you) (?:(?:me|nos|usted|ya|has|ha|just|already) ){0,2}(?:escrib(?:i[oó]|es)|puso|peg[oó]|guard[oó]|introdujo|put)(?!\p{L})/giu
/** «Cuando un agente necesita una clave, se abre el cuadro»: cuenta cómo va, no abre ninguno ahora. */
const GENERIC = /(?<!\p{L})(?:(?:cuando|siempre que|cada vez que|si) (?:se |lo |la |te |me )?(?:un |una |alg[uú]n\p{L}* |alguien |haga|hagan|falt|necesit)|when(?:ever)? (?:an? |some|it['’]?s? needed|needed))/iu
/** «Si hace falta alguna clave, te la pedirá»: todavía no la pide. */
const MAYBE = /^[^\p{L}]*(?:si (?:hace|hiciera|hiciese) falta|si (?:se )?necesit|if (?:needed|necessary))/iu

const BOX_NAME =
  '(?:(?:cuadro|recuadro|tarjeta|casilla) (?:segur[oa]|de (?:seguridad|secretos|claves?|contrase[ñn]as?))|(?:secure|encrypted) (?:box|field|prompt|card))'
const SHOW = '(?:mu[eé]str|mostr|p[aá]same|ens[eé][ñn]|[aá]br[aei]|s[aá]ca|s[aá]que|dame|d[aá]r|d[eé](?:me|s|n)?(?= )|d[eé]me|l[aá]nz|p[oó]n|show|open|give|bring)\\p{L}*'
const UNSEEN = '(?:(?:no|sin|ni) (?:\\p{L}+ ){0,3}(?:ve[ora]|sal|aparec|muestr|mostr|abr|est[aá])|(?:don|doesn|can|didn|isn)[^ ]{0,3}t (?:\\p{L}+ )?(?:see|appear|show|open|find)|d[oó]nde est[aá]|where)\\p{L}*'
const near = (a: string, b: string): string => `(?<!\\p{L})${a}(?!\\p{L})[^.\\n?!]{0,60}?(?<!\\p{L})${b}`
/** «El cuadro» a secas suele ser una tabla o un dibujo: solo vale si dice que no le sale o si es para escribir algo en él. */
const BARE = '(?:el|la) (?:cuadro|recuadro)(?=\\s*(?:[.,;?!]|$))'
const BARE_FOR = `(?:el|la|un) (?:cuadro|recuadro) para (?:escribir|meter|poner|pegar|pasar)\\p{L}* [^.\\n]{0,20}(?:${SECRET}|clave|token)`
const WANTS = [
  near(`(?:${SHOW}|${UNSEEN}|quiero|necesito|want|need)`, BOX_NAME),
  near(BOX_NAME, `(?:${UNSEEN}|(?:is|does)(?: not|n.t) (?:show|appear|open))`),
  near(UNSEEN, BARE),
  near(`(?:${SHOW}|${UNSEEN}|quiero|necesito)`, BARE_FOR),
  `(?<!\\p{L})el (?:cuadro|recuadro) (?:a[uú]n |todav[ií]a )?no (?:me |se |ha )*(?:sal|aparec|abr)`
].map((x) => new RegExp(x, 'iu'))
const NOT_WANTED = /(?<!\p{L})(?:no (?:lo |la )?(?:quiero|necesito|hace falta|abras|muestres|me (?:muestres|abras|saques|pongas))|ya no|deja de|d[eé]jame de|quita|cierra|don['’]t (?:want|need|open|show)|stop|close)(?!\p{L})/iu
/** La persona pide que le salga el cuadro, o dice que no lo ve. */
export function wantsBox(asked: string): boolean {
  return asked
    .slice(0, 4000)
    .split(/[.,;!?\n]+/)
    .some((x) => !(NOT_WANTED.test(x) && !/ya no (?:me |se )?(?:sale|aparece|abre|veo)/iu.test(x)) && WANTS.some((re) => re.test(x)))
}
/** Pregunta qué es o cómo va el cuadro o una clave: explicárselo es la respuesta. */
const ASKS_WHAT = new RegExp(
  `(?<!\\p{L})(?:(?:qu[eé] (?:es|son|significa)|c[oó]mo (?:funciona|va)|para qu[eé] (?:sirve|es)|expl[ií]ca|d[oó]nde (?:se )?(?:guard|qued|van)|qu[eé] (?:hace|pasa con)|where (?:are|do)|es seguro|what(?:['’]s| is| are)|how does|is)\\p{L}* [^.\\n?]{0,25}(?:${SECRET}|clave|cuadro|recuadro|tarjeta segura|secure box)|(?:qu[eé]|cu[aá]l|which|what) ${SECRET} )`,
  'iu'
)

export interface SecretAsking {
  /** `ask`: pide una clave. `box`: anuncia el cuadro. */
  how: 'ask' | 'box'
  /** La frase que lo hace: de ahí, y no del resto, sale qué clave es. */
  said: string
  /** Está en lo último que dice: el turno acaba pidiéndola. */
  last: boolean
}

/** ¿El texto pide una clave o anuncia el cuadro? `asked`: lo que había pedido la persona. */
export function secretAsking(text: string, asked = ''): SecretAsking | null {
  const clean = text
    .slice(-8000)
    .replace(/```[\s\S]*?```|`[^`\n]*`|«[^»\n]*»|"[^"\n]*"|“[^”\n]*”/g, ' ')
    .replace(/[*_]+/g, '')
  // Si pregunta cómo funciona, explicarle que se escribe en el cuadro es la respuesta. Que no le salga no es una duda.
  const what = ASKS_WHAT.test(asked) && !wantsBox(asked)
  const explaining = what || (wantsHowTo(asked) && !wantsBox(asked) && !/cuadro|box/iu.test(asked))
  let box: SecretAsking | null = null
  let ask: SecretAsking | null = null
  const parts = clean.split(/(?<=[.!?…。！？])\s+|\n+/u).filter((s) => s.trim())
  const writing = WRITING.test(asked) && !wantsBox(asked) && (parts.length > 2 || GREETS.test(clean))
  parts.forEach((said, i) => {
    const last = i >= parts.length - 2
    if (MAYBE.test(said)) return
    if (!writing && !what && !ABOUT_IT.test(said) && (asked1(GIVE, said) || asked1(HERE, said) || TYPE.test(said))) ask = { how: 'ask', said, last }
    else if (!explaining && BOX.test(said) && OFFERS.test(said.replace(USED, ' ')) && !GENERIC.test(said) && !NOT_BOX.test(said)) box = { how: 'box', said, last }
  })
  return ask ?? box
}

/** El texto sin las frases que piden la clave o anuncian el cuadro. */
export function withoutAsking(text: string): string {
  return text
    .split('\n')
    .map((l) => l.split(/(?<=[.!?…。！？])\s+/u).filter((s) => !secretAsking(s)).join(' '))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const KINDS: Array<[RegExp, string]> = [
  [/api[ _-]?key|clave (?:de (?:la )?)?api/iu, 'API_KEY'],
  [/token/iu, 'TOKEN'],
  [/contrase[ñn]a|password|senha|mot de passe/iu, 'PASSWORD'],
  [/c[oó]digo|code/iu, 'CODE']
]
const NOT_A_SITE = new Set(['secret', 'access', 'private', 'api', 'acceso', 'verificacion', 'autorizacion', 'la', 'el', 'tu', 'tus', 'su', 'un', 'una', 'los', 'las', 'esa', 'ese', 'esta', 'este', 'forma', 'seguir', 'poder', 'entrar', 'usuario', 'cuenta', 'the', 'your', 'que', 'continuar', 'conectar', 'conectarme', 'administrador'])

/** Un nombre para el cuadro cuando quien la pide no se lo puso: «la contraseña de Gmail» → GMAIL_PASSWORD. */
export function guessSecretName(text: string): { name: string; kind: string; site?: string } {
  const plain = text.slice(0, 8000).replace(/[*_`«»"]+/g, ' ')
  const kind = KINDS.find(([re]) => re.test(plain))?.[1] ?? 'CLAVE'
  const near = new RegExp(`${SECRET}((?:\\s+(?:de|del|para|of|for|entrar en|entrar a|acceder a|conectar con|conectarme (?:a|con)|en)\\s+(?:(?:la|el|tu|su|the|your|cuenta|api|acceso)\\s+){0,2}(?:de\\s+)?[\\p{L}\\p{N}]+){1,2})`, 'giu')
  for (const m of plain.matchAll(near)) {
    for (const w of m[1]!.trim().split(/\s+/).reverse()) {
      const site = w.normalize('NFD').replace(/\p{M}+/gu, '')
      // Con mayúscula, como un nombre propio: «la contraseña de administrador» no dice de dónde es.
      if (/^[A-Z][A-Za-z0-9]{2,20}$/.test(site) && !NOT_A_SITE.has(site.toLowerCase())) return { name: `${site.toUpperCase()}_${kind}`, kind, site: site.toUpperCase() }
    }
  }
  // «your Gmail password»: en inglés el servicio va delante.
  const front = new RegExp(`(?:your|the|my) ([A-Z][A-Za-z0-9]{2,20}) ${SECRET}`, 'u').exec(plain)?.[1]
  if (front && !NOT_A_SITE.has(front.toLowerCase())) return { name: `${front.toUpperCase()}_${kind}`, kind, site: front.toUpperCase() }
  return { name: kind, kind }
}

/** Lo que se le dice, una vez, a quien la pidió sin abrir el cuadro. `tool`: puede tener la herramienta pedir_secreto. */
export function secretBoxFix(reply: string, tool: boolean): string {
  return [
    `Tu respuesta anterior fue: «${reply.trim().replace(/\s+/g, ' ').slice(0, 400)}»`,
    'Le pide una clave al usuario o le anuncia el cuadro seguro, pero no se ha abierto ninguno y no puede escribirla en ningún sitio. No se la hemos enseñado.',
    `El cuadro solo se abre con ${tool ? 'la herramienta pedir_secreto o con ' : ''}una línea aparte, sola y sin comillas, con el nombre real de la clave en MAYÚSCULAS y sin espacios. Ejemplo para una contraseña de Gmail:`,
    'SECRETO: GMAIL_PASSWORD — entrar en tu correo https://myaccount.google.com/apppasswords',
    'Si son varios datos (usuario, contraseña, host, puerto, base de datos…), una línea por cada uno, con su propio nombre (DB_USER, DB_PASSWORD, DB_HOST…): también valen los que no son claves.',
    'Responde otra vez con esa línea o esas líneas. Si la clave ya está en los Secretos del proyecto o en realidad no hace falta ninguna, sigue sin pedirla y no menciones el cuadro.'
  ].join('\n')
}
