// Rama y pull request por hilo (mejora 6 del análisis del 25 dic 2026; el equipo eligió «todos los proyectos»).
// Cuando un hilo termina bien, sus cambios (solo lo que hizo cada tarea, sacado de sus instantáneas y mezclado en 3 vías)
// quedan en una rama propia, kywai/hilo-<título>, sin tocar tu rama, tus archivos ni lo que tengas a medias: el commit se
// arma con un índice temporal de git, como «Crear PR» de una tarea (gitPr.ts). Si la carpeta no usa git, se le crea un
// repositorio local para que el hilo tenga su rama igualmente. Con un remoto «origin», la rama se sube; si es de GitHub y
// está el programa `gh`, se abre un PR en borrador y se vigilan sus comprobaciones (hiloPrChecks). Nunca se fusiona nada:
// eso lo decides tú.
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { tr } from '@shared/i18n'
import type { RepoCheck } from '@shared/types'
import { branchName, githubRepo, realGit, type GitRun } from './gitPr'
import { checksOf, realExec, type Exec } from './repoTareas'

export interface HiloRamaInput {
  /** Carpeta del proyecto. */
  dir: string
  /** Título del hilo (da nombre a la rama la primera vez). */
  title: string
  body: string
  /** Archivos que cambiaron las tareas del hilo, relativos a dir. */
  files: string[]
  /**
   * Lo que hizo cada tarea del hilo en cada archivo, en orden: cómo estaba antes y cómo lo dejó (null: no existía / lo
   * borró), de sus instantáneas. Solo se aplica ese cambio (antes → después) sobre la rama, con una mezcla de 3 vías como
   * «Deshacer»: así no viajan cambios tuyos sin guardar ni de otro hilo que ya estuvieran en el archivo. Los archivos sin
   * entrada aquí van de la carpeta tal cual.
   */
  edits?: HiloEdit[]
  /** La rama que ya tiene el hilo de una vez anterior: el commit nuevo va encima. */
  branch?: string
  now?: number
}

export interface HiloEdit {
  path: string
  before: Buffer | null
  after: Buffer | null
}

/** Al aplicar lo del hilo sobre la rama, estos archivos chocan con lo que ya había (no se guarda nada). */
export class HiloConflict extends Error {
  constructor(readonly paths: string[]) {
    super(tr('Lo que cambió el hilo en {files} choca con lo que ya hay en la rama: no guardé nada. Junta esos archivos a mano o pide al hilo que lo rehaga.', { files: paths.map((p) => `\`${p}\``).join(', ') }))
  }
}

export interface HiloRamaResult {
  branch: string
  base: string
  commit: string
  /** Se subió a origin. */
  pushed: boolean
  /** Archivos que chocaban con la rama y se quedaron fuera de este commit. */
  conflicts?: string[]
  /** Hay origin pero tu rama no está en él: la rama del hilo queda solo en este equipo (para no subir tus commits). */
  localOnly?: boolean
  /** Se creó el repositorio de git en la carpeta (no lo tenía). */
  initialized?: boolean
  /** owner/repo si el remoto es de GitHub. */
  github?: string
  /** Página para crear el PR (GitHub sin `gh`) o el PR ya creado. */
  url?: string
}

/** Nombre de la rama de un hilo: kywai/hilo-<palabras>-<sufijo>. */
export function hiloBranchName(title: string, now = Date.now()): string {
  return branchName(title, now).replace(/^kywai\//, 'kywai/hilo-')
}

/** Git con un nombre de autor si la carpeta no tiene uno (un repositorio recién creado no lo tiene). */
async function identity(git: GitRun, cwd: string): Promise<Record<string, string>> {
  const name = await git(['config', 'user.name'], { cwd }).catch(() => '')
  const email = await git(['config', 'user.email'], { cwd }).catch(() => '')
  if (name && email) return {}
  return { GIT_AUTHOR_NAME: name || 'kywai', GIT_AUTHOR_EMAIL: email || 'kywai@localhost', GIT_COMMITTER_NAME: name || 'kywai', GIT_COMMITTER_EMAIL: email || 'kywai@localhost' }
}

/** Git que devuelve bytes (el contenido de un archivo) y el código de salida, sin recortar nada. */
function gitBytes(args: string[], cwd: string, env?: Record<string, string>): Promise<{ out: Buffer; code: number }> {
  return new Promise((resolve, reject) =>
    execFile('git', args, { cwd, env: { ...process.env, ...env }, encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 }, (err, out) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? ((err as { code: number }).code) : -1) : 0
      if (code < 0) reject(err)
      else resolve({ out: out as Buffer, code })
    })
  )
}

const same = (a: Buffer | null, b: Buffer | null): boolean => (a === null || b === null ? a === b : a.equals(b))

/** Ya está todo en la rama: no hay nada nuevo (no es un fallo, el hilo solo contestó). */
export class NothingNew extends Error {}

/** Guarda los cambios del hilo en su rama (y la sube si hay remoto). Lanza un error con el motivo si no se puede. */
export async function commitHiloBranch(input: HiloRamaInput, git: GitRun = realGit): Promise<HiloRamaResult> {
  const { dir } = input
  let initialized = false
  let root = await git(['rev-parse', '--show-toplevel'], { cwd: dir }).catch(() => '')
  if (!root) {
    // Todos los proyectos tienen rama por hilo (25 dic): sin git, se crea un repositorio local en la carpeta.
    await git(['init', '--quiet'], { cwd: dir })
    initialized = true
    root = await git(['rev-parse', '--show-toplevel'], { cwd: dir })
  }
  // Una carpeta dentro de un repositorio que la abarca entero (tu carpeta personal o el disco bajo git): ese no es el
  // repositorio del proyecto, y su rama y su remoto no son sitio para los cambios del hilo.
  const top = resolve(root)
  if (top === resolve(homedir()) || top === resolve(top, '/')) throw new Error(tr('La carpeta del proyecto está dentro de un repositorio de git que abarca {root}: no guardo ahí la rama del hilo. Haz que el proyecto tenga su propio repositorio.', { root: top }))
  const head = await git(['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: root }).catch(() => '')
  const base =
    (await git(['symbolic-ref', '--short', 'HEAD'], { cwd: root }).catch(() => '')) ||
    (await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd: root }).then((r) => r.replace(/^origin\//, ''), () => 'main'))
  const branch = input.branch || hiloBranchName(input.title, input.now)
  const tip = await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: root }).catch(() => '')
  // Con remoto, la rama del hilo sale de tu rama tal como está en él (origin/<base>), no de tu HEAD: así no se suben
  // commits tuyos que aún no habías subido. Si tu rama no está en el remoto, la del hilo se queda en este equipo.
  const remote = await git(['remote', 'get-url', 'origin'], { cwd: root }).catch(() => '')
  let remoteBase = ''
  if (remote) {
    await git(['fetch', '--quiet', 'origin', `refs/heads/${base}:refs/remotes/origin/${base}`], { cwd: root }).catch(() => '')
    remoteBase = await git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}`], { cwd: root }).catch(() => '')
  }
  // Si alguien movió la rama del hilo en el remoto (el botón «Update branch» de GitHub, un commit en el PR), se sigue
  // desde ella cuando lleva lo nuestro; si se separó, se dice en vez de fallar la subida cada vez.
  let remoteTip = ''
  if (remote && tip) {
    // Solo se fía de la rama del remoto si se acaba de traer: una copia vieja (rama borrada tras fusionar, sin red) no cuenta.
    const fetched = await git(['fetch', '--quiet', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`], { cwd: root }).then(() => true, () => false)
    remoteTip = fetched ? await git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`], { cwd: root }).catch(() => '') : ''
    if (remoteTip && remoteTip !== tip) {
      const ahead = await git(['merge-base', '--is-ancestor', tip, remoteTip], { cwd: root }).then(() => true, () => false)
      const behind = !ahead && (await git(['merge-base', '--is-ancestor', remoteTip, tip], { cwd: root }).then(() => true, () => false))
      if (behind) remoteTip = ''
      else if (!ahead) throw new Error(tr('La rama `{branch}` del remoto y la de este equipo se separaron: júntalas a mano (por ejemplo, trae la del remoto) y vuelve a pedirlo.', { branch }))
    }
  }
  const parent = (remoteTip || tip) || remoteBase || head
  const paths = [...new Set(input.files)]
    .map((f) => relative(root, join(dir, f)).split(sep).join('/'))
    .filter((p) => p && !p.startsWith('..') && !p.startsWith('.git/'))
  if (!paths.length) throw new Error(tr('El hilo no cambió archivos dentro de la carpeta del proyecto.'))
  const tmp = mkdtempSync(join(tmpdir(), 'kywai-hilo-'))
  const env = { GIT_INDEX_FILE: join(tmp, 'index'), ...(await identity(git, root)) }
  try {
    if (parent) await git(['read-tree', parent], { cwd: root, env })
    // Cada cambio del hilo (antes → después) sobre lo que hay en la rama: igual que antes → queda como lo dejó; ya igual →
    // nada; distinto → mezcla de 3 vías; si choca, no se guarda nada y se dice qué archivos.
    const byPath = new Map<string, Buffer | null>()
    const conflicts: string[] = []
    let n = 0
    const scratch = (c: Buffer | null): string => {
      const f = join(tmp, `m-${n++}`)
      writeFileSync(f, c ?? Buffer.alloc(0))
      return f
    }
    // Un archivo que choca se queda entero fuera, también lo que otra tarea anterior le hizo.
    const clash = (p: string): void => {
      conflicts.push(p)
      byPath.delete(p)
    }
    for (const e of input.edits ?? []) {
      const p = relative(root, join(dir, e.path)).split(sep).join('/')
      if (!p || p.startsWith('..') || p.startsWith('.git/') || conflicts.includes(p)) continue
      let cur: Buffer | null
      if (byPath.has(p)) cur = byPath.get(p) ?? null
      else if (!parent) cur = null
      else {
        const listed = await gitBytes(['ls-tree', '-z', '--full-tree', parent, '--', p], root)
        if (listed.code) throw new Error(tr('No pude leer `{file}` de la rama.', { file: p }))
        if (!listed.out.length) cur = null
        else {
          const blob = await gitBytes(['cat-file', 'blob', `${parent}:${p}`], root)
          if (blob.code) throw new Error(tr('No pude leer `{file}` de la rama.', { file: p }))
          cur = blob.out
        }
      }
      // El archivo ya estaba en la carpeta, pero la rama nunca lo tuvo (proyecto recién creado, sin git): nadie más lo tocó,
      // no es un choque. Con un remoto o si git lo ignora, no: subiría algo tuyo que no habías guardado.
      const nunca = async (): Promise<boolean> =>
        cur === null && !byPath.has(p) && e.before !== null && (!remote || !remoteBase) &&
        !(await git(['check-ignore', '--no-index', '-q', '--', p], { cwd: root }).then(() => true, () => false)) &&
        (!parent || !(await git(['rev-list', '-1', parent, '--', p], { cwd: root })))
      if (same(cur, e.before) || (await nunca())) byPath.set(p, e.after)
      else if (same(cur, e.after)) byPath.set(p, cur)
      else if (e.after === null || cur === null) clash(p)
      else {
        const merged = await gitBytes(['merge-file', '-p', '--', scratch(cur), scratch(e.before), scratch(e.after)], root)
        if (merged.code) clash(p)
        else byPath.set(p, merged.out)
      }
    }
    const fromFolder = paths.filter((p) => !byPath.has(p) && !(input.edits ?? []).some((e) => relative(root, join(dir, e.path)).split(sep).join('/') === p))
    // Lo que choca se queda fuera (y se dice); el resto se guarda igual, para que un choque no bloquee la rama del hilo.
    if (conflicts.length && !byPath.size && !fromFolder.length) throw new HiloConflict(conflicts)
    if (fromFolder.length) await git(['add', '-A', '--', ...fromFolder], { cwd: root, env })
    for (const p of paths.filter((x) => byPath.has(x))) {
      const c = byPath.get(p)
      if (c === null || c === undefined) {
        await git(['update-index', '--force-remove', '--', p], { cwd: root, env })
        continue
      }
      const blobFile = join(tmp, `blob-${n++}`)
      writeFileSync(blobFile, c)
      const sha = await git(['hash-object', '-w', blobFile], { cwd: root })
      const mode = (await git(['ls-files', '-s', '--', p], { cwd: root, env }).catch(() => '')).split(' ')[0] || '100644'
      await git(['update-index', '--add', '--cacheinfo', `${mode},${sha},${p}`], { cwd: root, env })
    }
    const tree = await git(['write-tree'], { cwd: root, env })
    if (parent && tree === (await git(['rev-parse', `${parent}^{tree}`], { cwd: root }))) {
      if (conflicts.length) throw new HiloConflict(conflicts)
      throw new NothingNew(tr('Los cambios de este hilo ya están en su rama: no hay nada nuevo que guardar.'))
    }
    const commit = await git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', input.title, '-m', input.body], { cwd: root, env })
    let pushed = false
    const localOnly = !!remote && !remoteBase
    // Primero se sube y luego se mueve la rama local: si la subida falla, la próxima vez se vuelve a intentar entera.
    if (remote && !localOnly) {
      await git(['push', 'origin', `${commit}:refs/heads/${branch}`], { cwd: root })
      pushed = true
    }
    await git(['update-ref', `refs/heads/${branch}`, commit, ...(tip ? [tip] : [])], { cwd: root })
    const gh = remote ? githubRepo(remote) : null
    return { branch, base, commit, pushed, ...(conflicts.length ? { conflicts } : {}), ...(localOnly ? { localOnly } : {}), ...(initialized ? { initialized } : {}), ...(gh ? { github: gh } : {}) }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/**
 * El PR del hilo en GitHub: con `gh`, uno en borrador (o el que ya tenía su rama); sin `gh`, la página para crearlo.
 * Devuelve su dirección y si quedó creado de verdad (solo así se pueden vigilar sus comprobaciones).
 */
export async function openHiloPr(dir: string, r: HiloRamaResult, title: string, body: string, exec: Exec = realExec): Promise<{ url: string; created: boolean } | null> {
  if (!r.github || !r.pushed) return null
  const compare = `https://github.com/${r.github}/compare/${encodeURIComponent(r.base)}...${encodeURIComponent(r.branch)}?expand=1&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body.slice(0, 4000))}`
  const existing = await exec('gh', ['pr', 'view', r.branch, '--repo', r.github, '--json', 'url,state'], dir).then(
    (out) => JSON.parse(out) as { url?: string; state?: string },
    () => null
  )
  if (existing?.url && existing.state === 'OPEN') return { url: existing.url, created: true }
  try {
    const out = await exec('gh', ['pr', 'create', '--repo', r.github, '--draft', '--base', r.base, '--head', r.branch, '--title', title, '--body', body.slice(0, 60_000)], dir)
    const url = /https:\/\/github\.com\/\S+\/pull\/\d+/.exec(out)?.[0]
    return url ? { url, created: true } : { url: compare, created: false }
  } catch {
    return { url: compare, created: false }
  }
}

/** En qué quedó el PR del hilo: abierto, fusionado o cerrado sin fusionar (null si GitHub no contesta). */
export async function hiloPrState(dir: string, prUrl: string, exec: Exec = realExec): Promise<'OPEN' | 'MERGED' | 'CLOSED' | null> {
  if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+/.test(prUrl)) return null
  try {
    const p = JSON.parse(await exec('gh', ['pr', 'view', prUrl, '--json', 'state'], dir)) as { state?: string }
    return p.state === 'OPEN' || p.state === 'MERGED' || p.state === 'CLOSED' ? p.state : null
  } catch {
    return null
  }
}

/** Cómo van las comprobaciones del PR de la rama: las que fallan y cuántas siguen en marcha (null si no se sabe). */
export async function hiloPrChecks(dir: string, repo: string, branch: string, exec: Exec = realExec): Promise<{ failing: RepoCheck[]; pending: number; total: number; number: number; url: string } | null> {
  try {
    const p = JSON.parse(await exec('gh', ['pr', 'view', branch, '--repo', repo, '--json', 'number,url,statusCheckRollup'], dir)) as { number?: number; url?: string; statusCheckRollup?: unknown }
    if (!p.number) return null
    return { ...checksOf(p.statusCheckRollup), number: p.number, url: p.url ?? '' }
  } catch {
    return null
  }
}
