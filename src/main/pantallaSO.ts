// «Tu ordenador»: captura
// de pantalla, permisos del Mac y dónde está el ratón, hecho con lo que trae el propio sistema: en Mac `screencapture`,
// `sips` y JavaScript para Automatización (osascript); en Windows, PowerShell. Sin instalar nada.
//
// Coordenadas: en Mac, puntos de la pantalla (como Quartz); en Windows, píxeles físicos (el proceso de PowerShell se
// declara «DPI aware»), y por eso el clic en Windows no aplica escala.
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { psRun } from './powershellCaliente'

export interface OsShot {
  png: Buffer
  width: number
  height: number
  /** Píxeles de la captura → coordenadas de clic (puntos en Mac, píxeles físicos en Windows). */
  scale: number
}

const sh = (cmd: string, args: string[], timeout = 15_000): Promise<string> =>
  new Promise((ok, ko) =>
    execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) =>
      err ? ko(new Error((stderr || err.message).toString().trim().slice(0, 400))) : ok(stdout.toString())
    )
  )

const jxa = (script: string, timeout?: number): Promise<string> => sh('osascript', ['-l', 'JavaScript', '-e', script], timeout)
const ps = (script: string, timeout?: number): Promise<string> => sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], timeout)

/** Lee «ancho alto» (dos números) de una salida. */
export function parseSize(out: string): { width: number; height: number } | null {
  const m = /(\d+)\D+(\d+)/.exec(out)
  if (!m) return null
  const width = Number(m[1])
  const height = Number(m[2])
  return width > 0 && height > 0 ? { width, height } : null
}

/** JXA no trae estas funciones de CoreGraphics: hay que enlazarlas con bindFunction (probado en el MacBook del equipo). */
export function screenAccessScript(ask: boolean): string {
  const fn = ask ? 'CGRequestScreenCaptureAccess' : 'CGPreflightScreenCaptureAccess'
  return `ObjC.import('CoreGraphics'); ObjC.bindFunction('${fn}', ['bool', []]); $.${fn}() ? 'si' : 'no'`
}

/** Lee «pixelWidth: N» y «pixelHeight: N» de `sips -g` (la primera línea es la ruta, que puede llevar números). */
export function parseSips(out: string): { width: number; height: number } | null {
  const w = /pixelWidth:\s*(\d+)/.exec(out)
  const h = /pixelHeight:\s*(\d+)/.exec(out)
  return w && h ? parseSize(`${w[1]} ${h[1]}`) : null
}

/** Captura la pantalla principal, reducida a `maxWidth` como mucho. */
export async function osCapture(maxWidth: number): Promise<OsShot> {
  const dir = mkdtempSync(join(tmpdir(), 'kywai-captura-'))
  const file = join(dir, 'pantalla.png')
  try {
    if (process.platform === 'darwin') {
      // -x sin sonido; -D 1 la pantalla principal; -C sin el cursor.
      await sh('screencapture', ['-x', '-D', '1', '-t', 'png', file])
      const px = parseSips(await sh('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]))
      if (!px) throw new Error('No se pudo leer el tamaño de la captura')
      const pts = parseSize(await jxa("ObjC.import('AppKit'); var f = $.NSScreen.mainScreen.frame; Math.round(f.size.width) + ' ' + Math.round(f.size.height)"))
      let shot = px
      if (px.width > maxWidth) {
        await sh('sips', ['--resampleWidth', String(maxWidth), file, '--out', file])
        shot = { width: maxWidth, height: Math.round((px.height * maxWidth) / px.width) }
      }
      return { png: readFileSync(file), ...shot, scale: (pts?.width ?? px.width) / shot.width }
    }
    if (process.platform === 'win32') {
      // Primero el PowerShell que ya está abierto (decenas de ms); si no puede, uno nuevo (1–2 s).
      const out = await psRun('capture', { path: file, maxWidth }).catch(() => ps(
        [
          "Add-Type -Namespace KywaiCap -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetProcessDPIAware();'",
          '[KywaiCap.U]::SetProcessDPIAware() | Out-Null',
          'Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
          '$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds',
          '$full = New-Object System.Drawing.Bitmap $b.Width, $b.Height',
          '$g = [System.Drawing.Graphics]::FromImage($full); $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size); $g.Dispose()',
          `$w = [Math]::Min(${maxWidth}, $b.Width); $h = [int]($b.Height * $w / $b.Width)`,
          '$small = New-Object System.Drawing.Bitmap $full, $w, $h',
          `$small.Save('${file.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)`,
          '"$w $h $($b.Width)"'
        ].join('; '),
        20_000
      ))
      const nums = out.trim().split(/\s+/).map(Number)
      if (nums.length < 3 || nums.some((n) => !(n > 0))) throw new Error('No se pudo capturar la pantalla')
      return { png: readFileSync(file), width: nums[0], height: nums[1], scale: nums[2] / nums[0] }
    }
    throw new Error('En este Linux la app nueva aún no puede capturar la pantalla. Usa comandos.')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Dónde está el ratón (null si no se puede saber). */
export async function osCursor(): Promise<{ x: number; y: number } | null> {
  try {
    if (process.platform === 'darwin') return parsePoint(await jxa("ObjC.import('CoreGraphics'); var p = $.CGEventGetLocation($.CGEventCreate(null)); Math.round(p.x) + ' ' + Math.round(p.y)", 4000))
    if (process.platform === 'win32')
      return parsePoint(
        await psRun('cursor').catch(() => ps(
          "Add-Type -Namespace KywaiCur -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetProcessDPIAware();'; [KywaiCur.U]::SetProcessDPIAware() | Out-Null; Add-Type -AssemblyName System.Windows.Forms; $p = [System.Windows.Forms.Cursor]::Position; \"$($p.X) $($p.Y)\"",
          4000
        ))
      )
  } catch {
    /* sin ratón */
  }
  return null
}

function parsePoint(out: string): { x: number; y: number } | null {
  const m = /(-?\d+)\s+(-?\d+)/.exec(out)
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null
}

/** Mac: ¿kywai tiene «Accesibilidad» (ratón y teclado)? Con `ask`, el Mac lo pide y lo añade a la lista. */
export async function macAccessibility(ask = false): Promise<boolean> {
  const script = ask
    ? "ObjC.import('ApplicationServices'); ObjC.bindFunction('AXIsProcessTrustedWithOptions', ['bool', ['id']]); var d = $.NSDictionary.dictionaryWithObjectForKey($.NSNumber.numberWithBool(true), $('AXTrustedCheckOptionPrompt')); $.AXIsProcessTrustedWithOptions(d) ? 'si' : 'no'"
    : "ObjC.import('ApplicationServices'); ObjC.bindFunction('AXIsProcessTrusted', ['bool', []]); $.AXIsProcessTrusted() ? 'si' : 'no'"
  try {
    return (await jxa(script, 5000)).trim() === 'si'
  } catch {
    return false
  }
}

/** Mac: ¿kywai puede ver la pantalla («Grabación de pantalla»)? Con `ask`, el Mac lo pide. */
export async function macScreenAccess(ask = false): Promise<boolean> {
  try {
    return (await jxa(screenAccessScript(ask), 5000)).trim() === 'si'
  } catch {
    return false
  }
}
