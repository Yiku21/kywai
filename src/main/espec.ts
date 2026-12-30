// La ficha del proyecto (ESPEC.md), al estilo de Spec Kit de GitHub (18 dic 2026): en un trabajo grande, quien
// coordina escribe antes de lanzar las tareas qué se va a construir (objetivo, historias de usuario con «Dado… Cuando…
// Entonces…», requisitos, criterios de éxito, fuera de alcance y dudas). kywai la guarda como ESPEC.md en la carpeta del
// proyecto para que el usuario la lea y la corrija a mano, y se la pasa a quien planifica, a cada agente y a quien
// verifica: así todos trabajan contra la misma ficha y no solo contra la conversación.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const SPEC_FILE = 'ESPEC.md'
/** Lo más largo que se guarda (una ficha no es un manual). */
const SPEC_MAX = 16_000
/** Lo que se pega en cada encargo: más largo se corta y se dice que se lea entera en el archivo. */
const SPEC_PROMPT_MAX = 8_000
/** Menos que esto no es una ficha (un «ok» o una línea suelta del modelo). */
const SPEC_MIN = 80

/** La ficha que devolvió quien coordina, limpia; '' si no trae ninguna o no lo parece. */
export function parseSpec(v: unknown): string {
  if (typeof v !== 'string') return ''
  const s = v.replace(/\r\n/g, '\n').trim()
  return s.length < SPEC_MIN ? '' : s.slice(0, SPEC_MAX)
}

/** La ficha que hay ahora en la carpeta del proyecto (quizá corregida a mano por el usuario), o ''. */
export function readSpec(root: string): string {
  try {
    return readFileSync(join(root, SPEC_FILE), 'utf8').replace(/\r\n/g, '\n').trim()
  } catch {
    return ''
  }
}

/** Guarda la ficha en la carpeta del proyecto. true si cambió algo (si es igual a la que hay, no la toca). */
export function writeSpec(root: string, spec: string): boolean {
  const text = parseSpec(spec)
  if (!text || text === readSpec(root)) return false
  try {
    writeFileSync(join(root, SPEC_FILE), `${text}\n`, 'utf8')
    return true
  } catch {
    return false
  }
}

function clipped(spec: string): string {
  return spec.length <= SPEC_PROMPT_MAX ? spec : `${spec.slice(0, SPEC_PROMPT_MAX)}\n\n[… sigue en ${SPEC_FILE}: léela entera si tu tarea toca lo que falta]`
}

/** Para quien planifica: la ficha que ya existe, que manda sobre lo que recuerde de la conversación. */
export function specPlannerLines(root: string): string[] {
  const spec = readSpec(root)
  if (!spec) return []
  return [
    '',
    `## Ficha del proyecto (${SPEC_FILE})`,
    'Es lo que se acordó construir. La escribió kywai y el usuario puede haberla corregido a mano: lo que dice manda. Planifica las tareas para cumplirla. Si la petición nueva la amplía o la cambia, devuelve en "spec" la ficha ENTERA ya actualizada (respetando lo que corrigió el usuario); si no la toca, "spec": "". Si la petición la contradice y no está claro qué quiere, pregúntalo.',
    clipped(spec)
  ]
}

/** Para el agente que hace una tarea: la ficha como fuente de verdad. */
export function specTaskLines(root: string): string[] {
  const spec = readSpec(root)
  if (!spec) return []
  return [
    '',
    `## Ficha del proyecto (${SPEC_FILE})`,
    'Es la fuente de verdad de lo que se construye: lo que hagas debe cumplir lo que dice en la parte que toca a tu tarea. No la cambies tú. Si algo de la ficha choca con tu tarea o no se puede hacer, dilo al terminar en vez de saltártelo.',
    clipped(spec)
  ]
}

/** Para quien verifica: incumplir la ficha en lo que toca a la tarea es un fallo. */
export function specVerifyLines(root: string): string[] {
  const spec = readSpec(root)
  if (!spec) return []
  return [
    '',
    `## Ficha del proyecto (${SPEC_FILE})`,
    'Lo acordado con el usuario. Si el resultado incumple un requisito o un criterio de la ficha que toca a esta tarea, es un fallo (di cuál). Lo que la ficha pide a otras tareas no cuenta aquí.',
    clipped(spec)
  ]
}

/** La regla para quien planifica sobre cuándo y cómo escribir la ficha. */
export function specPlanRule(): string {
  return `- "spec" (la ficha del proyecto, que kywai guarda como ${SPEC_FILE}): escríbela SOLO cuando el trabajo construye algo nuevo y grande, de muchas funciones o varias fases (una app completa, una función grande de un proyecto), o cambia lo que dice la ficha que ya hay; para todo lo demás (preguntas, arreglos, cambios, documentos, un servicio, una web o una herramienta pequeños, que el equipo acaba en minutos), "spec": "": escribirla retrasa el comienzo. Va en markdown, en el idioma del usuario, con estos apartados: «# <nombre>», «## Objetivo» (una o dos frases), «## Historias de usuario» (cada una con prioridad P1, P2 o P3 y sus criterios «Dado… Cuando… Entonces…»), «## Requisitos» (RF-1, RF-2…, cada uno con «debe»), «## Criterios de éxito» (comprobables), «## Fuera de alcance» y «## Dudas abiertas». Describe QUÉ y PARA QUÉ, no cómo: la tecnología, las carpetas y los archivos van en las tareas y en "contract". Si falta algo importante para escribirla bien, pregúntalo antes en "questions" en vez de inventarlo. Los criterios de aceptación de cada tarea deben salir de la ficha.`
}
