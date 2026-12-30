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
import { AsyncLocalStorage } from 'node:async_hooks'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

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

/** El gancho (el mismo archivo con cada nombre). Shell POSIX: git lo corre con sh también en Windows (Git Bash). */
export function scriptGancho(marcas: string, maxMin = MARCA_MAX_MIN): string {
  // Entre comillas simples en el script: una ' del camino se escribe como '\''.
  const dir = marcas.replace(/\\/g, '/').replace(/'/g, "'\\''")
  return `#!/bin/sh
# kywai: en una rutina, no se publica en main, master ni etiquetas. El resto pasa al gancho del repositorio.
name=$(basename "$0")
top=$(git rev-parse --show-toplevel 2>/dev/null)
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
if [ "$name" = pre-push ]; then
  input=$(cat)
  if rutina; then
    m=$(malas)
    if [ -n "$m" ]; then
      echo "kywai: una rutina no puede publicar en la rama principal ni subir versiones ($m). Sube una rama y abre un PR para que lo revise una persona." >&2
      exit 1
    fi
  fi
fi
orig=$(git config --local --get core.hooksPath 2>/dev/null)
[ -n "$orig" ] || orig=$(git rev-parse --git-common-dir 2>/dev/null)/hooks
case "$orig" in (/*|?:*) ;; (*) orig="$top/$orig" ;; esac
hook="$orig/$name"
[ "$(cd "$orig" 2>/dev/null && pwd)" = "$(cd "$(dirname "$0")" && pwd)" ] && exit 0
[ -f "$hook" ] || exit 0
[ -x "$hook" ] || [ -n "\${MSYSTEM:-}" ] || exit 0
if [ "$name" = pre-push ]; then
  printf '%s' "$input" | "$hook" "$@"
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
  const n = Number.parseInt(actual.GIT_CONFIG_COUNT ?? '0', 10)
  const i = Number.isFinite(n) && n > 0 ? n : 0
  return {
    GIT_CONFIG_COUNT: String(i + 1),
    [`GIT_CONFIG_KEY_${i}`]: 'core.hooksPath',
    [`GIT_CONFIG_VALUE_${i}`]: dir.replace(/\\/g, '/'),
    KYWAI_RUTINA: '1'
  }
}

/** La tarea de rutina que está lanzando programas ahora (su carpeta), para spawn.ts. */
const scope = new AsyncLocalStorage<{ dir: string }>()

/** Variables que añade spawn.ts: solo dentro de una tarea de rutina. */
export function envDeRutina(actual: NodeJS.ProcessEnv = process.env): Record<string, string> {
  if (!scope.getStore()) return {}
  const dir = prepararGanchos()
  return dir ? envGanchos(dir, actual) : {}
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
  const hay = marcasVivas() > 0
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
