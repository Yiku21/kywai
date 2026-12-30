// Las voces que kywai reconoce (27 dic 2026): para que Nia sepa quién le habla y las grabaciones digan quién dijo qué.

/** Una voz guardada, tal como se enseña en Ajustes: la huella no sale del espacio. */
export interface VozConocida {
  id: string
  nombre: string
  /** Es la persona dueña de la cuenta. */
  yo: boolean
}

export const MAX_VOCES = 12
export const MAX_NOMBRE_VOZ = 40

/** Un nombre de persona en una línea, sin signos que se puedan confundir con las marcas de «quién habla». */
export const limpiarNombreVoz = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/[^\p{L}\p{M}\p{N} '’.-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE_VOZ).trim() : ''

/**
 * Cómo suena un nombre, para comparar dos formas de escribirlo: al dictado, «el equipo» llega escrito «Jill» (28 dic 2026).
 * No sirve para enseñarlo.
 */
export function comoSuena(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, '')
    .trim()
    .replace(/ph/g, 'f')
    .replace(/(^| )(?:ll|gi|ge|j|y)/g, (m, a: string) => `${a}y${/g[ei]$/.exec(m)?.[0].slice(1) ?? ''}`)
    .replace(/ck|qu|[kq]|c(?![eihy])/g, 'k')
    .replace(/z|c(?=[ei])/g, 's')
    .replace(/v/g, 'b')
    .replace(/y(?!$| )(?<=\S.)/g, 'i')
    .replace(/y(?=$| )/g, 'i')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1')
}

/** Un nombre deletreado («Y-I-L», «y. i. l.») se junta en una palabra; cualquier otro se queda como está. */
export function juntaDeletreo(v: string): string {
  const letras = v.trim().split(/[\s.,-]+/).filter(Boolean)
  if (letras.length < 2 || !letras.every((l) => /^\p{L}\p{M}*$/u.test(l))) return v
  const junto = letras.join('').toLowerCase()
  return junto.charAt(0).toUpperCase() + junto.slice(1)
}
