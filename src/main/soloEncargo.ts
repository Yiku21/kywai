// Encargo pequeño con un solo agente, idioma de la entrega e imágenes de verdad (1.183.0).
//
// Prueba del 1 dic 2026: la misma tarea (web de una cafetería + 3 publicaciones de Instagram, en español) en kywai y en
// Codex. kywai tardó lo mismo (5 min) pero gastó más del doble de tokens sin caché (~130.000 frente a 56.000): el
// coordinador planificó (46 s), dos agentes se repartieron el trabajo con un contrato y otro lo revisó (2 min). Cada
// llamada a un CLI vuelve a cargar su contexto de base, así que repartir un trabajo que un agente hace solo cuesta el
// doble sin mejorar el resultado. Además la web salió en inglés y con una animación en vez de una foto.
//
// - soloCandidate: un encargo de crear algo, corto y concreto, va directo a UN agente, sin plan del coordinador y sin
//   la revisión de otro agente (kywai sigue comprobando en el disco que lo entregado existe). «a fondo», «con
//   revisión», «en equipo» o el selector «Máximo» / «Equipo a fondo» siguen con el equipo completo.
// - deliveryLanguageRule: lo que se entrega va en el idioma en que el usuario escribió el encargo, no en el de la app.
import { CONTINUE_ONLY, DEEP_WORDS, REDO_WORDS } from './plan'

/** Hasta cuánto texto se considera un encargo pequeño (el de la prueba tenía unos 420 caracteres). */
export const SOLO_MAX_CHARS = 900

/** Pide crear o escribir algo (lo que un agente hace de principio a fin). */
const CREATE =
  /(?<![\p{L}\p{N}])(cr[eé]a(me|r)?|haz(me)?|escr[ií]be(me)?|redacta(me)?|prep[aá]ra(me)?|mont[aá](me)?|make|create|build|write)(?![\p{L}\p{N}])/iu

/** Necesita el equipo completo o tiene su propia vía en kywai (vídeo, música, rutinas, memoria, publicar…). */
const NOT_SOLO =
  /(?<![\p{L}\p{N}])(radar|presentaci[oó]n\p{L}*|diapositivas?|powerpoint|dise[ñn]o\p{L}*|demo|miniaturas?|dobla\p{L}*|d[oó]bla\p{L}*|grabaci[oó]n\p{L}*|juegos?|mascota|en equipo|varios agentes|todos los agentes|a dos manos|consejo|en paralelo|rep[aá]rt\p{L}*|v[ií]deos?|reels?|m[uú]sica|canci[oó]n\p{L}*|audio|voz|podcast|avatar|sprites?|modelo 3d|imprimir|rutinas?|cada (d[ií]a|semana|mes|hora|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|recuerda\p{L}*|memoria|con[eé]cta\p{L}*|instala\p{L}*|publ[ií]ca(lo|la|los|las|r)?|sube(lo|la|los|las)?|env[ií]a(lo|la|los|las|r)?|manda(lo|la|los|las|r)?|todo el (proyecto|c[oó]digo|repositorio)|toda la app|refactoriz\p{L}*|migra\p{L}*|reescrib\p{L}*|base de datos|backend|team|video|music|routine|remember|refactor\p{L}*|migrat\p{L}*|whole (project|app|codebase))(?![\p{L}\p{N}])/iu

/**
 * ¿Lo puede hacer un solo agente sin plan ni revisión? Solo mira el texto (no gasta nada). `others`: adjuntos que no
 * son imágenes (un ZIP o un documento piden el plan completo).
 */
/**
 * Un sistema que hay que montar o conectar (un revisor de PRs con etiquetas, un bot, un webhook…) o una pregunta de
 * cómo hacerlo: no es un encargo pequeño (15 dic 2026: «quiero crear un revisor de los PRs… ¿cómo podemos
 * configurar esto?» se lo llevó Aider solo, sin plan).
 */
const SYSTEM_WORK =
  /(?<![\p{L}\p{N}])(github|gitlab|pull requests?|prs?|webhooks?|apis?|servidor\p{L}*|servicio\p{L}*|bots?|automatiz\p{L}*|integraci[oó]n\p{L}*|integra(r|lo|la)?|configur\p{L}*|despleg\p{L}*|despli[eé]g\p{L}*|deploy\p{L}*|server|service|integrat\p{L}*|automat\p{L}*)(?![\p{L}\p{N}])/iu
/**
 * Varias piezas o un trabajo con partes (15 dic 2026: «5 propuestas de logo» o «una landing con menú y
 * formulario» no las debe hacer un solo agente; el orquestador reparte solo, sin que el usuario escriba «a fondo»).
 * - MANY_PIECES: «5 propuestas», «tres logos», «dos opciones», «varias versiones» (no cuenta «200 palabras» ni «2 minutos»).
 * - PARTS: una web, una app o una tienda (tienen secciones), un informe o una investigación (varios temas).
 * - LIST: el encargo enumera partes («con menú, horarios y formulario», «X y además Y»).
 */
const MANY_PIECES =
  /(?<![\p{L}\p{N}])([2-9]|[1-9]\d|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|quince|veinte|vari[oa]s|unas? cuant[oa]s|algun[oa]s|two|three|four|five|six|seven|eight|nine|ten|several|a few)\s+(?!(?:palabras|l[ií]neas|p[aá]rrafos|caracteres|frases|minutos|segundos|horas|d[ií]as|semanas|meses|a[nñ]os|veces|euros|d[oó]lares|words|lines|paragraphs|characters|minutes|seconds|hours|days|weeks|months|years|times)(?![\p{L}\p{N}]))\p{L}+s(?![\p{L}\p{N}])/iu
const PARTS =
  /(?<![\p{L}\p{N}])(landing\p{L}*|p[aá]ginas? web|webs?|sitios? web|sitio|website|aplicaci[oó]n\p{L}*|apps?|tiendas? online|e-?commerce|informes?|reportes?|investigaci[oó]n\p{L}*|investiga\p{L}*|estudio de mercado|an[aá]lisis|anal[ií]za\p{L}*|compara\p{L}*|competencia|plan de (negocio|marketing|contenidos)|documentaci[oó]n|manual|curso|report|research|analysis|compare|competitors|landing page|sites?|website)(?![\p{L}\p{N}])/iu
const LIST = /[^,.;:]+,[^,.;:]+\s(y|e|and)\s|(?<![\p{L}\p{N}])(y adem[aá]s|y tambi[eé]n|and also|despu[eé]s|luego|then)(?![\p{L}\p{N}])/iu

/** Varias piezas o partes: va al plan para repartirlo. */
export function hasSeveralParts(text: string): boolean {
  return MANY_PIECES.test(text) || PARTS.test(text) || LIST.test(text)
}

/** Pregunta cómo hacerlo («¿cómo podemos…?», «¿qué me recomiendas…?»): primero se habla, no se lanza a un agente. */
const HOW_QUESTION = /[¿?]|(?<![\p{L}\p{N}])(c[oó]mo (podemos|puedo|se puede|hago|hacemos|lo)|qu[eé] (me )?recomiendas|how (can|do|should))(?![\p{L}\p{N}])/iu

export function soloCandidate(text: string, att: { others: number } = { others: 0 }): boolean {
  const t = text.trim()
  if (t.length < 20 || t.length > SOLO_MAX_CHARS || att.others > 0) return false
  if (SYSTEM_WORK.test(t) || HOW_QUESTION.test(t) || hasSeveralParts(t)) return false
  if (/^[/@#]/.test(t) || /@\p{L}/u.test(t)) return false
  if (CONTINUE_ONLY.test(t) || DEEP_WORDS.test(t) || REDO_WORDS.test(t) || NOT_SOLO.test(t)) return false
  return CREATE.test(t)
}

const STOPWORDS: Record<string, string[]> = {
  español: ['el', 'la', 'los', 'las', 'de', 'del', 'que', 'y', 'con', 'para', 'por', 'una', 'un', 'en', 'se', 'es', 'su', 'mi', 'tu', 'lo', 'al', 'como', 'pero', 'más', 'cada', 'hazme', 'crea', 'escribe'],
  inglés: ['the', 'and', 'of', 'to', 'with', 'for', 'a', 'an', 'in', 'is', 'it', 'that', 'my', 'your', 'on', 'this', 'make', 'create', 'write', 'please', 'each', 'should', 'be'],
  portugués: ['o', 'os', 'as', 'do', 'da', 'dos', 'das', 'que', 'e', 'com', 'para', 'uma', 'um', 'em', 'no', 'na', 'não', 'você', 'faça', 'crie', 'escreva', 'cada', 'meu', 'seu'],
  francés: ['le', 'la', 'les', 'de', 'des', 'du', 'et', 'avec', 'pour', 'une', 'un', 'en', 'est', 'que', 'qui', 'dans', 'sur', 'mon', 'votre', 'fais', 'crée', 'écris', 'chaque']
}

/**
 * Idioma en que está escrito un encargo (su nombre en español: «español», «inglés»…), o null si no se sabe con
 * seguridad (texto muy corto o mezclado). Cuenta palabras frecuentes de cada idioma; gana el que saca clara ventaja.
 */
export function requestLanguage(text: string): string | null {
  const words = text.toLowerCase().normalize('NFC').match(/\p{L}+/gu) ?? []
  if (words.length < 4) return null
  const score = Object.entries(STOPWORDS).map(([name, list]) => {
    const set = new Set(list)
    return { name, n: words.filter((w) => set.has(w)).length }
  })
  score.sort((a, b) => b.n - a.n)
  const [first, second] = score
  if (first.n < 2 || first.n < second.n * 1.5 + 1) return null
  return first.name
}

/**
 * La regla del idioma de lo que se entrega. `fallback`: el idioma de la app (cuando el encargo no deja claro el suyo).
 */
export function deliveryLanguageRule(userText: string, fallback: string): string {
  const lang = requestLanguage(userText) ?? fallback
  return `- Idioma de lo que entregas: ${lang}, el del encargo del usuario. Todo el texto que verá quien use el resultado (títulos, menús, botones, avisos y errores de formularios, publicaciones, documentos) va en ${lang}, aunque estas instrucciones, la tarea o los nombres del código estén en otro idioma. Solo cambia si el usuario pide otro idioma expresamente.`
}
