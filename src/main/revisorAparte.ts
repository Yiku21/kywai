// Quien revisa no revisa su propio trabajo (26 dic 2026, espacio de una usuaria). El plan era «Claude arregla los PR y
// otro agente lo revisa». Claude se marcó atascado, el arreglo pasó a Copilot y la revisión ya estaba en Copilot: se dio
// el visto bueno a sí mismo y eso se fusionó a producción. Antes de lanzar una tarea de revisión se mira quién hizo de
// verdad aquello de lo que depende y, si es el mismo agente o su misma familia, la revisión pasa a otro.

/** Títulos de tarea que son revisar el trabajo de otra tarea. */
export const REVIEW_TASK_RE = /^\s*(?:re-?)?(?:revis|verif|v[ée]rif|comprob|comprueb|audit|review|check\b|relire|relis|repasa)|\bcode[ -]?review\b/i

export interface QuienHizo {
  id: string
  provider: string
}

/**
 * Si la tarea de revisión `title`, que haría `revisor`, depende de algo hecho por él mismo o por su misma familia,
 * devuelve ese autor (para buscar otro revisor). null si no es una revisión o si ya la hace otro.
 */
export function autorQueSeRevisa(title: string, revisor: QuienHizo, autores: QuienHizo[]): QuienHizo | null {
  if (!REVIEW_TASK_RE.test(title)) return null
  return autores.find((a) => a.id === revisor.id || a.provider === revisor.provider) ?? null
}
