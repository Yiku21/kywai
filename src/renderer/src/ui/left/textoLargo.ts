/**
 * Texto largo pegado en el chat (13 dic 2026: «que lo convierta en un archivo .md en vez de mandar tremendo texto»).
 * Como hace Claude: si lo pegado es muy largo, no se mete en el cuadro; se guarda como archivo .md y va adjunto.
 */

/** A partir de cuántos caracteres o líneas lo pegado pasa a ser un archivo. */
export const TEXTO_LARGO_CARACTERES = 4000
export const TEXTO_LARGO_LINEAS = 60

/** Si lo pegado es tan largo que mejor va como archivo .md. */
export function esTextoLargo(texto: string): boolean {
  if (!texto.trim()) return false
  if (texto.length >= TEXTO_LARGO_CARACTERES) return true
  let lineas = 1
  for (let i = 0; i < texto.length; i++) if (texto.charCodeAt(i) === 10 && ++lineas >= TEXTO_LARGO_LINEAS) return true
  return false
}

/** Nombre del archivo: «texto-pegado-HHMMSS.md», con la hora local para distinguir varios. */
export function nombreTextoPegado(ahora = new Date()): string {
  return `texto-pegado-${ahora.toTimeString().slice(0, 8).replace(/:/g, '')}.md`
}
