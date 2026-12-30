// «Crear PR» de una tarea (20 nov 2026; idea de Conductor, Codex app y Orca, que llevan el trabajo de cada agente a
// un pull request). Sube a una rama nueva SOLO los archivos que cambió la tarea, tal como están ahora en la carpeta,
// sin tocar tu rama, tus archivos ni lo que tengas a medias: arma el commit aparte (con un índice temporal de git) y
// lo empuja a origin. Después abre en el navegador la página de GitHub para crear el PR con el título y la
// descripción ya puestos (no hace falta `gh` ni ninguna clave: usa el acceso que ya tiene tu git).

import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { tr } from '@shared/i18n'

/** Ejecuta git en una carpeta (inyectable en las pruebas). */
export type GitRun = (args: string[], opts: { cwd: string; env?: Record<string, string> }) => Promise<string>

export const realGit: GitRun = (args, opts) =>
  new Promise((resolve, reject) => {
    execFile('git', args, { cwd: opts.cwd, env: { ...process.env, ...opts.env, GIT_TERMINAL_PROMPT: '0' }, maxBuffer: 8 * 1024 * 1024, timeout: 120_000 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).trim().split('\n').slice(-3).join(' ')))
      else resolve(stdout.trim())
    })
  })

/** owner/repo de un remoto de GitHub (https o ssh), o null. */
export function githubRepo(remote: string): string | null {
  const m = /github\.com[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(remote.trim())
  return m ? `${m[1]}/${m[2]}` : null
}

/** Nombre de rama a partir del título de la tarea: kywai/<palabras>-<sufijo>. */
export function branchName(title: string, now = Date.now()): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return `kywai/${slug || 'cambios'}-${now.toString(36).slice(-5)}`
}

export interface PrInput {
  /** Carpeta del proyecto (donde trabajan los agentes). */
  dir: string
  /** Archivos que cambió la tarea, relativos a dir. */
  files: string[]
  title: string
  body: string
  now?: number
}

export interface PrResult {
  branch: string
  base: string
  /** Página para crear el PR (solo si el remoto es de GitHub). */
  url?: string
}

export async function createTaskPr(input: PrInput, git: GitRun = realGit): Promise<PrResult> {
  const { dir } = input
  let root: string
  try {
    root = await git(['rev-parse', '--show-toplevel'], { cwd: dir })
  } catch {
    throw new Error(tr('La carpeta del proyecto no es un repositorio de git: no hay dónde crear el PR.'))
  }
  const remote = await git(['remote', 'get-url', 'origin'], { cwd: root }).catch(() => '')
  if (!remote) throw new Error(tr('El repositorio no tiene un remoto «origin» al que subir la rama.'))
  const head = await git(['rev-parse', 'HEAD'], { cwd: root }).catch(() => '')
  if (!head) throw new Error(tr('El repositorio aún no tiene ningún commit.'))
  const base =
    (await git(['symbolic-ref', '--short', 'HEAD'], { cwd: root }).catch(() => '')) ||
    (await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd: root }).then((r) => r.replace(/^origin\//, ''), () => 'main'))
  // Las rutas de la tarea son de la carpeta del proyecto; git las quiere desde la raíz del repositorio.
  const paths = [...new Set(input.files)]
    .map((f) => relative(root, join(dir, f)).split(sep).join('/'))
    .filter((p) => p && !p.startsWith('..'))
  if (!paths.length) throw new Error(tr('Esta tarea no cambió archivos dentro del repositorio.'))

  const tmp = mkdtempSync(join(tmpdir(), 'kywai-pr-'))
  const env = { GIT_INDEX_FILE: join(tmp, 'index') }
  try {
    await git(['read-tree', 'HEAD'], { cwd: root, env })
    await git(['add', '-A', '--', ...paths], { cwd: root, env })
    const tree = await git(['write-tree'], { cwd: root, env })
    const headTree = await git(['rev-parse', 'HEAD^{tree}'], { cwd: root })
    if (tree === headTree) throw new Error(tr('Los archivos de esta tarea ya están igual en tu rama: no hay nada que subir.'))
    const commit = await git(['commit-tree', tree, '-p', head, '-m', input.title, '-m', input.body], { cwd: root }).catch((e: Error) => {
      throw /identity|user\.email|user\.name/i.test(e.message) ? new Error(tr('Git no sabe tu nombre: configúralo con git config user.name y user.email.')) : e
    })
    const branch = branchName(input.title, input.now)
    await git(['push', 'origin', `${commit}:refs/heads/${branch}`], { cwd: root })
    const gh = githubRepo(remote)
    const url = gh
      ? `https://github.com/${gh}/compare/${encodeURIComponent(base)}...${encodeURIComponent(branch)}?expand=1&title=${encodeURIComponent(input.title)}&body=${encodeURIComponent(input.body.slice(0, 4000))}`
      : undefined
    return { branch, base, ...(url ? { url } : {}) }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
