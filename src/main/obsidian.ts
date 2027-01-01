// Carpeta de Obsidian del proyecto (idea de un reel, 18 dic 2026): quien ya lleva sus notas en Obsidian elige su
// carpeta (la «bóveda») en la pestaña Memoria. Desde entonces:
// - kywai escribe la memoria y las instrucciones del proyecto como notas .md en <bóveda>/kywai/<proyecto>/ y las pone
//   al día solas cada vez que cambia la memoria (Obsidian las ve al momento, con su vista de grafo y sus tareas).
// - Los agentes saben que esa carpeta existe y pueden leer las notas del usuario como documentos del proyecto (solo
//   leer: no las cambian ni borran salvo que el usuario lo pida). La carpeta kywai/ es de kywai.
// Todo es local: ni conectores ni servicios de pago. Sin carpeta elegida no hace nada.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
import type { MemoryEntry, MemoryKind, ObsidianStatus } from '@shared/types'
import { tr } from '@shared/i18n'
import * as store from './projects'

/** Subcarpeta de la bóveda donde escribe kywai (la única que toca). */
export const KYWAI_DIR = 'kywai'
const SYNC_DELAY_MS = 1500
/** Para no recorrer bóvedas enormes: como mucho tantas notas y tantos niveles. */
const MAX_SCAN = 5000
const MAX_DEPTH = 8
/** Notas recientes que se nombran en cada encargo. */
const PROMPT_NOTES = 20

const SECTION: { kind: MemoryKind; title: string }[] = [
  { kind: 'decision', title: 'Decisiones' },
  { kind: 'preference', title: 'Preferencias' },
  { kind: 'fact', title: 'Datos' },
  { kind: 'ruled_out', title: 'Ya probado (no repetir)' },
  { kind: 'pending', title: 'Pendientes' }
]

/** Nombre de carpeta válido en Windows, Mac y Linux a partir del nombre del proyecto. */
export function safeFolderName(name: string): string {
  const clean = name
    .replace(/[<>:"/\\|?*#^[\]\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
  return clean || 'Proyecto'
}

const isoDay = (ts: number): string => new Date(ts).toISOString().slice(0, 10)
const yamlText = (s: string): string => JSON.stringify(s)

function who(e: MemoryEntry): string {
  if (e.by === 'user') return 'tú'
  return e.taskTitle ? `${e.byName}, «${e.taskTitle}»` : e.byName
}

/** La nota «Memoria.md»: una sección por tipo, lo confirmado primero; los pendientes, como casillas de Obsidian. */
export function memoryNote(projectName: string, entries: MemoryEntry[], hasInstructions: boolean, now = Date.now()): string {
  const active = entries.filter((e) => e.status !== 'superseded')
  const out = [
    '---',
    `proyecto: ${yamlText(projectName)}`,
    `actualizado: ${new Date(now).toISOString()}`,
    'origen: kywai',
    'tags: [kywai, memoria]',
    '---',
    '',
    `# Memoria de ${projectName}`,
    '',
    '> La escribe kywai y se pone al día sola: los cambios hechos aquí se pierden. Para cambiar algo, usa la pestaña',
    '> Memoria de kywai. Lo «fijado» lo dijo o corrigió el usuario; lo demás lo anotaron los agentes y se mantiene solo.'
  ]
  if (hasInstructions) out.push('', 'Instrucciones para los agentes: [[Instrucciones]]')
  if (!active.length) out.push('', '_Todavía no hay nada en la memoria de este proyecto._')
  for (const { kind, title } of SECTION) {
    const list = active
      .filter((e) => e.kind === kind)
      .sort((a, b) => (a.status === b.status ? b.updatedAt - a.updatedAt : a.status === 'confirmed' ? -1 : 1))
    if (!list.length) continue
    out.push('', `## ${title}`, '')
    for (const e of list) {
      const text = e.text.replace(/\s+/g, ' ').trim()
      const tail = `_(${e.status === 'confirmed' && e.by !== 'user' ? 'fijado · ' : ''}${who(e)}, ${isoDay(e.createdAt)})_`
      out.push(kind === 'pending' ? `- [ ] ${text} ${tail}` : `- ${text} ${tail}`)
    }
  }
  return out.join('\n') + '\n'
}

export function instructionsNote(projectName: string, instructions: string, now = Date.now()): string {
  return [
    '---',
    `proyecto: ${yamlText(projectName)}`,
    `actualizado: ${new Date(now).toISOString()}`,
    'origen: kywai',
    'tags: [kywai, instrucciones]',
    '---',
    '',
    `# Instrucciones de ${projectName}`,
    '',
    '> Las siguen todos los agentes de kywai en este proyecto. Se cambian en la pestaña Memoria de kywai.',
    '',
    instructions.trim(),
    ''
  ].join('\n')
}

function vaultOf(projectId: string): string | null {
  const v = store.getProject(projectId).obsidianVault
  return typeof v === 'string' && v ? v : null
}

/** Carpeta de este proyecto dentro de la bóveda. */
export function projectNotesDir(vault: string, projectName: string): string {
  return join(vault, KYWAI_DIR, safeFolderName(projectName))
}

/** Escribe ahora las notas del proyecto en la bóveda. Devuelve el estado (con el error si no se pudo). */
export function syncObsidian(projectId: string, now = Date.now()): ObsidianStatus {
  const st = store.getProject(projectId)
  const vault = vaultOf(projectId)
  if (!vault) return obsidianStatus(projectId)
  try {
    if (!existsSync(vault) || !statSync(vault).isDirectory()) throw new Error(tr('La carpeta de Obsidian ya no existe'))
    const dir = projectNotesDir(vault, st.project.name)
    mkdirSync(dir, { recursive: true })
    const instructions = (st.instructions ?? '').trim()
    writeFileSync(join(dir, 'Memoria.md'), memoryNote(st.project.name, (st.memory ?? []).filter((e) => !e.privateTo), !!instructions, now), 'utf8')
    if (instructions) writeFileSync(join(dir, 'Instrucciones.md'), instructionsNote(st.project.name, instructions, now), 'utf8')
    st.obsidianSyncedAt = now
    st.obsidianError = undefined
  } catch (e) {
    st.obsidianError = e instanceof Error ? e.message : String(e)
  }
  store.scheduleSave(projectId, false)
  return obsidianStatus(projectId)
}

const timers = new Map<string, ReturnType<typeof setTimeout>>()

/** Tras un cambio de la memoria: pone las notas al día al poco (varios cambios seguidos = una sola escritura). */
export function syncObsidianSoon(projectId: string): void {
  if (!vaultOf(projectId)) return
  const prev = timers.get(projectId)
  if (prev) clearTimeout(prev)
  timers.set(
    projectId,
    setTimeout(() => {
      timers.delete(projectId)
      try {
        syncObsidian(projectId)
      } catch (e) {
        console.error('[cowork] no se pudo escribir en Obsidian', projectId, e)
      }
    }, SYNC_DELAY_MS)
  )
}

/** Elige (o quita, con null) la carpeta de Obsidian del proyecto. Al elegirla, escribe las notas al momento. */
export function setObsidianVault(projectId: string, dir: string | null): ObsidianStatus {
  const st = store.getProject(projectId)
  if (dir === null) {
    st.obsidianVault = undefined
    st.obsidianSyncedAt = undefined
    st.obsidianError = undefined
    store.scheduleSave(projectId)
    return obsidianStatus(projectId)
  }
  if (!isAbsolute(dir) || !existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(tr('Esa carpeta no existe'))
  st.obsidianVault = dir
  store.scheduleSave(projectId)
  return syncObsidian(projectId)
}

interface NoteFile {
  rel: string
  mtime: number
}

/** Notas .md de la bóveda (sin las de kywai/ ni las carpetas ocultas como .obsidian o .trash). */
export function vaultNotes(vault: string): NoteFile[] {
  const out: NoteFile[] = []
  const walk = (dir: string, depth: number): void => {
    if (depth > MAX_DEPTH || out.length >= MAX_SCAN) return
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      return
    }
    for (const name of names) {
      if (out.length >= MAX_SCAN) return
      if (name.startsWith('.') || name === 'node_modules') continue
      const full = join(dir, name)
      if (depth === 0 && name === KYWAI_DIR) continue
      let s
      try {
        s = statSync(full)
      } catch {
        continue
      }
      if (s.isDirectory()) walk(full, depth + 1)
      else if (name.toLowerCase().endsWith('.md')) out.push({ rel: relative(vault, full).split(sep).join('/'), mtime: s.mtimeMs })
    }
  }
  walk(vault, 0)
  return out
}

export function obsidianStatus(projectId: string): ObsidianStatus {
  const st = store.getProject(projectId)
  const vault = vaultOf(projectId)
  if (!vault) return { vault: null }
  const exists = existsSync(vault)
  return {
    vault,
    isVault: exists && existsSync(join(vault, '.obsidian')),
    notes: exists ? vaultNotes(vault).length : 0,
    folder: `${KYWAI_DIR}/${safeFolderName(st.project.name)}`,
    syncedAt: st.obsidianSyncedAt,
    error: exists ? st.obsidianError : tr('La carpeta de Obsidian ya no existe')
  }
}

/** Lo que reciben los agentes en cada encargo si el proyecto tiene carpeta de Obsidian (vacío si no). */
export function obsidianPromptSection(projectId: string): string[] {
  const vault = vaultOf(projectId)
  if (!vault || !existsSync(vault)) return []
  const recent = vaultNotes(vault)
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, PROMPT_NOTES)
  const out = [
    '',
    '## Notas de Obsidian del usuario',
    `El usuario lleva sus notas en Obsidian, en la carpeta ${vault} (archivos .md con enlaces [[así]]). Si la tarea lo pide o te ayuda, búscalas y léelas ahí como documentos del proyecto. No cambies, muevas ni borres sus notas salvo que el usuario lo pida. La subcarpeta ${KYWAI_DIR}/ la escribe kywai: no la edites.`
  ]
  if (recent.length) out.push('Notas tocadas hace poco:', ...recent.map((n) => `- ${n.rel}`))
  return out
}
