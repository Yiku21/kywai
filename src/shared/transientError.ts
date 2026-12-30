/**
 * Error pasajero del servicio del agente: saturado, caído un momento, red cortada. Se arregla solo esperando, así que
 * no es motivo para dar la tarea por fallida (Gemini: «This model is currently experiencing high demand… status: 503»).
 */
export function isTransientError(text: string): boolean {
  return /\b(?:status:?\s*)?(?:429|500|502|503|504|529)\b|overloaded|high demand|temporarily unavailable|service unavailable|try again later|server is busy|ECONNRESET|ETIMEDOUT|ECONNREFUSED|socket hang up|fetch failed|int[eé]ntalo (?:de nuevo )?m[aá]s tarde|saturad[oa]/i.test(text)
}
