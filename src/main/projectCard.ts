// Ficha de estado de cada proyecto (30 nov 2026). Todo de solo lectura: mira la carpeta de trabajo con git (log, ramas,
// worktrees, status) y lee AGENTS.md / CLAUDE.md / GEMINI.md. No escribe ni borra nada, no abre ningún otro archivo (nunca
// uno que parezca un secreto) y no llama a ningún modelo. Lo puro —estados, reglas, filtros, «Continuar»— está en
// src/shared/projectCard.ts.
import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { join, normalize, sep } from 'node:path'
import type { ProjectSummary } from '@shared/types'
import { extractRules, statusFor, type CardBranch, type CardFolder, type ProjectCard } from '@shared/projectCard'

/** Ejecuta git en una carpeta y devuelve su salida; rechaza si git falla (inyectable en las pruebas). */
export type CardGit = (cwd: string, args: string[]) => Promise<string>

export const cardGit: CardGit = (cwd, args) =>
  new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      // GIT_OPTIONAL_LOCKS=0: ni `status` toca el índice. Sin pedir contraseñas ni abrir editores.
      { cwd, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat', LC_ALL: 'C' }, maxBuffer: 4 * 1024 * 1024, timeout: 15_000, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) reject(new Error((stderr || err.message).trim().split('\n').slice(-2).join(' ')))
        else resolve(stdout.replace(/\s+$/, ''))
      }
    )
  })

/** Los únicos archivos de texto que se abren de un proyecto. */
const RULE_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'] as const
const MAX_RULE_FILE = 256 * 1024
/** Ramas que se miran por proyecto (las más recientes) y cuántas se enseñan. */
const MAX_BRANCHES = 40
const MAX_SHOWN = 8
const SUBJECT_CHARS = 90

export interface CardDeps {
  git?: CardGit
  now?: number
  /** Lee un archivo de texto de la carpeta (para las pruebas); sin él, el disco de verdad. */
  readText?: (workDir: string, name: string) => string | null
  exists?: (path: string) => boolean
}

/** Lee AGENTS.md y compañía sin seguir enlaces que salgan de la carpeta ni abrir nada que no sea un archivo normal y pequeño. */
function readRuleFile(workDir: string, name: string): string | null {
  try {
    const abs = join(workDir, name)
    const st = lstatSync(abs)
    if (!st.isFile() || st.size > MAX_RULE_FILE) return null
    const root = realpathSync(workDir)
    const real = realpathSync(abs)
    if (real !== join(root, name) && !real.startsWith(root + sep)) return null
    return readFileSync(real, 'utf8')
  } catch {
    return null
  }
}

async function tryGit(git: CardGit, cwd: string, args: string[]): Promise<string | null> {
  try {
    return await git(cwd, args)
  } catch {
    return null
  }
}

/** Haz `fn` sobre cada elemento con como mucho `n` a la vez. */
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      for (;;) {
        const i = next++
        if (i >= items.length) return
        out[i] = await fn(items[i])
      }
    })
  )
  return out
}

/** La rama principal: la que dice origin/HEAD o, si no, main / master / trunk / develop si existe. */
async function defaultBranch(git: CardGit, dir: string): Promise<string | null> {
  const head = await tryGit(git, dir, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
  if (head?.startsWith('origin/')) return head.slice('origin/'.length)
  for (const b of ['main', 'master', 'trunk', 'develop']) {
    if ((await tryGit(git, dir, ['show-ref', '--verify', '--quiet', `refs/heads/${b}`])) !== null) return b
    if ((await tryGit(git, dir, ['show-ref', '--verify', '--quiet', `refs/remotes/origin/${b}`])) !== null) return b
  }
  return null
}

/** Cuántos commits de `ref` no están en ninguna de las referencias principales (local y remota): 0 = ya está fusionada. */
async function commitsAhead(git: CardGit, dir: string, bases: string[], ref: string): Promise<number> {
  const counts = await Promise.all(
    bases.map(async (b) => {
      const out = await tryGit(git, dir, ['rev-list', '--count', `${b}..${ref}`])
      return out === null ? null : Number.parseInt(out, 10)
    })
  )
  const ok = counts.filter((n): n is number => n !== null && Number.isFinite(n))
  return ok.length ? Math.min(...ok) : 0
}

/** Cambios sin guardar (archivos tocados o nuevos) de una carpeta; null si git no pudo mirar. */
async function dirtyCount(git: CardGit, dir: string): Promise<number | null> {
  const out = await tryGit(git, dir, ['status', '--porcelain'])
  if (out === null) return null
  return out ? out.split('\n').filter(Boolean).length : 0
}

interface Worktree {
  path: string
  branch: string | null
  head: string | null
  locked: boolean
  prunable: boolean
}

function parseWorktrees(out: string): Worktree[] {
  const list: Worktree[] = []
  for (const block of out.split(/\n\s*\n/)) {
    const w: Worktree = { path: '', branch: null, head: null, locked: false, prunable: false }
    for (const line of block.split('\n')) {
      if (line.startsWith('worktree ')) w.path = line.slice('worktree '.length)
      else if (line.startsWith('HEAD ')) w.head = line.slice('HEAD '.length)
      else if (line.startsWith('branch ')) w.branch = line.slice('branch '.length).replace(/^refs\/heads\//, '')
      else if (line === 'locked' || line.startsWith('locked ')) w.locked = true
      else if (line === 'prunable' || line.startsWith('prunable ')) w.prunable = true
    }
    if (w.path) list.push(w)
  }
  return list
}

/** Las ramas locales más recientes con lo que tienen sin fusionar. */
async function loadBranches(git: CardGit, dir: string, bases: string[], main: string | null, now: number): Promise<CardBranch[]> {
  const out = await tryGit(git, dir, ['for-each-ref', '--sort=-committerdate', `--count=${MAX_BRANCHES + 5}`, '--format=%(refname:short)%09%(committerdate:unix)%09%(upstream:track)%09%(contents:subject)', 'refs/heads'])
  if (!out) return []
  const rows = out
    .split('\n')
    .map((l) => l.split('\t'))
    .filter((p) => p.length >= 2 && p[0] && p[0] !== main)
    .slice(0, MAX_BRANCHES)
  const found = await pool(rows, 6, async (p): Promise<CardBranch | null> => {
    const ahead = await commitsAhead(git, dir, bases, p[0])
    if (ahead <= 0) return null
    const lastAt = (Number.parseInt(p[1], 10) || 0) * 1000
    const subject = p.slice(3).join(' ').replace(/\s+/g, ' ').trim()
    return {
      name: p[0],
      ahead,
      lastAt: lastAt && lastAt <= now + 86_400_000 ? lastAt : now,
      subject: subject.length > SUBJECT_CHARS ? `${subject.slice(0, SUBJECT_CHARS - 1).trimEnd()}…` : subject,
      // GitHub borra la rama al fusionar: si su remoto desapareció, casi seguro que ya se fusionó (con «squash» git no lo ve).
      ...(/\bgone\b/.test(p[2] ?? '') ? { likelyMerged: true } : {})
    }
  })
  return found.filter((b): b is CardBranch => b !== null).sort((a, b) => b.lastAt - a.lastAt)
}

/** Las carpetas de trabajo extra (git worktree) y si ya se pueden quitar. */
async function loadFolders(git: CardGit, dir: string, bases: string[], exists: (p: string) => boolean): Promise<CardFolder[]> {
  const out = await tryGit(git, dir, ['worktree', 'list', '--porcelain'])
  if (!out) return []
  // git escribe las rutas con «/» también en Windows: se dejan como las del sistema para compararlas y abrirlas.
  const [, ...extra] = parseWorktrees(out).map((w) => ({ ...w, path: normalize(w.path) }))
  return pool(
    extra.filter((w) => !w.prunable && exists(w.path)),
    4,
    async (w): Promise<CardFolder> => {
      let merged = false
      if (bases.length) {
        if (w.branch) merged = (await commitsAhead(git, dir, bases, w.branch)) === 0
        else if (w.head) merged = (await Promise.all(bases.map((b) => tryGit(git, dir, ['merge-base', '--is-ancestor', w.head as string, b])))).some((r) => r !== null)
      }
      const dirty = await dirtyCount(git, w.path)
      return { path: w.path, branch: w.branch, merged, clean: dirty === 0, ...(w.locked ? { locked: true } : {}) }
    }
  )
}

/** La ficha de un proyecto. Nunca lanza: lo que no se puede leer queda anotado en `note`. */
export async function buildProjectCard(p: ProjectSummary, deps: CardDeps = {}): Promise<ProjectCard> {
  const git = deps.git ?? cardGit
  const now = deps.now ?? Date.now()
  const exists = deps.exists ?? existsSync
  const readText = deps.readText ?? readRuleFile
  const card: ProjectCard = {
    projectId: p.id,
    name: p.name,
    ...(p.workDir ? { workDir: p.workDir } : {}),
    status: 'undecided',
    lastActivityAt: null,
    lastActivityFrom: null,
    isGit: false,
    defaultBranch: null,
    currentBranch: null,
    dirtyFiles: 0,
    hanging: [],
    folders: [],
    cleanable: [],
    rules: [],
    rulesFrom: []
  }
  const used = p.updatedAt && p.updatedAt - (p.createdAt || 0) > 60_000 ? p.updatedAt : null
  const dir = p.workDir
  if (!dir) {
    card.note = 'no-folder'
    if (used) Object.assign(card, { lastActivityAt: used, lastActivityFrom: 'project' as const })
    card.status = statusFor(card.lastActivityAt, now)
    return card
  }
  if (!exists(dir)) {
    card.note = 'missing'
    return card
  }

  // Reglas de «no tocar»: solo de AGENTS.md / CLAUDE.md / GEMINI.md.
  const seen = new Set<string>()
  for (const name of RULE_FILES) {
    const text = readText(dir, name)
    if (!text) continue
    const rules = extractRules(text).filter((r) => !seen.has(r.toLowerCase()))
    for (const r of rules) seen.add(r.toLowerCase())
    if (rules.length) {
      card.rules.push(...rules)
      card.rulesFrom.push(name)
    }
  }
  card.rules = card.rules.slice(0, 6)

  const inside = await tryGit(git, dir, ['rev-parse', '--is-inside-work-tree'])
  if (inside !== 'true') {
    card.note = 'no-git'
    if (used) Object.assign(card, { lastActivityAt: used, lastActivityFrom: 'project' as const })
    card.status = statusFor(card.lastActivityAt, now)
    return card
  }
  card.isGit = true
  card.currentBranch = await tryGit(git, dir, ['symbolic-ref', '--short', 'HEAD'])
  card.defaultBranch = await defaultBranch(git, dir)
  const main = card.defaultBranch
  const bases: string[] = []
  if (main) {
    if ((await tryGit(git, dir, ['show-ref', '--verify', '--quiet', `refs/heads/${main}`])) !== null) bases.push(main)
    if ((await tryGit(git, dir, ['show-ref', '--verify', '--quiet', `refs/remotes/origin/${main}`])) !== null) bases.push(`origin/${main}`)
  }

  const lastCommit = Number.parseInt((await tryGit(git, dir, ['log', '-1', '--all', '--format=%ct'])) ?? '', 10)
  const commitAt = Number.isFinite(lastCommit) && lastCommit > 0 ? Math.min(lastCommit * 1000, now) : null
  if (commitAt != null && (used == null || commitAt >= used)) Object.assign(card, { lastActivityAt: commitAt, lastActivityFrom: 'commit' as const })
  else if (used != null) Object.assign(card, { lastActivityAt: used, lastActivityFrom: 'project' as const })
  card.status = statusFor(card.lastActivityAt, now)

  card.dirtyFiles = (await dirtyCount(git, dir)) ?? 0
  if (bases.length) card.hanging = (await loadBranches(git, dir, bases, main, now)).slice(0, MAX_SHOWN)
  card.folders = await loadFolders(git, dir, bases, exists)
  // Solo se ofrece limpiar lo que ya está fusionado, sin cambios sin guardar y sin bloqueo.
  card.cleanable = card.folders.filter((f) => f.merged && f.clean && !f.locked)
  return card
}

/** Las fichas de todos los proyectos (de unos pocos en unos pocos para no saturar el disco). */
export async function buildProjectCards(projects: ProjectSummary[], deps: CardDeps = {}): Promise<ProjectCard[]> {
  const now = deps.now ?? Date.now()
  return pool(projects, 4, (p) => buildProjectCard(p, { ...deps, now }))
}
