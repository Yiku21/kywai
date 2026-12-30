// Modos de trabajo del chat: «/plan» (enseña el plan y espera tu visto bueno), «/meta» (fija un objetivo con criterios
// de aceptación y trabaja hasta que se cumplan) y «/permisos» (con qué permisos trabajan los agentes en este proyecto).
// Idea tomada de los modos Agente / Plan / Goal de PI-Desktop, hecha con lo que kywai ya tiene: el visto bueno al plan
// (needsApproval), el criterio de aceptación de cada tarea y la verificación por otro agente. Lo ejecuta el motor
// (src/main/orchestrator.ts); aquí solo está lo que se puede probar sin él.
import type { AgentAccess } from './types'

export interface WorkModeRequest {
  mode: 'plan' | 'goal'
  /** Lo que va detrás de la orden. */
  task: string
}

const MODE_RE = /^\/(plan|planea|planificar|meta|objetivo|goal)(?=\s|$)([\s\S]*)$/i

/** «/plan arregla el login» o «/meta que las pruebas pasen»; null si el texto no es ninguna de las dos. */
export function parseWorkMode(text: string): WorkModeRequest | null {
  const m = MODE_RE.exec(text.trim())
  if (!m) return null
  const word = m[1].toLowerCase()
  return { mode: word.startsWith('plan') ? 'plan' : 'goal', task: m[2].trim() }
}

/**
 * Lo que le llega al coordinador con «/meta». Pide el objetivo en una frase y entre 3 y 6 criterios que se puedan
 * comprobar, y que la respuesta final diga criterio por criterio si se cumple (nada de darlo por hecho). «con revisión»
 * es la frase con la que el usuario pide que cada tarea la compruebe un agente de otra familia (ver el encargo del plan).
 */
export function goalRequest(task: string): string {
  return [
    `OBJETIVO FIJADO (modo meta): ${task}`,
    '',
    'Antes de repartir nada, escribe el objetivo en una frase y sus criterios de aceptación: una lista de 3 a 6 comprobaciones concretas, cada una verificable con una orden, una prueba o mirando un archivo (nada de «que quede bien»).',
    'Cada tarea lleva en su "acceptance" los criterios que le tocan. Se trabaja con revisión: cada tarea que cambia archivos la comprueba un agente de otra familia y el autor corrige lo que vea.',
    'Elige tú el camino y el reparto, pero no te quedes a medias: el trabajo termina cuando todos los criterios se cumplen. En la respuesta final di, criterio por criterio, si se cumple y cómo lo comprobaste. Si alguno no se cumple, dilo claro y qué falta: no lo des por hecho.'
  ].join('\n')
}

const ACCESS_RE = /^\/(permisos|permiso|permissions|access)(?=\s|$)([\s\S]*)$/i

/** Lo que se puede escribir detrás de «/permisos». */
const ACCESS_WORDS: Record<string, AgentAccess | 'general'> = {
  completo: 'full',
  total: 'full',
  full: 'full',
  preguntar: 'ask',
  pregunta: 'ask',
  preguntarme: 'ask',
  ask: 'ask',
  proyecto: 'project',
  carpeta: 'project',
  project: 'project',
  general: 'general',
  global: 'general',
  ajuste: 'general',
  reset: 'general'
}

export interface AccessCommand {
  /** Sin nada detrás, solo se pregunta cómo está. */
  value?: AgentAccess | 'general'
  /** «/permisos completo sí»: ya leyó qué implica el acceso completo y lo confirma. */
  sure?: true
  /** Lo escrito, cuando no se entiende. */
  invalid?: string
}

/** «/permisos», «/permisos preguntar», «/permisos general»; null si el texto no es esa orden. */
export function parseAccessCommand(text: string): AccessCommand | null {
  const m = ACCESS_RE.exec(text.trim())
  if (!m) return null
  const rest = m[2].trim().toLowerCase().replace(/^[«"'“]|[»"'”.]$/g, '')
  if (!rest) return {}
  const [word, next] = rest.split(/\s+/)
  const value = ACCESS_WORDS[word]
  if (value === 'full' && /^(s[ií]|yes|sim|oui|是|हाँ)$/.test(next ?? '')) return { value, sure: true }
  return value ? { value } : { invalid: m[2].trim().slice(0, 40) }
}
