// Los programas del catálogo (shared/programCatalog.ts) en ESTE equipo: cuáles tiene ya y cómo se instala uno. Lo usa
// la app de escritorio conectada a kywai cloud cuando la nube le pide instalar algo para una tarea (después de que el
// usuario dijera que sí), y lo cuenta al espacio en cada consulta del puente para que kywai sepa qué puede hacer aquí.
//
// Solo se instala con el gestor de programas de confianza del sistema (winget, Homebrew, Flathub o el de la
// distribución) y el paquete oficial de cada programa; nunca un enlace ni una orden que venga de la nube. Lo de fuera
// del catálogo («winget:Id», «cask:nombre»…) se mira antes en ese mismo gestor: si no existe allí, no se instala.
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { catalogProgram, parsePackageRef, PROGRAM_CATALOG, type CatalogProgram, type PackageRef } from '@shared/programCatalog'
import { tr } from '@shared/i18n'
import { installTool, refreshPath, sh } from './setup'
import { detectPackageManager, packageInstall, asAdmin, which } from './linuxDesktop'
import { lmsPath } from './agents/lmstudio'

const HOME = homedir()
const OS = process.platform
/** Homebrew propio de kywai en un Mac que no lo tiene (sin contraseña: va en la carpeta del usuario). */
const USER_BREW = join(HOME, '.kywai', 'homebrew')

export interface ProgramInstallResult {
  ok: boolean
  message: string
  /** Web oficial, cuando no se pudo instalar solo y hay que hacerlo desde allí. */
  url?: string
}

// ---------- Qué hay instalado ----------

let cache: { at: number; ids: string[] } | null = null

function hasApp(app: string): boolean {
  return existsSync(join('/Applications', app)) || existsSync(join(HOME, 'Applications', app))
}

/** Los programas del catálogo que tiene este equipo (se mira como mucho cada 10 minutos: winget tarda unos segundos). */
export async function installedPrograms(force = false): Promise<string[]> {
  if (!force && cache && Date.now() - cache.at < 10 * 60_000) return cache.ids
  await refreshPath().catch(() => undefined)
  const winget = OS === 'win32' ? ((await sh('winget list --accept-source-agreements --disable-interactivity', 60_000).catch(() => ({ code: 1, out: '' }))).out ?? '').toLowerCase() : ''
  const flatpaks = OS === 'linux' && which('flatpak') ? (await sh('flatpak list --app --columns=application', 20_000).catch(() => ({ code: 1, out: '' }))).out.toLowerCase().split(/\r?\n/) : []
  const ids = PROGRAM_CATALOG.filter((p) => isInstalled(p, winget, flatpaks)).map((p) => p.id)
  cache = { at: Date.now(), ids }
  return ids
}

function isInstalled(p: CatalogProgram, winget: string, flatpaks: string[]): boolean {
  if (p.kywai === 'lmstudio') return !!lmsPath()
  if (p.bins?.some((b) => which(OS === 'win32' ? `${b}.exe` : b) || which(b))) return true
  if (OS === 'darwin' && p.macApp && hasApp(p.macApp)) return true
  if (OS === 'win32' && p.winget && winget.includes(p.winget.toLowerCase())) return true
  if (OS === 'linux' && p.flatpak && flatpaks.includes(p.flatpak.toLowerCase())) return true
  return false
}

// ---------- Instalar ----------

let running: Promise<ProgramInstallResult> | null = null

/** Homebrew de este Mac (el del sistema o el propio de kywai), o null. */
function brewPath(): string | null {
  for (const b of ['/opt/homebrew/bin/brew', '/usr/local/bin/brew', join(USER_BREW, 'bin', 'brew')]) if (existsSync(b)) return b
  return which('brew')
}

/**
 * Un Mac sin Homebrew: kywai se pone uno propio en ~/.kywai/homebrew (sin contraseña). Sirve para las aplicaciones
 * (cask), que vienen ya hechas; los programas de terminal se compilarían desde cero, así que para esos no se usa.
 */
async function userBrew(log: (l: string) => void): Promise<string | null> {
  const bin = join(USER_BREW, 'bin', 'brew')
  if (existsSync(bin)) return bin
  mkdirSync(USER_BREW, { recursive: true })
  log(tr('Preparando Homebrew para kywai en este Mac (sin contraseña)…'))
  const r = await sh(`curl -fsSL https://github.com/Homebrew/brew/tarball/master | tar xz --strip-components 1 -C "${USER_BREW}"`, 10 * 60_000, log)
  return r.code === 0 && existsSync(bin) ? bin : null
}

const q = (s: string): string => `"${s.replace(/"/g, '')}"`

/** La orden que instala el paquete en este sistema, o el motivo por el que no se puede. */
async function plan(ref: PackageRef, log: (l: string) => void): Promise<{ cmd: string } | { why: string }> {
  if (ref.manager === 'winget') {
    if (OS !== 'win32') return { why: tr('Ese paquete es de Windows') }
    if ((await sh('winget --version', 15_000)).code !== 0) return { why: tr('Falta winget en este Windows (viene con «Instalador de aplicación» de la Microsoft Store)') }
    return { cmd: `winget install --id ${ref.name} -e --silent --accept-package-agreements --accept-source-agreements --disable-interactivity` }
  }
  if (ref.manager === 'cask' || ref.manager === 'brew') {
    if (OS !== 'darwin') return { why: tr('Ese paquete es del Mac') }
    let brew = brewPath()
    const own = brew === join(USER_BREW, 'bin', 'brew')
    if (ref.manager === 'brew' && (!brew || own)) return { why: tr('Para este programa de terminal hace falta Homebrew (brew.sh)') }
    if (!brew) brew = await userBrew(log)
    if (!brew) return { why: tr('No se pudo preparar Homebrew en este Mac') }
    const appdir = brew === join(USER_BREW, 'bin', 'brew') ? ` --appdir ${q(join(HOME, 'Applications'))}` : ''
    return { cmd: `HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_ENV_HINTS=1 ${q(brew)} install ${ref.manager === 'cask' ? '--cask ' : ''}${ref.name}${appdir}` }
  }
  if (OS !== 'linux') return { why: tr('Ese paquete es de Linux') }
  if (ref.manager === 'flatpak') {
    if (!which('flatpak')) return { why: tr('Falta Flatpak en este Linux') }
    return { cmd: `flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo && flatpak install --user -y --noninteractive flathub ${ref.name}` }
  }
  return { why: tr('Paquete no válido') }
}

/** ¿Existe ese paquete en su gestor? (lo de fuera del catálogo se mira antes de instalar nada) */
async function packageExists(ref: PackageRef): Promise<boolean> {
  const cmd =
    ref.manager === 'winget'
      ? `winget show --id ${ref.name} -e --accept-source-agreements --disable-interactivity`
      : ref.manager === 'flatpak'
        ? `flatpak remote-info --user flathub ${ref.name}`
        : brewPath()
          ? `HOMEBREW_NO_AUTO_UPDATE=1 ${q(brewPath()!)} info ${ref.manager === 'cask' ? '--cask ' : ''}${ref.name}`
          : `curl -fsS https://formulae.brew.sh/api/${ref.manager === 'cask' ? 'cask' : 'formula'}/${ref.name}.json -o /dev/null`
  return (await sh(cmd, 60_000)).code === 0
}

/** Cómo se instala un programa del catálogo en este sistema. */
function catalogRef(p: CatalogProgram): PackageRef | { linux: string } | null {
  if (OS === 'win32') return p.winget ? { manager: 'winget', name: p.winget } : null
  if (OS === 'darwin') return p.cask ? { manager: 'cask', name: p.cask } : p.brew ? { manager: 'brew', name: p.brew } : null
  if (p.flatpak && which('flatpak')) return { manager: 'flatpak', name: p.flatpak }
  return p.linux ? { linux: p.linux } : p.flatpak ? { manager: 'flatpak', name: p.flatpak } : null
}

/**
 * Instala un programa del catálogo («blender») o un paquete de un gestor de confianza («winget:Id», «cask:nombre»…).
 * Una instalación a la vez; `log` recibe cada línea de la salida.
 */
export async function installProgram(raw: string, log: (line: string) => void = () => undefined): Promise<ProgramInstallResult> {
  if (running) return { ok: false, message: tr('Ya hay una instalación en marcha en este equipo; espera a que termine') }
  running = doInstall(raw, log)
  try {
    return await running
  } finally {
    running = null
    cache = null
  }
}

async function doInstall(raw: string, log: (line: string) => void): Promise<ProgramInstallResult> {
  const program = catalogProgram(raw)
  const ref = program ? null : parsePackageRef(raw)
  if (!program && !ref) return { ok: false, message: tr('kywai no conoce ese programa') }
  const name = program?.name ?? ref!.name
  // Los motores tienen su propio instalador en kywai (con su modelo y su configuración).
  if (program?.kywai) {
    const r = await installTool(program.kywai)
    return r.ok ? { ok: true, message: tr('{name} instalado', { name }) } : { ok: false, message: r.message, url: program.url }
  }
  if (program && (await installedPrograms(true)).includes(program.id)) return { ok: true, message: tr('{name} ya estaba instalado', { name }) }
  const how = program ? catalogRef(program) : ref
  if (!how) return { ok: false, message: tr('{name} no tiene instalador de confianza para este sistema: se instala desde su web', { name }), ...(program ? { url: program.url } : {}) }
  let cmd: string
  if ('linux' in how) {
    const pm = detectPackageManager()
    if (!pm || !which('pkexec') || !(process.env.DISPLAY || process.env.WAYLAND_DISPLAY)) return { ok: false, message: tr('{name} se instala desde su web en este Linux', { name }), url: program!.url }
    log(tr('Escribe tu contraseña en la ventana del sistema para continuar…'))
    cmd = asAdmin(packageInstall(pm, [how.linux]))
  } else {
    if (!program && !(await packageExists(how))) return { ok: false, message: tr('No existe el paquete {name} en el gestor de programas de este equipo', { name }) }
    const p = await plan(how, log)
    if ('why' in p) return { ok: false, message: p.why, ...(program ? { url: program.url } : {}) }
    cmd = p.cmd
  }
  log(`$ ${cmd}`)
  const r = await sh(cmd, 45 * 60_000, (l) => log(l.slice(0, 400)))
  await refreshPath().catch(() => undefined)
  if (program) {
    const now = await installedPrograms(true)
    if (now.includes(program.id)) return { ok: true, message: tr('{name} instalado', { name }) }
  }
  if (r.code === 0) return { ok: true, message: tr('{name} instalado', { name }) }
  return { ok: false, message: tr('La instalación de {name} falló (código {code})', { name, code: r.code ?? '—' }), ...(program ? { url: program.url } : {}) }
}
