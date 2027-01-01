import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, promises as fsp, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { AgentAccess, Artifact, ArtifactKind, Attachment, ChatMessage, ChatVersion, ChatVersions, ProjectFileRef, ProjectState, ProjectSummary, Task } from '@shared/types'
import type { RepoDeProyecto } from '@shared/reposDeProyecto'
import { INTERRUPTED_ERROR } from '@shared/defaults'
import { cleanBlockedError } from '@shared/blockedNotice'
import { reopensWork } from '@shared/chatOrder'
import { emit, emitMobileOnly } from './events'
import { safeUnzip, ZipRefused, ZIP_LIMITS, zipFolderName } from './safeUnzip'
import { esRaizNoEntregable, esRutaNoEntregable } from './noEntregables'
import { esPrivada } from './rutasPrivadas'
import { migrateMemory } from './memory'

const SAVE_DEBOUNCE_MS = 400
/** Lo más que se espera entre reintentos de guardar un proyecto. */
const SAVE_RETRY_MAX_MS = 30_000
const ID_RE = /^[a-z0-9][a-z0-9\-]{0,80}$/

let root = ''
const cache = new Map<string, ProjectState>()
const timers = new Map<string, NodeJS.Timeout>()

export function initProjects(workspaceRoot: string): void {
  root = join(workspaceRoot, 'projects')
  mkdirSync(root, { recursive: true })
}

export function projectsRoot(): string {
  return root
}

export function slugify(name: string, max = 32): string {
  const s = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
  return s || 'proyecto'
}

function randomSuffix(n = 6): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = randomBytes(n)
  let out = ''
  for (let i = 0; i < n; i++) out += alphabet[bytes[i] % alphabet.length]
  return out
}

export function isValidProjectId(id: unknown): id is string {
  return typeof id === 'string' && ID_RE.test(id)
}

function projectFile(dir: string): string {
  return join(dir, 'project.json')
}

/** Resolve a path relative to the project dir; null if it escapes the project (or it is one of kywai's own key files). */
export function resolveInProject(projectDir: string, relPath: string): string | null {
  if (typeof relPath !== 'string' || relPath.includes('\0')) return null
  const abs = resolve(projectDir, relPath)
  const rel = relative(projectDir, abs)
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null
  return esPrivada(abs) ? null : abs
}

export function toRelPath(projectDir: string, absOrRel: string): string | null {
  const abs = isAbsolute(absOrRel) ? absOrRel : resolve(projectDir, absOrRel)
  const rel = relative(projectDir, abs)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null
  return rel.split(sep).join('/')
}

/**
 * Una vez por proyecto: borra las copias antiguas de avances/ (una por tarea, muchas repetidas) y quita de Entregables y
 * Resultados lo que se registró de avances/ e historial/ (antes contaban como archivos nuevos). Las miniaturas de esos
 * avances en mensajes antiguos del chat se quedan sin imagen.
 */
export function cleanOldProgress(state: ProjectState): boolean {
  if (state.avancesCleaned) return false
  state.avancesCleaned = true
  if (!state.project.workDir) {
    const gone = new Set(state.artifacts.filter((a) => /^(avances|historial)\//.test(a.relPath)).map((a) => a.id))
    if (gone.size) {
      state.artifacts = state.artifacts.filter((a) => !gone.has(a.id))
      for (const t of state.tasks) if (t.artifactIds?.some((id) => gone.has(id))) t.artifactIds = t.artifactIds.filter((id) => !gone.has(id))
      for (const m of state.messages) if (m.artifactIds?.some((id) => gone.has(id))) m.artifactIds = m.artifactIds.filter((id) => !gone.has(id))
    }
  }
  try {
    rmSync(join(state.project.dir, 'avances'), { recursive: true, force: true })
  } catch (e) {
    console.error('[cowork] no se pudo borrar avances/', e)
  }
  return true
}

/**
 * Una vez por proyecto: quita de Entregables y Resultados lo que se registró de repos/ y graphify-out/ (un checkout, un
 * merge o un pull reescribía cientos de archivos y todos contaban como resultados de la tarea). Solo se borra del
 * registro: los archivos del disco no se tocan. En un proyecto con carpeta de trabajo propia las rutas son de la
 * carpeta del usuario, no de la interna, y no se miran.
 */
export function cleanRepoArtifacts(state: ProjectState): boolean {
  if (state.reposCleaned) return false
  state.reposCleaned = true
  if (state.project.workDir) return true
  const gone = new Set(state.artifacts.filter((a) => esRutaNoEntregable(a.relPath, true)).map((a) => a.id))
  if (gone.size) {
    state.artifacts = state.artifacts.filter((a) => !gone.has(a.id))
    for (const t of state.tasks) if (t.artifactIds?.some((id) => gone.has(id))) t.artifactIds = t.artifactIds.filter((id) => !gone.has(id))
    for (const m of state.messages) if (m.artifactIds?.some((id) => gone.has(id))) m.artifactIds = m.artifactIds.filter((id) => !gone.has(id))
  }
  return true
}

/**
 * Una vez por proyecto: quita de Entregables y Resultados los archivos de conversaciones/ (los chats guardados de kywai,
 * que cambian cuando se guarda un chat mientras una tarea corre y salían como «creados por el agente»). Solo se
 * quitan del registro: los archivos del disco no se tocan. Con carpeta de trabajo propia no se miran.
 */
export function cleanConversationArtifacts(state: ProjectState): boolean {
  if (state.conversacionesCleaned) return false
  state.conversacionesCleaned = true
  if (state.project.workDir) return true
  const gone = new Set(state.artifacts.filter((a) => /^conversaciones\//.test(a.relPath)).map((a) => a.id))
  if (gone.size) {
    state.artifacts = state.artifacts.filter((a) => !gone.has(a.id))
    for (const t of state.tasks) if (t.artifactIds?.some((id) => gone.has(id))) t.artifactIds = t.artifactIds.filter((id) => !gone.has(id))
    for (const m of state.messages) if (m.artifactIds?.some((id) => gone.has(id))) m.artifactIds = m.artifactIds.filter((id) => !gone.has(id))
  }
  return true
}

/** Quita de Entregables y Resultados compartido.json (la libreta interna de los proyectos compartidos). Solo del registro. */
export function cleanSidecarArtifacts(state: ProjectState): boolean {
  if (state.project.workDir) return false
  const gone = new Set(state.artifacts.filter((a) => a.relPath === 'compartido.json').map((a) => a.id))
  if (!gone.size) return false
  state.artifacts = state.artifacts.filter((a) => !gone.has(a.id))
  for (const t of state.tasks) if (t.artifactIds?.some((id) => gone.has(id))) t.artifactIds = t.artifactIds.filter((id) => !gone.has(id))
  for (const m of state.messages) if (m.artifactIds?.some((id) => gone.has(id))) m.artifactIds = m.artifactIds.filter((id) => !gone.has(id))
  return true
}

function sanitizeState(state: ProjectState): ProjectState {
  // Tasks left running by a previous session can't continue.
  let touched = cleanOldProgress(state)
  if (cleanSidecarArtifacts(state)) touched = true
  if (cleanRepoArtifacts(state)) touched = true
  if (cleanConversationArtifacts(state)) touched = true
  for (const t of state.tasks) {
    if (t.status === 'running' || t.status === 'pending' || t.status === 'blocked') {
      t.status = 'cancelled'
      t.error = t.error ?? INTERRUPTED_ERROR
      t.finishedAt = t.finishedAt ?? Date.now()
      touched = true
    }
  }
  // Avisos de «Bloqueada» de antes de limpiarlos: sin markdown ni las notas «Para la memoria».
  for (const t of state.tasks) {
    if (!t.needsYou || !t.error) continue
    const clean = cleanBlockedError(t.error)
    if (clean && clean !== t.error) {
      t.error = clean
      touched = true
    }
  }
  for (const m of state.messages) {
    if (m.streaming) m.streaming = false
    // El agente de una tarea a medias ya no sigue contando.
    if (m.work?.status === 'running') m.work = { ...m.work, status: 'stopped' }
  }
  if (touched) scheduleSave(state.project.id)
  return state
}

function readState(dir: string): ProjectState | null {
  try {
    const raw = JSON.parse(readFileSync(projectFile(dir), 'utf8')) as Partial<ProjectState>
    if (!raw.project || typeof raw.project.id !== 'string') return null
    return {
      project: { ...raw.project, dir },
      messages: Array.isArray(raw.messages) ? raw.messages : [],
      tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
      artifacts: Array.isArray(raw.artifacts) ? raw.artifacts : [],
      attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
      ...(Array.isArray(raw.contextIds) ? { contextIds: raw.contextIds.filter((x): x is string => typeof x === 'string') } : {}),
      memory: Array.isArray(raw.memory) ? migrateMemory(raw.memory.filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string')) : [],
      instructions: typeof raw.instructions === 'string' ? raw.instructions : '',
      memorySeq: typeof raw.memorySeq === 'number' && raw.memorySeq > 0 ? Math.floor(raw.memorySeq) : undefined,
      memoryForgotten: Array.isArray(raw.memoryForgotten) ? raw.memoryForgotten.filter((k): k is string => typeof k === 'string').slice(-200) : undefined,
      leanCode: raw.leanCode === true || undefined,
      adhdMode: raw.adhdMode === false ? false : undefined,
      restateMode: raw.restateMode === false ? false : undefined,
      privateNotes: raw.privateNotes === true || undefined,
      ...(typeof raw.obsidianVault === 'string' && raw.obsidianVault ? { obsidianVault: raw.obsidianVault } : {}),
      ...(typeof raw.obsidianSyncedAt === 'number' ? { obsidianSyncedAt: raw.obsidianSyncedAt } : {}),
      routines: Array.isArray(raw.routines) ? raw.routines.filter((r) => r && typeof r.id === 'string' && r.trigger && typeof r.request === 'string') : [],
      ...(Array.isArray(raw.calendario) ? { calendario: raw.calendario.filter((n) => n && typeof n.id === 'string' && typeof n.at === 'number' && typeof n.titulo === 'string') } : {}),
      ...(typeof raw.calendarioZona === 'string' ? { calendarioZona: raw.calendarioZona } : {}),
      ...(Array.isArray(raw.calendarioDiario) ? { calendarioDiario: raw.calendarioDiario.filter((x) => x && typeof x.id === 'string' && typeof x.at === 'number' && typeof x.titulo === 'string') } : {}),
      conversation: raw.conversation && typeof raw.conversation.id === 'string' ? raw.conversation : undefined,
      conversations: Array.isArray(raw.conversations) ? raw.conversations.filter((c) => c && typeof c.id === 'string') : [],
      historyImported: raw.historyImported === true,
      avancesCleaned: raw.avancesCleaned === true,
      reposCleaned: raw.reposCleaned === true,
      conversacionesCleaned: raw.conversacionesCleaned === true
    }
  } catch {
    return null
  }
}

/** ¿Tiene tareas esperando el «Resumen del día»? Sin cargar el proyecto si no estaba en memoria. */
export function projectHasDiario(id: string): boolean {
  if (!isValidProjectId(id)) return false
  const pick = (list: unknown): boolean => Array.isArray(list) && list.length > 0
  const cached = cache.get(id)
  if (cached) return pick(cached.calendarioDiario)
  try {
    const raw = JSON.parse(readFileSync(projectFile(join(root, id)), 'utf8')) as { calendarioDiario?: unknown }
    return pick(raw.calendarioDiario)
  } catch {
    return false
  }
}

/** ¿Tiene recordatorios sin avisar? Igual que projectHasRoutines: sin cargar el proyecto si no estaba en memoria. */
export function projectHasReminders(id: string): boolean {
  if (!isValidProjectId(id)) return false
  const pick = (list: unknown): boolean => Array.isArray(list) && list.some((n) => n && n.tipo === 'recordatorio' && !n.avisado)
  const cached = cache.get(id)
  if (cached) return pick(cached.calendario)
  try {
    const raw = JSON.parse(readFileSync(projectFile(join(root, id)), 'utf8')) as { calendario?: unknown }
    return pick(raw.calendario)
  } catch {
    return false
  }
}

/**
 * ¿Tiene rutinas el proyecto? Sin cargarlo en memoria si no estaba (el motor de rutinas lo mira en todos los proyectos
 * al arrancar y no hace falta tener en memoria el chat de cada uno).
 */
export function projectHasRoutines(id: string): boolean {
  if (!isValidProjectId(id)) return false
  const cached = cache.get(id)
  if (cached) return !!cached.routines?.length
  try {
    const raw = JSON.parse(readFileSync(projectFile(join(root, id)), 'utf8')) as { routines?: unknown }
    return Array.isArray(raw.routines) && raw.routines.length > 0
  } catch {
    return false
  }
}

export function listProjects(): ProjectSummary[] {
  const out: ProjectSummary[] = []
  let names: string[] = []
  try {
    names = readdirSync(root)
  } catch {
    return out
  }
  for (const name of names) {
    if (!isValidProjectId(name) || removing.has(name)) continue
    const cached = cache.get(name)
    if (cached) {
      out.push({ ...cached.project })
      continue
    }
    const dir = join(root, name)
    try {
      if (!statSync(dir).isDirectory()) continue
    } catch {
      continue
    }
    const st = readState(dir)
    if (st) out.push({ ...st.project, id: name, dir })
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt)
}

function cleanName(name: unknown): string {
  return (typeof name === 'string' ? name : '').replace(/\s+/g, ' ').trim().slice(0, 80)
}

export function createProject(name: string): ProjectSummary {
  const clean = cleanName(name) || 'Nuevo proyecto'
  let id = ''
  let dir = ''
  for (let i = 0; i < 10; i++) {
    id = `${slugify(clean)}-${randomSuffix()}`
    dir = join(root, id)
    if (!existsSync(dir)) break
  }
  mkdirSync(join(dir, 'attachments'), { recursive: true })
  mkdirSync(join(dir, 'artifacts'), { recursive: true })
  const now = Date.now()
  const project: ProjectSummary = { id, name: clean, dir, createdAt: now, updatedAt: now }
  const state: ProjectState = { project, messages: [], tasks: [], artifacts: [], attachments: [], avancesCleaned: true, reposCleaned: true, conversacionesCleaned: true }
  cache.set(id, state)
  writeState(state)
  return { ...project }
}

/**
 * Proyectos que se están borrando del disco. Mientras tanto nadie puede volver a cargarlos: la pantalla, con el proyecto
 * aún abierto, lo leía a mitad del borrado y el siguiente guardado lo escribía otra vez (el proyecto «volvía»).
 */
const removing = new Set<string>()

/** El borrado del disco ha terminado (bien o mal): si la carpeta sigue ahí, el proyecto vuelve a verse. */
export function projectRemovalDone(id: string): void {
  removing.delete(id)
}

/**
 * Quita un proyecto de kywai (deja de estar en memoria y sin guardados pendientes) y devuelve lo que hay que
 * borrar del disco: su carpeta interna (chat, tareas, adjuntos, resultados, historial y memoria) y, si trabajaba en
 * una carpeta del usuario, SOLO la subcarpeta .ai-cowork que creó la app dentro (la carpeta del usuario no se toca).
 * Con `removal` queda bloqueado hasta `projectRemovalDone`, que se llama al acabar de borrar las carpetas.
 */
export function forgetProject(id: string, removal = false): { dirs: string[]; taskIds: string[] } {
  const st = getProject(id)
  const dir = resolve(st.project.dir)
  // Por seguridad: solo se borra lo que está dentro de la carpeta de proyectos de kywai.
  if (!dir.startsWith(resolve(root) + sep)) throw new Error('La carpeta del proyecto no está donde debería: no se borra nada')
  const timer = timers.get(id)
  if (timer) clearTimeout(timer)
  timers.delete(id)
  cache.delete(id)
  if (removal) removing.add(id)
  const dirs = [dir]
  const wd = st.project.workDir
  if (wd && existsSync(join(wd, '.ai-cowork'))) dirs.push(join(wd, '.ai-cowork'))
  return { dirs, taskIds: st.tasks.map((t) => t.id) }
}

/**
 * Documentos de referencia del proyecto (ventana «Nuevo proyecto», campo «Contexto»): adjuntos que los agentes leen
 * cuando les sirven, aunque no vayan en ningún mensaje.
 */
export function setContextFiles(id: string, attachmentIds: string[]): void {
  const st = getProject(id)
  const known = new Set(st.attachments.map((a) => a.id))
  st.contextIds = [...new Set([...(st.contextIds ?? []), ...attachmentIds.filter((x) => known.has(x))])]
  scheduleSave(id)
}

/** Quita documentos de referencia (el archivo sigue entre los adjuntos del proyecto). */
export function removeContextFiles(id: string, attachmentIds: string[]): void {
  const st = getProject(id)
  st.contextIds = (st.contextIds ?? []).filter((x) => !attachmentIds.includes(x))
  scheduleSave(id)
}

export function renameProject(id: string, name: unknown): ProjectSummary {
  const clean = cleanName(name)
  if (!clean) throw new Error('Escribe un nombre para el proyecto')
  const st = getProject(id)
  st.project.name = clean
  st.project.updatedAt = Date.now()
  scheduleSave(id)
  return { ...st.project }
}

export function ensureFirstProject(): void {
  if (listProjects().length === 0) createProject('Mi primer proyecto')
}

export function getProject(id: string): ProjectState {
  if (!isValidProjectId(id)) throw new Error('Proyecto no válido')
  if (removing.has(id)) throw new Error('Proyecto no encontrado')
  let st = cache.get(id)
  if (!st) {
    const dir = join(root, id)
    const loaded = readState(dir)
    if (!loaded) throw new Error('Proyecto no encontrado')
    loaded.project.id = id
    st = sanitizeState(loaded)
    cache.set(id, st)
  }
  mkdirSync(join(st.project.dir, 'attachments'), { recursive: true })
  mkdirSync(join(st.project.dir, 'artifacts'), { recursive: true })
  return st
}

export function projectDir(id: string): string {
  return getProject(id).project.dir
}

/** Carpeta donde trabajan los agentes: la del usuario si dio acceso, si no la interna. */
export function workRoot(id: string): string {
  const p = getProject(id).project
  if (p.workDir && existsSync(p.workDir)) return p.workDir
  return p.dir
}

/** Comprueba que la carpeta elegida es razonable (no la raíz de un disco ni del sistema). */
export function validateWorkDir(dir: string): string {
  if (typeof dir !== 'string' || !isAbsolute(dir)) throw new Error('Ruta no válida')
  const abs = resolve(dir).replace(/[\\/]+$/, '')
  if (!existsSync(abs) || !statSync(abs).isDirectory()) throw new Error('La carpeta no existe')
  if (/^[A-Za-z]:$/.test(abs) || abs === '') throw new Error('Elige una carpeta concreta, no la raíz de un disco')
  const lower = abs.toLowerCase()
  if (lower === homedir().replace(/[\\/]+$/, '').toLowerCase()) {
    throw new Error('Elige una carpeta concreta, no toda tu carpeta de usuario')
  }
  const system = (
    process.platform === 'win32'
      ? [process.env.SystemRoot ?? 'C:\\Windows', process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
      : ['/System', '/Library', '/Applications', '/usr', '/bin', '/sbin', '/etc', '/private', '/var', '/opt']
  )
    .filter((x): x is string => !!x)
    .map((x) => x.toLowerCase())
  const sep = process.platform === 'win32' ? '\\' : '/'
  if (system.some((x) => lower === x || lower.startsWith(x + sep))) throw new Error('No se permite dar acceso a carpetas del sistema')
  return abs
}

export function setWorkDir(id: string, dir: string | null): ProjectSummary {
  const st = getProject(id)
  const antes = st.project.workDir
  st.project.workDir = dir ? validateWorkDir(dir) : undefined
  // Otra carpeta de trabajo: el repositorio que la ocupaba deja de ser del proyecto (su carpeta se queda en el disco).
  if (antes && antes !== st.project.workDir && st.project.repos) st.project.repos = st.project.repos.filter((r) => !r.principal)
  st.project.updatedAt = Date.now()
  scheduleSave(id)
  return { ...st.project }
}

/** Repositorios de GitHub del proyecto (reposDeProyecto.ts). */
export function setRepos(id: string, repos: RepoDeProyecto[]): void {
  const st = getProject(id)
  st.project.repos = repos.length ? repos : undefined
  scheduleSave(id)
}

/** Permisos de los agentes solo en este proyecto; sin valor, el proyecto sigue el ajuste general. */
export function setProjectAccess(id: string, access: AgentAccess | null): ProjectSummary {
  const st = getProject(id)
  st.project.agentAccess = access ?? undefined
  st.project.updatedAt = Date.now()
  scheduleSave(id)
  return { ...st.project }
}

/** Ruta absoluta de un archivo del proyecto: primero en la carpeta interna y luego en la de trabajo. */
export function resolveProjectFile(id: string, rel: string): string | null {
  const p = getProject(id).project
  for (const base of [p.dir, p.workDir]) {
    if (!base) continue
    const abs = resolveInProject(base, rel)
    if (abs && existsSync(abs)) return abs
  }
  return null
}

/**
 * Con carpeta de trabajo, copia los adjuntos a .ai-cowork/adjuntos para que los agentes los lean sin
 * salir de ella. Devuelve ruta original → ruta relativa a la carpeta donde trabajan.
 */
export function stageAttachments(id: string, atts: Attachment[]): Map<string, string> {
  const p = getProject(id).project
  const map = new Map<string, string>()
  for (const a of atts) map.set(a.relPath, a.relPath)
  if (!p.workDir || !existsSync(p.workDir)) return map
  const base = join(p.workDir, '.ai-cowork')
  mkdirSync(join(base, 'adjuntos'), { recursive: true })
  mkdirSync(join(base, 'entregables'), { recursive: true })
  const gi = join(base, '.gitignore')
  if (!existsSync(gi)) writeFileSync(gi, '# Carpeta de kywai: adjuntos y entregables\n*\n', 'utf8')
  for (const a of atts) {
    const name = basename(a.relPath)
    try {
      copyFileSync(join(p.dir, a.relPath), join(base, 'adjuntos', name))
      map.set(a.relPath, `.ai-cowork/adjuntos/${name}`)
    } catch {
      /* se deja la ruta original */
    }
  }
  return map
}

/** Deep copy for IPC. */
export function snapshotProject(id: string): ProjectState {
  return JSON.parse(JSON.stringify(getProject(id))) as ProjectState
}

function writeState(state: ProjectState): void {
  const file = projectFile(state.project.dir)
  const tmp = `${file}.tmp`
  const { dir: _dir, ...project } = state.project
  void _dir
  // Sin sangrías: se escribe tras cada cambio y en un chat largo eran parte del trabajo.
  writeFileSync(tmp, JSON.stringify({ ...state, project }), 'utf8')
  renameSync(tmp, file)
}

/**
 * Guarda el proyecto en un momento. Con `touch` (lo normal) cuenta como actividad y pone la hora en `updatedAt`;
 * sin él (abrir un chat, solo mirar) se guarda sin mover el proyecto en «más reciente» ni en la barra lateral.
 */
export function scheduleSave(id: string, touch = true): void {
  const st = cache.get(id)
  if (!st) return
  if (touch) st.project.updatedAt = Date.now()
  saveLater(id, SAVE_DEBOUNCE_MS)
}

/** Si no se puede escribir (disco lleno, un antivirus con el archivo), sigue pendiente y se reintenta cada vez más tarde. */
function saveLater(id: string, wait: number): void {
  const t = timers.get(id)
  if (t) clearTimeout(t)
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id)
      const st = cache.get(id)
      if (!st) return
      try {
        writeState(st)
      } catch (e) {
        console.error('[cowork] no se pudo guardar el proyecto', id, e)
        saveLater(id, Math.min(Math.max(wait, SAVE_DEBOUNCE_MS) * 2, SAVE_RETRY_MAX_MS))
      }
    }, wait)
  )
}

/** Escribe ya, insistiendo un poco (para el cierre, cuando no hay un «luego»). Lanza si no hay manera. */
export function writeNow(write: () => void): void {
  for (const wait of [50, 200, 0]) {
    try {
      return write()
    } catch (e) {
      if (!wait) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait)
    }
  }
}

export function flushAll(): void {
  for (const [id, t] of [...timers]) {
    clearTimeout(t)
    timers.delete(id)
    const st = cache.get(id)
    if (!st) continue
    try {
      writeNow(() => writeState(st))
    } catch (e) {
      console.error('[cowork] no se pudo guardar el proyecto', id, e)
      // Si no era para cerrar, queda pendiente.
      saveLater(id, SAVE_RETRY_MAX_MS)
    }
  }
}

// ---------- mutations (keep store and events in sync from the orchestrator) ----------

function upsertBy<T extends { id: string }>(list: T[], item: T): void {
  const i = list.findIndex((x) => x.id === item.id)
  if (i >= 0) list[i] = item
  else list.push(item)
}

/** Pone un mensaje en una lista de chat: el bloque de una tarea que vuelve a trabajar (una corrección) baja al final. */
export function placeMessage(list: ChatMessage[], m: ChatMessage): void {
  const i = list.findIndex((x) => x.id === m.id)
  if (i >= 0 && reopensWork(list[i], m)) list.splice(i, 1)
  upsertBy(list, { ...m })
}

/**
 * Lo de una petición cuya conversación ya no es la abierta (el equipo sigue en segundo plano mientras miras
 * otra): conversations.ts lo guarda en esa conversación y devuelve true. Sin router, todo va a la abierta.
 */
export interface ChatRouter {
  message(m: ChatMessage): boolean
  task(t: Task): boolean
}
let router: ChatRouter | null = null
export function setChatRouter(r: ChatRouter | null): void {
  router = r
}

const FINISHED_TASK: ReadonlySet<Task['status']> = new Set(['done', 'failed', 'cancelled'])

/** Guarda un mensaje. Devuelve false si fue a una conversación en segundo plano (no hay que enseñarlo en el chat abierto). */
export function upsertMessage(m: ChatMessage): boolean {
  if (router?.message(m)) return false
  const st = getProject(m.projectId)
  placeMessage(st.messages, m)
  scheduleSave(m.projectId)
  return true
}

export function upsertTask(t: Task): void {
  const st = getProject(t.projectId)
  const copy = JSON.parse(JSON.stringify(t)) as Task
  if (router?.task(copy)) {
    // De una conversación en segundo plano: mientras trabaja sigue en el proyecto (el equipo y el 3D la ven);
    // al terminar se queda solo en su conversación, para no guardarla con la que tengas abierta.
    if (FINISHED_TASK.has(copy.status)) st.tasks = st.tasks.filter((x) => x.id !== copy.id)
    else upsertBy(st.tasks, copy)
  } else {
    upsertBy(st.tasks, copy)
  }
  scheduleSave(t.projectId)
}

export function upsertArtifact(a: Artifact): void {
  const st = getProject(a.projectId)
  upsertBy(st.artifacts, { ...a })
  scheduleSave(a.projectId)
}

export function findArtifactByPath(projectId: string, relPath: string): Artifact | undefined {
  return getProject(projectId).artifacts.find((a) => a.relPath === relPath)
}

// ---------- attachments ----------

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.ts': 'text/typescript',
  '.py': 'text/x-python',
  '.xml': 'application/xml',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4'
}

export function mimeFor(name: string): string {
  return MIME[extname(name).toLowerCase()] ?? 'application/octet-stream'
}

export function isImageName(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|bmp)$/i.test(name)
}

/** Only [A-Za-z0-9._-], spaces → '-', keep extension. */
export function sanitizeFileName(name: string): string {
  const ext = extname(name)
  const base = name.slice(0, name.length - ext.length)
  const clean = (s: string): string =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/\s+/g, '-')
      .replace(/[^A-Za-z0-9._-]/g, '')
      .replace(/-{2,}/g, '-')
  const b = clean(base).replace(/^[.-]+/, '').slice(0, 80) || 'archivo'
  const e = clean(ext).slice(0, 12)
  return e && e !== '.' ? `${b}${e.startsWith('.') ? e : '.' + e}` : b
}

function uniqueName(dir: string, name: string): string {
  if (!existsSync(join(dir, name))) return name
  const ext = extname(name)
  const base = name.slice(0, name.length - ext.length)
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base}-${i}${ext}`
    if (!existsSync(join(dir, candidate))) return candidate
  }
  return `${base}-${randomSuffix(4)}${ext}`
}

const MAX_ATTACHMENT_BYTES = 500 * 1024 * 1024

export function copyAttachments(projectId: string, filePaths: string[]): Attachment[] {
  const st = getProject(projectId)
  const dir = join(st.project.dir, 'attachments')
  mkdirSync(dir, { recursive: true })
  const out: Attachment[] = []
  for (const p of filePaths.slice(0, 30)) {
    if (typeof p !== 'string' || !p || !isAbsolute(p) || esPrivada(resolve(p))) continue
    try {
      const s = statSync(p)
      if (!s.isFile() || s.size > MAX_ATTACHMENT_BYTES) continue
      const original = p.split(/[\\/]/).pop() || 'archivo'
      const name = uniqueName(dir, sanitizeFileName(original))
      copyFileSync(p, join(dir, name))
      const att: Attachment = {
        id: randomUUID(),
        name: original,
        relPath: `attachments/${name}`,
        mime: mimeFor(name),
        size: s.size
      }
      out.push(att)
      st.attachments.push(att)
      if (/\.zip$/i.test(name)) openZipAttachment(projectId, dir, name, att)
    } catch (e) {
      console.error('[cowork] no se pudo adjuntar', p, e)
    }
  }
  if (out.length) {
    scheduleSave(projectId)
    // Adjuntos nuevos (mensaje del escritorio o archivo subido desde el móvil): el móvil actualiza su lista.
    emitMobileOnly({ kind: 'attachments.updated', projectId, attachments: JSON.parse(JSON.stringify(st.attachments)) as Attachment[] })
  }
  return out
}

// —— ZIP adjuntos: se abren aparte, con límites (safeUnzip.ts), en la carpeta «nombre-zip» junto al .zip ——
const zipJobs = new Map<string, Promise<void>>()

function openZipAttachment(projectId: string, dir: string, name: string, att: Attachment): void {
  const folder = zipFolderName(name, (n) => existsSync(join(dir, n)))
  const job = (async () => {
    try {
      const buf = await fsp.readFile(join(dir, name))
      if (buf.length > ZIP_LIMITS.maxBytes) throw new ZipRefused('too-big')
      const r = await safeUnzip(buf, join(dir, folder))
      att.zip = { dir: `attachments/${folder}`, files: r.files }
    } catch (e) {
      att.zip = { refused: e instanceof ZipRefused ? e.problem : 'broken' }
      console.warn('[cowork] ZIP adjunto sin abrir', name, e instanceof Error ? e.message : e)
    }
    scheduleSave(projectId)
  })().finally(() => zipJobs.delete(att.id))
  zipJobs.set(att.id, job)
}

/** Espera a que se abran los ZIP de estos adjuntos (los agentes leen la carpeta, no el .zip). */
export async function zipsReady(atts: Attachment[]): Promise<void> {
  await Promise.all(atts.map((a) => zipJobs.get(a.id)).filter(Boolean))
}

function withoutVersions(m: ChatMessage): ChatMessage {
  const copy = { ...m }
  delete copy.versions
  return copy
}

/**
 * El chat donde se edita un mensaje: la conversación abierta del proyecto o, si escribes en el chat de al lado o en
 * otra ventana, la suya (conversations.ts la da con setEditableChat mientras dura ese envío).
 */
export interface EditableChat {
  projectId: string
  conversationId?: string
  messages: ChatMessage[]
  tasks: Task[]
  save(): void
}
let editableScope: ((projectId: string) => EditableChat | null) | null = null
export function setEditableChat(fn: ((projectId: string) => EditableChat | null) | null): void {
  editableScope = fn
}

function editableChat(projectId: string): EditableChat {
  const scoped = editableScope?.(projectId)
  if (scoped) return scoped
  const st = getProject(projectId)
  return {
    projectId,
    conversationId: st.conversation?.id,
    get messages() {
      return st.messages
    },
    set messages(v) {
      st.messages = v
    },
    get tasks() {
      return st.tasks
    },
    set tasks(v) {
      st.tasks = v
    },
    save: () => scheduleSave(projectId)
  }
}

/** La parte del chat desde el mensaje [i] (incluido) y las tareas de las peticiones que solo están ahí. */
function chatTail(st: EditableChat, i: number, busyRunIds: string[]): { messages: ChatMessage[]; tasks: Task[] } {
  const kept = new Set(st.messages.slice(0, i).map((m) => m.runId).filter(Boolean))
  const messages = st.messages.slice(i)
  const runs = new Set(messages.map((m) => m.runId).filter((r): r is string => !!r && !kept.has(r)))
  if (busyRunIds.some((r) => runs.has(r))) throw new Error('Esa petición sigue en marcha: detenla antes de editar el mensaje')
  return { messages, tasks: st.tasks.filter((t) => t.runId && runs.has(t.runId)) }
}

/** Quita del chat abierto esa parte (mensajes desde [i] y sus tareas) y, si se dan, pone otros al final. */
function replaceTail(st: EditableChat, i: number, tail: { messages: ChatMessage[]; tasks: Task[] }, next?: { messages: ChatMessage[]; tasks: Task[] }): void {
  const gone = new Set(tail.tasks.map((t) => t.id))
  st.messages.splice(i, st.messages.length - i, ...(next?.messages ?? []))
  st.tasks = [...st.tasks.filter((t) => !gone.has(t.id)), ...(next?.tasks ?? [])]
  st.save()
  emit({
    kind: 'messages.replaced',
    projectId: st.projectId,
    ...(st.conversationId ? { conversationId: st.conversationId } : {}),
    messageIds: tail.messages.map((m) => m.id),
    taskIds: tail.tasks.map((t) => t.id),
    ...(next ? { messages: next.messages.map((m) => ({ ...m })), tasks: next.tasks.map((t) => ({ ...t })) } : {})
  })
}

/**
 * Editar un mensaje tuyo en el mismo chat (como en Claude): quita del chat abierto ese mensaje y todo lo que vino
 * después (con las tareas de esas peticiones; lo que entregaron se queda en Resultados) y lo guarda como una versión
 * más de ese punto. Devuelve las versiones que llevará el mensaje nuevo (que será la última) y cómo deshacerlo si el
 * envío falla. No se puede si alguna de esas peticiones sigue en marcha ([busyRunIds]).
 */
export function rewindChat(projectId: string, messageId: string, busyRunIds: string[]): { versions: ChatVersions; undo: () => void } {
  const st = editableChat(projectId)
  const i = st.messages.findIndex((m) => m.id === messageId)
  if (i < 0) throw new Error('Ese mensaje ya no está en la conversación')
  const head = st.messages[i]
  if (head.author.type !== 'user') throw new Error('Solo se pueden editar tus mensajes')
  const tail = chatTail(st, i, busyRunIds)
  const prior = head.versions ?? { current: 0, others: [] }
  const bare = withoutVersions(head)
  const saved: ChatVersion = { at: prior.current, messages: [bare, ...tail.messages.slice(1)], tasks: tail.tasks }
  const others = [...prior.others, saved].sort((a, b) => a.at - b.at)
  replaceTail(st, i, tail)
  return {
    versions: { current: others.length, others },
    undo: () => replaceTail(st, st.messages.length, { messages: [], tasks: [] }, tail)
  }
}

/** Pone las versiones en tu mensaje nuevo (el de esa petición) una vez enviado. */
export function attachVersions(projectId: string, runId: string, versions: ChatVersions): ChatMessage | null {
  const st = editableChat(projectId)
  const m = [...st.messages].reverse().find((x) => x.runId === runId && x.author.type === 'user')
  if (!m) return null
  m.versions = versions
  st.save()
  return m
}

/**
 * Flechas ‹ › de un mensaje tuyo editado: enseña otra versión de ese punto del chat (el mensaje y lo que vino después,
 * con sus tareas) y guarda la que se veía. No se puede mientras esa parte del chat sigue trabajando.
 */
export function switchMessageVersion(projectId: string, messageId: string, to: number, busyRunIds: string[]): void {
  const st = editableChat(projectId)
  const i = st.messages.findIndex((m) => m.id === messageId)
  if (i < 0) throw new Error('Ese mensaje ya no está en la conversación')
  const v = st.messages[i].versions
  if (!v) throw new Error('Ese mensaje no tiene otras versiones')
  if (to === v.current) return
  const target = v.others.find((o) => o.at === to)
  if (!target || !target.messages.length) throw new Error('Esa versión ya no existe')
  const tail = chatTail(st, i, busyRunIds)
  const bare = withoutVersions(st.messages[i])
  const others = [...v.others.filter((o) => o !== target), { at: v.current, messages: [bare, ...tail.messages.slice(1)], tasks: tail.tasks }].sort((a, b) => a.at - b.at)
  const head: ChatMessage = { ...target.messages[0], versions: { current: to, others } }
  replaceTail(st, i, tail, { messages: [head, ...target.messages.slice(1)], tasks: target.tasks })
}

/**
 * Clic derecho → Eliminar en Archivos o Resultados: borra el archivo del disco y lo quita de la lista del proyecto.
 * Un entregable puede estar en la carpeta del proyecto o en la de trabajo; un adjunto, solo en attachments/ (y sale
 * también del mensaje que lo llevaba).
 */
export async function deleteProjectFile(projectId: string, ref: ProjectFileRef): Promise<void> {
  const st = getProject(projectId)
  const artifactId = ref && 'artifactId' in ref && typeof ref.artifactId === 'string' ? ref.artifactId : null
  const attachmentId = ref && 'attachmentId' in ref && typeof ref.attachmentId === 'string' ? ref.attachmentId : null
  if (artifactId) {
    const a = st.artifacts.find((x) => x.id === artifactId)
    if (!a) throw new Error('No existe ese archivo')
    const abs = resolveProjectFile(projectId, a.relPath)
    if (abs) await fsp.rm(abs, { force: true })
    st.artifacts.splice(st.artifacts.indexOf(a), 1)
  } else if (attachmentId) {
    const a = st.attachments.find((x) => x.id === attachmentId)
    if (!a) throw new Error('No existe ese adjunto')
    const abs = a.relPath.startsWith('attachments/') ? resolveInProject(st.project.dir, a.relPath) : null
    if (abs) await fsp.rm(abs, { force: true })
    // Lo que se sacó de un ZIP se va con él.
    const zipDir = a.zip && 'dir' in a.zip && a.zip.dir.startsWith('attachments/') ? resolveInProject(st.project.dir, a.zip.dir) : null
    if (zipDir) await fsp.rm(zipDir, { recursive: true, force: true })
    st.attachments.splice(st.attachments.indexOf(a), 1)
    // Fuera también de los mensajes, para que no vuelva a salir en Archivos.
    for (const m of st.messages) if (m.attachments?.some((x) => x.id === attachmentId)) m.attachments = m.attachments.filter((x) => x.id !== attachmentId)
    emitMobileOnly({ kind: 'attachments.updated', projectId, attachments: JSON.parse(JSON.stringify(st.attachments)) as Attachment[] })
  } else {
    throw new Error('Archivo no válido')
  }
  scheduleSave(projectId)
  emit({ kind: 'files.deleted', projectId, artifactIds: artifactId ? [artifactId] : [], attachmentIds: attachmentId ? [attachmentId] : [] })
}

/** Lo que puede pesar como mucho una hoja de cálculo guardada desde el editor. */
export const MAX_SHEET_COPY_BYTES = 50 * 1024 * 1024
const SHEET_COPY_EXT = ['.xlsx', '.xls', '.ods', '.csv']

/**
 * «Guardar copia» del editor de hojas de cálculo (vista previa): escribe lo editado junto al original, con otro nombre
 * («ventas (editado).xlsx», o «-2», «-3» si ya existe) y lo añade a los archivos del proyecto. El original nunca se
 * toca: el editor no conserva sus colores ni formatos. Devuelve el archivo nuevo.
 */
export async function saveSheetCopy(projectId: string, sourceRel: unknown, name: unknown, base64: unknown): Promise<Artifact> {
  if (typeof sourceRel !== 'string' || typeof name !== 'string' || typeof base64 !== 'string') throw new Error('Datos no válidos')
  const source = resolveProjectFile(projectId, sourceRel)
  if (!source) throw new Error('No existe ese archivo')
  const clean = basename(name.replace(/\\/g, '/')).replace(/[\u0000-\u001f<>:"|?*]/g, '').trim()
  const ext = extname(clean).toLowerCase()
  if (!clean || !SHEET_COPY_EXT.includes(ext)) throw new Error('Formato de hoja de cálculo no válido')
  if (base64.length > Math.ceil((MAX_SHEET_COPY_BYTES * 4) / 3) + 4) throw new Error('El archivo es demasiado grande')
  const bytes = Buffer.from(base64, 'base64')
  if (!bytes.length) throw new Error('El archivo está vacío')
  const dir = resolve(source, '..')
  const file = uniqueName(dir, clean)
  const abs = join(dir, file)
  await fsp.writeFile(abs, bytes)
  const relDir = sourceRel.replace(/\\/g, '/').split('/').slice(0, -1).join('/')
  const relPath = relDir ? `${relDir}/${file}` : file
  const a: Artifact = { id: randomUUID(), projectId, name: file, relPath, kind: artifactKind(file), size: bytes.length, createdAt: Date.now() }
  upsertArtifact(a)
  emit({ kind: 'artifact.created', artifact: { ...a } })
  return a
}

// ---------- artifacts ----------

export function artifactKind(name: string): ArtifactKind {
  const ext = extname(name).toLowerCase().slice(1)
  if (ext === 'html' || ext === 'htm') return 'html'
  if (ext === 'md' || ext === 'markdown') return 'markdown'
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(ext)) return 'image'
  if (
    [
      'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'css', 'scss', 'json', 'yml', 'yaml', 'toml', 'xml', 'sh', 'ps1',
      'bat', 'cmd', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'sql', 'lua', 'gd',
      'vue', 'svelte', 'ini', 'csv'
    ].includes(ext)
  )
    return 'code'
  if (ext === 'txt' || ext === 'log' || ext === '') return 'text'
  return 'other'
}

export interface FileStamp {
  mtime: number
  size: number
}

const SKIP_DIRS = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', 'out', 'target', 'bin', 'obj', 'coverage'])
const MAX_SCAN = 20_000
/** Carpetas de la app dentro de la carpeta interna de un proyecto: nunca son entregables. */
export const APP_DIRS = new Set(['avances', 'historial', 'conversaciones'])

/** Recursive snapshot of the project's output files (relPath → mtime/size). Skips attachments, hidden dirs and project.json. */
export async function snapshotFiles(dir: string): Promise<Map<string, FileStamp>> {
  const out = new Map<string, FileStamp>()
  // Si la carpeta de trabajo contiene los datos de kywai (p. ej. la propia app), se ignoran.
  const internal = root ? resolve(root, '..').toLowerCase() : ''
  // En la carpeta interna del proyecto (la que tiene project.json), avances/ (copias de las imágenes que el agente
  // miró mientras trabajaba) e historial/ son de la app, no resultados: si no, salían en Entregables en cada tarea.
  const isProjectDir = existsSync(join(dir, 'project.json'))
  const walk = async (rel: string, depth: number): Promise<void> => {
    if (out.size >= MAX_SCAN || depth > 8) return
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fsp.readdir(join(dir, rel), { withFileTypes: true })
    } catch {
      return
    }
    const files: string[] = []
    const dirs: string[] = []
    for (const e of entries) {
      // Se ignoran las carpetas ocultas salvo .ai-cowork/entregables (documentos creados por los agentes).
      if (e.name.startsWith('.') && !(rel === '' && e.name === '.ai-cowork')) continue
      if (rel === '.ai-cowork' && e.name !== 'entregables') continue
      const childRel = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) {
        if (e.name === 'attachments' ? !rel : SKIP_DIRS.has(e.name)) continue
        if (!rel && isProjectDir && APP_DIRS.has(e.name)) continue
        // Clones y worktrees (repos/) y el mapa del código (graphify-out/): un checkout o un pull los reescribe y no son resultados.
        if (!rel && esRaizNoEntregable(e.name, isProjectDir)) continue
        if (internal && resolve(dir, childRel).toLowerCase() === internal) continue
        dirs.push(childRel)
      } else if (e.isFile()) {
        if (!rel && (e.name === 'project.json' || e.name.startsWith('project.json'))) continue
        // compartido.json: la libreta interna de los proyectos compartidos; no es un resultado de ninguna tarea.
        if (!rel && isProjectDir && e.name === 'compartido.json') continue
        files.push(childRel)
      }
    }
    // Los archivos de una carpeta, de 32 en 32: uno a uno se tardaba varias veces más.
    for (let i = 0; i < files.length && out.size < MAX_SCAN; i += 32) {
      const part = files.slice(i, i + 32)
      const stats = await Promise.all(part.map((f) => fsp.stat(join(dir, f)).catch(() => null)))
      stats.forEach((s, j) => {
        if (s && out.size < MAX_SCAN) out.set(part[j], { mtime: s.mtimeMs, size: s.size })
      })
    }
    for (const d of dirs) await walk(d, depth + 1)
  }
  await walk('', 0)
  return out
}

/**
 * Archivos que un agente dejó en la carpeta de adjuntos (attachments/ o, con carpeta de trabajo, .ai-cowork/adjuntos/)
 * desde `since` y que no son adjuntos del usuario. snapshotFiles no mira ahí: sin esto, la imagen que Codex editó y
 * guardó junto al original («quita el logo») no salía en el chat. Rutas relativas como las de los entregables.
 */
export async function strayAttachmentFiles(id: string, since: number): Promise<Map<string, FileStamp>> {
  const st = getProject(id)
  const p = st.project
  const userNames = new Set(st.attachments.map((a) => basename(a.relPath)))
  const out = new Map<string, FileStamp>()
  const dirs: [string, string][] = [[join(p.dir, 'attachments'), 'attachments/']]
  if (p.workDir) dirs.push([join(p.workDir, '.ai-cowork', 'adjuntos'), '.ai-cowork/adjuntos/'])
  for (const [dir, prefix] of dirs) {
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const e of entries) {
      if (!e.isFile() || e.name.startsWith('.') || userNames.has(e.name)) continue
      try {
        const s = await fsp.stat(join(dir, e.name))
        // Un par de segundos de margen: algunos sistemas de archivos redondean la hora.
        if (s.mtimeMs >= since - 2000) out.set(`${prefix}${e.name}`, { mtime: s.mtimeMs, size: s.size })
      } catch {
        /* vanished */
      }
    }
  }
  return out
}

/** Write text to artifacts/<slug>.md (deduped) and return the relPath. */
export function writeTextArtifact(projectId: string, title: string, text: string): string {
  const dir = join(projectDir(projectId), 'artifacts')
  mkdirSync(dir, { recursive: true })
  const name = uniqueName(dir, `${slugify(title, 48)}.md`)
  writeFileSync(join(dir, name), text, 'utf8')
  return `artifacts/${name}`
}
