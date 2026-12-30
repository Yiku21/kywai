// Lo que kywai pide al sistema, hecho con Node: carpetas y versión de la app, abrir direcciones y archivos, la papelera,
// el portapapeles, los avisos y no dejar que el equipo se duerma. La ventana, los atajos globales y las actualizaciones
// son de la app de Tauri (src-tauri/); en kywai Cloud no hay ventana.
import { spawn, spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { noDisponible } from './noDisponible'

/** Carpeta del repo: out/nucleo/index.js → dos carpetas arriba (KYWAI_REPO la cambia). */
function carpetaApp(): string {
  return process.env.KYWAI_REPO || resolve(__dirname, '..', '..')
}

/** Las carpetas de datos de siempre de cada sistema (las mismas que usaba kywai 1.x: sus datos siguen donde estaban). */
export function carpetaDatosSistema(plataforma: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  if (plataforma === 'win32') return env.APPDATA || join(home, 'AppData', 'Roaming')
  if (plataforma === 'darwin') return join(home, 'Library', 'Application Support')
  return env.XDG_CONFIG_HOME || join(home, '.config')
}

function leerPaquete(): { version?: string; productName?: string; name?: string } {
  try {
    return JSON.parse(readFileSync(join(carpetaApp(), 'package.json'), 'utf8'))
  } catch {
    return {}
  }
}

const rutas = new Map<string, string>()

function rutaDe(nombre: string): string {
  const fija = rutas.get(nombre)
  if (fija) return fija
  const home = homedir()
  switch (nombre) {
    case 'home':
      return home
    case 'appData':
      return carpetaDatosSistema()
    case 'userData':
    case 'sessionData':
      return join(rutaDe('appData'), leerPaquete().productName || 'kywai')
    case 'temp':
      return tmpdir()
    case 'exe':
      return process.execPath
    case 'logs':
      return join(rutaDe('userData'), 'logs')
    case 'crashDumps':
      return join(rutaDe('userData'), 'Crashpad')
    case 'desktop':
      return join(home, 'Desktop')
    case 'documents':
      return join(home, 'Documents')
    case 'downloads':
      return join(home, 'Downloads')
    case 'music':
      return join(home, 'Music')
    case 'pictures':
      return join(home, 'Pictures')
    case 'videos':
      return join(home, 'Videos')
    default:
      throw noDisponible(`app.getPath('${nombre}')`)
  }
}

/** La app: sus carpetas, su versión y su cierre (`before-quit` avisa a todo lo que tiene algo que guardar). */
class App extends EventEmitter {
  getPath(nombre: string): string {
    return rutaDe(nombre)
  }
  setPath(nombre: string, ruta: string): void {
    rutas.set(nombre, ruta)
  }
  getAppPath(): string {
    return carpetaApp()
  }
  getVersion(): string {
    return leerPaquete().version || '0.0.0'
  }
  getLocale(): string {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'es-ES'
  }
  quit(): void {
    this.emit('before-quit')
    // Con `relaunch()` antes, sale con 75: en kywai Cloud, entrada.sh lo vuelve a abrir en el mismo contenedor.
    process.exit(process.exitCode ?? 0)
  }
  exit(codigo = 0): void {
    process.exit(codigo)
  }
  /** No se puede volver a abrir a sí mismo: sale con 75 y quien lo lanzó (Tauri o entrada.sh) decide. */
  relaunch(): void {
    process.exitCode = 75
  }
}

export const app = new App()

/** Qué programa abre `destino` en este sistema. En Windows las webs van con rundll32: explorer.exe, con una dirección que lleva «?» (como /conectar?c=…), abre Documentos. */
export function comoAbrir(destino: string, plataforma: NodeJS.Platform = process.platform): [string, string[]] {
  if (plataforma === 'win32') {
    return externaPermitida(destino) ? ['rundll32.exe', ['url.dll,FileProtocolHandler', destino]] : ['explorer.exe', [destino]]
  }
  return plataforma === 'darwin' ? ['open', [destino]] : ['xdg-open', [destino]]
}

/** Abre una dirección o archivo con el programa del sistema, sin pasar por la consola. */
function abrirConSistema(destino: string): void {
  const [cmd, args] = comoAbrir(destino)
  const hijo = spawn(cmd, args as string[], { detached: true, stdio: 'ignore', windowsHide: true })
  hijo.on('error', (e) => console.error('[sistema] no se pudo abrir', e.message))
  hijo.unref()
}

/** Solo direcciones web y de correo: `shell.openExternal` no abre programas ni archivos. */
export function externaPermitida(url: string): boolean {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(url).protocol)
  } catch {
    return false
  }
}

export const shell = {
  openExternal: async (url: string): Promise<void> => {
    if (!externaPermitida(url)) throw new Error(`Dirección no permitida: ${url}`)
    abrirConSistema(url)
  },
  openPath: async (ruta: string): Promise<string> => {
    if (!existsSync(ruta)) return `No existe: ${ruta}`
    abrirConSistema(ruta)
    return ''
  },
  showItemInFolder: (ruta: string): void => {
    if (process.platform === 'win32') {
      spawn('explorer.exe', [`/select,${ruta}`], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
    } else abrirConSistema(resolve(ruta, '..'))
  },
  trashItem: (ruta: string): Promise<void> => aLaPapelera(ruta)
}

/** El portapapeles del sistema con sus programas de siempre (PowerShell, pbcopy/pbpaste o xclip). */
export const clipboard = {
  readText: (): string => {
    const r =
      process.platform === 'win32'
        ? spawnSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8', windowsHide: true })
        : process.platform === 'darwin'
          ? spawnSync('pbpaste', [], { encoding: 'utf8' })
          : spawnSync('xclip', ['-selection', 'clipboard', '-o'], { encoding: 'utf8' })
    return r.status === 0 ? (r.stdout ?? '').replace(/\r?\n$/, '') : ''
  },
  writeText: (texto: string): void => {
    const [cmd, args] =
      process.platform === 'win32'
        ? ['powershell.exe', ['-NoProfile', '-Command', '$input | Set-Clipboard']]
        : process.platform === 'darwin'
          ? ['pbcopy', []]
          : ['xclip', ['-selection', 'clipboard']]
    spawnSync(cmd, args as string[], { input: texto, encoding: 'utf8', windowsHide: true })
  }
}

/** La orden que deja el equipo sin suspenderse mientras vive (la para quien la lanzó). */
export function ordenDespierto(plataforma: NodeJS.Platform = process.platform, pid = process.pid): [string, string[]] | null {
  if (plataforma === 'win32') {
    // ES_CONTINUOUS | ES_SYSTEM_REQUIRED desde un PowerShell que espera: el bloqueo dura lo que dura ese proceso.
    const ps =
      "Add-Type -Name P -Namespace K -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);';" +
      ' [K.P]::SetThreadExecutionState([uint32]2147483649) | Out-Null; while ($true) { Start-Sleep -Seconds 3600 }'
    return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]]
  }
  if (plataforma === 'darwin') return ['caffeinate', ['-i', '-w', String(pid)]]
  if (plataforma === 'linux') return ['systemd-inhibit', ['--what=idle:sleep', '--who=kywai', '--why=kywai trabajando', 'sleep', 'infinity']]
  return null
}

const bloqueos = new Map<number, ReturnType<typeof spawn> | null>()
let siguienteBloqueo = 1
export const powerSaveBlocker = {
  start: (_tipo?: string): number => {
    const id = siguienteBloqueo++
    const orden = ordenDespierto()
    let hijo: ReturnType<typeof spawn> | null = null
    if (orden) {
      try {
        hijo = spawn(orden[0], orden[1], { stdio: 'ignore', windowsHide: true })
        hijo.on('error', () => bloqueos.set(id, null))
      } catch {
        hijo = null
      }
    }
    bloqueos.set(id, hijo)
    return id
  },
  stop: (id: number): void => {
    bloqueos.get(id)?.kill()
    bloqueos.delete(id)
  },
  isStarted: (id: number): boolean => !!bloqueos.get(id) && bloqueos.get(id)!.exitCode === null
}

/** Al salir no quedan procesos de «sin suspender» vivos. */
process.on('exit', () => {
  for (const h of bloqueos.values()) h?.kill()
})

/** La orden que manda una ruta a la papelera del sistema, o null si este sistema no tiene. */
export function ordenPapelera(ruta: string, plataforma: NodeJS.Platform = process.platform): [string, string[]] | null {
  if (plataforma === 'win32') {
    const r = ruta.replace(/'/g, "''")
    const ps =
      'Add-Type -AssemblyName Microsoft.VisualBasic; ' +
      `if (Test-Path -LiteralPath '${r}' -PathType Container) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('${r}', 'OnlyErrorDialogs', 'SendToRecycleBin') } ` +
      `else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('${r}', 'OnlyErrorDialogs', 'SendToRecycleBin') }`
    return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]]
  }
  if (plataforma === 'darwin') {
    const r = ruta.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    return ['osascript', ['-e', `tell application "Finder" to delete POSIX file "${r}"`]]
  }
  if (plataforma === 'linux') return ['gio', ['trash', '--', ruta]]
  return null
}

/** `shell.trashItem`: a la papelera del sistema; si no se puede, lanza (quien llama ya decide qué hacer). */
async function aLaPapelera(ruta: string): Promise<void> {
  const orden = ordenPapelera(resolve(ruta))
  if (!orden) throw noDisponible('shell.trashItem')
  const r = spawnSync(orden[0], orden[1], { encoding: 'utf8', windowsHide: true })
  if (r.error || r.status !== 0) throw new Error(`No se pudo mover a la papelera: ${(r.stderr || r.error?.message || '').trim()}`)
}

/** El programa de avisos del sistema. Título y texto van como argumentos o variables, nunca dentro del código. */
export function ordenAviso(
  titulo: string,
  cuerpo: string,
  plataforma: NodeJS.Platform = process.platform
): { cmd: string; args: string[]; env?: Record<string, string> } | null {
  if (plataforma === 'darwin') {
    const js = 'function run(a){var s=Application.currentApplication();s.includeStandardAdditions=true;s.displayNotification(a[1],{withTitle:a[0]})}'
    return { cmd: 'osascript', args: ['-l', 'JavaScript', '-e', js, titulo, cuerpo] }
  }
  if (plataforma === 'win32') {
    // Aviso de Windows con el identificador de PowerShell (kywai no registra uno propio).
    const ps =
      '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;' +
      ' $x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);' +
      ' $t = $x.GetElementsByTagName("text"); $t.Item(0).InnerText = $env:KYWAI_AVISO_TITULO; $t.Item(1).InnerText = $env:KYWAI_AVISO_TEXTO;' +
      " $id = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe';" +
      ' [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id).Show([Windows.UI.Notifications.ToastNotification]::new($x))'
    return { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', ps], env: { KYWAI_AVISO_TITULO: titulo, KYWAI_AVISO_TEXTO: cuerpo } }
  }
  if (plataforma === 'linux') return { cmd: 'notify-send', args: ['--app-name=kywai', '--', titulo, cuerpo] }
  return null
}

/** Avisos del sistema (los usa, p. ej., el dictado con atajo global). */
export class Notification {
  static isSupported(): boolean {
    return ordenAviso('', '') !== null
  }
  constructor(readonly opciones: { title?: string; body?: string } = {}) {}
  show(): void {
    const orden = ordenAviso(this.opciones.title ?? 'kywai', this.opciones.body ?? '')
    if (!orden) return
    try {
      const hijo = spawn(orden.cmd, orden.args, { stdio: 'ignore', windowsHide: true, env: { ...process.env, ...orden.env } })
      hijo.on('error', () => {})
      hijo.unref()
    } catch {
      // Sin avisos del sistema no pasa nada.
    }
  }
}
