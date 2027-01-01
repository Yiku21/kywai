// «Novedades» de kywai como notas de parche. Estas notas van DENTRO de la app (escritorio, self host, nube y web), así
// que las novedades salen igual en todas partes sin leer GitHub ni git.
//
// CÓMO AÑADIR UNA NOTA (cada hilo, en el mismo commit que la mejora; ver AGENTS.md):
// - Crea un archivo NUEVO en src/shared/notasDeParche/ llamado como su id: «AAAA-MM-DD-tema-corto.ts». Una nota por
//   archivo: así dos hilos que añaden notas a la vez no chocan al fusionar. Copia la forma de cualquier otro archivo:
//     import type { PatchNote } from '../patchNotes'
//     export default { id: '…', fecha: '…', tipo: 'mejora', titulo: { es: '…', en: '…', … } } satisfies PatchNote
// - id: único y para siempre (el mismo que el nombre del archivo). No cambies ni reutilices uno que ya exista.
// - tipo: «destacado» para lo que el usuario notará y querrá probar (sale grande, con su explicación); «mejora» para
//   un cambio pequeño y «arreglo» para algo que fallaba (salen en una línea al final).
// - titulo (y texto en los destacados) en los 6 idiomas de la app: es, en, pt, fr, zh, hi. Si falta uno, sale en español.
//   Escríbelos pensando en quien usa la app: qué puede hacer ahora, no cómo está hecho.
// - texto: una o dos frases cortas. Solo en los destacados.
// - abrir (opcional): qué abre el botón del destacado. «ajustes:<sección>» (general, pc, agents, extensions, media, connection,
//   advanced, about, connectors) o una dirección https.
// - dibujo (opcional): el dibujo del destacado (ver DibujoDeNota). Sin él sale el icono de su tema, que se saca del id y del
//   título (temaNota.ts). Pon uno solo si cuenta lo mismo que la novedad.
// - solo (opcional): «nube» si solo existe en kywai cloud, «equipo» si solo existe en la app instalada (self host).
// Lo interno (pruebas, documentos, despliegues) no lleva nota.
//
// Orden: de la más nueva a la más vieja por fecha; el mismo día, las de notasDeParche/ por id (de la Z a la A) y
// después las de patchNotesAnteriores.ts (la lista de antes de la 1.31.0, que ya no se toca).
/// <reference types="vite/client" />
import type { Lang } from './i18n'
import { NOTAS_ANTERIORES } from './patchNotesAnteriores'

export type PatchNoteKind = 'destacado' | 'mejora' | 'arreglo'

export type PatchNoteText = { es: string } & Partial<Record<Exclude<Lang, 'es'>, string>>

/** Los dibujos que hay para un destacado (src/renderer/src/ui/header/DibujoNota.tsx). */
export type DibujoDeNota = 'radar' | 'ramas' | 'documentos' | 'equipo' | 'fuentes'

export interface PatchNote {
  id: string
  /** AAAA-MM-DD */
  fecha: string
  tipo: PatchNoteKind
  titulo: PatchNoteText
  texto?: PatchNoteText
  abrir?: string
  dibujo?: DibujoDeNota
  solo?: 'nube' | 'equipo'
}

const NOTAS_SUELTAS = Object.values(
  import.meta.glob<PatchNote>('./notasDeParche/*.ts', { eager: true, import: 'default' })
).sort((a, b) => b.id.localeCompare(a.id))

export const PATCH_NOTES: PatchNote[] = [...NOTAS_SUELTAS, ...NOTAS_ANTERIORES].sort((a, b) => b.fecha.localeCompare(a.fecha))
