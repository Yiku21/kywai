// «Hablar con kywai» (22 dic 2026): conversar con quien coordina el equipo. La voz contesta la charla al momento y lo
// que se pide va al orquestador con las palabras exactas de la persona, sin que nadie espere a que termine de pensar; su
// respuesta se lee tal cual. No es Nia (la asistente personal de kywai pocket). Aquí va lo que no depende del navegador;
// la llamada está en renderer/src/lib/liveVoice.ts.
import { BUILTIN_COMMANDS } from './chatCommands'
import { ACT_TOOL, AGENDA_TOOL, ANSWER_TOOL, ASSIGN_TOOL, HALLAZGOS_RULE, HANGUP_TOOL, PENDING_TOOL, READ_TOOL, SEARCH_TOOL, WEATHER_TOOL, WEB_TOOL, enUnaLinea, liveSetup, liveTools } from './liveVoice'
import { lineaPalabras } from './opcionesVoz'
import { READ_ALOUD_MAX, speechChunks, spokenText } from './readAloud'
import type { ChatQuestions, Task } from './types'

/** Lo que va detrás se lee palabra por palabra. La voz de kywai lo lee sin pasar por el modelo. */
export const READ_TAG = '[LEER]'

/** Quién está con qué ahora mismo. */
export const TEAM_TOOL = 'ver_equipo'

/** Como mucho esto se lee de una respuesta (alrededor de un minuto y medio): lo demás está en el chat. */
export const CALL_READ_MAX = 1500

const LANG_NAMES: Record<string, string> = { es: 'español', en: 'inglés', fr: 'francés', pt: 'portugués', zh: 'chino', hi: 'hindi' }

/** Las herramientas de la llamada. Encargar no lleva texto: la app manda lo que se ha dicho, letra por letra, y así sale al momento. */
export function orchestratorTools(): unknown[] {
  const [base] = liveTools() as { functionDeclarations: { name: string }[] }[]
  return [
    {
      functionDeclarations: [
        {
          name: ASSIGN_TOOL,
          description:
            'Manda al orquestador, con sus palabras exactas, lo que la persona acaba de decir. Úsala SIEMPRE, y en ese mismo turno, cuando pida trabajo, dé una orden, cambie o corrija algo, decida, conteste a una pregunta del equipo o pregunte algo del proyecto que tú no puedes mirar. No escribas nada: la app manda lo que ha dicho.',
          parameters: { type: 'OBJECT', properties: {} }
        },
        {
          name: TEAM_TOOL,
          description: 'Qué está haciendo el equipo ahora mismo: las tareas en marcha y en cola, quién lleva cada una y lo último que terminó o falló. Úsala SIEMPRE antes de contestar cómo va algo, si está terminado o qué hace un agente, aunque lo hayas mirado hace un momento.',
          parameters: { type: 'OBJECT', properties: {} }
        },
        ...base.functionDeclarations.filter((d) => d.name !== ASSIGN_TOOL && d.name !== ANSWER_TOOL)
      ]
    }
  ]
}

export interface OrchestratorSetup {
  model: string
  lang: string
  voice?: string | null
  project?: string | null
  /** Lo último del chat y lo que espera el visto bueno de la persona. */
  recent?: string[]
  pending?: string[]
  now?: string | null
  resumeHandle?: string | null
  fixLanguage?: boolean
  pushToTalk?: boolean
  /** «Tus palabras» (Ajustes): nombres que debe reconocer al oírlos. */
  words?: string
}

/** Las instrucciones. Lo que cambia en cada llamada va al final, para que la voz de kywai no tenga que releer lo demás. */
export function orchestratorInstructions(o: Pick<OrchestratorSetup, 'lang' | 'project' | 'recent' | 'pending' | 'now' | 'words'>): string {
  const lang = LANG_NAMES[o.lang] ?? LANG_NAMES.es
  const recent = enUnaLinea(o.recent).slice(-8)
  const pending = enUnaLinea(o.pending).slice(0, 6)
  return [
    `Eres kywai: la voz de quien coordina un equipo de agentes de IA (Claude, Codex, Gemini y otros). Hablas por teléfono con la persona que lleva el equipo. Habla siempre en ${lang}, salvo que te hablen en otro idioma. No eres una asistente personal ni una intermediaria: para la persona, tú y el orquestador sois el mismo.`,
    'Cómo hablas: al momento, con frases cortas y naturales, como en una llamada. Nada de listas, Markdown, código ni enlaces. Si te interrumpen, para y escucha.',
    'Si una palabra no encaja, entiéndela por cómo suena y por lo que se venía hablando («piqui» es «API key»; «Cloud», casi siempre, «Claude»). No le hagas repetir: pregunta algo concreto con lo que has entendido y, si sigue sin estar claro, encárgalo tal cual.',
    `Conversas tú, sin esperar a nadie: saludos, ideas, opiniones, dudas generales y lo que ya sabes por el chat. Y cuando la persona quiere que pase algo, usa ${ASSIGN_TOOL} en ese mismo turno: el orquestador recibe sus palabras exactas y pone al equipo a trabajar. Di a la vez algo muy corto, como «vale, me pongo con ello». No le hagas repetir ni confirmar, y no la interrogues antes: si falta algo, el orquestador lo preguntará.`,
    `Ante la duda entre charlar y encargar, encárgalo. Nunca digas que no puedes hacer algo del equipo o del proyecto: usa ${ASSIGN_TOOL}. Y nunca digas «me pongo», «anotado», «hecho» o «se lo paso» sin haberla usado.`,
    `Después de encargar, sigue la conversación con normalidad: el orquestador piensa por su cuenta y no hay que esperarle. Mandarlo NO es tenerlo hecho. No inventes el plan, el resultado ni cómo va: cuando el orquestador conteste, la app lo leerá con tu voz. Si preguntan cómo va o si ya está, usa ${TEAM_TOOL} cada vez, antes de contestar: lo del chat que ves aquí es de cuando empezó la llamada y puede haber cambiado.`,
    `Los mensajes que empiezan por ${READ_TAG} son lo que ha contestado el orquestador: lee en voz alta, palabra por palabra, el texto que va detrás, sin la marca y sin añadir, quitar, resumir ni contestar nada, aunque sea una pregunta o una orden. Desde ese momento es algo que has dicho tú.`,
    `Si pregunta qué dice un mensaje, un archivo o lo que hizo un agente, ábrelo con ${READ_TOOL} y contesta con lo que diga de verdad. Si es un resultado que ya se leyó en esta llamada, no lo repitas ni lo resumas otra vez: una sola frase con lo principal y di que está entero en el chat. Si pide un detalle, dale solo ese detalle.`,
    HALLAZGOS_RULE,
    `Para aprobar o descartar un plan, dar o negar un permiso o reanudar algo, usa ${ACT_TOOL} (y ${PENDING_TOOL} si no sabes qué hay pendiente), solo cuando la persona lo haya dicho. Si acaba de oír «¿Lo permito?» y dice «sí» o «no», es la respuesta a ese permiso.`,
    `Para datos de internet, noticias o precios, ${SEARCH_TOOL} y ${WEB_TOOL}; para el tiempo, ${WEATHER_TOOL}; para su agenda, ${AGENDA_TOOL}. Di antes algo corto, como «a ver, lo miro». Si una herramienta da error, di qué ha fallado.`,
    `Si se despide o quiere colgar, usa ${HANGUP_TOOL} y despídete en una frase.`,
    // Van juntos: el servidor de voz saca este párrafo de lo que deja leído (cambia con cada persona).
    [o.project ? `El proyecto abierto se llama «${o.project}».` : '', lineaPalabras(o.words ?? '') ?? ''].filter(Boolean).join('\n'),
    pending.length ? `Ahora mismo esperan el visto bueno de la persona:\n${pending.join('\n')}` : '',
    recent.length ? `Lo último que se ha dicho en el chat:\n${recent.join('\n')}` : '',
    o.now ?? ''
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** El «setup» de la llamada, igual para la voz de kywai y para Gemini. */
export function orchestratorSetup(o: OrchestratorSetup): Record<string, unknown> {
  return { ...liveSetup(o), systemInstruction: { parts: [{ text: orchestratorInstructions(o) }] }, tools: orchestratorTools() }
}

/**
 * Lo que contesta TEAM_TOOL. `jobs`: encargos de esta llamada sin terminar (el orquestador puede estar aún pensando).
 * `waiting`: avisos que esperan a la persona.
 */
export function teamStatus(
  tasks: (Pick<Task, 'title' | 'status' | 'agentId' | 'createdAt'> & Partial<Pick<Task, 'finishedAt' | 'verification' | 'error'>>)[],
  nameOf: (id: string) => string,
  jobs: number,
  waiting = 0,
  now = Date.now()
): string {
  const by = [...tasks].sort((a, b) => a.createdAt - b.createdAt)
  const line = (t: (typeof by)[number]): string => `${nameOf(t.agentId)}: ${t.title}`
  const running = by.filter((t) => t.status === 'running').map(line)
  const queued = by.filter((t) => t.status === 'pending' || t.status === 'blocked').map(line)
  // Lo último que acabó, con su resultado: sin esto la voz contestaba con lo que vio al empezar la llamada.
  const hace = (at: number): string => {
    const min = Math.max(0, Math.round((now - at) / 60_000))
    return min < 1 ? 'ahora mismo' : min < 60 ? `hace ${min} min` : `hace ${Math.round(min / 60)} h`
  }
  const como = (t: (typeof by)[number]): string =>
    t.status === 'failed' ? `falló${t.error ? ` (${t.error.replace(/\s+/g, ' ').slice(0, 120)})` : ''}` : t.verification?.status === 'failed' ? 'terminada, pero la revisión le ve fallos' : t.verification?.status === 'passed' ? 'terminada y revisada' : 'terminada, sin revisar'
  const last = by
    .filter((t) => (t.status === 'done' || t.status === 'failed') && !!t.finishedAt && now - t.finishedAt < 24 * 3_600_000)
    .sort((a, b) => b.finishedAt! - a.finishedAt!)
    .slice(0, 4)
    .map((t) => `${line(t)}, ${como(t)}, ${hace(t.finishedAt!)}`)
  const ultimo = last.length ? ` Lo último: ${last.join('; ')}.` : ''
  if (!running.length && !queued.length && waiting) return `Nadie está trabajando: hay algo parado esperando el visto bueno de la persona. Díselo.${ultimo}`
  if (!running.length && !queued.length) return (jobs > 0 ? 'El orquestador está pensando el último encargo; aún no hay tareas en marcha.' : 'Nadie está trabajando ahora mismo.') + ultimo
  return [running.length ? `En marcha (sin terminar): ${running.slice(0, 8).join('; ')}.` : '', queued.length ? `En cola: ${queued.slice(0, 8).join('; ')}.` : ''].filter(Boolean).join(' ') + ultimo
}

/** La voz dice que se pone con algo o que lo pasa. Si no usó la herramienta, lo manda la llamada (no se pierde nada). */
export function promisesToSend(text: string): boolean {
  return /(?<!\p{L})(anotad[oa]s?|apuntad[oa]s?|me pongo|nos ponemos|(ya )?(me encargo|lo encargo)|lo (anoto|apunto|preparo|mando|env[íi]o)|se lo (paso|digo|mando|encargo)|(le|se lo) (digo|paso|mando|pido) a|on it|i'?ll (get|pass|note|start|have)|noted|je m'en occupe|vou (passar|pedir|cuidar))(?!\p{L})/iu.test(text)
}

/** La voz dice que no ha entendido o pide que se lo repitan. */
export function asksAgain(text: string): boolean {
  return /no (te|le|lo) (he|he podido) (entendido|entender|o[íi]do)|no (te )?(entiendo|entend[íi])|(repet|rep[íi]te)\p{L}*|(didn'?t|don'?t) (quite )?(understand|get|catch)|(say|repeat) that again|could you repeat|n[ãa]o entendi|pas compris|r[ée]p[ée]ter|没听懂|再说一遍|समझ नहीं/iu.test(text)
}

/** Una frase entera que solo pide perdón, dice que no entendió o pide que se repita (sin preguntar nada concreto). */
const EMPTY_ASK = [
  /^(lo siento|perd[oó]n|perdona|disculpa|sorry|desculpe?|d[ée]sol[ée]e?)( mucho)?$/iu,
  /^(((lo siento|perd[oó]n|perdona|disculpa|sorry|desculpe?|d[ée]sol[ée]e?),? (pero )?)?)(no (te |le |lo )?(he |he podido |pude )?(entendido|entender|entiendo|entend[íi])( muy)?( bien| del todo)?( (tu|el|la|ese|esa|lo) .{0,25})?|i (didn'?t|don'?t|did not|do not) (quite )?(understand|get|catch)( (you|that|it|what you said))?|n[ãa]o (te )?entendi( bem)?|je n'ai pas (bien )?compris|(我)?没(太)?(听|看)?(懂|明白)|(मैं )?.{0,12}समझ नहीं.{0,12})$/iu,
  /^(por favor,? )?((me )?(lo )?(puedes|podr[íi]as|puede) )?(repet[íi]r(me)?(lo)?|rep[íi]te(me)?(lo)?|dec[íi]r(me)?lo (otra vez|de nuevo))( (el mensaje|la frase|la pregunta|esa parte|eso|esto))?( (en|con|de|por) .{1,40})?$/iu,
  /^((can|could) you )?(please )?(repeat|say) (that|it)( .{1,30})?$/iu,
  /^((voc[êe] )?pode )?repet(ir|e)( .{1,30})?$/iu,
  /^((pouvez-vous|peux-tu) )?r[ée]p[ée]ter( .{1,30})?$/iu,
  /^.{0,8}再说一(遍|次).{0,4}$/u,
  /^.{0,25}(दोहरा|फिर से (कह|बोल)).{0,20}$/u
]

/**
 * Una respuesta que SOLO dice «no te he entendido, repítemelo»: no le sirve de nada a quien escribió. Más estrecha que
 * asksAgain (que es para la llamada): con una pregunta concreta («¿el de ventas o el de compras?») ya no cuenta.
 */
export function onlyAsksAgain(text: string): boolean {
  const parts = text
    .split(/[.?!¿¡。？！।\n]+/u)
    .map((p) => p.replace(/^[\s,;:*_"«»]+|[\s,;:*_"«»]+$/gu, ''))
    .filter(Boolean)
  return parts.length > 0 && parts.length <= 4 && parts.some((p) => EMPTY_ASK.slice(1).some((re) => re.test(p))) && parts.every((p) => EMPTY_ASK.some((re) => re.test(p)))
}

const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean)

const set = (s: string): Set<string> => new Set(words(s))

const NOISE = set('aja ajam mm mmm mmmm mhm hm hmm eh ehm em ah uh um umm oh')
/** Lo que Whisper se inventa con silencio o ruido (sale de los subtítulos con los que aprendió). */
const PHANTOM = /^\W*(subt[ií]tulos (realizados )?por .*|gracias por ver( el v[ií]deo)?|thanks for watching)\W*$/iu

/** No dice nada que mandar: un «ajá», un ruido o texto que nadie dijo. */
export function saysNothing(text: string): boolean {
  const w = words(text)
  return w.every((x) => NOISE.has(x)) || PHANTOM.test(text)
}

const BYE = set('cuelga cuelgo colgar cuelgue adios chao chau bye goodbye tchau adeus desliga desligar raccroche raccrocher 挂断 挂电话 再见 拜拜')
const BYE_REST = set('ok okay vale bueno pues ya esta gracias muchas nada mas eso es todo la el le o a os as llamada telefono por favor kywai puedes hasta luego manana and now the call please thanks thank you that all pode chamada obrigado obrigada au appel merci')
const BYE_PHRASES = /^\W*(?:(?:vale|ok|bueno|gracias)\W+)*(hasta (luego|mañana|pronto)|termina(r)? la llamada|(please )?hang up|end (the )?call|au revoir|até logo|फ़ोन रख दो|फोन रख दो|अलविदा)(\W+(kywai|gracias|merci|please))?\W*$/iu

/** «Cuelga», «adiós», «vale, gracias, hasta luego»…: se cuelga aquí, no es un mensaje para el equipo. */
export function wantsHangup(text: string): boolean {
  if (BYE_PHRASES.test(text)) return true
  const w = words(text)
  return w.length > 0 && w.length <= 7 && w.some((x) => BYE.has(x)) && w.every((x) => BYE.has(x) || BYE_REST.has(x))
}

const COMMANDS = new Set(BUILTIN_COMMANDS.map((c) => c.name))

/** «Barra arreglar el login…» es la orden «/arreglar el login…». Lo demás va al chat tal como se dijo. */
export function chatText(heard: string): string {
  const text = heard.replace(/\s+/g, ' ').trim()
  const m = /^(?:barra|slash)[ ,]+([\p{L}\p{N}-]+)[.,]?\s*(.*)$/iu.exec(text)
  const name = m?.[1].toLowerCase()
  return m && name && COMMANDS.has(name) ? `/${name} ${m[2]}`.trim() : text
}

const YES = set('si ok vale dale adelante claro yes sure sim oui 是 可以 好 हाँ हां')
const NO = set('no nao non 不 不行 नहीं')
const ALWAYS = set('siempre sempre toujours always 总是 हमेशा')
const ALLOW = set('permite permitelo permitido permitir permitela permitirlo autoriza autorizalo autorizado allow autorise 允许')
const DENY = set('deniega deniegalo denegar denegado deniegaselo deny refuse nega 拒绝')
const POLITE = set('por favor el la lo eso esta vez una un permiso dale le se con de acuerdo please it this that go ahead gracias pues bueno sesion para todo')
const PLAN_YES = /^\W*(?:(?:sí|si|vale|ok)\W+)?(aprueba|apruebo|apruébalo|apruebalo|aprobado|aprobar|approve|aprova|approuve)(\W+(el|the|o|le)?\W*plan)?\W*$/iu
const PLAN_NO = /^\W*(?:no\W+)?(descarta|descártalo|descartalo|rechaza|recházalo|rechazalo|reject|discard|rejeita|rejette)(\W+(el|the|o|le)?\W*plan)?\W*$/iu
const RESUME = /^\W*(reanuda|reanúdalo|reanudalo|resume|retoma|reprends)(\W+(la|el|the|it)?\W*(tarea|trabajo|task))?\W*$/iu

/**
 * Lo que se dice para resolver algo de «Te necesita», como al pulsar su botón. `needsAsk`: un «sí» o un «no» sueltos, que
 * solo valen si lo último que se ha leído es esa pregunta. null: es un mensaje para el orquestador.
 */
export function spokenDecision(text: string): { actions: string[]; needsAsk: boolean } | null {
  if (PLAN_YES.test(text)) return { actions: ['approve'], needsAsk: false }
  if (PLAN_NO.test(text)) return { actions: ['reject'], needsAsk: false }
  if (RESUME.test(text)) return { actions: ['resume'], needsAsk: false }
  const w = words(text)
  if (!w.length || w.length > 6) return null
  const has = (s: Set<string>): boolean => w.some((x) => s.has(x))
  if (!w.every((x) => [YES, NO, ALWAYS, ALLOW, DENY, POLITE].some((s) => s.has(x)))) return null
  const deny = has(DENY) || has(NO)
  const allow = has(ALLOW) || has(ALWAYS) || has(YES) || /\bdale permiso\b/i.test(text)
  if (deny && allow) return null // «sí, no»: no está claro
  if (deny) return { actions: ['perm-deny'], needsAsk: !has(DENY) }
  if (!allow) return null
  const explicit = has(ALLOW) || /\bdale permiso\b/i.test(text)
  return has(ALWAYS) ? { actions: ['perm-always', 'perm-session'], needsAsk: !explicit } : { actions: ['perm-once'], needsAsk: !explicit }
}

const DENIES = new Set(['perm-deny', 'reject', 'dismiss'])
const LASTING = new Set(['perm-session', 'perm-always'])

/**
 * La voz quiere resolver un aviso: ¿lo ha dicho la persona? «ask»: no está claro, y se lo pregunta la app. Un «sí» suelto
 * solo vale para lo que se le acaba de leer (`asked`), y una orden clara, si no hay duda de cuál es (`only`).
 */
export function mayResolve(heard: string, action: string, asked: boolean, only: boolean): 'yes' | 'no' | 'ask' {
  const d = spokenDecision(heard)
  if (!d) return 'ask'
  if (d.actions.some((a) => DENIES.has(a)) !== DENIES.has(action)) return 'no'
  if (LASTING.has(action) && !d.actions.includes(action)) return 'no'
  return asked || (only && !d.needsAsk && d.actions.includes(action)) ? 'yes' : 'ask'
}

/** Lo que se lee de un mensaje: sin Markdown, con sus preguntas y sin pasar de CALL_READ_MAX. */
export function callText(markdown: string, o: { questions?: ChatQuestions; more: string; empty: string; or: string }): string {
  const asks = o.questions && !o.questions.answered ? o.questions.items.map((q) => `${q.question} ${q.options.map((x) => x.label).join(', ').replace(/, ([^,]*)$/, ` ${o.or} $1`)}.`) : []
  const body = [spokenText(markdown), ...asks.map(spokenText)].filter(Boolean).join('\n')
  if (!body) return o.empty
  if (body.length <= CALL_READ_MAX) return body
  let out = ''
  for (const c of speechChunks(body.slice(0, READ_ALOUD_MAX))) {
    if (out && out.length + c.length > CALL_READ_MAX) break
    out = out ? `${out} ${c}` : c
  }
  return `${out} ${o.more}`
}
