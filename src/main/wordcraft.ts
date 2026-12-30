// WordCraft (https://github.com/storytold/wordcraft, licencia MIT o Apache-2.0): procesador de textos libre, hecho en
// Rust, que lee y escribe Word (.docx) y exporta a PDF. Su programa de consola trae un servidor MCP
// («wordcraft-cli mcp») con todas sus órdenes: tablas, índice, notas al pie, citas, control de cambios, comentarios…
// y «render_page» para que el agente vea cómo queda la página sin capturas.
//
// Viene de serie en cada tarea: kywai baja el programa solo (en segundo plano, una vez) y lo pone a disposición de
// todos los agentes como un servidor más, limitado a la carpeta de la tarea (no puede leer ni escribir fuera de ella).
// En kywai cloud el programa ya va dentro de la imagen (/usr/local/bin/wordcraft-cli).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import type { ResolvedMcpServer } from './extensions'
import { sh } from './setup'

/** La versión que se instala (revisada con kywai el 20 nov 2026). */
export const WORDCRAFT_VERSION = '0.18.1'
/** Nombre del servidor en cada tarea (reservado: un servidor de Extensiones no puede llamarse así). */
export const WORDCRAFT_ID = 'wordcraft'
const RELEASES = `https://github.com/storytold/wordcraft/releases/download/v${WORDCRAFT_VERSION}`

/** Rutas con las reglas del sistema pedido, no del que corre el código (así se prueba igual en todos). */
const joinFor = (platform: NodeJS.Platform): ((...parts: string[]) => string) => (platform === 'win32' ? win32.join : posix.join)

/** Carpeta donde kywai guarda el programa (una por versión: al cambiarla se baja la nueva). */
export function wordcraftDir(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  const join = joinFor(platform)
  if (platform === 'win32') return join(env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Programs', 'kywai-wordcraft', WORDCRAFT_VERSION)
  return join(home, '.local', 'share', 'kywai', 'wordcraft', WORDCRAFT_VERSION)
}

function exe(platform: NodeJS.Platform): string {
  return platform === 'win32' ? 'wordcraft-cli.exe' : 'wordcraft-cli'
}

/** El programa ya instalado (el de kywai o, en la nube, el de la imagen), o null. */
export function wordcraftCli(platform: NodeJS.Platform = process.platform, exists: (f: string) => boolean = existsSync): string | null {
  const own = joinFor(platform)(wordcraftDir(platform), exe(platform))
  if (exists(own)) return own
  if (platform !== 'win32' && exists('/usr/local/bin/wordcraft-cli')) return '/usr/local/bin/wordcraft-cli'
  return null
}

/**
 * La orden que baja el programa oficial a su carpeta, sin administrador. Se descarga a un archivo aparte y se coloca
 * al final: si se corta, no queda un programa a medias. null donde no hay programa ya hecho.
 */
export function wordcraftInstallCommand(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
  dir = wordcraftDir(platform)
): string | null {
  const v = WORDCRAFT_VERSION
  if (platform === 'win32') {
    if (arch !== 'x64' && arch !== 'arm64') return null
    const name = `wordcraft-${v}-windows-${arch}-portable`
    const script = [
      "$ErrorActionPreference='Stop'",
      `$d='${dir}'`,
      `$z=Join-Path $env:TEMP 'kywai-${name}.zip'`,
      `$x=Join-Path $env:TEMP 'kywai-${name}'`,
      `Invoke-WebRequest -UseBasicParsing -Uri '${RELEASES}/${name}.zip' -OutFile $z`,
      'if (Test-Path $x) { Remove-Item -Recurse -Force $x }',
      'Expand-Archive -Path $z -DestinationPath $x -Force',
      'New-Item -ItemType Directory -Force -Path $d | Out-Null',
      `Copy-Item (Join-Path $x '${name}\\wordcraft-cli.exe') (Join-Path $d 'wordcraft-cli.exe') -Force`,
      'Remove-Item -Recurse -Force $x, $z',
      "& (Join-Path $d 'wordcraft-cli.exe') --version"
    ].join('; ')
    return `powershell -NoProfile -ExecutionPolicy Bypass -Command "${script}"`
  }
  const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`
  // La orden la corre bash (Mac o Linux): rutas con «/».
  const pjoin = posix.join
  const tmp = '"$TMPDIR_KYWAI"'
  if (platform === 'darwin') {
    const name = `wordcraft-cli-${v}-macos-universal`
    return [
      'TMPDIR_KYWAI="$(mktemp -d)"',
      `curl -fL --retry 3 -o ${tmp}/w.zip ${RELEASES}/${name}.zip`,
      `unzip -q ${tmp}/w.zip -d ${tmp}`,
      `mkdir -p ${q(dir)}`,
      `mv -f ${tmp}/${name}/wordcraft-cli ${q(pjoin(dir, 'wordcraft-cli'))}`,
      `rm -rf ${tmp}`,
      `${q(pjoin(dir, 'wordcraft-cli'))} --version`
    ].join(' && ')
  }
  if (platform !== 'linux') return null
  const a = arch === 'arm64' ? 'aarch64' : arch === 'x64' ? 'x86_64' : null
  if (!a) return null
  const name = `wordcraft-${v}-linux-${a}`
  return [
    'TMPDIR_KYWAI="$(mktemp -d)"',
    `curl -fL --retry 3 -o ${tmp}/w.tgz ${RELEASES}/${name}.tar.gz`,
    `tar xzf ${tmp}/w.tgz -C ${tmp} ${name}/bin/wordcraft-cli`,
    `mkdir -p ${q(dir)}`,
    `mv -f ${tmp}/${name}/bin/wordcraft-cli ${q(pjoin(dir, 'wordcraft-cli'))}`,
    `rm -rf ${tmp}`,
    `${q(pjoin(dir, 'wordcraft-cli'))} --version`
  ].join(' && ')
}

/**
 * El servidor de WordCraft para una tarea: lee y escribe solo dentro de su carpeta, y los cambios con control de
 * cambios y los comentarios salen firmados como «kywai». null si el programa aún no está.
 */
export function wordcraftServer(dir: string, cli: string | null = wordcraftCli()): ResolvedMcpServer | null {
  if (!cli || !dir) return null
  return {
    id: WORDCRAFT_ID,
    title: 'WordCraft',
    transport: 'stdio',
    command: cli,
    args: ['mcp', '--automation-read-root', dir, '--automation-write-root', dir, '--author', 'kywai'],
    url: '',
    env: { WORDCRAFT_NO_PREFS: '1' },
    headers: {},
    agents: []
  }
}

let installing: Promise<boolean> | null = null

/**
 * Lo baja si falta, en segundo plano y como mucho una vez al día (si falla, no insiste en cada arranque). Se apaga
 * con KYWAI_NO_WORDCRAFT=1.
 */
export function autoInstallWordcraft(now = Date.now()): Promise<boolean> {
  if (process.env.KYWAI_NO_WORDCRAFT === '1' || wordcraftCli()) return Promise.resolve(!!wordcraftCli())
  const cmd = wordcraftInstallCommand()
  if (!cmd) return Promise.resolve(false)
  if (installing) return installing
  const dir = wordcraftDir()
  const marker = join(dir, '..', '.instalacion-automatica.json')
  try {
    const last = JSON.parse(readFileSync(marker, 'utf8')) as { at?: number }
    if (typeof last.at === 'number' && now - last.at < 24 * 3600_000) return Promise.resolve(false)
  } catch {
    // Primera vez.
  }
  installing = (async () => {
    try {
      mkdirSync(join(dir, '..'), { recursive: true })
      writeFileSync(marker, JSON.stringify({ at: now }))
      const r = await sh(cmd, 20 * 60_000)
      if (r.code !== 0) console.warn('[cowork] no se pudo instalar WordCraft', r.out.slice(-600))
      return !!wordcraftCli()
    } finally {
      installing = null
    }
  })()
  return installing
}
