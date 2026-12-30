/**
 * Notas de trabajo de los agentes: lo que escriben para contar lo que hicieron (una revisión, un resumen, el README de
 * una conexión) no es un entregable. El equipo (27 dic 2026): los agentes llenaban kywai de .md («artifacts/pr-review/
 * review-round-1.md», «artifacts/aws/README.md»). Como en Claude Projects, lo que se hizo se cuenta en la respuesta,
 * los archivos son solo lo que se pidió o el resultado del trabajo, y lo que hay que recordar va a la memoria.
 * Lo que aun así se escribe se mueve a una carpeta oculta: no sale como entregable, y quien sigue lo puede leer.
 */
import { basename, extname } from 'node:path'

/** Carpeta oculta de las notas de trabajo (la lista de archivos ignora las carpetas ocultas salvo .ai-cowork/entregables). */
export const NOTES_DIR = '.ai-cowork/notas'

/** Carpetas donde un agente deja lo que entrega. */
const AREAS = /^(artifacts|\.ai-cowork[\\/]entregables)[\\/]/i

/**
 * Nombres de archivo que cuentan el trabajo en vez de serlo. Fuera palabras que también son contenido de una app o una
 * web (changelog, todo, status, log): esas no se tocan nunca.
 */
const PROCESS =
  /(^|[-_. ])(review|reviews|revision|revisi[oó]n|revisiones|round|ronda|resumen|summary|notas?|notes?|progress|progreso|avances?|handoff|traspaso|pendientes|hallazgos|findings|informe[-_ ]de[-_ ](la[-_ ])?tarea|task[-_ ]report)([-_. \d]|$)/i

/** El README que explica una conexión o una configuración: solo en tareas de texto (el de una app entregada vale). */
const README = /^readme$/i

/**
 * El usuario pide un archivo o documento: entonces un .md suelto puede ser lo que quiere y no se toca. Ancho a
 * propósito: si duda, kywai deja el archivo donde está (un .md de más es mejor que perder uno pedido).
 */
const ASKS_FOR_FILE =
  /\.md\b|markdown|\breadme\b|\bdocum[eé]nt\w*|\b(archivo|fichero|docs?|gu[ií]a|informe|reporte|propuesta|file|document|documentation|guide|report|fichier|rapport|guide|arquivo|relat[oó]rio|proposta|pdf)s?\b|文件|文档|报告|फ़ाइल|फाइल|रिपोर्ट|दस्तावेज़/i

/**
 * La petición habla de lo mismo que una nota (en cualquier idioma y forma: «resumen» pide «summary.md», «notas de
 * versión» pide «release-notes.md»). En una tarea de archivo basta con eso para no mover nada.
 */
const NOTE_CONCEPT =
  /resum|summar|r[ée]sum[ée]|sum[aá]ri|\bnotas?\b|\bnotes?\b|revis|review|r[ée]vis|hallazg|finding|progres|progr[eè]s|avance|handoff|traspas|pendiente|\bround|\bronda|informe de (la )?tarea|task report|摘要|总结|笔记|审查|सारांश|नोट/i

/**
 * En una tarea de texto, pedir un resumen, unas notas o unos hallazgos también es pedir ese contenido (puede ser el
 * archivo). Revisar no cuenta: «revisa el PR» se contesta en la respuesta, y su informe es justo lo que se quiere evitar.
 */
const WRITES_NOTE =
  /resum|summar|r[ée]sum[ée]|sum[aá]ri|\bnotas?\b|\bnotes?\b|hallazg|finding|progres|progr[eè]s|avance|handoff|traspas|pendiente|摘要|总结|笔记|सारांश|नोट/i

export interface FreshFile {
  rel: string
  /** No existía antes de la tarea (lo creó ella). */
  isNew: boolean
}

const norm = (x: string): string => x.replace(/\\/g, '/').replace(/\/$/, '')

/**
 * Archivos de una tarea que son notas de trabajo y no entregables. Prudente: si duda, el archivo se queda donde está.
 * Solo .md nuevos, con nombre de nota (revisión, resumen, notas…; o README en una tarea de texto), en una carpeta de
 * entregables: sueltos ahí, o en una carpeta suya que en el disco no tiene nada más que notas (así nunca se toca nada de
 * una web, una app o unos documentos entregados). Nunca lo que el plan le asignó en «files» (archivo o carpeta), ni lo
 * que se pidió con esa palabra, ni nada si el usuario pidió un archivo o un documento.
 * `onDisk`: todas las rutas de la carpeta del proyecto tras la tarea (para saber qué más hay junto a cada nota).
 */
export function notasDeProceso(files: FreshFile[], deliverable: 'file' | 'text', userText: string, asked: { files?: string[]; text?: string } = {}, onDisk: string[] = files.map((f) => f.rel)): string[] {
  if (ASKS_FOR_FILE.test(userText)) return []
  const said = `${userText}\n${asked.text ?? ''}`.toLowerCase()
  if (deliverable === 'file' ? NOTE_CONCEPT.test(said) : WRITES_NOTE.test(userText)) return []
  const assigned = (asked.files ?? []).map(norm).filter(Boolean)
  const isAssigned = (rel: string): boolean => assigned.some((a) => norm(rel) === a || norm(rel).startsWith(`${a}/`))
  const isNote = (f: FreshFile): boolean => {
    if (!f.isNew || extname(f.rel).toLowerCase() !== '.md' || !AREAS.test(f.rel) || isAssigned(f.rel)) return false
    const name = basename(f.rel, extname(f.rel))
    const m = PROCESS.exec(name)
    // El README de una conexión solo dentro de su propia carpeta (suelto en artifacts/ puede ser el de una web entregada).
    if (!m) return deliverable === 'text' && README.test(name) && /^(artifacts|\.ai-cowork\/entregables)\/[^/]+\/.+/i.test(norm(f.rel))
    // En una tarea de texto, «revisa»/«review» en la petición no protege: su informe es justo lo que se quiere evitar.
    if (deliverable === 'text' && /^(review|reviews|revision|revisi[oó]n|revisiones|round|ronda)$/i.test(m[2])) return true
    return !said.includes(m[2].toLowerCase())
  }
  const notes = new Set(files.filter(isNote).map((f) => norm(f.rel)))
  if (!notes.size) return []
  // La carpeta de primer nivel dentro de la de entregables (artifacts/pr-review, .ai-cowork/entregables/x); '' si va suelta.
  const top = (rel: string): string => {
    const m = /^(artifacts|\.ai-cowork\/entregables)\/([^/]+)\/.+/i.exec(norm(rel))
    return m ? `${m[1]}/${m[2]}` : ''
  }
  const busy = new Set(onDisk.map(norm).filter((r) => !notes.has(r)).map(top).filter(Boolean))
  const out = [...notes].filter((rel) => !busy.has(top(rel)))
  // En una tarea de archivo, si lo único que dejó son notas, son el resultado.
  if (deliverable === 'file' && files.every((f) => out.includes(norm(f.rel)))) return []
  return files.map((f) => f.rel).filter((rel) => out.includes(norm(rel)))
}

/** Dónde se guarda una nota de trabajo: en su carpeta oculta, por tarea, con su nombre (la ruta con «/»). */
export function rutaDeNota(rel: string, taskId: string): string {
  const sub = rel.replace(/\\/g, '/').replace(AREAS, '').replace(/\//g, '-')
  return `${NOTES_DIR}/${taskId.slice(0, 8)}/${sub || basename(rel)}`
}

/** Regla del encargo: contar el trabajo en la respuesta, archivos solo si son el resultado. */
export function reglaSinArchivosDeProceso(): string {
  return (
    '- No crees archivos para contar tu trabajo: ni resúmenes, ni informes de revisión, ni notas de lo que hiciste, ni un README para explicar una conexión o una configuración. ' +
    'Todo eso va en tu respuesta: kywai la enseña en el chat y se la pasa entera a los agentes que siguen (quien corrige lee lo que escribió quien revisó). ' +
    'Crea archivos solo cuando la tarea los pide o cuando son el resultado del trabajo (el código, la imagen, el documento que el usuario quiere). ' +
    'Si el equipo debe recordar algo para más adelante, anótalo en la memoria del proyecto (anotar_memoria).'
  )
}

export interface NoteMove {
  from: string
  to: string
}

const escapeRe = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * La respuesta con las rutas viejas de las notas cambiadas por las nuevas: relativas (también con «./» o con «\\» de
 * Windows) y, si se da `root`, absolutas dentro de la carpeta del proyecto (pasan a la ruta absoluta nueva).
 */
export function cambiarRutas(text: string, moves: NoteMove[], root = ''): string {
  let out = text
  const swap = (from: string, to: string): void => {
    out = out.replace(new RegExp(`(?<![\\w.\\\\/-])${escapeRe(from)}(?![\\w.-]*[\\w-])`, 'g'), () => to)
  }
  for (const m of moves) {
    const forms = (x: string): string[] => [...new Set([x, x.replace(/\//g, '\\')])]
    if (root) {
      const r = root.replace(/[\\/]+$/, '')
      for (const sep of ['/', '\\']) for (const f of forms(m.from)) swap(`${r}${sep}${sep === '/' ? f.replace(/\\/g, '/') : f.replace(/\//g, '\\')}`, `${r}/${m.to}`)
    }
    for (const f of forms(m.from)) {
      swap(`./${f}`, m.to)
      swap(`.\\${f}`, m.to)
      swap(f, m.to)
    }
  }
  return out
}

/**
 * La respuesta de la tarea, con las notas movidas en su sitio nuevo, y una línea al final con las que no nombra. Así
 * el chat, el coordinador y quien siga (en esta petición o en otra) las encuentran.
 */
export function conNotas(text: string, moves: NoteMove[], line: (paths: string) => string, root = ''): string {
  if (!moves.length) return text
  const out = cambiarRutas(text, moves, root)
  const missing = moves.filter((m) => !out.includes(m.to)).map((m) => `\`${m.to}\``)
  return missing.length ? `${out.trimEnd()}\n\n${line(missing.join(', '))}` : out
}
