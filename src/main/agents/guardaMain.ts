// Las rutinas no publican en la rama principal (idea de Hermes Agent 1.0, 15 dic 2026). Una rutina trabaja sin nadie
// delante: si un agente suyo hace `git push` a main o master, o sube una etiqueta (una versión), el cambio llega a
// todos sin que lo vea nadie. Aquí eso se para en git mismo, con el gancho pre-push, sea cual sea el agente:
//
//  - Mientras una tarea de rutina trabaja, kywai deja una marca con su carpeta (~/.kywai/rutinas-en-marcha/<tarea>).
//  - Los programas que kywai lanza para esa tarea llevan GIT_CONFIG_* con core.hooksPath apuntando a la carpeta de
//    ganchos de kywai. En kywai Cloud los agentes siempre encendidos (Codex, Gemini, Hermes y su gateway…) ya estaban
//    abiertos antes: ahí la configuración global de git apunta a esa carpeta mientras haya alguna marca.
//  - Cada gancho de kywai solo hace algo en pre-push y solo si la carpeta del repositorio tiene una marca de rutina (o
//    la variable KYWAI_RUTINA): entonces rechaza main, master y las etiquetas. Todo lo demás pasa al gancho que el
//    repositorio tuviera (el suyo de .git/hooks o su core.hooksPath, como husky), igual que sin kywai.
//
// La rutina puede llevar «Puede publicar en la rama principal» (Routine.allowMain) para saltárselo.
//
// El mismo gancho para los parches que esperan tu sí (parchePendiente.ts, 30 dic 2026): mientras lo esperan, sus commits y
// el contenido de sus archivos están apuntados en ~/.kywai/parches-pendientes/<tarea> y ningún agente puede subir una
// rama que los lleve. La primera línea de cada archivo dice de qué tarea, proyecto y chat es: así se encuentra desde
// cualquier conversación y tras reiniciar.
// Todos los programas de los agentes leen ~/.kywai/ganchos-git.conf (include.path). Sin parches está vacío y git va como
// siempre; con uno, apunta al gancho solo en sus carpetas, también para los agentes que ya estaban trabajando.
import { AsyncLocalStorage } from 'node:async_hooks'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, realpathSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/** Lo más que dura una marca: si kywai se cerró a mitad, una marca vieja no bloquea esa carpeta para siempre. */
export const MARCA_MAX_MIN = 360

/** Ganchos de git del lado del cliente que se pasan tal cual al del repositorio. */
export const GANCHOS = [
  'applypatch-msg', 'pre-applypatch', 'post-applypatch', 'pre-commit', 'pre-merge-commit', 'prepare-commit-msg',
  'commit-msg', 'post-commit', 'pre-rebase', 'post-checkout', 'post-merge', 'pre-push', 'reference-transaction',
  'pre-auto-gc', 'post-rewrite', 'sendemail-validate', 'post-index-change'
] as const

let base = join(homedir(), '.kywai')
/** Solo para las pruebas. */
export function setGuardaBase(dir: string): void {
  base = dir
}
export const carpetaMarcas = (): string => join(base, 'rutinas-en-marcha')
export const carpetaGanchos = (): string => join(base, 'ganchos-git')
export const carpetaParches = (): string => join(base, 'parches-pendientes')
/** Solo los ganchos que hacen falta para los parches (cada uno cuesta tiempo en Windows): estos y los que esos repositorios ya usan. */
const SIEMPRE = ['pre-push', 'pre-commit', 'commit-msg']
const carpetaGanchosParches = (): string => join(base, 'ganchos-parches')
const confParches = (): string => join(base, 'ganchos-git.conf')

/** El gancho (el mismo archivo con cada nombre). Shell POSIX: git lo corre con sh también en Windows (Git Bash). */
export function scriptGancho(marcas: string, maxMin = MARCA_MAX_MIN, parches = carpetaParches()): string {
  // Entre comillas simples en el script: una ' del camino se escribe como '\''.
  const sh = (d: string): string => d.replace(/\\/g, '/').replace(/'/g, "'\\''")
  const dir = sh(marcas)
  return `#!/bin/sh
# kywai: en una rutina, no se publica en main, master ni etiquetas. El resto pasa al gancho del repositorio.
name=\${0##*/}
top=
[ "$name" != pre-push ] || top=$(git rev-parse --show-toplevel 2>/dev/null)
# Sin «case» dentro de $( ): el sh de macOS (bash 3.2) no lo entiende ahí.
dentro() {
  case "$top/" in ("$1"/*) return 0 ;; esac
  case "$1/" in ("$top"/*) return 0 ;; esac
  return 1
}
marcada() {
  find '${dir}' -type f -mmin -${maxMin} 2>/dev/null | while IFS= read -r f; do
    d=$(cat "$f" 2>/dev/null)
    if [ -n "$d" ] && dentro "$d"; then echo 1; break; fi
  done
}
rutina() {
  [ "\${KYWAI_RUTINA:-}" = 1 ] && return 0
  [ -n "$top" ] && [ -d '${dir}' ] || return 1
  [ -n "$(marcada)" ]
}
mala() {
  case "$1" in (refs/heads/main|refs/heads/master|refs/tags/*) return 0 ;; esac
  return 1
}
malas() {
  printf '%s\n' "$input" | while read -r lref lsha rref rsha; do
    if mala "$rref"; then printf '%s ' "$rref"; fi
  done
}
pendientes() {
  printf '%s\n' "$input" | while read -r lref lsha rref rsha; do
    for f in '${sh(parches)}'/*; do
      [ -s "$f" ] || continue
      git rev-list --objects "$lsha" --not --remotes 2>/dev/null </dev/null | cut -d' ' -f1 | grep -F -x -f "$f" | head -n 1
    done
  done
}
if [ "$name" = pre-push ]; then
  input=$(cat)
  if [ -d '${sh(parches)}' ]; then
    p=$(pendientes)
    if [ -n "$p" ]; then
      echo "kywai: esta rama lleva cambios que esperan el permiso del usuario ($p). Quita esos commits de tu rama y sube solo lo de tu tarea. Si eres el usuario, da el permiso en kywai." >&2
      exit 1
    fi
  fi
  if rutina; then
    m=$(malas)
    if [ -n "$m" ]; then
      echo "kywai: una rutina no puede publicar en la rama principal ni subir versiones ($m). Sube una rama y abre un PR para que lo revise una persona." >&2
      exit 1
    fi
  fi
fi
# El que habría sin kywai: el del repositorio, el de la persona o el del equipo, por ese orden (sin contar el de kywai).
orig=
for s in --local --global --system; do
  [ -z "$orig" ] || break
  orig=$(git config $s --type=path --get core.hooksPath 2>/dev/null)
  case "$orig" in (*/ganchos-git|*/ganchos-parches) orig= ;; esac
done
[ -n "$orig" ] || orig=$(git rev-parse --git-common-dir 2>/dev/null)/hooks
case "$orig" in (/*|?:*) ;; (*) orig="$(git rev-parse --show-toplevel 2>/dev/null)/$orig" ;; esac
hook="$orig/$name"
[ -f "$hook" ] || exit 0
[ -x "$hook" ] || [ -n "\${MSYSTEM:-}" ] || exit 0
if [ "$name" = pre-push ]; then
  # $(cat) quita el salto final: sin él, un gancho con «while read» no mira la última rama y la deja pasar.
  { [ -z "$input" ] || printf '%s\n' "$input"; } | "$hook" "$@"
  exit $?
fi
exec "$hook" "$@"
`
}

/** Deja la carpeta de ganchos lista (se reescribe si cambió). null si no se pudo. */
export function prepararGanchos(): string | null {
  try {
    const dir = carpetaGanchos()
    mkdirSync(dir, { recursive: true })
    const texto = scriptGancho(carpetaMarcas())
    for (const n of GANCHOS) {
      const f = join(dir, n)
      if (!existsSync(f) || readFileSync(f, 'utf8') !== texto) writeFileSync(f, texto, { encoding: 'utf8', mode: 0o755 })
      chmodSync(f, 0o755)
    }
    return dir
  } catch {
    return null
  }
}

/** Variables para que git use los ganchos de kywai, sumadas a las GIT_CONFIG_* que ya hubiera. */
export function envGanchos(dir: string, actual: NodeJS.ProcessEnv = process.env): Record<string, string> {
  return { ...envGit('core.hooksPath', dir, actual), KYWAI_RUTINA: '1' }
}

function envGit(clave: string, valor: string, actual: NodeJS.ProcessEnv): Record<string, string> {
  const n = Number.parseInt(actual.GIT_CONFIG_COUNT ?? '0', 10)
  const i = Number.isFinite(n) && n > 0 ? n : 0
  return {
    GIT_CONFIG_COUNT: String(i + 1),
    [`GIT_CONFIG_KEY_${i}`]: clave,
    [`GIT_CONFIG_VALUE_${i}`]: valor.replace(/\\/g, '/')
  }
}

/** La tarea de rutina que está lanzando programas ahora (su carpeta), para spawn.ts. */
const scope = new AsyncLocalStorage<{ dir: string }>()

/** Variables que añade spawn.ts: los ganchos en una tarea de rutina; en las demás, el archivo que los pone si hay un parche. */
export function envDeRutina(actual: NodeJS.ProcessEnv = process.env): Record<string, string> {
  if (!scope.getStore()) return envGit('include.path', confParches(), actual)
  const dir = prepararGanchos()
  return dir ? envGanchos(dir, actual) : {}
}

/** Los ganchos que ya usa un repositorio (los suyos o su core.hooksPath). */
function ganchosDe(repo: string): string[] {
  try {
    const dir = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim()
    const hay = new Set(readdirSync(resolve(repo, dir)))
    return GANCHOS.filter((g) => hay.has(g))
  } catch {
    return []
  }
}

/** Pone o quita el gancho en las carpetas con parches. Los programas ya abiertos lo leen en su siguiente orden de git. */
function escribirConf(): void {
  const parches = todosLosParches()
  if (!parches.length) return rmSync(confParches(), { force: true })
  const dir = carpetaGanchosParches()
  const nombres = new Set<string>([...SIEMPRE, ...[...new Set(parches.flatMap((p) => p.repos ?? []))].flatMap(ganchosDe)])
  mkdirSync(dir, { recursive: true })
  const texto = scriptGancho(carpetaMarcas())
  for (const f of readdirSync(dir)) if (!nombres.has(f)) rmSync(join(dir, f), { force: true })
  for (const n of nombres) {
    writeFileSync(join(dir, n), texto, { encoding: 'utf8', mode: 0o755 })
    chmodSync(join(dir, n), 0o755)
  }
  const limpio = (d: string): string => d.replace(/\\/g, '/').replace(/\/+$/, '')
  writeFileSync(`${confParches()}.hooks`, `[core]\n\thooksPath = "${limpio(dir)}"\n`, 'utf8')
  // Git mira la ruta de verdad: si la carpeta es un enlace, van las dos.
  const real = (d: string): string[] => {
    try {
      return [d, realpathSync.native(d)]
    } catch {
      return [d]
    }
  }
  const sitios = new Set(parches.flatMap((p) => [...(p.repos ?? []), ...(p.carpetas ?? [])]).flatMap(real).map(limpio))
  writeFileSync(confParches(), [...sitios].map((d) => `[includeIf "gitdir/i:${d.replace(/[[\]*?]/g, '\\$&').replace(/[\\"]/g, '\\$&')}/"]\n\tpath = "${limpio(confParches())}.hooks"\n`).join(''), 'utf8')
}

function hayParches(): boolean {
  try {
    return readdirSync(carpetaParches()).length > 0
  } catch {
    return false
  }
}

/** Un parche que espera permiso: de qué tarea es y en qué chat se pidió. */
export interface ParcheGuardado {
  taskId: string
  projectId: string
  runId: string
  /** La conversación donde se pidió: un «súbelo» suelto solo vale ahí. */
  chat: string
  title: string
  description: string
  /** Esperando tu respuesta, o dijiste que no. */
  estado: 'espera' | 'negado'
  desde: number
  /** Los repositorios donde están sus cambios. */
  repos: string[]
  /** Otras carpetas donde un agente podría subirlos: la del proyecto y la de las copias aparte. */
  carpetas?: string[]
  /** Las tareas que lleva dentro: esta y las de su cadena. */
  tareas?: string[]
  /** Sus archivos, con la ruta entera. */
  archivos?: string[]
}

/** Los parches de un proyecto que nadie ha autorizado, del más viejo al más nuevo. */
export const parchesDe = (projectId: string): ParcheGuardado[] => todosLosParches().filter((p) => p.projectId === projectId)

function todosLosParches(): ParcheGuardado[] {
  let files: string[] = []
  try {
    files = readdirSync(carpetaParches())
  } catch {
    return []
  }
  return files
    .flatMap((f) => {
      try {
        const p = JSON.parse(readFileSync(join(carpetaParches(), f), 'utf8').split('\n', 1)[0]) as ParcheGuardado
        return p.taskId === f ? [p] : []
      } catch {
        return []
      }
    })
    .sort((a, b) => a.desde - b.desde)
}

/** Lo que tiene apuntado un parche (commits y contenidos de archivo). */
export function marcasDe(taskId: string): string[] {
  try {
    return readFileSync(join(carpetaParches(), taskId), 'utf8').split('\n').slice(1).filter(Boolean)
  } catch {
    return []
  }
}

/** Apunta un parche que espera permiso: ningún agente puede subirlo hasta soltarParche. */
export function marcarParche(p: ParcheGuardado, marcas: string[]): void {
  if (!SEGURO.test(p.taskId)) return
  try {
    mkdirSync(carpetaParches(), { recursive: true })
    const { taskId, projectId, runId, chat, title, description, estado, desde, repos, carpetas, tareas, archivos } = p
    writeFileSync(join(carpetaParches(), taskId), [JSON.stringify({ taskId, projectId, runId, chat, title, description: description.slice(0, 2000), estado, desde, repos, carpetas, tareas, archivos }), ...marcas, ''].join('\n'), 'utf8')
    escribirConf()
    ajustarGlobal()
  } catch {
    // Sin la marca queda lo que dice el encargo de las demás tareas.
  }
}

/** Ya hay permiso (o la tarea se borró): eso ya se puede subir. */
export function soltarParche(taskId: string): void {
  if (!SEGURO.test(taskId) || !existsSync(join(carpetaParches(), taskId))) return
  rmSync(join(carpetaParches(), taskId), { force: true })
  try {
    escribirConf()
  } catch {
    // Con la marca quitada, el gancho ya deja pasar.
  }
  ajustarGlobal()
}

const CLOUD = process.env['KYWAI_CLOUD'] === '1'
let gitGlobal: (args: string[]) => string = (args) => execFileSync('git', ['config', '--global', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })
/** Solo para las pruebas. */
export function setGitGlobal(fn: (args: string[]) => string, cloud = true): void {
  gitGlobal = fn
  nube = cloud
}
let nube = CLOUD

function leerGlobal(): string {
  try {
    return gitGlobal(['--get', 'core.hooksPath']).trim()
  } catch {
    return ''
  }
}

/**
 * kywai Cloud: los agentes siempre encendidos no reciben las variables de la tarea, así que mientras haya rutinas en
 * marcha la configuración global apunta a los ganchos de kywai, y se quita al acabar. Si quien usa el espacio ya
 * tiene su propio core.hooksPath global, no se toca.
 */
function ajustarGlobal(): void {
  if (!nube) return
  const dir = carpetaGanchos().replace(/\\/g, '/')
  const actual = leerGlobal()
  const hay = marcasVivas() > 0 || hayParches()
  try {
    if (hay && !actual) {
      if (prepararGanchos()) gitGlobal(['core.hooksPath', dir])
    } else if (!hay && actual === dir) {
      gitGlobal(['--unset', 'core.hooksPath'])
    }
  } catch {
    // Sin git o sin permiso: queda solo la protección de las variables.
  }
}

function marcasVivas(): number {
  try {
    const lim = Date.now() - MARCA_MAX_MIN * 60_000
    return readdirSync(carpetaMarcas()).filter((f) => {
      try {
        return statSync(join(carpetaMarcas(), f)).mtimeMs > lim
      } catch {
        return false
      }
    }).length
  } catch {
    return 0
  }
}

const SEGURO = /^[\w-]{1,80}$/

/**
 * Corre `fn` como trabajo de una rutina en `dir`: deja la marca, y los programas que lance llevan los ganchos de kywai.
 * La marca se quita al terminar, también si falla.
 */
export async function comoRutina<T>(taskId: string, dir: string, fn: () => Promise<T>): Promise<T> {
  const id = SEGURO.test(taskId) ? taskId : 'tarea'
  const marca = join(carpetaMarcas(), id)
  try {
    mkdirSync(carpetaMarcas(), { recursive: true })
    writeFileSync(marca, dir.replace(/\\/g, '/').replace(/\/+$/, ''), 'utf8')
    prepararGanchos()
    ajustarGlobal()
  } catch {
    // Sin marca, siguen las variables de la tarea.
  }
  try {
    return await scope.run({ dir }, fn)
  } finally {
    rmSync(marca, { force: true })
    ajustarGlobal()
  }
}

/** Al arrancar kywai: marcas que quedaron de una sesión que se cerró a mitad. */
export function limpiarMarcas(): void {
  rmSync(carpetaMarcas(), { recursive: true, force: true })
  ajustarGlobal()
}

/** Lo que se añade al encargo de una tarea de rutina (la protección de git va aparte, por si no lo lee). */
export const MAIN_ROUTINE_NOTE =
  '\n\n(Nota de kywai: esta tarea la lanzó una rutina y nadie la está mirando. No hagas push a main ni a master, no fusiones pull requests, no crees etiquetas ni publiques versiones. Si hay cambios de código, súbelos a una rama nueva y abre un pull request para que lo revise una persona.)'
