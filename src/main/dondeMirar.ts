// Dónde mirar: qué archivos usó de verdad cada tarea, para que quien llega después no recorra el proyecto entero.
//
// 29 dic 2026: «manda a los agentes, incluso a los que salen en hilos, a releer todo el proyecto». Un agente que
// retoma su sesión ya sabe dónde está cada cosa; uno que empieza de cero (otro agente, otro hilo, quien aconseja o
// revisa el plan) no, y lo buscaba todo otra vez. kywai ve pasar cada archivo que abren o cambian (el registro de la
// tarea), así que lo apunta y se lo da al siguiente. No gasta ningún modelo. Se guarda en
// workspace/donde-mirar/<proyecto>.json, fuera de la carpeta donde trabajan los agentes.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { wordsOf } from '@shared/rankHistory'
import type { TraceUpdate } from './agents/types'
import { editedPathsFromTrace } from './editClash'
import { toRelPath } from './projects'

export interface Mirado {
  /** La tarea (o «consejo:<tarea>», «plan:<petición>»): lo siguiente de la misma se suma. */
  key: string
  runId: string
  conversationId: string
  title: string
  about: string
  agent: string
  at: number
  changed: string[]
  read: string[]
}

const MAX_GUARDADOS = 60
const MAX_ARCHIVOS = 12
const MAX_TAREAS = 4
const MAX_LISTA = 8

/** Para todos los que trabajan en una carpeta: situarse no es leerla entera. */
export const NO_RECORRER =
  '- No recorras ni leas el proyecto entero para situarte (gasta tiempo y tokens): busca por nombre o por texto lo que toca tu tarea y abre solo esos archivos, y de los largos solo la parte que haga falta. Solo se lee todo si la tarea es justo esa.'

let dir = ''
const cache = new Map<string, Mirado[]>()

/** Quién pregunta. `chats`: en un proyecto sin carpeta del usuario, solo se mira lo de su chat y sus hilos. */
export interface Cerca {
  runId: string
  conversationId: string
  chats?: readonly string[]
}

export function initDondeMirar(workspaceRoot: string): void {
  dir = join(workspaceRoot, 'donde-mirar')
  cache.clear()
}

const fileFor = (projectId: string): string => join(dir, `${projectId.replace(/[^\w.-]/g, '_')}.json`)

function load(projectId: string): Mirado[] {
  const hit = cache.get(projectId)
  if (hit) return hit
  let list: Mirado[] = []
  try {
    const raw = dir && existsSync(fileFor(projectId)) ? (JSON.parse(readFileSync(fileFor(projectId), 'utf8')) as unknown) : []
    if (Array.isArray(raw)) list = raw.filter((x): x is Mirado => !!x && typeof x.key === 'string' && typeof x.title === 'string' && Array.isArray(x.changed) && Array.isArray(x.read))
  } catch {
    list = []
  }
  cache.set(projectId, list)
  return list
}

/** Lo que no orienta a nadie: dependencias, lo de kywai, imágenes y los papeles de la raíz que ya se citan aparte. */
const FUERA = /(^|\/)(node_modules|\.git|\.ai-cowork|attachments|artifacts|graphify-out|dist|out|build)\/|\.(png|jpe?g|gif|webp|ico|pdf|zip|lock|log)$|^(readme|changelog|agents|claude|gemini|license)(\.[\w.]+)?$|^package(-lock)?\.json$/i
const RUTA = /[\p{L}\p{N}_@.\-/\\[\]]+\.[A-Za-z]\w{0,7}/gu

/** Los archivos del proyecto que abre o cambia un paso del registro: la herramienta de leer o la orden de la terminal (Codex). */
export function archivosDelPaso(u: TraceUpdate, root: string): { changed: string[]; read: string[] } {
  const rel = (p: string): string[] => {
    const r = toRelPath(root, p)
    if (!r || FUERA.test(r)) return []
    try {
      return statSync(join(root, r)).isFile() ? [r] : []
    } catch {
      return []
    }
  }
  const changed = editedPathsFromTrace(u).flatMap(rel)
  if (u.type !== 'tool' || !u.body) return { changed, read: [] }
  // «ruta (líneas 1–80)»: lo del paréntesis es de kywai.
  if (u.tool === 'read') return { changed, read: u.body.split('\n').slice(0, 20).flatMap((l) => [l.trim(), l.trim().replace(/\s+\([^()]*\)$/, '')].flatMap(rel).slice(0, 1)) }
  if (u.tool === 'command') return { changed, read: [...new Set(u.body.slice(0, 4000).match(RUTA) ?? [])].slice(0, 30).flatMap(rel) }
  return { changed, read: [] }
}

/** Va apuntando los archivos de un agente mientras trabaja en `root`. */
export function mirando(root: string): { seen: (u: TraceUpdate) => void; files: () => { changed: string[]; read: string[] } } {
  const changed = new Set<string>()
  const read = new Map<string, number>()
  return {
    seen: (u) => {
      const f = archivosDelPaso(u, root)
      for (const x of f.changed) changed.add(x)
      for (const x of f.read) read.set(x, (read.get(x) ?? 0) + 1)
    },
    // Si abrió muchos, primero los que volvió a abrir: son en los que trabajó.
    files: () => ({ changed: [...changed].slice(0, MAX_ARCHIVOS), read: [...read].filter(([x]) => !changed.has(x)).sort((a, b) => b[1] - a[1]).slice(0, MAX_ARCHIVOS).map(([x]) => x) })
  }
}

export function apuntarMirado(projectId: string, m: Mirado): void {
  if (!m.changed.length && !m.read.length) return
  const list = load(projectId)
  const old = list.find((x) => x.key === m.key)
  const changed = [...new Set([...m.changed, ...(old?.changed ?? [])])].slice(0, MAX_ARCHIVOS)
  const read = [...new Set([...m.read, ...(old?.read ?? [])])].filter((x) => !changed.includes(x)).slice(0, MAX_ARCHIVOS)
  save(projectId, [...list.filter((x) => x !== old), { ...m, about: m.about.slice(0, 600), changed, read }].slice(-MAX_GUARDADOS))
}

/** Al borrar un chat, también se olvida lo que miraron sus tareas. */
export function olvidarMirado(projectId: string, runs: ReadonlySet<string>): void {
  const list = load(projectId)
  const next = list.filter((m) => !runs.has(m.runId))
  if (next.length !== list.length) save(projectId, next)
}

function save(projectId: string, next: Mirado[]): void {
  cache.set(projectId, next)
  if (!dir) return
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(fileFor(projectId), JSON.stringify(next), 'utf8')
  } catch (e) {
    console.warn('[cowork] no se pudo guardar dónde miró cada tarea', (e as Error).message)
  }
}

/** Palabras de cualquier encargo: que dos digan «arreglar» no los hace parecidos. */
const CORRIENTES = new Set(wordsOf('arreglar cambiar hacer poner añadir quitar crear revisar comprobar probar mejorar preparar actualizar corregir escribir usar abrir cerrar mirar ver nuevo nueva proyecto archivo archivos código tarea usuario kywai app todo todos solo bien mejor fix add change update create review test new project file code task user all'))

const separar = (text: string): string => text.replace(/[/._-]+|(?<=\p{Ll})(?=\p{Lu})/gu, ' ')

/**
 * Los trabajos que orientan a quien empieza `about`: los de su petición y su hilo y, de los demás, los que hablan de lo
 * mismo (una palabra del título o dos del resto, sin contar las corrientes ni las que salen en más de la mitad).
 */
function parecidos(list: Mirado[], about: string, near: Cerca): Mirado[] {
  const docs = list.filter((m) => !near.chats || near.chats.includes(m.conversationId)).map((m) => ({ m, title: new Set(wordsOf(m.title)), rest: new Set(wordsOf(separar([m.about, ...m.changed, ...m.read].join(' ')))) }))
  const terms = [...new Set(wordsOf(separar(about)))].filter((w) => {
    if (CORRIENTES.has(w)) return false
    const n = docs.filter((d) => d.title.has(w) || d.rest.has(w)).length
    return n > 0 && (docs.length < 6 || n <= docs.length / 2)
  })
  return docs
    .map((d) => ({
      m: d.m,
      s: terms.reduce((n, w) => n + (d.title.has(w) ? 2 : d.rest.has(w) ? 1 : 0), 0),
      p: d.m.runId === near.runId ? 2 : d.m.conversationId === near.conversationId ? 1 : 0
    }))
    .filter((x) => x.p || x.s >= 2)
    .sort((a, b) => b.p - a.p || b.s - a.s || b.m.at - a.m.at)
    .slice(0, MAX_TAREAS)
    .map((x) => x.m)
}

/** La sección del encargo con esos archivos. Vacía si no hay nada parecido. */
export function dondeMirarLines(projectId: string, root: string, about: string, near: Cerca): string[] {
  const here = (files: string[]): string => files.filter((f) => existsSync(join(root, f))).slice(0, MAX_LISTA).map((f) => `\`${f}\``).join(', ')
  const lines = parecidos(load(projectId), about, near).flatMap((m) => {
    const changed = here(m.changed)
    const read = here(m.read)
    return changed || read ? [`- «${m.title}» (${m.agent}): ${[changed && `cambió ${changed}`, read && `consultó ${read}`].filter(Boolean).join('; ')}`] : []
  })
  if (!lines.length) return []
  return [
    '',
    '## Dónde mirar (archivos que ya encontraron otros agentes en trabajos relacionados)',
    'Es una pista, no una orden: empieza por los que tengan que ver con lo tuyo y busca otros solo si hace falta. Pueden haber cambiado desde entonces: lee cómo están ahora los que vayas a tocar.',
    ...lines
  ]
}
