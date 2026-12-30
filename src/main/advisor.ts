// «Consultar a otro agente» (idea del plugin Advisor de Cursor, escrita desde cero): el agente que hace una tarea puede
// pedir consejo a un agente de otra familia antes de una decisión importante, cuando lleva dos intentos atascado o antes
// de dar por hecha una tarea difícil. El consejero solo lee (modo plan, sin cambiar nada), contesta corto y el que
// consulta decide. Cuesta cuota del consejero: como mucho MAX_ADVICE_PER_TASK veces por tarea.
// La herramienta es «consultar_agente» (coworkMcp.ts); quién contesta y cómo se lanza, en orchestrator.ts (adviseTask).

export const MAX_ADVICE_PER_TASK = 2
/** Lo que espera como mucho la respuesta del consejero. */
export const ADVICE_MS = 6 * 60_000
export const ADVICE_QUESTION_MAX = 1500
export const ADVICE_CONTEXT_MAX = 6000
/** Lo que se devuelve como mucho al agente que consulta. */
export const ADVICE_ANSWER_MAX = 6000

export interface AdviceRequest {
  advisor: string
  asker: string
  taskTitle: string
  question: string
  context?: string
  language: string
}

export function advicePrompt(r: AdviceRequest): string {
  return [
    `Eres ${r.advisor}, consultor sénior de un equipo de agentes de IA. ${r.language}`,
    `${r.asker} está haciendo la tarea «${r.taskTitle}» en este proyecto y te consulta antes de seguir. No hagas la tarea ni cambies nada: solo puedes leer el proyecto para entender la pregunta.`,
    'Contesta corto y concreto (como mucho 300 palabras): qué harías tú y por qué, y los riesgos o casos que ves y que la pregunta no menciona. Si dos caminos son igual de buenos, dilo y elige uno. Si te falta información para opinar, di qué mirarías. No repitas la pregunta.',
    '',
    `Pregunta de ${r.asker}:`,
    r.question,
    ...(r.context?.trim() ? ['', 'Contexto que te da:', r.context.trim()] : [])
  ].join('\n')
}

/** Lo que vuelve al agente que consultó (recortado y con quién lo dice). */
export function adviceAnswer(advisor: string, text: string): string {
  const t = text.trim()
  const cut = t.length > ADVICE_ANSWER_MAX ? `${t.slice(0, ADVICE_ANSWER_MAX - 1)}…` : t
  return `Consejo de ${advisor} (otro agente; decides tú):\n\n${cut}`
}

// ---------- consejo al empezar (lo pide kywai, no el agente) ----------
// El agente decide solo cuándo consultar, y en la práctica casi nunca lo hace (en la prueba de Anthropic con su
// /advisor, Sonnet preguntó cero de veinte veces). Por eso, en las tareas difíciles kywai pide él mismo el consejo
// antes de lanzar al agente y se lo pone en el encargo. El «antes de terminar» ya lo cubre la verificación de la
// tarea (otro agente revisa lo hecho). «Modo ahorro»: la tarea difícil la hace el modelo habitual del agente y el
// consejo lo da su modelo potente (lo de «Sonnet trabaja y Fable aconseja», que da casi la misma nota por menos).

/** Lo que espera como mucho el consejo de antes de empezar (si tarda más, la tarea arranca sin él). */
export const START_ADVICE_MS = 60_000

export interface StartAdviceTask {
  difficulty: string
  quick?: boolean
  direct?: boolean
  /** Tareas de un flujo propio (vídeo, Instagram, miniatura…): ya llevan sus pasos, no se consultan. */
  special?: boolean
  /** Es una corrección o un relevo: ya lleva lo que pidió el verificador. */
  fixing?: boolean
}

/** ¿Pide kywai consejo antes de lanzar esta tarea? Solo en las difíciles normales y si no está apagado. */
export function wantsStartAdvice(t: StartAdviceTask, enabled: boolean | undefined): boolean {
  return enabled !== false && t.difficulty === 'hard' && !t.quick && !t.direct && !t.special && !t.fixing
}

export interface StartAdviceRequest {
  advisor: string
  asker: string
  taskTitle: string
  /** Archivos que ya encontraron otros para algo parecido (dondeMirar.ts). */
  where?: string[]
  description: string
  acceptance?: string
  language: string
}

export function startAdvicePrompt(r: StartAdviceRequest): string {
  return [
    `Eres ${r.advisor}, consultor sénior de un equipo de agentes de IA. ${r.language}`,
    `${r.asker} va a empezar la tarea difícil «${r.taskTitle}» en este proyecto. Antes de que empiece, dale tu consejo. No hagas la tarea ni cambies nada: solo puedes leer el proyecto.`,
    'No recorras el proyecto entero: mira como mucho los cinco o seis archivos que decidan el enfoque y nómbralos con su ruta, para que quien hace la tarea vaya directo a ellos.',
    'Contesta corto (como mucho 250 palabras): 1) cómo la enfocarías y por dónde empezarías, 2) los dos o tres riesgos o casos que es fácil pasar por alto, 3) cómo comprobaría que ha quedado bien antes de darla por hecha. Sin rodeos ni repetir la tarea.',
    '',
    'La tarea:',
    r.description.trim().slice(0, ADVICE_CONTEXT_MAX),
    ...(r.acceptance?.trim() ? ['', 'Se da por buena si:', r.acceptance.trim().slice(0, 1500)] : []),
    ...(r.where ?? [])
  ].join('\n')
}

/** Lo que se añade al encargo del agente con el consejo (recortado). */
export function startAdviceNote(advisor: string, text: string): string {
  const t = text.trim()
  if (!t) return ''
  const cut = t.length > ADVICE_ANSWER_MAX ? `${t.slice(0, ADVICE_ANSWER_MAX - 1)}…` : t
  return [
    '',
    `Consejo de ${advisor} antes de empezar (kywai se lo pidió por ser una tarea difícil; tómalo en cuenta, pero decides tú):`,
    cut,
    'Antes de dar la tarea por hecha, comprueba lo que te dice en el último punto.'
  ].join('\n')
}

/** Modo ahorro: ¿la tarea difícil va con el modelo habitual y el potente solo aconseja? */
export function saverApplies(saver: boolean | undefined, difficulty: string, strongModel: string | null | undefined): boolean {
  return saver === true && difficulty === 'hard' && !!strongModel
}
