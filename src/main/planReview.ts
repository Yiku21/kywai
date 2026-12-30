// Revisión del plan con ojos nuevos (la idea de «elefante y pez dorado» de Google, github.com/google/elephant-goldfish-model,
// Apache-2.0; aquí reescrita, sin copiar su código).
//
// El coordinador («elefante») conoce toda la conversación y escribe el plan. Antes de enseñártelo para tu visto bueno,
// uno o dos agentes de otra familia («peces dorados») lo leen SIN la conversación: solo tu petición, el plan y el
// proyecto en modo solo lectura. Como no saben lo que se habló, ven lo que el plan da por supuesto y no dice, las
// tareas que faltan, el orden que no cuadra o lo que choca con el código. Cada uno mira con una lente distinta.
// Lo que encuentran sale debajo del plan; tú decides si lo apruebas así o pides cambios (y el coordinador los ve).

import type { Difficulty } from '@shared/types'

/** Lo que el revisor necesita de cada tarea del plan (sin nada de la conversación). */
export interface ReviewTask {
  key: string
  title: string
  description: string
  agentName: string
  difficulty: Difficulty
  dependsOn: string[]
  acceptance: string
  files: string[]
}

/** Las dos lentes: qué falta o se da por supuesto, y si encaja con el proyecto y se puede hacer en ese orden. */
export type ReviewLens = 'gaps' | 'fit'

export interface ReviewFinding {
  /** grave: el plan no llegará a lo pedido si no se cambia; aviso: conviene mirarlo. */
  level: 'grave' | 'aviso'
  text: string
}

/** ¿Merece la pena revisarlo? Si hay al menos dos tareas de trabajo, o una difícil. Las consultas rápidas, nunca. */
export function worthReviewing(
  tasks: { quick?: boolean; continues?: boolean; difficulty: Difficulty }[],
  opts: { effort?: 'low' | 'high'; revision?: boolean } = {}
): boolean {
  // Máximo: todo plan con trabajo se revisa. Rápido: nunca (lo elegiste para ir al grano).
  if (opts.effort === 'low') return false
  const work = tasks.filter((t) => !t.quick)
  if (opts.effort === 'high') return work.length > 0
  // Una aclaración o corrección no es un plan nuevo: si pides cambios a un plan que ya viste, o todo sigue lo que el
  // mismo agente estaba haciendo («el servidor está en AWS, no en DigitalOcean»), se sigue sin otra ronda de revisión.
  if (opts.revision) return false
  const fresh = work.filter((t) => !t.continues)
  return fresh.length >= 2 || fresh.some((t) => t.difficulty === 'hard')
}

const LENS_TEXT: Record<ReviewLens, string> = {
  gaps: [
    'Tu lente: HUECOS Y SUPUESTOS. Lee el plan como alguien que llega nuevo y tiene que ejecutarlo sin poder preguntar.',
    '- ¿Qué da por supuesto que no está escrito (datos, cuentas, decisiones, archivos que no existen)?',
    '- ¿Falta alguna tarea para llegar de verdad a lo pedido (probar, integrar, entregar el resultado)?',
    '- ¿Hay criterios de «hecho» vagos, que no se puedan comprobar?',
    '- ¿Algo de lo pedido se queda sin cubrir, o el plan hace algo que no se pidió?'
  ].join('\n'),
  fit: [
    'Tu lente: ENCAJE CON EL PROYECTO Y ORDEN. Mira el proyecto (solo leer) y comprueba el plan contra lo que hay.',
    '- ¿Los archivos y carpetas que nombra existen o tienen sentido en este proyecto? ¿Choca con cómo está hecho el código?',
    '- ¿Las dependencias entre tareas están bien? ¿Dos tareas tocan los mismos archivos a la vez?',
    '- ¿Alguna tarea es demasiado grande o ambigua para hacerse de una vez?',
    '- ¿Hay un riesgo claro (borrar datos, romper algo que funciona, coste) que el plan no trata?'
  ].join('\n')
}

/** Cómo empieza cada línea de hallazgo y la marca de «sin huecos». */
const FINDING_RE = /^\s*[-*•]?\s*\[(grave|aviso)\]\s*(.+)$/i
export const NO_GAPS = 'SIN HUECOS'

/** El plan escrito para alguien que no ha visto la conversación. */
export function planForReview(tasks: ReviewTask[], contract: string): string {
  const lines = tasks.map((t, i) => {
    const parts = [`${i + 1}. [${t.key}] ${t.title} (${t.agentName}, ${t.difficulty})`, `   ${t.description.replace(/\s+/g, ' ').trim()}`]
    if (t.dependsOn.length) parts.push(`   Depende de: ${t.dependsOn.join(', ')}`)
    if (t.files.length) parts.push(`   Archivos: ${t.files.join(', ')}`)
    if (t.acceptance) parts.push(`   Hecho cuando: ${t.acceptance.replace(/\s+/g, ' ').trim()}`)
    return parts.join('\n')
  })
  return [lines.join('\n'), contract.trim() ? `\nAcuerdo entre las tareas:\n${contract.trim()}` : ''].join('\n').trim()
}

/** La petición para un revisor. Solo lleva la petición del usuario y el plan: nada de la conversación. */
export function planReviewPrompt(opts: { reviewer: string; lens: ReviewLens; request: string; plan: string; language: string; where?: string[] }): string {
  return [
    `Eres ${opts.reviewer} y revisas un plan de trabajo que escribió otro agente. ${opts.language}`,
    'No has visto la conversación en la que se preparó, y es a propósito: tus ojos nuevos son los que ven lo que el plan da por supuesto.',
    'NO ejecutes nada, NO cambies archivos y NO reescribas el plan: solo léelo y di qué falla.',
    opts.lens === 'gaps'
      ? 'No abras los archivos del proyecto: tu lente es el plan y lo que pidió el usuario; del proyecto se ocupa otro revisor.'
      : 'No recorras el proyecto entero: abre solo los archivos que nombra el plan y los que hagan falta para comprobar algo concreto.',
    '',
    LENS_TEXT[opts.lens],
    '',
    'Lo que pidió el usuario (sus palabras):',
    '"""',
    opts.request.trim().slice(0, 4000),
    '"""',
    '',
    'El plan:',
    opts.plan.slice(0, 12000),
    ...(opts.where ?? []),
    '',
    'Responde SOLO con una lista de como mucho 5 hallazgos, de más a menos importante, uno por línea, así:',
    '- [grave] lo que hará que el plan no llegue a lo pedido, y qué cambiar (una frase)',
    '- [aviso] lo que conviene mirar, y qué cambiar (una frase)',
    'Cada hallazgo, una sola frase de menos de 35 palabras y sin tecnicismos: lo lee una persona que no programa. No cites las claves de las tareas (t1, t2…): nómbralas por su título.',
    `Nada de hallazgos de gusto o de estilo. Si no ves ningún problema real, responde solo: ${NO_GAPS}`
  ].join('\n')
}

/** Tope de un hallazgo. Se pide una frase corta; si se pasa, se corta por una frase entera, nunca a media palabra. */
const FINDING_MAX = 700

function clipFinding(s: string): string {
  if (s.length <= FINDING_MAX) return s
  const cut = s.slice(0, FINDING_MAX)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '))
  return end > FINDING_MAX / 3 ? `${cut.slice(0, end).trimEnd()}.` : `${cut.replace(/\s+\S*$/, '')}…`
}

/**
 * Lo que vieron los revisores, para el encargo de cada tarea cuando apruebas el plan. Antes solo salía en el chat y se
 * perdía al aprobar: quien hacía el trabajo no se enteraba de los huecos.
 */
export function findingsForTask(findings: string[]): string {
  if (!findings.length) return ''
  return [
    'Al revisar el plan, otros agentes vieron estos huecos. Resuelve los que toquen a tu tarea (los de otras tareas, no) y di al terminar si alguno sigue abierto:',
    ...findings.map((f) => `- ${f}`)
  ].join('\n')
}

/** Los hallazgos de una respuesta (null si no se entiende: ni lista ni «sin huecos»). */
export function parseReview(text: string): ReviewFinding[] | null {
  const findings: ReviewFinding[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = FINDING_RE.exec(line)
    if (!m) continue
    const body = clipFinding(m[2].replace(/\s+/g, ' ').trim())
    if (body) findings.push({ level: m[1].toLowerCase() as ReviewFinding['level'], text: body })
    if (findings.length >= 5) break
  }
  if (findings.length) return findings
  return text.toUpperCase().includes(NO_GAPS) ? [] : null
}

/** Junta los hallazgos de los revisores: los graves primero y sin repetir el mismo texto. */
export function mergeFindings(lists: ReviewFinding[][]): ReviewFinding[] {
  const seen = new Set<string>()
  const all = lists.flat().filter((f) => {
    const k = f.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  return [...all.filter((f) => f.level === 'grave'), ...all.filter((f) => f.level === 'aviso')].slice(0, 8)
}
