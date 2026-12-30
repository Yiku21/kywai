// Preguntas de un agente (o del coordinador) con opciones, como la tarjeta de preguntas de Claude: una pregunta cada
// vez, opciones numeradas con su explicación, la que el agente cree mejor marcada como «Recomendada» y, siempre al
// final, un campo para escribir tu propia respuesta (u «Omitir»). El agente las escribe al final de su respuesta en un
// bloque ```preguntas con JSON; el motor lo quita del texto y lo guarda en el mensaje (ChatMessage.questions). Lo que
// contestas vuelve al mismo agente (o al coordinador) como un mensaje con cada pregunta y su respuesta.
import type { AgentQuestion, AgentQuestionAnswer, AgentQuestionOption } from './types'

export const MAX_QUESTIONS = 8
export const MAX_OPTIONS = 6
const QUESTION_MAX = 300
const LABEL_MAX = 120
const DETAIL_MAX = 300
export const ANSWER_TEXT_MAX = 2000

/** Lo que se pide a cada agente para que sus dudas salgan como tarjeta (se añade a sus reglas). */
export const QUESTIONS_RULE =
  '- Si te quedan dudas que solo el usuario puede decidir, NO las escribas como lista en el texto («Dudas abiertas»…): ponlas al final de tu respuesta en un bloque ```preguntas con JSON, así:\n' +
  '```preguntas\n[{"pregunta": "¿…?", "opciones": [{"titulo": "…", "detalle": "en una frase, qué pasa si la elige", "recomendada": true}, {"titulo": "…", "detalle": "…"}]}]\n```\n' +
  '  De 1 a 6 preguntas, cada una con 2 a 4 opciones cortas (hasta 6 si se pueden elegir varias) y exactamente una "recomendada": la que tú elegirías. Si por su carácter tiene sentido elegir VARIAS a la vez (qué funciones incluir, en qué plataformas, qué idiomas…), añade "varias": true a esa pregunta y marca como "recomendada" todas las que elegirías; si las opciones se excluyen entre sí (una cosa u otra), no lo pongas. kywai las enseña como una tarjeta para elegir con un toque (con un campo para que escriba otra respuesta, así que no añadas «Otra»); lo que conteste te llega después. En el texto basta una frase («Te dejo N preguntas para decidir…»). Si no hay dudas, no pongas el bloque.'

const BLOCK = /```[ \t]*(?:preguntas|questions)[ \t]*\r?\n([\s\S]*?)```[ \t]*/i
/** Un bloque que aún se está escribiendo (streaming): desde su apertura hasta el final del texto. */
const OPEN_BLOCK = /```[ \t]*(?:preguntas|questions)[ \t]*(?:\r?\n[\s\S]*)?$/i

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

function pick(o: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined) return o[k]
  return undefined
}

function truthy(v: unknown): boolean {
  return v === true || (typeof v === 'string' && /^(true|si|sí|yes|1)$/i.test(v.trim()))
}

const QUESTION_KEYS = ['pregunta', 'question', 'q', 'texto', 'text']

/** La lista de preguntas tal como vino: una lista, un objeto que la envuelve o una sola pregunta suelta. */
function questionList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  if (!raw || typeof raw !== 'object') return []
  const o = raw as Record<string, unknown>
  const inner = pick(o, ['preguntas', 'questions', 'items'])
  if (Array.isArray(inner)) return inner
  // Una sola pregunta sin lista alrededor ({"question": "…", "options": […]}): vale igual.
  return inner === undefined && pick(o, QUESTION_KEYS) !== undefined ? [o] : []
}

/** Normaliza las preguntas (en español o en inglés, como las escriba el modelo). Las que no se entienden se quitan. */
export function normalizeQuestions(raw: unknown): AgentQuestion[] {
  const list = questionList(raw)
  const out: AgentQuestion[] = []
  for (const q of list) {
    if (!q || typeof q !== 'object') continue
    const o = q as Record<string, unknown>
    const question = str(pick(o, QUESTION_KEYS), QUESTION_MAX)
    const rawOpts = pick(o, ['opciones', 'options', 'choices'])
    if (question.length < 3 || !Array.isArray(rawOpts)) continue
    // Se pueden elegir varias a la vez (qué incluir, en qué plataformas…): casillas en vez de un toque.
    const multiple = truthy(pick(o, ['varias', 'multiple', 'múltiple', 'multiples', 'multi']))
    const options: AgentQuestionOption[] = []
    let rec = false
    for (const op of rawOpts) {
      const p = typeof op === 'string' ? { titulo: op } : op && typeof op === 'object' ? (op as Record<string, unknown>) : null
      if (!p) continue
      const label = str(pick(p, ['titulo', 'título', 'label', 'title', 'opcion', 'option', 'nombre']), LABEL_MAX)
      if (!label) continue
      const detail = str(pick(p, ['detalle', 'detail', 'description', 'descripcion', 'descripción', 'explicacion']), DETAIL_MAX)
      const recommended = (multiple || !rec) && truthy(pick(p, ['recomendada', 'recomendado', 'recommended']))
      if (recommended) rec = true
      options.push({ label, ...(detail ? { detail } : {}), ...(recommended ? { recommended: true } : {}) })
      if (options.length >= MAX_OPTIONS) break
    }
    if (options.length < 2) continue
    out.push({ question, options, ...(multiple ? { multiple: true } : {}) })
    if (out.length >= MAX_QUESTIONS) break
  }
  return out
}

/**
 * Las preguntas que `normalizeQuestions` quita aunque iban en serio: tienen su texto pero no al menos dos opciones
 * entre las que elegir (o vinieron como una frase suelta). Devuelve el texto de cada una, para decirlo en vez de
 * perderlas en silencio (planActions.ts). Un hueco de plantilla sin texto de verdad («¿…?») no cuenta.
 */
export function droppedQuestions(raw: unknown): string[] {
  const list = typeof raw === 'string' ? [raw] : questionList(raw)
  const out: string[] = []
  for (const q of list) {
    if (normalizeQuestions([q]).length) continue
    const text = typeof q === 'string' ? str(q, QUESTION_MAX) : q && typeof q === 'object' ? str(pick(q as Record<string, unknown>, QUESTION_KEYS), QUESTION_MAX) : ''
    if (/[\p{L}\p{N}]/u.test(text)) out.push(text)
  }
  return out
}

/**
 * Saca el bloque ```preguntas del final de una respuesta. Devuelve el texto sin él y las preguntas; si no hay bloque o
 * no se entiende, null (el texto se queda como está para no perder nada).
 */
export function extractQuestions(text: string): { text: string; questions: AgentQuestion[] } | null {
  const m = BLOCK.exec(text ?? '')
  if (!m) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(m[1].trim())
  } catch {
    return null
  }
  const questions = normalizeQuestions(parsed)
  if (!questions.length) return null
  const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\n{3,}/g, '\n\n').trim()
  return { text: rest, questions }
}

/** Mientras se recibe la respuesta, el bloque (aún sin cerrar o ya cerrado) no se enseña: luego sale la tarjeta. */
export function hideQuestionsBlock(text: string): string {
  return text.replace(BLOCK, '').replace(OPEN_BLOCK, '').trimEnd()
}

/** La respuesta a una pregunta en una línea («Personal», «Escrita: …» o sin respuesta). */
export function answerLine(q: AgentQuestion, a: AgentQuestionAnswer | undefined): string {
  const typed = a?.text?.trim() ?? ''
  const picked = (a?.choices ?? (typeof a?.choice === 'number' ? [a.choice] : []))
    .map((i) => q.options[i])
    .filter((op): op is AgentQuestionOption => !!op)
    .map((op) => (op.detail ? `${op.label} (${op.detail})` : op.label))
  // En una de varias, lo escrito se suma a lo marcado; en una de una, lo escrito es la respuesta.
  return [...(q.multiple || !typed ? picked : []), ...(typed ? [typed] : [])].join('; ')
}

/** Solo números de opción: «2», «la 2», «1 y 4», «opciones 1, 3». */
const TYPED_NUMBERS = /^(?:(?:la|las|el|los|opci[oó]n|opciones|option|options)\s+)*(\d{1,2}(?:\s*(?:,|;|\+|&|\by\b|\be\b|\band\b|\s)\s*\d{1,2})*)[\s.!]*$/iu

/**
 * Escribiste en el chat los números de la tarjeta («1 y 4») en vez de pulsarla: qué contestaste, o null si no es eso.
 * (22 dic 2026): dijo «1 y 4», quien coordina no sabía qué eran, volvió a preguntar con otra lista y dos redes
 * sociales se perdieron. Solo con una pregunta: con varias, «1 y 4» puede ser una de cada, y eso lo decide quien
 * coordina, que ve la tarjeta entera en la conversación.
 */
export function typedChoices(questions: AgentQuestion[], text: string): AgentQuestionAnswer[] | null {
  const m = TYPED_NUMBERS.exec(text.trim())
  if (!m || questions.length !== 1) return null
  const q = questions[0]
  const picked = [...new Set((m[1].match(/\d+/g) ?? []).map((n) => Number(n) - 1))]
  if (!picked.length || picked.some((i) => i < 0 || i >= q.options.length)) return null
  if (q.multiple) return [{ choices: picked }]
  if (picked.length === 1) return [{ choice: picked[0] }]
  // Era de elegir una y elegiste varias: valen todas, escritas con su nombre.
  return [{ text: picked.map((i) => q.options[i].label).join('; ') }]
}

/** Lo que se envía al agente (y se ve en el chat como tu mensaje): cada pregunta con lo que contestaste. */
export function formatAnswers(questions: AgentQuestion[], answers: AgentQuestionAnswer[], skippedText: string, header: string): string {
  const lines = questions.map((q, i) => {
    const a = answerLine(q, answers[i])
    return `${i + 1}. ${q.question}\n   → ${a || skippedText}`
  })
  return [header, '', ...lines].join('\n')
}

/** Comprueba lo que llega de la interfaz o del móvil: una respuesta por pregunta (elegida, escrita u omitida). */
export function cleanAnswers(questions: AgentQuestion[], raw: unknown): AgentQuestionAnswer[] {
  const list = Array.isArray(raw) ? raw : []
  return questions.map((q, i) => {
    const a = list[i] && typeof list[i] === 'object' ? (list[i] as Record<string, unknown>) : {}
    const text = typeof a.text === 'string' ? a.text.trim().slice(0, ANSWER_TEXT_MAX) : ''
    if (q.multiple) {
      const raw = Array.isArray(a.choices) ? a.choices : typeof a.choice === 'number' ? [a.choice] : []
      const choices = [...new Set(raw.filter((c): c is number => typeof c === 'number' && Number.isInteger(c) && c >= 0 && c < q.options.length))].sort((x, y) => x - y)
      if (!choices.length && !text) return { skipped: true }
      return { ...(choices.length ? { choices } : {}), ...(text ? { text } : {}) }
    }
    if (text) return { text }
    const c = typeof a.choice === 'number' && Number.isInteger(a.choice) && a.choice >= 0 && a.choice < q.options.length ? a.choice : undefined
    return c === undefined ? { skipped: true } : { choice: c }
  })
}

/**
 * Las preguntas que ya se le hicieron al usuario en una petición (las de quien coordina y las de cada agente en su
 * tarea), con lo que contestó o «pendiente». Va en el encargo de la respuesta final de quien coordina: sin esto, Hermes
 * cerraba la fase 1 volviendo a preguntar lo que Claude ya había preguntado y Vera ya había contestado (15 dic 2026).
 */
export function askedSoFar(cards: Array<{ by: string; items: AgentQuestion[]; answers?: AgentQuestionAnswer[] }>): string[] {
  const out: string[] = []
  for (const c of cards) {
    c.items.forEach((q, i) => {
      const a = c.answers ? answerLine(q, c.answers[i]) : ''
      out.push(`- ${c.by}: «${q.question}» → ${c.answers ? a || 'no contestó: decide tú lo más razonable' : 'aún sin contestar (la tarjeta sigue abierta en el chat)'}`)
    })
  }
  return out
}

/**
 * Las preguntas que siguen sin contestar, escritas enteras (con sus opciones y la recomendada) para ponerlas debajo
 * de la respuesta final de quien coordina. Sesión real (19 dic 2026): Hermes cerró con «contesta las 4
 * tarjetas» sin escribirlas; la voz y quien lee el chat en otro sitio no ven las tarjetas, así que no sabía qué le
 * preguntaban. '' si no queda ninguna.
 */
export function pendingQuestionsText(cards: Array<{ by: string; items: AgentQuestion[]; answers?: AgentQuestionAnswer[] }>, header = 'Preguntas que te quedan por contestar'): string {
  const lines: string[] = []
  let n = 0
  for (const c of cards) {
    if (c.answers) continue
    for (const q of c.items) {
      n++
      const opts = q.options.map((o) => `${o.label}${o.recommended ? ' (recomendada)' : ''}${o.detail ? `: ${o.detail}` : ''}`)
      lines.push(`${n}. ${q.question} (${c.by})`, ...opts.map((o) => `   - ${o}`))
    }
  }
  return n ? [`**${header}**`, '', ...lines].join('\n') : ''
}

/** El texto de una tarjeta de preguntas para leerla (la voz, un resumen): cada pregunta con sus opciones y lo contestado. */
export function questionsReadable(items: AgentQuestion[], answers?: AgentQuestionAnswer[]): string {
  return items
    .map((q, i) => {
      const opts = q.options.map((o) => `   - ${o.label}${o.recommended ? ' (recomendada)' : ''}${o.detail ? `: ${o.detail}` : ''}`)
      const state = answers ? `   → Contestada: ${answerLine(q, answers[i]) || 'la dejó sin contestar'}` : '   → Aún sin contestar'
      return [`${i + 1}. ${q.question}`, ...opts, state].join('\n')
    })
    .join('\n')
}
