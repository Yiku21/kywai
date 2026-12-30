// Ayudas para «Novedades» (notas de parche, src/shared/patchNotes.ts): las usan el motor y la interfaz.
import type { Lang } from './i18n'
import type { PatchNote, PatchNoteText } from './patchNotes'

/** Cuando no se sabe qué notas vio alguien (equipo o navegador nuevo tras actualizar): las de la última semana. */
const RECENT_DAYS = 7
const RECENT_MAX = 12

/** El texto en el idioma pedido; si no está traducido, en español. */
export function noteText(text: PatchNoteText, lang: Lang): string {
  return text[lang] ?? text.es
}

/** Las notas que existen en este sitio: las «solo nube» solo en kywai cloud y las «solo equipo» solo fuera de ella. */
export function notesFor(notes: PatchNote[], cloud: boolean): PatchNote[] {
  return notes.filter((n) => !n.solo || (n.solo === 'nube') === cloud)
}

/** Las notas de la última semana (contando desde la más nueva), para quien no tiene apuntado qué vio. */
export function recentNotes(notes: PatchNote[]): PatchNote[] {
  if (!notes.length) return []
  const newest = Date.parse(notes[0].fecha)
  return notes.filter((n) => newest - Date.parse(n.fecha) <= RECENT_DAYS * 86_400_000).slice(0, RECENT_MAX)
}

/** Las notas que aún no se han visto. [seen] null: no se sabe (salen las de la última semana). */
export function unseenNotes(notes: PatchNote[], seen: string[] | null): PatchNote[] {
  if (!seen) return recentNotes(notes)
  const set = new Set(seen)
  return notes.filter((n) => !set.has(n.id))
}

/**
 * Lo que un dispositivo (navegador, ventana de la app nueva) tiene que enseñar. Si en él nunca se apuntó nada
 * ([seen] y [oldSeen] null) es la primera vez que se abre kywai ahí (recién descargada o primer inicio de sesión): no
 * sale nada y [firstTime] avisa de que hay que darlas todas por vistas.
 */
export function deviceUnseen(notes: PatchNote[], seen: string[] | null, oldSeen: string | null): { fresh: PatchNote[]; firstTime: boolean } {
  if (!seen && !oldSeen) return { fresh: [], firstTime: true }
  return { fresh: unseenNotes(notes, seen), firstTime: false }
}

/** Primero los destacados, luego las mejoras y al final los arreglos (cada grupo de la más nueva a la más vieja). */
export function sortForDisplay(notes: PatchNote[]): PatchNote[] {
  const rank = { destacado: 0, mejora: 1, arreglo: 2 } as const
  return notes.map((n, i) => ({ n, i })).sort((a, b) => rank[a.n.tipo] - rank[b.n.tipo] || a.i - b.i).map((x) => x.n)
}
