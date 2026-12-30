// Ruta rápida (1.103.0; idea del enrutador de Mausbot, que con un modelo pequeño elige qué bot contesta un mensaje
// suelto y, si duda, lo deja al líder de la sala): con «Ruta rápida» encendida en Ajustes → Agentes, un mensaje
// corto de trabajo para UN solo agente («arregla el nombre de la variable x en utils.ts») no espera al plan completo
// del coordinador: una llamada corta con su modelo rápido elige el agente y la tarea nace ya, con su verificación
// y su revisión como cualquier otra. Si el modelo duda (confianza baja), dice PLAN o no responde bien, sigue el
// plan de siempre. Lo que pide imágenes, vídeo, rutinas, memoria, varias partes o es una continuación nunca entra.
import { CONTINUE_ONLY, DEEP_WORDS, REDO_WORDS, extractJsonObject } from './plan'

/** Confianza mínima (0 a 1) para saltarse el plan del coordinador. */
export const FAST_ROUTE_MIN = 0.75
export const FAST_ROUTE_MAX_CHARS = 600

/** Lo que no es un trabajo de un solo agente con lo que ya hay: tiene su propia vía o necesita el plan completo. */
const NOT_SINGLE =
  /(?<![\p{L}\p{N}])(v[ií]deos?|im[aá]genes?|imagen|fotos?|dibuj\p{L}*|ilustr\p{L}*|logo|p[oó]ster|miniatura|m[uú]sica|canci[oó]n|audio|voz|presentaci[oó]n|diapositivas?|rutinas?|recuerda\p{L}*|recu[eé]rda\p{L}*|recordatorios?|calendario|agenda|apunta\p{L}*|anota\p{L}*|notas?|citas?|memoria|conecta\p{L}*|instag\p{L}*|tiktok|youtube|a dos manos|en equipo|varios agentes|todos los agentes|consejo|explor\p{L}*|plan(ifica\p{L}*)?|manual|primero|despu[eé]s|luego|y tambi[eé]n|video|image|images|photo|routine|remember|remind\p{L}*|calendar|memory|team|steps?)(?![\p{L}\p{N}])/iu

/** ¿Merece la pena preguntarle al enrutador? (sin gastar nada: solo mira el texto). */
export function fastRouteCandidate(text: string): boolean {
  const t = text.trim()
  if (t.length < 8 || t.length > FAST_ROUTE_MAX_CHARS) return false
  if (t.split('\n').filter((l) => l.trim()).length > 5) return false
  if (/^[/@#]/.test(t) || /@\p{L}/u.test(t)) return false
  if (CONTINUE_ONLY.test(t) || DEEP_WORDS.test(t) || REDO_WORDS.test(t) || NOT_SINGLE.test(t)) return false
  // Un enlace o un archivo adjunto lleva otra vía (mirar la web, la captura…).
  if (/https?:\/\/|www\./i.test(t)) return false
  return true
}

export interface RouteAgent {
  id: string
  name: string
  strengths: string[]
  avoid?: string[]
  free: boolean
}

export function fastRoutePrompt(input: { message: string; agents: RouteAgent[]; language: string }): string {
  const sheet = input.agents.map((a) => `- ${a.id} · ${a.name} · ${a.free ? 'libre' : 'ocupado'} · se le da mejor: ${a.strengths.slice(0, 5).join('; ') || 'general'}${a.avoid?.length ? ` · evitar: ${a.avoid.slice(0, 3).join('; ')}` : ''}`)
  return [
    'Eres el enrutador rápido de kywai. El usuario escribe un mensaje suelto (sin nombrar a ningún agente) y decides si UN solo agente de la lista puede hacerlo de principio a fin, o si lo debe planificar el coordinador.',
    '',
    'Elige un agente SOLO si es un trabajo concreto y pequeño (arreglar o cambiar algo puntual, escribir o corregir un texto, revisar o explicar un archivo, una pregunta técnica) que un único agente hace entero, y un agente de la lista encaja claramente por su ficha.',
    'Si en la lista está el Agente kywai (id "kywai") y está libre, las cosas simples de texto (resumir, ordenar, reescribir, traducir, contestar una pregunta corta, escribir un correo, un mensaje, una lista o ideas) son SUYAS antes que de cualquier otro: es barato y no gasta tokens de los demás. Ningún agente es el mejor en todo: no elijas a Claude por costumbre.',
    'Contesta PLAN si hay varias partes o varios entregables, si es grande o ambiguo, si falta contexto de la conversación, si pregunta qué puede hacer el equipo o kywai, o si dudas. Ante la duda, PLAN: equivocarse hacia PLAN solo cuesta unos segundos.',
    '',
    '## Agentes',
    ...sheet,
    '',
    '## Mensaje del usuario',
    `«${input.message.trim()}»`,
    '',
    `Responde SOLO con JSON, sin nada más: {"agent": "<id de un agente de la lista o PLAN>", "confidence": <de 0 a 1>, "deliver": "file" | "text", "why": "una frase corta en ${input.language}"}. "deliver": "file" si el trabajo crea o cambia archivos del proyecto; "text" si solo hay que contestar o explicar.`
  ].join('\n')
}

export interface FastRoute {
  agentId: string
  confidence: number
  deliver: 'file' | 'text'
  why: string
}

/** La respuesta del enrutador → su decisión, o null si hay que planificar (PLAN, dudas, agente que no existe, basura). */
export function parseFastRoute(text: string, agentIds: string[]): FastRoute | null {
  const o = extractJsonObject(text, ['agent', 'confidence'])
  if (!o) return null
  const agent = typeof o.agent === 'string' ? o.agent.trim() : ''
  if (!agent || /^plan$/i.test(agent) || !agentIds.includes(agent)) return null
  const conf = typeof o.confidence === 'number' ? o.confidence : Number(o.confidence)
  if (!Number.isFinite(conf) || conf < FAST_ROUTE_MIN) return null
  return {
    agentId: agent,
    confidence: Math.min(1, conf),
    deliver: o.deliver === 'text' ? 'text' : 'file',
    why: typeof o.why === 'string' ? o.why.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
  }
}
