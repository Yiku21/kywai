import { balancedObject } from './agents/codex'
import { tr } from '@shared/i18n'
import { droppedQuestions, normalizeQuestions } from '@shared/agentQuestions'
import { cleanHiloTitle, parseFuera, parsePlanHilos, parseProposedHilos, parseToHilo, type PlanFuera, type PlanHilo, type PlanToHilo, type ProposedHilo } from '@shared/hilos'
import type { AgentQuestion } from '@shared/types'
import { parseSpec } from './espec'
import { RESULT_RULE, RESULT_TAG } from './resultRef'

/**
 * First balanced {...} that parses as JSON and looks like a plan (fenced ```json blocks first). With `keys`, the
 * first one that has any of those keys instead (for other JSON answers, like the chat titles).
 */
export function extractJsonObject(text: string, keys: string[] = ['reply', 'tasks']): Record<string, unknown> | null {
  const sources: string[] = []
  const fence = /```(?:json)?\s*([\s\S]*?)```/gi
  let m: RegExpExecArray | null
  while ((m = fence.exec(text))) sources.push(m[1])
  sources.push(text)
  for (const src of sources) {
    let idx = src.indexOf('{')
    let attempts = 0
    while (idx >= 0 && attempts++ < 200) {
      const candidate = balancedObject(src, idx)
      if (candidate) {
        try {
          const o = JSON.parse(candidate) as unknown
          if (o && typeof o === 'object' && !Array.isArray(o)) {
            const r = o as Record<string, unknown>
            if (keys.some((k) => k in r)) return r
          }
        } catch {
          /* keep scanning */
        }
      }
      idx = src.indexOf('{', idx + 1)
    }
  }
  return null
}

/** Lo mínimo de una tarea planificada que necesita streamlinePlan. */
export interface PlanItem {
  key: string
  title: string
  description: string
  agentId: string
  difficulty: 'easy' | 'medium' | 'hard'
  dependsOn: string[]
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

/** El usuario pidió expresamente que otro agente revise el trabajo («con revisión», «segunda opinión»…). */
export function wantsReview(userText: string): boolean {
  return /\bcon revision\b|que otro( agente)? (lo |la |le )?revise|segunda opinion|hazle una revision|haz una revision|revisalo (despues|al final)|y (luego|despues) (revisa|audita)/.test(
    fold(userText)
  )
}

/** El usuario no quiere que nadie compruebe el resultado («sin revisión», «sin verificar»): se salta el verificador. */
export function wantsNoReview(userText: string): boolean {
  return /\bsin (revision|revisar|verificar|verificacion|comprobar|comprobacion)\b|no (lo|la) (revises|verifiques|compruebes)/.test(fold(userText))
}

/** Revisiones, auditorías, validaciones y correcciones de lo que hizo otra tarea del mismo plan. */
const REVIEW_TITLE = /^(revis|audit|valid|verific|comprob|probar\b|testear|qa\b|control de calidad|correg|corrig|arregl|cerrar|cierre|pulir|repas)/
/** Tareas de diseñar antes de construir. */
const DESIGN_TITLE = /^(disen|arquitect|planific|contrato|especific|definir (la |el |los )?(arquitectura|estructura|api|contrato|esquema))/

/**
 * Plan más rápido. Encadenar tareas hace esperar y cada agente vuelve a leerlo todo desde cero, así que:
 * 1. Sin revisiones, validaciones ni correcciones encadenadas que el usuario no pidió: quien hace el trabajo
 *    ya lo prueba.
 * 2. Un «diseño» del que solo depende una tarea se junta con esa tarea: diseñar aparte solo sirve si luego
 *    construyen varios agentes a la vez. Solo con los filtros antiguos: si quien coordina lee y decide, su reparto
 *    se respeta («Diseñar la tienda y el pago» para uno e «Integrar» para otro es a propósito).
 * 3. Las revisiones que sí se piden usan el modelo normal, no el más potente.
 * Devuelve el plan y qué se cambió (para el registro).
 */
export function streamlinePlan<T extends PlanItem>(items: T[], userText: string, coordinatorDecides = false): { tasks: T[]; changes: string[] } {
  const changes: string[] = []
  let tasks = items.map((t) => ({ ...t, dependsOn: [...t.dependsOn] }))
  const isReview = (t: T): boolean => t.dependsOn.length > 0 && REVIEW_TITLE.test(fold(t.title))

  // `coordinatorDecides` («el orquestador lee»): una revisión que puso quien coordina es porque leyó que se pedía; no
  // se le quita por no encontrar la palabra «revisión» en el mensaje.
  if (!coordinatorDecides && !wantsReview(userText)) {
    const dropped = new Map<string, string[]>()
    for (const t of tasks) {
      if (!isReview(t)) continue
      dropped.set(t.key, t.dependsOn)
      changes.push(`sin «${t.title}» (revisión no pedida)`)
    }
    if (dropped.size) {
      // Quien dependía de una tarea quitada pasa a depender de lo que dependía esa.
      const expand = (keys: string[], seen = new Set<string>()): string[] =>
        keys.flatMap((k) => {
          if (seen.has(k)) return []
          seen.add(k)
          return dropped.has(k) ? expand(dropped.get(k)!, seen) : [k]
        })
      tasks = tasks.filter((t) => !dropped.has(t.key))
      for (const t of tasks) t.dependsOn = [...new Set(expand(t.dependsOn))]
    }
  }

  // Con quien coordina leyendo y decidiendo (lo normal), el reparto es suyo: si dio «Diseñar la tienda y el pago» a
  // un agente y «Integrar» a otro, es a propósito, y kywai no lo junta por cómo empieza el título.
  for (const d of coordinatorDecides ? [] : [...tasks]) {
    if (!DESIGN_TITLE.test(fold(d.title))) continue

    const dependents = tasks.filter((t) => t.dependsOn.includes(d.key))
    if (dependents.length !== 1) continue
    const impl = dependents[0]
    impl.description = `Antes de construir, ${d.title.charAt(0).toLowerCase()}${d.title.slice(1)}:\n${d.description}\n\nDespués:\n${impl.description}`
    impl.dependsOn = [...new Set([...impl.dependsOn.filter((k) => k !== d.key), ...d.dependsOn])]
    if (d.difficulty === 'hard') impl.difficulty = 'hard'
    tasks = tasks.filter((t) => t.key !== d.key)
    changes.push(`«${d.title}» lo hace quien construye («${impl.title}»)`)
  }

  for (const t of tasks) {
    if (isReview(t) && t.difficulty === 'hard') {
      t.difficulty = 'medium'
      changes.push(`«${t.title}» con el modelo normal`)
    }
  }
  return { tasks, changes }
}

/** El usuario pide expresamente que trabajen varios agentes a la vez («en equipo», «en paralelo»…). */
export function wantsTeam(userText: string): boolean {
  return /\ben equipo\b|\ben paralelo\b|varios agentes|todo el equipo|repart(e|id|anlo|elo)( el trabajo)? entre/.test(fold(userText))
}

/**
 * El usuario pide el equipo completo con palabras («a fondo», «en equipo», «repártelo»…): vale como el selector
 * «Equipo a fondo» (15 dic 2026: escribirlo no repartía nada). Desde el mismo día el plan reparte aunque no
 * lo diga (teamPlanRule(false)); esto solo sube el esfuerzo y salta el triaje.
 */
export function wantsFullTeam(userText: string): boolean {
  if (wantsSolo(userText)) return false
  return wantsTeam(userText) || /\ba fondo\b|\breparte(lo|la|los|las)?\b|\brepartir(lo|la|los|las)?\b|\bin depth\b|\bas a team\b/.test(fold(userText))
}

/** El usuario pide que lo haga un solo agente. */
export function wantsSolo(userText: string): boolean {
  return /\bun solo agente\b|\bsin repartir\b|no (lo )?repartas|\b(hazlo|que lo haga) solo (codex|claude|gemini)\b/.test(fold(userText))
}

/**
 * El usuario pide que lo haga quien coordina, él mismo («hazlo tú solo», «encárgate tú», «tú mismo»): no se le pasa a
 * otro agente (15 dic 2026: «hazlo tú solo: crea un script…» se lo llevó Gemini).
 */
export function wantsSelf(userText: string): boolean {
  return /\b(hazlo|hazla|hazlos|hazme(lo|la)?|encargate|ocupate|mira(lo)?|dimelo|hacelo) tu\b|\btu (mismo|misma|solo|sola)\b|\bdo it yourself\b|\byou do it\b/.test(fold(userText))
}

/** El usuario quiere dos versiones del mismo trabajo para elegir («a dos manos», «dos opciones», «dos propuestas»…). */
export function wantsTwoHands(userText: string): boolean {
  return /\ba dos manos\b|\b(dos|varias|2) (opciones|versiones|propuestas|alternativas)\b|\bbest[- ]of\b/.test(fold(userText))
}

/** Tareas de un plan normal y de una investigación amplia (una tarea por elemento + una para juntar). */
export const MAX_PLAN_TASKS = 6
export const MAX_WIDE_TASKS = 25
/** Desde cuántos elementos parecidos merece la pena repartirlos uno por agente. */
export const WIDE_MIN_ITEMS = 7

/**
 * Investigación amplia (20 nov 2026; idea de Manus Wide Research): la petición pide lo mismo para muchos elementos
 * independientes («investiga estas 20 empresas», «revisa cada una de estas webs», una lista de 10 o más líneas).
 */
export function wantsWide(userText: string): boolean {
  const f = fold(userText)
  if (/\b(investigacion|busqueda|analisis) amplia\b|\bwide research\b|\buno por agente\b|\buna por agente\b|\ben lote\b|\buna tarea por (fila|elemento|cada)\b/.test(f)) return true
  const many = /\b(\d{1,3}) (?:[a-z]+ )?(empresas|companias|webs|paginas|sitios|competidores|rivales|productos|articulos|candidatos|ciudades|apps|aplicaciones|herramientas|marcas|personas|libros|papers|repos|repositorios|proveedores|clientes|perfiles|cuentas|videos|canales|universidades|hoteles|restaurantes|startups|modelos|negocios|tiendas|comercios|locales|clinicas|consultas|despachos|agencias|academias|escuelas|gimnasios|bares|cafeterias|inmobiliarias|talleres|peluquerias|dentistas|abogados|leads|contactos|prospectos|emails|correos|fichas|landings|anuncios|posts|publicaciones|filas)\b/.exec(f)
  if (many && Number(many[1]) >= WIDE_MIN_ITEMS) return true
  // Una lista pegada: 7 o más líneas que empiezan por viñeta, número o enlace.
  const items = userText.split('\n').filter((l) => /^\s*([-*•]|\d{1,3}[.)]|https?:\/\/)\s*\S/.test(l))
  return items.length >= WIDE_MIN_ITEMS
}

/**
 * ¿El plan tiene la forma de una investigación amplia o de un lote? Muchas tareas iguales sin dependencias y, como
 * mucho, una que las junta. O, si la lista aún no existe («busca 30 negocios sin web y hazle una a cada uno»), una
 * primera tarea que la prepara, una por elemento que solo depende de ella y, como mucho, una que lo junta todo.
 */
export function isWidePlan(raw: unknown[]): boolean {
  if (raw.length <= MAX_PLAN_TASKS) return false
  const tasks = raw.filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
  const deps = (t: Record<string, unknown>): string[] => (Array.isArray(t.dependsOn) ? t.dependsOn.map(String) : [])
  const withDeps = tasks.filter((t) => deps(t).length > 0)
  if (withDeps.length <= 1 && tasks.length - withDeps.length >= WIDE_MIN_ITEMS) return true
  // Lote con la lista por preparar: una sola tarea sin dependencias, de la que cuelgan todas las de cada elemento.
  const roots = tasks.filter((t) => !deps(t).length)
  if (roots.length !== 1) return false
  const root = String(roots[0].key ?? '')
  if (!root) return false
  const items = withDeps.filter((t) => deps(t).length === 1 && deps(t)[0] === root)
  return items.length >= WIDE_MIN_ITEMS && withDeps.length - items.length <= 1
}

/**
 * Cuántas tareas del plan se aceptan: 6, o hasta 25 si tiene la forma de un lote (muchas tareas iguales e
 * independientes). Desde la 1.48.0 no hace falta que el usuario lo pida con palabras («en lote», «uno por agente»):
 * si el coordinador repartió por su cuenta 10 vídeos en 10 tareas, se aceptan las 10. `wide` ya no cambia nada.
 */
export function planTaskLimit(raw: unknown[], _wide?: boolean): number {
  return isWidePlan(raw) ? MAX_WIDE_TASKS : MAX_PLAN_TASKS
}

/** El usuario quiere una sola versión («a una mano», «una sola versión»). */
export function wantsOneHand(userText: string): boolean {
  return /\ba una mano\b|\b(una sola|solo una) (opcion|version|propuesta)\b|\bsin (opciones|alternativas)\b/.test(fold(userText))
}

/** Lo que hace falta saber de un agente para repartir «a dos manos». */
export interface HandAgent {
  id: string
  name: string
  /** Familia (claude, codex, gemini…): las dos manos y el juez son de familias distintas. */
  provider: string
  /** No puede leer ni crear archivos: no sirve de mano ni de juez. */
  textOnly?: boolean
  /** Modelo local: demasiado lento para esto. */
  local?: boolean
}

/** Una tarea planificada con lo que necesita twoHandsPlan. */
export interface HandTask extends PlanItem {
  deliverable: 'file' | 'text'
  acceptance: string
  files: string[]
  continues: boolean
}

export const WINNER_RE = /\b(?:GANA|WINNER|WINS)\s*:\s*\**\s*(?:OPCI[OÓ]N\s+|OPTION\s+)?([AB])\b/i

/**
 * «A dos manos»: el usuario lo pidió y el plan es una sola tarea con archivos → otro agente de otra familia hace la
 * misma tarea por su cuenta en su carpeta (opcion-a/ y opcion-b/ bajo baseDir) y un tercero de otra familia abre
 * las dos, las compara contra la petición y dice cuál gana. Es el único método que sube el techo de calidad de forma
 * consistente en lo que depende del gusto. Si no aplica (no se pidió, continuación, solo texto, no hay otro agente),
 * devuelve el plan tal cual. Los agentes llegan en orden de preferencia.
 */
export function twoHandsPlan<T extends HandTask>(tasks: T[], userText: string, agents: HandAgent[], baseDir: string): { tasks: T[]; change?: string } {
  if (!wantsTwoHands(userText) || wantsOneHand(userText) || tasks.length !== 1) return { tasks }
  const a = tasks[0]
  if (a.deliverable !== 'file' || a.continues) return { tasks }
  const author = agents.find((x) => x.id === a.agentId)
  if (!author) return { tasks }
  const fits = (x: HandAgent): boolean => !x.textOnly && !x.local
  const b = agents.find((x) => x.id !== author.id && x.provider !== author.provider && fits(x))
  if (!b) return { tasks, change: `«${a.title}» no puede ir a dos manos: hace falta otro agente de otra familia disponible` }
  const judge = agents.find((x) => x.provider !== author.provider && x.provider !== b.provider && fits(x)) ?? author
  const dirA = `${baseDir}opcion-a/`
  const dirB = `${baseDir}opcion-b/`
  const note = (dir: string, other: string): string =>
    `\n\nEsta tarea va «a dos manos»: ${other} hace la misma tarea por su cuenta y después un tercer agente compara las dos contra la petición. Crea TODO dentro de ${dir} (nada fuera de esa carpeta) y no mires ni toques la carpeta de la otra opción. Hazla lo mejor que sepas: es tu versión completa, no un borrador.`
  const handA: T = { ...a, title: `${a.title} (opción A)`, description: `${a.description}${note(dirA, b.name)}`, files: [dirA] }
  const handB: T = { ...a, key: `${a.key}-b`, agentId: b.id, title: `${a.title} (opción B)`, description: `${a.description}${note(dirB, author.name)}`, files: [dirB] }
  const judgeTask: T = {
    ...a,
    key: `${a.key}-juez`,
    title: tr('Elegir la mejor opción de «{title}»', { title: a.title }),
    agentId: judge.id,
    difficulty: 'medium',
    dependsOn: [handA.key, handB.key],
    deliverable: 'text',
    files: [],
    continues: false,
    acceptance: 'El veredicto empieza con «GANA: A» o «GANA: B» y se apoya en lo visto en las dos carpetas',
    description: [
      `Dos agentes han hecho por separado la tarea «${a.title}» para esta petición del usuario: la opción A en ${dirA} (de ${author.name}) y la opción B en ${dirB} (de ${b.name}). Tú eliges cuál es mejor.`,
      `Abre las dos carpetas y pruébalas de verdad (si es una web o una app, ábrela o ejecútala; si no puedes, lee el código con cuidado). Valora en este orden: 1) fidelidad a lo que pidió el usuario (nada que falte ni que sobre), 2) que funcione sin errores, 3) calidad visual y de uso, 4) limpieza y claridad del código. Para no favorecer a la que miras primero, compáralas en los dos órdenes (A frente a B y B frente a A) y quédate con el veredicto que se mantenga.`,
      `Responde empezando con «GANA: A» o «GANA: B» y, debajo, en 5 a 10 líneas: por qué gana, qué tiene mejor la otra y qué cambiarías de la ganadora. No cambies ningún archivo.`,
      judge.id === author.id ? 'Tú hiciste la opción A: sé especialmente exigente con ella.' : ''
    ]
      .filter(Boolean)
      .join('\n\n')
  }
  return { tasks: [handA, handB, judgeTask], change: `«${a.title}» a dos manos: ${author.name} (A) y ${b.name} (B); ${judge.name} elige` }
}

/** Cuánto del texto del coordinador se le devuelve para que lo pase al formato pedido. */
const REPAIR_KEEP = 24_000

/** Hasta cuánto mide un mensaje que pasa por el triaje (más largo suele ser un encargo de trabajo). */
const TRIAGE_MAX = 600
/**
 * Palabras que piden hacer o producir algo (crear, cambiar, publicar, un informe, un vídeo…): esos mensajes van
 * directos al plan completo, sin gastar la llamada del triaje. Solo formas de pedir («crea», «hazme», «arréglalo»),
 * no las de preguntar («¿cómo arreglo…?», «¿qué puedo hacer?»): esas las decide el triaje.
 */
const DO_WORDS =
  /(?<![\p{L}\p{N}])(cr[eé]a(me|lo|la|los|las|r)?|crear\p{L}*|haz(me|lo|la|los|las)?|h[aá]z(me|lo|la)\p{L}*|escr[ií]be\p{L}*|escribir|redact[ae]\p{L}*|gener[ae](me|lo|la|r)?|arr[eé]gla\p{L}*|corr[ií]ge\p{L}*|cambia(lo|la|r)?|c[aá]mbia(lo|la)\p{L}*|añ[aá]de\p{L}*|agr[eé]ga\p{L}*|inst[aá]la(lo|la|r)?|desinst[aá]la\p{L}*|despli[eé]ga\p{L}*|desplegar|s[uú]be(lo|la|me)?|publ[ií]ca(lo|la|r)?|b[oó]rra(lo|la|r)?|elim[ií]na(lo|la|r)?|qu[ií]ta(lo|la|r)?|ed[ií]ta(lo|la|r)?|constr[uú]ye\p{L}*|implem[eé]nta\p{L}*|dis[eé]ña(me|lo|la|r)?|dib[uú]ja(me|lo|la|r)?|informe|reporte|anal[ií]za(lo|la|r)?|aud[ií]ta(lo|la|r)?|invest[ií]ga(lo|la|r)?|env[ií]a(lo|la|le|r)?|m[aá]nda(lo|la|le|r)?|desc[aá]rga(lo|la|r)?|ej[eé]cuta(lo|la|r)?|gui[oó]n(es)?|v[ií]deos?|reels?|logos?|make|create|build|write|fix|install|deploy|implement|generate|draw|design|report|analy[sz]e|cria|fa[çc]a|cr[ée]e|fais)(?![\p{L}\p{N}])/iu
/** Quiere ver o recibir un archivo («dame el PDF», «ábreme la imagen»): solo el plan lo adjunta al chat. */
const FILE_ASK = /(?<![\p{L}\p{N}])(d[aá]me|p[aá]same|ens[eé]ñame|mu[eé]strame|[aá]breme|abre|adjunta\p{L}*|give me|show me|send me)(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])(archivos?|pdf|documentos?|im[aá]gen(es)?|carpetas?|capturas?|files?|images?)(?![\p{L}\p{N}])/iu
/**
 * Piden rehacer o corregir algo que el equipo ya entregó («otra versión», «está mal», «no tiene calidad», «otra vez»):
 * hay que volver a hacerlo de verdad, así que van al plan. Sin esto, «está mal, tiene varias patas» acababa en la
 * respuesta al momento, que solo escribe texto, y el coordinador decía «aquí tienes otra versión» sin dibujar nada.
 */
export const REDO_WORDS =
  /(?<![\p{L}\p{N}])(otra versi[oó]n|otras? (imagen|imágenes|foto|opci[oó]n)|otra vez|de nuevo|rehaz\p{L}*|rehacer\p{L}*|rep[ií]te\p{L}*|repetir\p{L}*|vuelve a|no tiene calidad|mala calidad|poca calidad|est[aá] mal|sale mal|qued[oó] mal|mejor[aá]la|mej[oó]ra(la|lo)|another (one|version)|again|redo|try again|bad quality|low quality)(?![\p{L}\p{N}])/iu
/** Piden trabajo a fondo: siempre el flujo completo, con plan y revisión. */
export const DEEP_WORDS = /\b(a fondo|en profundidad|con detalle|detalladamente|minucios\p{L}*|modo calidad|con revisi[oó]n|in depth|thorough\p{L}*)\b/iu
/** «Ya», «hazlo», «sigue»: retoman un trabajo en marcha, así que van al plan. */
export const CONTINUE_ONLY = /^(ya|ya est[aá]|listo|hecho|hazlo|dale|adelante|sigue|contin[uú]a|go ahead|do it|done)[\s!.¡]*$/iu
/** Así empieza una pregunta. */
const QUESTION_START =
  /^(?:¿|(?:qu[eé]|c[oó]mo|cu[aá]l(es)?|cu[aá]nt[oa]s?|por qu[eé]|qui[eé]n(es)?|cu[aá]ndo|d[oó]nde|sabes|puedes|what|how|why|who|when|where|which|is|are|do|does|can))(?![\p{L}\p{N}])/iu

/** Un enlace a una web («https://…», «www.…»). */
const WEB_LINK = /\bhttps?:\/\/[^\s]+|(?<![\p{L}\p{N}@.])www\.[\p{L}\p{N}-]+\.[\p{L}]{2,}/iu

export function hasWebLink(text: string): boolean {
  return WEB_LINK.test(text)
}

/**
 * Vía de un mensaje antes de gastar ninguna llamada:
 * - 'full': plan completo (pide hacer algo, «a fondo», una orden /…, un archivo adjunto que no es imagen, muy largo).
 * - 'look': trae capturas y pregunta por ellas, o trae un enlace → un agente que puede mirarlo (ve imágenes, abre la
 *   web) lo mira y responde, sin plan. Con un enlace, la respuesta al momento contestaba «no tengo acceso a URLs»
 *   (23 nov, Hermes con orkas.ai): no se le pregunta, se mira.
 * - 'triage': lo decide quien coordina en una llamada corta (responde él, lo mira un agente o planifica).
 * El usuario puede forzar el flujo completo con «a fondo».
 */
export function routeMessage(text: string, att: { images: number; others: number } = { images: 0, others: 0 }): 'triage' | 'look' | 'full' {
  const t = text.trim()
  if (!t || att.others > 0 || t.length > TRIAGE_MAX) return 'full'
  if (/^[/@#]/.test(t) || CONTINUE_ONLY.test(t) || DEEP_WORDS.test(t) || DO_WORDS.test(t) || REDO_WORDS.test(t) || FILE_ASK.test(t)) return 'full'
  if (att.images > 0) return QUESTION_START.test(t) || /\?\s*$/.test(t) || t.length <= 160 ? 'look' : 'full'
  if (hasWebLink(t)) return 'look'
  return 'triage'
}

/** El mensaje sin mayúsculas, tildes, signos ni emojis: «¿Estás?» → «estas». */
function bare(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const HELLO = /^(hola+|ola+|buenas|buenos dias|buenas (tardes|noches)|hey+|hi+|hello|holi|que tal|q tal|hola que tal|hola q tal)( hermes| kywai)?$/
const THERE =
  /^((hola|hey|oye|ola|buenas) )?(estas|estas ahi|sigues ahi|sigues|hay alguien|me oyes|me escuchas|me lees|ping|are you there|you there|u there|still there)( hermes| kywai)?$/
const HOW = /^((hola|hey|oye|ola|buenas) )?(como estas|como estas tu|que tal estas|como vas|como andas|como te va|como va todo|todo bien|how are you|how are you doing|how s it going)( hermes| kywai)?$/
const THANKS = /^((muchas|mil) )?(gracias+|grax|thanks|thank you|thx|ty)( (hermes|kywai|crack|de verdad))?$/

/**
 * Respuesta al instante, sin llamar a ningún modelo, para lo que no necesita pensar: un saludo, «¿estás?» o «gracias»
 * (con o sin tildes y signos). Pasar por el coordinador costaba de 7 a 15 s por un «estas» (22 nov). null si el
 * mensaje dice algo más.
 */
export function instantReply(text: string): 'hello' | 'there' | 'how' | 'thanks' | null {
  const t = text.trim()
  if (!t || t.length > 40) return null
  const b = bare(t)
  if (!b) return null
  if (THERE.test(b)) return 'there'
  if (HOW.test(b)) return 'how'
  if (HELLO.test(b)) return 'hello'
  if (THANKS.test(b)) return 'thanks'
  return null
}

/**
 * Mensaje muy corto de charla (unas pocas palabras, sin pedir nada): su triaje lleva un encargo reducido, sin memoria,
 * manual ni tabla de lo que puede hacer el equipo, y no espera a comprobarla. Lo que pregunta qué se puede hacer
 * («¿puedes hacer vídeos?») sigue con todo.
 */
export function isTinyMessage(text: string): boolean {
  const t = text.trim()
  if (!t || t.length > 40) return false
  const b = bare(t)
  if (!b || b.split(' ').length > 5) return false
  return !/(pued|puedo|se puede|hacer|haces|crea|video|imagen|foto|voz|musica|archivo|proyecto|memoria|recuerd|can you|make)/.test(b)
}

/** Avisa de algo que dará o pedirá después («te voy a pasar un PDF», «luego te mando…», «ahora te paso…»). */
const HEADS_UP =
  /(?<![\p{L}\p{N}])(te voy a ?\p{L}+|voy a (pasarte|mandarte|enviarte|darte|subirte|adjuntarte)|(luego|ahora|despu[eé]s|ma[ñn]ana|en un rato|enseguida) te (paso|mando|env[ií]o|doy|subo|adjunto|digo|explico)|i'?m (going|about) to (send|give|share|upload)|i'?ll (send|give|share|upload))(?![\p{L}\p{N}])/iu
/** Pide que confirme («¿de acuerdo?», «¿vale?», «¿ok?», «¿me entiendes?», «¿puedes?»), al final del mensaje. */
const ASKS_OK =
  /(?<![\p{L}\p{N}])(de acuerdo|vale|ok|okay|okey|s[ií]|bien|entendido|me entiendes|me explico|puedes|podr[ií]as|se puede|te parece|right|alright|can you|could you|sound good)\s*\?+\s*$/iu

/**
 * Pregunta o charla que no da todavía nada que hacer: una pregunta («¿qué es…?», «… ?») o un aviso de lo que vendrá
 * pidiendo que confirme («te voy a pasar un PDF para que lo pongas en la pizarra, ¿de acuerdo?»). Con un coordinador
 * lento (Hermes) también pasa por la respuesta al momento: si no, salía «Hermes prepara el plan» para contestar «sí,
 * mándamelo» (13 dic 2026). Lo que pide hacer algo ya («crea…», «arregla…») no cuenta.
 */
export function isPlainQuestion(text: string): boolean {
  const t = text.trim()
  if (!t || routeMessage(t) !== 'triage') return false
  if (HEADS_UP.test(t) || ASKS_OK.test(t)) return true
  return QUESTION_START.test(t) || /\?\s*$/.test(t)
}

/** Las palabras con las que quien coordina devuelve la petición: a un agente que mire, o al plan. */
export const NEEDS_PLAN = 'PLAN'
export const NEEDS_LOOK = 'MIRAR'
/** Trabajo profundo: quien coordina lo planifica con su modelo más potente y pensando a fondo (17 dic 2026). */
export const NEEDS_DEEP = 'PROFUNDO'

/** Una sola pieza pequeña: la hace un agente, sin el plan del equipo (unos 46.000 tokens). Lo decide quien coordina. */
export const NEEDS_SOLO = 'DIRECTO'

/**
 * Un encargo claro que un agente acaba entero en minutos: va a él sin el plan del equipo, y al acabar lo revisa otro como
 * siempre. El plan de una sola tarea eran 15 a 45 s para escribir lo que el mensaje ya decía (medido el 29 dic 2026).
 */
export const NEEDS_ONE = 'UNO'

/**
 * Un encargo claro con piezas que se hacen a la vez: el reparto lo escribe quien coordina en esta misma lectura (3 a 5 s),
 * sin el plan del equipo (15 a 45 s). Lo que piden las piezas entre sí ya lo dice el mensaje del usuario, que lo reciben
 * todos (29 dic 2026: «que se repartan las tareas conservando velocidad y calidad»).
 */
export const NEEDS_TEAM = 'EQUIPO'

/** Tope del contexto (memoria, manual) que acompaña al triaje: es una llamada corta. */
const TRIAGE_CONTEXT_MAX = 7000

/**
 * El encargo del triaje: quien coordina contesta él mismo lo que puede, manda a un agente lo que hay que mirar y
 * deja el plan para lo que hay que hacer. Sin fichas del equipo ni reglas del plan (eso es el plan, 40 000 letras).
 * `context`: memoria e instrucciones del proyecto y extractos del manual, si la pregunta va de kywai.
 */
export function triagePrompt(...args: Parameters<typeof triageParts>): string {
  return triageParts(...args).prompt
}

/** El mismo encargo, con cuántas letras del principio son iguales en todos los mensajes. */
export function triageParts(name: string, language: string, userText: string, history: string[], context: string[] = [], style = '', canLook = false, canSolo = false, pieces = 0, share = 1): { prompt: string; fixedChars: number } {
  let ctx = context.join('\n').trim()
  if (ctx.length > TRIAGE_CONTEXT_MAX) ctx = `${ctx.slice(0, TRIAGE_CONTEXT_MAX).trimEnd()}\n(…)`
  const answer = `Escribe directamente la respuesta en ${language}, sin JSON y sin comentar estas instrucciones${style ? `: ${style}` : '.'}`
  // Esto se paga en CADA mensaje, hasta en un «ok» (27 dic 2026: «responde solo prueba ok» gastaba unos 4.000 tokens):
  // cada regla, una vez y en pocas palabras. Lo que haga falta para trabajar va en el plan, no aquí.
  const fixed = [
    `Eres ${name}, quien coordina un equipo de agentes de IA en la aplicación kywai. Antes de nada decides cómo atender este mensaje, para que lo sencillo no espere al equipo:`,
    `1. RESPONDES TÚ, ya: lo que se contesta bien sin abrir archivos, sin ejecutar nada y sin encargar trabajo. Charla, conocimiento general, explicaciones, consejos, cuentas, la hora o la fecha (también de otra ciudad, desde «Ahora es…»), dudas de kywai que resuelve el manual de abajo, escribir, resumir o reescribir un texto corto que cabe en el chat (un correo que aún no se envía, un mensaje, una lista; no un script ni un archivo), y lo que pregunta de esta conversación o de lo que el equipo ya hizo. ${answer}`,
    canLook
      ? `2. LO MIRAS TÚ y respondes: hace falta algo que no tienes delante (archivos del proyecto, una web, un dato de hoy, un comando que solo lee), sin cambiar nada. Míralo ahora con tus herramientas, lo justo, y responde como en 1, sin anunciarlo. Si hace falta mucho más, «${NEEDS_PLAN}».`
      : `2. ${NEEDS_LOOK}: hace falta algo que no tienes delante (archivos del proyecto, una captura, una web, un dato de hoy), sin cambiar nada. Responde en una sola línea: «${NEEDS_LOOK}: qué mirar y qué contestar». Un agente lo mira y responde.`,
    `3. ${NEEDS_PLAN}: hay que hacer, crear, cambiar, instalar, publicar, enviar, programar, recordar o conectar algo (nunca le des los pasos a él); sigue un trabajo a medias; pide otra versión o corregir algo ya entregado («está mal», «otra»); quiere un archivo o algo visual (un logo, un diseño, una web); pide un informe, un análisis a fondo o una decisión importante; o una acción de kywai, aunque la pregunte (probar si sus agentes responden, qué se puede hacer aquí, sus equipos conectados, instalar un programa). Responde solo «${NEEDS_PLAN}».`,
    `4. ${NEEDS_DEEP}: como ${NEEDS_PLAN}, pero grande o importante: construir o rehacer algo muy grande (una app completa; un servicio con su página no lo es), investigar en profundidad, un fallo que nadie encuentra, una decisión con consecuencias. Responde solo «${NEEDS_DEEP}». Lo sencillo de hacer nunca es ${NEEDS_DEEP}.`,
    ...(canSolo
      ? [
          `5. ${NEEDS_ONE}: como ${NEEDS_PLAN}, pero está claro y es de una sola pieza: arreglar un fallo descrito, añadir una función, un script, una página. Otro lo revisa. Responde solo «${NEEDS_ONE}: título» (verbo y de 2 a 5 palabras).`,
          `6. ${NEEDS_SOLO}: como 5, pero mínimo y sin riesgo, sin revisar: un script sencillo, cambiar un texto o un color. Responde solo «${NEEDS_SOLO}».`,
          ...(pieces > 1
            ? [
                `7. ${NEEDS_TEAM}: como 5, pero tiene 2 o más piezas que se hacen a la vez en archivos distintos, sin esperarse (servidor y página; varios módulos): así acaba antes y no lo hace todo uno. Si encaja en 7, es 7: ni 3, ni 4, ni 5, aunque sea un servicio entero. Responde solo «${NEEDS_TEAM}: título» y debajo, de 2 a ${pieces} líneas${share > 1 ? ', la de más trabajo primero' : ' de peso parecido'} (junta lo pequeño), cada una «- pieza | sus archivos con ruta | qué hace y cómo encaja con las otras». Que ningún archivo se repita; la primera pieza lleva también lo común (package.json, README) y cada una, sus pruebas en su propio archivo.${share > 1 ? ` La primera la hará un agente que va unas ${String(share).replace('.', ',')} veces más rápido y el encargo no acaba hasta que acaba el último: cuenta las cosas que hay que hacer y dale a la primera la mayor parte (de cuatro parecidas, tres a la primera y una a la otra; nunca dos y dos). Cada cosa va siempre con sus pruebas.` : ''}`
              ]
            : []),
          `Ni 5${pieces > 1 ? ', 6 ni 7' : ' ni 6'}, sino ${NEEDS_PLAN}: encargos distintos, 7 o más elementos iguales, imágenes, claves, cuentas o dinero reales del usuario (programar algo con importes no lo es), enviar, publicar, instalar, conectar, repetir, seguir o corregir algo de antes, si pide equipo, un agente concreto o ver el plan, si falta un dato clave, o si dudas.`
        ]
      : []),
    `Si solo avisa de lo que te pasará después («te voy a pasar un PDF…, ¿de acuerdo?»), es 1: confirma y di qué necesitas. No es ${NEEDS_PLAN} hasta que llegue lo que anuncia. Salvo conectar algo o dar claves: ${NEEDS_PLAN} ya (van en un cuadro seguro).`,
    `Aquí solo escribes texto. Nunca digas «aquí tienes», «te dejo» o «te envío» una imagen, un vídeo o un archivo: si lo quiere, es ${NEEDS_PLAN}.`,
    `Que tú aquí no tengas terminal, GitHub ni herramientas no se contesta: el equipo sí. Hacerlo es ${NEEDS_PLAN}, también con un «sí» a lo que propusiste hacer.`,
    `Lee lo que venga sin tildes, con erratas o mal dictado por lo más probable («estas» es «¿estás?»; «Cloud», «Claude»), con la conversación reciente. Nunca contestes solo «no te he entendido» ni pidas que lo repita: responde a lo más probable o haz una pregunta concreta; si no puedes, ${NEEDS_PLAN}.`,
    // «No tengo información de eso», cuatro mensajes después de hablarlo (24 dic 2026).
    `Lo ya hablado o hecho, búscalo en «Conversación reciente» (trae también los otros hilos). No digas que no tienes información sin buscarlo ahí; si no está, no lo inventes: ${canLook ? 'míralo (2)' : NEEDS_LOOK} o pregunta algo concreto.`,
    // Sin esto, «traduceme al ingles: buenos dias» se contestaba en español (el modelo propio lo tomaba por charla en el idioma del usuario). Probado con Ornith: 28 de 28.
    `Si pide traducir algo o escribirlo en otro idioma, hazlo: tu respuesta es solo ese texto en el idioma pedido, sin el original ni comentarios. Si lo que hay que traducir es una pregunta, traduces la pregunta; no la contestas.`,
    canLook
      ? `No adivines lo que depende del proyecto: míralo (2). Ante la duda entre 2 y 3, elige 3. No cambies, crees ni borres nada.`
      : `No adivines lo que depende del proyecto si no está abajo: es ${NEEDS_LOOK}. Ante la duda entre 1 y 2, elige 2; entre 2 y 3, elige 3. No uses ninguna herramienta.`
  ]
  const now = [
    // Solo si hay algún resultado en la conversación: sin él, la regla solo alarga el encargo.
    ...(history.some((l) => l.includes(RESULT_TAG)) ? [RESULT_RULE] : []),
    ...(ctx ? ['', ctx] : []),
    ...(history.length ? ['', '## Conversación reciente', ...history] : []),
    '',
    '## Mensaje del usuario',
    userText.trim()
  ]
  // Lo de arriba es igual en todos los mensajes: el modelo lo reutiliza de su caché (agents/encargoFijo.ts).
  const head = `${fixed.join('\n')}\n`
  return { prompt: head + now.join('\n'), fixedChars: head.length }
}

/** Lo que decidió el triaje: su respuesta para el usuario, qué tiene que mirar un agente, o planificar. */
export type TriageResult = { kind: 'answer'; text: string } | { kind: 'look'; note: string } | { kind: 'plan'; deep?: boolean } | { kind: 'solo'; title?: string; review?: boolean } | { kind: 'team'; title: string; pieces: TeamPiece[] }

export interface TeamPiece { name: string; files: string[]; what: string }

/** La comprobación de un «PLAN» (triageWith). Probado el 29 dic 2026: 28 de 28, reparte lo de programar y deja al plan lo demás. */
export function secondLook(pieces: number): string {
  return `## Segunda lectura\nAntes elegiste ${NEEDS_PLAN} para este mensaje, y ese plan tarda medio minuto. Compruébalo una vez: ¿es un solo encargo claro de programar, con 2 o más piezas en archivos distintos, y sin usar cuentas, claves ni dinero reales del usuario, publicar, enviar ni seguir algo de antes? Si es así, responde como en 7 (${NEEDS_TEAM} y sus piezas, de 2 a ${pieces}). Si no, o si le falta un dato clave, responde solo «${NEEDS_PLAN}».`
}

/** «EQUIPO: título» y sus piezas. null si no llega a dos piezas con sus archivos o dos comparten alguno: al plan. */
export function teamPieces(text: string): { title: string; pieces: TeamPiece[] } | null {
  const m = /(?:^|\n)\W*EQUIPO\b\s*\**\s*:\s*([^\n]{1,120})\n([\s\S]*)$/.exec(text)
  if (!m) return null
  const clean = (x: string): string => x.replace(/[*«»"`]+/g, '').trim()
  const pieces = m[2].split('\n').flatMap((l) => {
    const p = /^\s*(?:[-•*]|\d+[.)])\s+(.+)$/.exec(l)?.[1].split('|').map((x) => x.trim())
    if (!p || p.length < 3) return []
    const files = p[1].split(/[,;]|\s+y\s+/).map(clean).filter((f) => f && !/\s/.test(f))
    return files.length && clean(p[0]) ? [{ name: clean(p[0]).slice(0, 90), files, what: p.slice(2).join('|').trim() }] : []
  })
  const all = pieces.flatMap((p) => p.files)
  if (pieces.length < 2 || pieces.length > 4 || new Set(all).size !== all.length) return null
  return { title: clean(m[1]), pieces }
}

/**
 * La respuesta dice que entrega algo («aquí tienes otra versión», «te dejo la imagen», «here's the file»). La respuesta
 * al momento solo es texto, así que no lleva nada adjunto: eso iría al plan, que sí lo hace y lo adjunta.
 */
const CLAIMS_DELIVERY =
  /(aqu[ií] (tienes|te dejo|va|est[aá])|te (dejo|paso|adjunto|env[ií]o|mando)|(he|ya) (generado|creado|dibujado|hecho|adjuntado)|here('s| is| are)|i('ve| have) (made|created|generated|drawn|attached))[^.\n]{0,40}(im[aá]gen(es)?|fotos?|versi[oó]n|archivos?|v[ií]deos?|pdf|documentos?|dibujos?|ilustraci[oó]n|images?|photos?|pictures?|version|files?|videos?|drawing)/iu

export function claimsDelivery(text: string): boolean {
  return CLAIMS_DELIVERY.test(text)
}

/** La respuesta al momento dice que no puede entrar en la web («no tengo acceso a URLs», «can't browse»). */
const CLAIMS_NO_WEB =
  /(no (tengo|dispongo de) acceso a (internet|la web|urls?|enlaces|p[aá]ginas|sitios)|no puedo (abrir|acceder a|visitar|navegar|ver) (ese |el |este |esa |la |esta )?(enlace|link|url|web|p[aá]gina|sitio|internet)|sin acceso a (internet|la web)|(don'?t|do not|cannot|can'?t) (have )?(access|browse|open|visit)( to)? (the )?(internet|web|urls?|links?|websites?|that (link|page|site)))/iu

export function claimsNoWeb(text: string): boolean {
  return CLAIMS_NO_WEB.test(text)
}

export function triageResult(raw: string): TriageResult {
  const t = raw.trim()
  if (!t) return { kind: 'plan' }
  if (claimsDelivery(t)) return { kind: 'plan' }
  // «No tengo acceso a internet / a URLs / no puedo abrir ese enlace»: el equipo sí puede, así que lo mira un agente.
  if (claimsNoWeb(t)) return { kind: 'look', note: '' }
  const look = /^\W*MIRAR\b\W*([\s\S]*)$/i.exec(t)
  if (look) return { kind: 'look', note: look[1].trim().split('\n')[0].trim() }
  // «Entendí: … así que: **MIRAR: tendencias de hoy…**» (20 dic 2026): con una frase delante el MIRAR no
  // se veía, salía al usuario como si fuera la respuesta y nadie miraba nada. En MAYÚSCULAS y con «:» es la orden.
  const lookInside = /(?:^|[\s*_(«"'])MIRAR\s*\**\s*:\s*\**\s*([^\n]*)/.exec(t)
  if (lookInside) return { kind: 'look', note: lookInside[1].replace(/\*+/g, '').replace(/\s*[—-]+\s*$/, '').trim() }
  // Dijo PROFUNDO: plan, con el modelo potente de quien coordina.
  if (/^\W*PROFUNDO\b/i.test(t) || /\bPROFUNDO\W*$/.test(t)) return { kind: 'plan', deep: true }
  // Dijo DIRECTO, y nada más (o tras un «Entendí: …»): un solo agente, sin plan. Con PLAN también escrito, manda el plan.
  if (/(^|\n)\W*DIRECTO\W*(\n|$)/.test(t) && !/\bPLAN\b/.test(t)) return { kind: 'solo' }
  // «UNO: título», y nada más después: un solo agente, sin plan y con la revisión de siempre.
  const one = /(?:^|\n)\W*UNO\b\s*\**\s*(?::\s*([^\n]{0,120}))?\s*$/.exec(t)
  if (one && !/\b(?:PLAN|PROFUNDO)\b/.test(t)) return { kind: 'solo', review: true, ...(one[1]?.replace(/[*«»"`]+/g, '').trim() ? { title: one[1].replace(/[*«»"`]+/g, '').trim() } : {}) }
  // «EQUIPO: título» y sus piezas; si no se entienden, al plan.
  if (/(?:^|\n)\W*EQUIPO\b\s*\**\s*:/.test(t) && !/\b(?:PLAN|PROFUNDO)\b/.test(t)) {
    const team = teamPieces(t)
    return team ? { kind: 'team', ...team } : { kind: 'plan' }
  }
  // Dijo PLAN (solo, o al empezar o acabar), o contestó con un plan en JSON pese a todo: al camino de siempre.
  if (/^\W*plan\W*$/i.test(t) || /^\W*PLAN\b/.test(t) || /\bPLAN\W*$/.test(t) || /^(```|\{)/.test(t)) return { kind: 'plan' }
  // Igual con «PLAN» o «PROFUNDO» solos en su línea tras un «Entendí: …».
  if (/(^|\n)\W*PROFUNDO\W*(\n|$)/.test(t)) return { kind: 'plan', deep: true }
  if (/(^|\n)\W*PLAN\W*(\n|$)/.test(t)) return { kind: 'plan' }
  return { kind: 'answer', text: t }
}

/**
 * Lo que el coordinador lleva escrito para el usuario mientras aún redacta el plan: el valor de "reply" (va el
 * primero en el JSON) hasta donde haya llegado, más los títulos de las tareas que ya haya puesto. Vacío si todavía
 * no ha llegado a "reply" o si no está escribiendo el JSON.
 */
export function planDraft(partial: string): { reply: string; tasks: string[] } {
  const reply = jsonStringAt(partial, /"reply"\s*:\s*"/g)[0] ?? ''
  const at = partial.search(/"tasks"\s*:\s*\[/)
  const tasks = at < 0 ? [] : jsonStringAt(partial.slice(at), /"title"\s*:\s*"/g, true).filter((x) => x.trim())
  return { reply: reply.trim(), tasks }
}

/** Hasta cuánto de un pensamiento se enseña. */
const THOUGHT_MAX = 160

/**
 * Lo último que está pensando quien planifica, en una línea para el chat: su último párrafo, sin marcas de formato
 * y recortado. Vacío si no hay nada que enseñar.
 */
export function planThought(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const last = lines[lines.length - 1] ?? ''
  return last.length > THOUGHT_MAX ? `${last.slice(0, THOUGHT_MAX - 1).trimEnd()}…` : last
}

/** Las cadenas JSON que siguen a cada coincidencia; la última puede estar a medias (sin cerrar) salvo `closedOnly`. */
function jsonStringAt(text: string, start: RegExp, closedOnly = false): string[] {
  const out: string[] = []
  for (let m = start.exec(text); m; m = start.exec(text)) {
    let i = m.index + m[0].length
    let value = ''
    let closed = false
    while (i < text.length) {
      const c = text[i]
      if (c === '"') {
        closed = true
        break
      }
      if (c !== '\\') {
        value += c
        i++
        continue
      }
      const n = text[i + 1]
      if (n === undefined) break
      if (n === 'u') {
        const hex = text.slice(i + 2, i + 6)
        if (hex.length < 4) break
        value += /^[0-9a-fA-F]{4}$/.test(hex) ? String.fromCharCode(parseInt(hex, 16)) : ''
        i += 6
        continue
      }
      value += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '' : n === 'b' || n === 'f' ? '' : n
      i += 2
    }
    if (closed || !closedOnly) out.push(value)
    start.lastIndex = i + 1
    if (!closed) break
  }
  return out
}

/**
 * Encargo corto para arreglar un plan que no llegó en el formato pedido: el coordinador escribió su respuesta (o sus
 * tareas) en prosa y kywai no puede repartirla. Solo se le da su propio texto y el formato: nada del proyecto, para
 * que tarde segundos. No decide nada nuevo: pasa a JSON lo que ya había dicho.
 */
/**
 * El mismo formato como esquema, para los programas que obligan a cumplirlo (Codex, «--output-schema»). Solo al arreglar un
 * plan: el plan normal tiene muchos campos optativos y un esquema cerrado se comería los que no nombrara.
 */
export function planRepairSchema(agentIds: string[]): Record<string, unknown> {
  const text = { type: 'string' }
  const task = {
    key: text,
    title: text,
    description: text,
    agent: agentIds.length ? { type: 'string', enum: [...new Set(agentIds)] } : text,
    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
    dependsOn: { type: 'array', items: text },
    deliverable: { type: 'string', enum: ['file', 'text'] }
  }
  const closed = (properties: Record<string, unknown>): Record<string, unknown> => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
  return closed({ reply: text, tasks: { type: 'array', items: closed(task) } })
}

export function planRepairPrompt(raw: string, agentIds: string[]): string {
  return [
    'Tu respuesta anterior no llegó en el formato pedido y kywai no puede usarla. Pásala al formato, sin cambiar lo que decías.',
    'Devuelve SOLO un objeto JSON, sin texto antes ni después y sin bloque de código:',
    '{"reply": "texto para el usuario", "tasks": [{"key": "t1", "title": "título corto", "description": "instrucciones completas", "agent": "<id del agente>", "difficulty": "easy" | "medium" | "hard", "dependsOn": ["<key>"], "deliverable": "file" | "text"}]}',
    '- Si tu respuesta era solo una contestación para el usuario (sin trabajo que repartir), ponla entera en "reply" y deja "tasks": [].',
    '- Si proponías tareas, una entrada por tarea, con las instrucciones completas que ya habías escrito. No inventes tareas nuevas ni quites ninguna.',
    `- "agent" tiene que ser uno de estos ids: ${agentIds.join(', ') || '(ninguno)'}.`,
    'No abras archivos ni ejecutes nada: solo cambia el formato.',
    '',
    '## Tu respuesta anterior',
    raw.trim().slice(0, REPAIR_KEEP)
  ].join('\n')
}

/**
 * 'valid': la respuesta traía el objeto JSON pedido (si no, es texto libre del planificador).
 * 'contract': acuerdo común para las tareas que se hacen a la vez (archivos de cada una, funciones, rutas…).
 * 'memory': lo que el usuario decidió o pidió en este mensaje y hay que recordar (sin validar: ver memory.ts).
 */
/** Una nota o recordatorio que pide el coordinador («recuérdame el jueves…»): kywai la apunta en el calendario. */
export interface PlanCalendario {
  tipo: 'nota' | 'recordatorio'
  cuando: string
  titulo: string
  texto?: string
}

export function parsePlanCalendario(v: unknown): PlanCalendario[] {
  const out: PlanCalendario[] = []
  for (const x of (Array.isArray(v) ? v : [v]).slice(0, 10)) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const tipo = o.tipo === 'recordatorio' || o.tipo === 'reminder' ? 'recordatorio' : o.tipo === 'nota' || o.tipo === 'note' ? 'nota' : null
    const cuando = typeof o.cuando === 'string' ? o.cuando.trim().slice(0, 40) : ''
    const titulo = typeof o.titulo === 'string' ? o.titulo.replace(/\s+/g, ' ').trim().slice(0, 140) : ''
    if (!tipo || !cuando || !titulo) continue
    const texto = typeof o.texto === 'string' ? o.texto.trim().slice(0, 2000) : ''
    out.push({ tipo, cuando, titulo, ...(texto ? { texto } : {}) })
  }
  return out
}

export function parsePlan(text: string): { reply: string; tasks: unknown[]; valid: boolean; solo?: boolean; noReview?: boolean; answersCard?: boolean; contract: string; spec: string; after: string; memory: unknown[]; routine: string; calendario: PlanCalendario[]; skills: string; command: string[]; questions: AgentQuestion[]; guide: string[]; connect: string[]; files: string[]; chatTitle: string; hiloTitle: string; addTo: PlanAddition[]; hilos: PlanHilo[]; toHilo: PlanToHilo[]; proponer: ProposedHilo[]; fuera: PlanFuera[]; lost: PlanLoss[] } {
  const o = extractJsonObject(text)
  if (!o) return { reply: text.trim(), tasks: [], valid: false, contract: '', spec: '', after: '', memory: [], routine: '', calendario: [], skills: '', command: [], questions: [], guide: [], connect: [], files: [], chatTitle: '', hiloTitle: '', addTo: [], hilos: [], toHilo: [], proponer: [], fuera: [], lost: [] }
  const c = o.contract
  const contract = typeof c === 'string' ? c.trim() : c && typeof c === 'object' ? JSON.stringify(c, null, 2) : ''
  return {
    reply: typeof o.reply === 'string' ? o.reply : '',
    tasks: Array.isArray(o.tasks) ? o.tasks : [],
    valid: true,
    // Lo que quien coordina leyó en el mensaje: que lo haga uno solo y que no se revise (con «el orquestador lee»).
    ...(o.solo === true ? { solo: true } : {}),
    ...(o.noReview === true || o.sinRevision === true ? { noReview: true } : {}),
    // El mensaje contesta, escrita, la tarjeta de preguntas abierta: se cierra con esa respuesta.
    ...(o.answersCard === true ? { answersCard: true } : {}),
    contract: contract.slice(0, 12_000),
    // La ficha del proyecto (ESPEC.md) en un trabajo grande: kywai la guarda en la carpeta del proyecto (espec.ts).
    spec: parseSpec(o.spec ?? o.espec),
    // Lo que hará al ver los resultados de estas tareas, si lo de después depende de ellos (una segunda ronda; ver tryFollowUp).
    after: typeof (o.after ?? o.despues) === 'string' ? String(o.after ?? o.despues).replace(/\s+/g, ' ').trim().slice(0, 1500) : '',
    memory: Array.isArray(o.memory) ? o.memory : [],
    // La rutina que propone crear, como la orden «/rutina …» (se valida con parseRoutineCommand).
    routine: typeof o.routine === 'string' ? o.routine.trim().slice(0, 9000) : '',
    // Notas y recordatorios que kywai apunta en el acto en el calendario (calendario.ts).
    calendario: parsePlanCalendario(o.calendario ?? o.calendar),
    // Palabras para buscar en skills.sh una habilidad que ayudaría (kywai la propone; nunca la instala sola).
    skills: typeof o.skills === 'string' ? o.skills.replace(/\s+/g, ' ').trim().slice(0, 80) : '',
    // Órdenes de kywai que lanza en el acto («/presentacion …», «/diseno …»: las rutas fijas de planActions.ts, que las
    // comprueba una a una antes de lanzarlas).
    command: [...new Set((Array.isArray(o.command) ? o.command : [o.command]).filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => v.trim().slice(0, 4000)))].slice(0, 3),
    // Preguntas con opciones para el usuario (salen como tarjeta en el chat; ver src/shared/agentQuestions.ts).
    questions: normalizeQuestions(o.questions ?? o.preguntas),
    // De qué funciones u órdenes de kywai pide el detalle antes de decidir (coordinatorGuide.ts): se le da y vuelve a responder.
    guide: [...new Set((Array.isArray(o.guide) ? o.guide : [o.guide]).filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => v.replace(/\s+/g, ' ').trim().slice(0, 120)))].slice(0, 3),
    // Agentes (sus ids) que el usuario quiere conectar: kywai enseña en el chat una tarjeta con «Conectar» para cada uno.
    connect: [...new Set((Array.isArray(o.connect) ? o.connect : [o.connect]).filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => v.trim()))].slice(0, 12),
    // Archivos ya hechos del proyecto que el usuario quiere ver: salen con su respuesta como tarjetas con Abrir y Descargar.
    files: [...new Set((Array.isArray(o.files) ? o.files : [o.files]).filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => v.trim().replace(/\\/g, '/').replace(/^\.\//, '')))].slice(0, 12),
    // Título de la conversación (de qué trata), solo cuando se le pide: lo limpia y lo guarda conversations.setAutoTitle.
    hiloTitle: cleanHiloTitle(o.hiloTitle),
    chatTitle: typeof o.chatTitle === 'string' ? o.chatTitle.replace(/\s+/g, ' ').trim().slice(0, 200) : '',
    // Lo que el mensaje añade a una tarea que ya está en marcha: se le pasa al agente que la lleva (ver addToTask).
    addTo: parseAdditions(o.addTo ?? o.add),
    // Hilos que abre (un encargo grande con su propia conversación) y a cuáles va tu mensaje tal cual (src/main/hilos.ts).
    hilos: parsePlanHilos(o.hilos ?? o.hilo),
    toHilo: parseToHilo(o.toHilo ?? o.aHilo),
    // Hilos que propone sin abrirlos: salen como «Hilos que propongo» con «Iniciar» (vista 4, 26 dic 2026).
    proponer: parseProposedHilos(o.proponer ?? o.propose, parsePlanHilos(o.hilos ?? o.hilo).map((h) => h.title)),
    // Dentro de un hilo, otro tema que no es de su encargo: se ofrece pasarlo a un hilo nuevo del chat principal.
    fuera: parseFuera(o.fuera ?? o.otroTema),
    // Lo que pedía y se cae al limpiarlo (una pregunta sin opciones, algo que añadir sin decir a qué…): se dice, no se pierde.
    lost: planLosses(o)
  }
}

/** Lo que el usuario añade a una tarea en marcha: su número (#N) y qué añadir, en su voz. */
export interface PlanAddition {
  task: string
  text: string
}

/** Las adiciones del plan, limpias: el número de la tarea sin «#» y el texto en una línea (como mucho 3). */
export function parseAdditions(v: unknown): PlanAddition[] {
  const out: PlanAddition[] = []
  for (const x of Array.isArray(v) ? v : v ? [v] : []) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const task = String(r.task ?? r.id ?? '').replace(/^#/, '').trim()
    const text = typeof r.text === 'string' ? r.text.trim().slice(0, 4000) : ''
    if (task && text && !out.some((a) => a.task === task)) out.push({ task, text })
  }
  return out.slice(0, 3)
}

/**
 * Algo que traía el JSON de quien coordina y se cae al limpiarlo. Antes se perdía en silencio y su mensaje seguía
 * contando con ello («elige una opción», «te hago las seis»); ahora planActions.ts lo trata como una acción que no vale.
 */
export interface PlanLoss {
  fault: 'question-invalid' | 'add-invalid'
  /** El texto de la pregunta o el número de la tarea ('' si no lo decía). */
  what: string
}

/** Lo que el plan pedía de verdad y no pasa la limpieza. Los huecos de plantilla sin contenido no cuentan. */
export function planLosses(o: Record<string, unknown>): PlanLoss[] {
  const out: PlanLoss[] = []
  // Una pregunta con su texto pero sin al menos dos opciones: no sale su tarjeta.
  for (const q of droppedQuestions(o.questions ?? o.preguntas).slice(0, 4)) out.push({ fault: 'question-invalid', what: q })
  // Algo que añadir a una tarea sin decir a cuál, o a cuál sin decir qué.
  const add = o.addTo ?? o.add
  for (const x of Array.isArray(add) ? add : add ? [add] : []) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const task = String(r.task ?? r.id ?? '').replace(/^#/, '').trim().slice(0, 20)
    const text = typeof r.text === 'string' ? r.text.trim() : ''
    if (!!task !== !!text) out.push({ fault: 'add-invalid', what: task })
  }
  return out.slice(0, 8)
}

// Palabras de una respuesta que solo da el visto bueno al plan («sí, adelante», «ok, dale», «perfecto, empieza»).
const APPROVE_CORE = new Set([
  'si', 'ok', 'okay', 'okey', 'vale', 'dale', 'adelante', 'aprobado', 'apruebo', 'apruebalo', 'perfecto', 'procede',
  'hazlo', 'venga', 'correcto', 'bien', 'acuerdo', 'genial', 'claro', 'listo', 'excelente', 'empieza', 'empezad',
  'comienza', 'arranca', 'sigue', 'continua', 'go', 'yes', 'ejecuta', 'ejecutalo', 'manos',
  // En inglés (la interfaz puede estar en inglés): «yes, go ahead», «looks good», «sure, start».
  'yep', 'yeah', 'sure', 'approve', 'approved', 'proceed', 'start', 'perfect', 'great', 'good', 'fine', 'lgtm', 'alright'
])
const APPROVE_FILLER = new Set([
  'y', 'pues', 'entonces', 'por', 'favor', 'gracias', 'todo', 'ya', 'lo', 'el', 'plan', 'asi', 'eso', 'me', 'parece',
  'esta', 'de', 'puedes', 'podeis', 'empezar', 'a', 'la', 'obra', 'con', 'muy', 'super', 'tal', 'cual', 'como', 'dices',
  'it', 'ahead', 'please', 'thanks', 'thank', 'you', 'the', 'that', 'this', 'looks', 'sounds', 'do', 'let', 'lets', 's',
  'all', 'right', 'with', 'on', 'very'
])

/**
 * La respuesta del usuario a un plan propuesto es solo un «sí» (sin cambios ni preguntas): se aprueba sin
 * volver a planificar. Cualquier otra cosa («sí, pero…», «no», «cambia…») se toma como cambios al plan.
 */
export function isPlanApproval(text: string): boolean {
  const words = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (!words.length || words.length > 8) return false
  return words.every((w) => APPROVE_CORE.has(w) || APPROVE_FILLER.has(w)) && words.some((w) => APPROVE_CORE.has(w))
}

/**
 * El selector de esfuerzo del chat sobre el plan. «Rápido» (low): todo como fácil (modelo ligero y becario en las
 * respuestas de texto, menos esfuerzo). «Máximo» (high): todo con el modelo más potente, sin consultas rápidas.
 * La revisión se decide en shouldVerify.
 */
export function withChatEffort<T extends { difficulty: 'easy' | 'medium' | 'hard'; quick: boolean }>(tasks: T[], effort: 'low' | 'high' | undefined): T[] {
  if (effort === 'low') return tasks.map((t) => ({ ...t, difficulty: 'easy' }))
  if (effort === 'high') return tasks.map((t) => ({ ...t, difficulty: 'hard', quick: false }))
  return tasks
}

/**
 * Dependencias en círculo (a espera a b y b espera a a): nadie podría empezar. Solo se quita la que cierra cada círculo,
 * desde la primera tarea del plan que está en él; las demás dependencias, dentro y fuera, se respetan.
 */
export function breakCycles(tasks: { key: string; dependsOn: string[] }[]): void {
  const byKey = new Map(tasks.map((t) => [t.key, t]))
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>()
    const todo = [from]
    while (todo.length) {
      const k = todo.pop()!
      if (k === to) return true
      if (seen.has(k)) continue
      seen.add(k)
      todo.push(...(byKey.get(k)?.dependsOn ?? []))
    }
    return false
  }
  for (const t of tasks) t.dependsOn = t.dependsOn.filter((d) => !reaches(d, t.key))
}
