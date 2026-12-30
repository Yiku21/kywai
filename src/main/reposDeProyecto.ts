// Repositorios de GitHub de un proyecto (29 dic 2026, pedido por el equipo: «agregarles repositorios de GitHub que tengas en tu
// cuenta ya vinculados»). El primero es la carpeta de trabajo del proyecto, así que valen tal cual la rama y el pull
// request de cada hilo (hiloEntrega.ts), el Tablero y «Revisar código». Los demás van en repos/ de la carpeta interna, que
// nunca cuenta como entregable. Se traen con la sesión de `gh` que ya usa «Revisar código», guardada solo por `gh`: en el
// repositorio queda apuntado a quién pedir la clave, nunca la clave.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { tr } from '@shared/i18n'
import { MAX_REPOS, mismoRepo, repoDeGitHub, type RepoDeCuenta, type RepoDeProyecto, type ReposDeCuenta } from '@shared/reposDeProyecto'
import { emit } from './events'
import { githubRepo, realGit, type GitRun } from './gitPr'
import { workDirName } from './mudanza'
import * as store from './projects'
import { realExec, type Exec } from './repoTareas'
import { problemaDe } from './revisarPr'

/** Carpetas de trabajo que crea kywai: en kywai Cloud, ~/proyectos. */
export const carpetaDeProyectos = (): string => join(homedir(), process.env.KYWAI_CLOUD === '1' ? 'proyectos' : 'kywai-proyectos')

/** Trae un repositorio entero a una carpeta que no existe. */
export type Clonar = (repo: string, destino: string, conGh: boolean, signal: AbortSignal) => Promise<void>

let exec: Exec = realExec
let git: GitRun = realGit
let clonar: Clonar = clonarConGit
let casa = carpetaDeProyectos
/** Solo para las pruebas. */
export function __probarRepos(x: { exec?: Exec; git?: GitRun; clonar?: Clonar; casa?: () => string } = {}): void {
  exec = x.exec ?? realExec
  git = x.git ?? realGit
  clonar = x.clonar ?? clonarConGit
  casa = x.casa ?? carpetaDeProyectos
  enMarcha.clear()
  alDia.clear()
}

const TOPE_CLON_MS = 45 * 60_000
const AYUDANTE = 'credential.https://github.com.helper'

function clonarConGit(repo: string, destino: string, conGh: boolean, signal: AbortSignal): Promise<void> {
  // El ayudante vacío quita los del equipo solo para GitHub y solo en este repositorio: la clave la da `gh`.
  const conf = conGh ? ['-c', `${AYUDANTE}=`, '-c', `${AYUDANTE}=!gh auth git-credential`] : []
  return new Promise((bien, mal) => {
    const child = spawn('git', ['clone', '--quiet', ...conf, '--', `https://github.com/${repo}.git`, destino], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GH_PROMPT_DISABLED: '1' },
      stdio: ['ignore', 'ignore', 'pipe'],
      signal,
      timeout: TOPE_CLON_MS,
      windowsHide: true
    })
    let err = ''
    child.stderr.on('data', (b: Buffer) => (err = (err + b.toString('utf8')).slice(-4000)))
    child.on('error', (e) => mal((e as NodeJS.ErrnoException).code === 'ENOENT' ? new Error(tr('Falta git en el equipo donde trabajan los agentes.')) : e))
    child.on('close', (code) => {
      if (code === 0) return bien()
      if (/could not read Username|Authentication failed|not found|403|401/i.test(err)) return mal(new Error(tr('No se pudo abrir el repositorio: o no existe, o es privado y este equipo no tiene acceso a él.')))
      mal(new Error(tr('No se pudo descargar el repositorio: {error}', { error: err.trim().split('\n').pop()?.slice(0, 200) || String(code) })))
    })
  })
}

/** Los repositorios de tu cuenta de GitHub, los de movimiento más reciente primero. */
export async function reposDeCuenta(): Promise<ReposDeCuenta> {
  const repos: RepoDeCuenta[] = []
  try {
    for (let page = 1; page <= 5; page++) {
      const lote = JSON.parse(await exec('gh', ['api', `user/repos?per_page=100&sort=pushed&page=${page}`], homedir())) as Array<Record<string, unknown>>
      for (const r of lote) {
        const repo = repoDeGitHub(r.full_name)
        if (repo && r.archived !== true) repos.push({ repo, privado: r.private === true, descripcion: typeof r.description === 'string' ? r.description.slice(0, 200) : '', subido: Date.parse(String(r.pushed_at)) || 0 })
      }
      if (lote.length < 100) break
    }
  } catch (e) {
    const problema = problemaDe(e)
    if (problema) return { repos: [], problema }
    throw new Error(tr('GitHub no respondió: {message}', { message: (e as Error).message.slice(0, 200) }))
  }
  return { repos }
}

// --- Los de un proyecto ---

const enMarcha = new Map<string, { espera: Promise<void>; parar: AbortController }>()
const alDia = new Map<string, number>()
const clave = (id: string, repo: string): string => `${id}:${repo.toLowerCase()}`

export function reposDe(id: string): RepoDeProyecto[] {
  return store.getProject(id).project.repos ?? []
}

/** Carpeta de un repositorio del proyecto en este equipo. */
export function carpetaDe(id: string, r: RepoDeProyecto): string | null {
  const p = store.getProject(id).project
  return r.principal ? (p.workDir ?? null) : r.carpeta ? join(p.dir, 'repos', r.carpeta) : null
}

function apuntar(id: string, repo: string, cambio: Partial<RepoDeProyecto>): void {
  store.setRepos(id, reposDe(id).map((r) => (mismoRepo(r.repo, repo) ? { ...r, error: undefined, ...cambio } : r)))
  emit({ kind: 'projects.updated' })
}

/** Añade un repositorio y empieza a traerlo; vuelve enseguida. Si ya estaba y falló, lo intenta otra vez. */
export function anadirRepo(id: string, valor: unknown): void {
  const repo = repoDeGitHub(valor)
  if (!repo) throw new Error(tr('Ese repositorio de GitHub no es válido'))
  const lista = reposDe(id)
  if (!lista.some((r) => mismoRepo(r.repo, repo))) {
    if (lista.length >= MAX_REPOS) throw new Error(tr('Un proyecto admite hasta {n} repositorios', { n: MAX_REPOS }))
    store.setRepos(id, [...lista, { repo, estado: 'trayendo' }])
  }
  traer(id, repo)
}

/** Deja de ser del proyecto. Su carpeta no se borra: puede tener trabajo sin subir. */
export function quitarRepo(id: string, valor: unknown): void {
  const repo = repoDeGitHub(valor)
  const r = repo && reposDe(id).find((x) => mismoRepo(x.repo, repo))
  if (!r) return
  enMarcha.get(clave(id, r.repo))?.parar.abort()
  if (r.principal) store.setWorkDir(id, null)
  store.setRepos(id, reposDe(id).filter((x) => !mismoRepo(x.repo, r.repo)))
  emit({ kind: 'projects.updated' })
}

/** El proyecto se elimina: se deja de traer lo que estuviera a medias. */
export function pararRepos(id: string): void {
  for (const [k, v] of enMarcha) if (k.startsWith(`${id}:`)) v.parar.abort()
}

function traer(id: string, repo: string): Promise<void> {
  const k = clave(id, repo)
  const ya = enMarcha.get(k)
  if (ya && !ya.parar.signal.aborted) return ya.espera
  const parar = new AbortController()
  apuntar(id, repo, { estado: 'trayendo' })
  // De uno en uno en cada proyecto: el primero decide la carpeta de trabajo.
  const antes = [...enMarcha].filter(([x]) => x.startsWith(`${id}:`)).map(([, v]) => v.espera)
  const espera: Promise<void> = Promise.all(antes)
    .then(() => hacer(id, repo, parar.signal))
    .catch((e) => {
      if (parar.signal.aborted) return
      try {
        apuntar(id, repo, { estado: 'error', error: (e as Error).message })
      } catch {
        /* el proyecto ya no existe */
      }
    })
    .finally(() => {
      if (enMarcha.get(k)?.parar === parar) enMarcha.delete(k)
    })
  enMarcha.set(k, { espera, parar })
  return espera
}

const remotoDe = async (dir: string): Promise<string | null> => (existsSync(join(dir, '.git')) ? githubRepo(await git(['remote', 'get-url', 'origin'], { cwd: dir }).catch(() => '')) : null)

async function hacer(id: string, repo: string, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return
  const { project } = store.getProject(id)
  // La carpeta que ya tenía el proyecto es ese mismo repositorio: no se trae otra copia.
  if (project.workDir && mismoRepo((await remotoDe(project.workDir)) ?? '', repo)) return apuntar(id, repo, { estado: 'listo', principal: true, carpeta: undefined })
  const principal = !project.workDir
  const base = principal ? casa() : join(project.dir, 'repos')
  mkdirSync(base, { recursive: true })
  const nombre = repo.split('/')[1]
  // Se quitó y se vuelve a añadir: sigue con la carpeta que dejó.
  if (!principal && mismoRepo((await remotoDe(join(base, nombre))) ?? '', repo)) return apuntar(id, repo, { estado: 'listo', carpeta: nombre })
  const carpeta = workDirName(nombre, new Set(readdirSync(base).map((n) => n.toLowerCase())))
  const tmp = join(base, `.trayendo-${carpeta}-${Date.now().toString(36)}`)
  try {
    const cuenta = await exec('gh', ['api', 'user'], homedir()).then((o) => JSON.parse(o) as { login?: string; id?: number }, () => null)
    await clonar(repo, tmp, !!cuenta, signal)
    if (signal.aborted) return
    await ponerFirma(tmp, cuenta)
    // Si el proyecto se eliminó mientras tanto, esto falla y no queda nada.
    store.getProject(id)
    renameSync(tmp, join(base, carpeta))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  if (principal) store.setWorkDir(id, join(base, carpeta))
  apuntar(id, repo, principal ? { estado: 'listo', principal: true } : { estado: 'listo', carpeta })
}

/** Sin nombre de git en el equipo (un espacio de kywai Cloud), los commits salen con tu cuenta de GitHub, sin tu correo. */
async function ponerFirma(dir: string, cuenta: { login?: string; id?: number } | null): Promise<void> {
  if (!cuenta?.login || !cuenta.id || (await git(['config', 'user.email'], { cwd: dir }).catch(() => ''))) return
  await git(['config', 'user.name', cuenta.login], { cwd: dir })
  await git(['config', 'user.email', `${cuenta.id}+${cuenta.login}@users.noreply.github.com`], { cwd: dir })
}

/**
 * Antes de empezar una petición: espera a los repositorios que aún se están trayendo (o los retoma si kywai se cerró a
 * medias) y, si nadie más trabaja en el proyecto, los pone al día con GitHub. Devuelve si el proyecto tiene repositorios.
 */
export async function reposListos(id: string, solo: boolean): Promise<boolean> {
  const lista = reposDe(id)
  if (!lista.length) return false
  await Promise.all(lista.filter((r) => r.estado === 'trayendo').map((r) => traer(id, r.repo)))
  if (!solo) return true
  await Promise.all(
    reposDe(id).map(async (r) => {
      const dir = r.estado === 'listo' ? carpetaDe(id, r) : null
      const k = clave(id, r.repo)
      if (!dir || Date.now() - (alDia.get(k) ?? 0) < 10 * 60_000) return
      alDia.set(k, Date.now())
      await ponerAlDia(dir, git).catch(() => undefined)
    })
  )
  return true
}

/**
 * Trae lo nuevo de la rama sin pisar nada: solo avanza si no hay commits propios. Lo que un hilo dejó en la carpeta y ya
 * se fusionó en GitHub (el archivo es idéntico al de allí) no estorba; cualquier otro cambio tuyo se respeta y, si choca,
 * se queda todo como estaba.
 */
export async function ponerAlDia(dir: string, run: GitRun = realGit): Promise<boolean> {
  const rama = await run(['symbolic-ref', '--short', 'HEAD'], { cwd: dir })
  await run(['fetch', '--quiet', 'origin', `+refs/heads/${rama}:refs/remotes/origin/${rama}`], { cwd: dir })
  const nueva = `refs/remotes/origin/${rama}`
  if ((await run(['rev-parse', 'HEAD'], { cwd: dir })) === (await run(['rev-parse', nueva], { cwd: dir }))) return true
  await run(['merge-base', '--is-ancestor', 'HEAD', nueva], { cwd: dir })
  const lista = async (args: string[]): Promise<string[]> => (await run(args, { cwd: dir })).split('\0').filter(Boolean)
  const cambian = new Set(await lista(['diff', '--name-only', '--no-renames', '-z', 'HEAD', nueva]))
  const tocados = (await lista(['diff', '--name-only', '--no-renames', '-z', 'HEAD'])).filter((f) => cambian.has(f))
  const sueltos = (await lista(['ls-files', '--others', '--exclude-standard', '-z'])).filter((f) => cambian.has(f))
  const igual = async (f: string): Promise<boolean> => {
    const alli = await run(['rev-parse', '--verify', '--quiet', `${nueva}:${f}`], { cwd: dir }).catch(() => '')
    if (!existsSync(join(dir, f))) return !alli
    return !!alli && (await run(['hash-object', '--', f], { cwd: dir })) === alli
  }
  for (const f of [...tocados, ...sueltos]) if (!(await igual(f))) return false
  // Son idénticos a lo que llega: se sueltan y vuelven con el avance.
  if (tocados.length) await run(['checkout', 'HEAD', '--', ...tocados], { cwd: dir })
  for (const f of sueltos) rmSync(join(dir, f), { force: true })
  await run(['merge', '--ff-only', '--quiet', nueva], { cwd: dir })
  return true
}

/** Lo que tiene que saber cada agente de los repositorios del proyecto. */
export function lineasDeRepos(id: string): string[] {
  const lista = reposDe(id)
  if (!lista.length) return []
  const out = ['', '## Repositorios de GitHub del proyecto']
  for (const r of lista) {
    const dir = carpetaDe(id, r)
    if (r.estado !== 'listo' || !dir) out.push(`- ${r.repo}: todavía no está en este equipo${r.error ? ` (${r.error})` : ''}. No inventes su contenido: dilo si te hace falta.`)
    else if (r.principal) out.push(`- ${r.repo}: es la carpeta del proyecto (${dir}). Trabaja en ella sin cambiar de rama: al terminar, kywai lleva los cambios del hilo a su propia rama y abre el pull request en borrador.`)
    else out.push(`- ${r.repo}: ${dir}. Si te piden cambiarlo, crea ahí una rama nueva, haz el commit, súbela y abre un pull request en borrador con \`gh pr create --draft\`; nunca subas a su rama principal ni fusiones.`)
  }
  return out
}
