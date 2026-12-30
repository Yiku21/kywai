// PowerShell «caliente» para «Tu ordenador» en Windows (17 dic 2026, idea de DeskDive: «ellos dicen que van mucho
// más rápido… revisa dónde ganan velocidad»). Antes, cada captura, cada clic y cada tecla arrancaba un powershell.exe
// nuevo que además compilaba su trozo de C# (Add-Type) y cargaba Windows Forms: 1–2 s por acción. Ahora un solo
// PowerShell lo prepara todo una vez y se queda esperando órdenes: una captura o un clic tardan lo que tardan de verdad
// (decenas de milisegundos). Se apaga solo tras un rato sin usarse. Si falla, quien llama usa el camino de siempre.
//
// Protocolo (una línea JSON por mensaje): kywai manda {"id", "op", …} y el proceso contesta {"id", "out"} o
// {"id", "error"}; al arrancar dice {"ready": true}.
//   capture {path, maxWidth} → "ancho alto anchoReal" (guarda el PNG en path)
//   click {x, y, right, double, steps, pauseMs} (píxeles físicos) → "ok"
//   keys {keys} (texto de SendKeys) → "ok"
//   cursor → "x y"
//   open {what} → "ok"
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Sin órdenes en este rato, se apaga. */
export const IDLE_MS = 10 * 60_000
/** Lo más que se espera a que arranque (compilar el C# la primera vez). */
export const READY_MS = 20_000
/** Lo más que se espera una orden. */
export const REPLY_MS = 15_000

export const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -Namespace KywaiCaliente -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(int f, int x, int y, int d, int e); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flag); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder t, int n);'
[KywaiCaliente.U]::SetProcessDPIAware() | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Say($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
Say @{ ready = $true }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  if (-not $line.Trim()) { continue }
  $id = $null
  try {
    $r = $line | ConvertFrom-Json
    $id = $r.id
    $out = 'ok'
    switch ($r.op) {
      'foco' {
        # Tras Invoke, Windows puede devolver el control hijo. GA_ROOT conserva los diálogos independientes.
        $h = [KywaiCaliente.U]::GetAncestor([KywaiCaliente.U]::GetForegroundWindow(), 2)
        if ($h -eq [IntPtr]::Zero) { throw 'Sin ventana activa' }
        [uint32]$procId = 0
        [void][KywaiCaliente.U]::GetWindowThreadProcessId($h,[ref]$procId)
        $t = New-Object System.Text.StringBuilder 1024
        [void][KywaiCaliente.U]::GetWindowText($h,$t,1024)
        $p = Get-Process -Id $procId
        $out = @{id="w-$h";pid=$procId;title=$t.ToString();app_name=$p.ProcessName;is_focused=$true;minimized=$false;process_instance=$p.StartTime.Ticks.ToString()} | ConvertTo-Json -Compress
      }
      'capture' {
        $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
        $full = New-Object System.Drawing.Bitmap $b.Width, $b.Height
        $g = [System.Drawing.Graphics]::FromImage($full); $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size); $g.Dispose()
        $w = [Math]::Min([int]$r.maxWidth, $b.Width); $h = [int]($b.Height * $w / $b.Width)
        $small = New-Object System.Drawing.Bitmap $full, $w, $h
        $small.Save([string]$r.path, [System.Drawing.Imaging.ImageFormat]::Png)
        $small.Dispose(); $full.Dispose()
        $out = "$w $h $($b.Width)"
      }
      'click' {
        $o = [System.Windows.Forms.Cursor]::Position; $tx = [int]$r.x; $ty = [int]$r.y; $n = [int]$r.steps
        for ($k = 1; $k -lt $n; $k++) { $f = $k / $n; $f = $f * $f * (3 - 2 * $f); [KywaiCaliente.U]::SetCursorPos([int]($o.X + ($tx - $o.X) * $f), [int]($o.Y + ($ty - $o.Y) * $f)) | Out-Null; Start-Sleep -Milliseconds ([int]$r.pauseMs) }
        [KywaiCaliente.U]::SetCursorPos($tx, $ty) | Out-Null
        if ($r.right) { $d = 8; $u = 16 } else { $d = 2; $u = 4 }
        $times = 1; if ($r.double) { $times = 2 }
        for ($i = 0; $i -lt $times; $i++) { [KywaiCaliente.U]::mouse_event($d, 0, 0, 0, 0); [KywaiCaliente.U]::mouse_event($u, 0, 0, 0, 0); Start-Sleep -Milliseconds 40 }
      }
      'keys' { [System.Windows.Forms.SendKeys]::SendWait([string]$r.keys) }
      'cursor' { $p = [System.Windows.Forms.Cursor]::Position; $out = "$($p.X) $($p.Y)" }
      'open' { Start-Process -FilePath ([string]$r.what) }
      default { throw "orden desconocida" }
    }
    Say @{ id = $id; out = $out }
  } catch {
    Say @{ id = $id; error = ([string]$_.Exception.Message).Substring(0, [Math]::Min(300, ([string]$_.Exception.Message).Length)) }
  }
}
`

export type PsReply = { ready: true } | { id: number; out: string } | { id: number; error: string }

/** Lee una línea del proceso. null si no es un mensaje suyo. */
export function parsePsLine(line: string): PsReply | null {
  const s = line.trim()
  if (!s.startsWith('{')) return null
  try {
    const o = JSON.parse(s) as Record<string, unknown>
    if (o.ready === true) return { ready: true }
    if (typeof o.id !== 'number') return null
    if (typeof o.error === 'string') return { id: o.id, error: o.error }
    if (typeof o.out === 'string') return { id: o.id, out: o.out }
    return null
  } catch {
    return null
  }
}

interface Pending {
  ok: (out: string) => void
  fail: (e: Error) => void
  timer: NodeJS.Timeout
}

let proc: ChildProcessWithoutNullStreams | null = null
let ready: Promise<void> | null = null
let nextId = 1
const pending = new Map<number, Pending>()
let idle: NodeJS.Timeout | null = null
/** Tras un fallo al arrancar, no se reintenta enseguida (se usa el camino de siempre). */
let brokenUntil = 0

function failAll(e: Error): void {
  for (const p of pending.values()) {
    clearTimeout(p.timer)
    p.fail(e)
  }
  pending.clear()
}

/** Apaga el proceso (al cerrar kywai o tras un rato sin usarse). */
export function stopPowershell(): void {
  if (idle) clearTimeout(idle)
  idle = null
  failAll(new Error('PowerShell apagado'))
  proc?.kill()
  proc = null
  ready = null
}

function touch(): void {
  if (idle) clearTimeout(idle)
  idle = setTimeout(stopPowershell, IDLE_MS)
  idle.unref?.()
}

function start(): Promise<void> {
  if (ready) return ready
  const dir = join(tmpdir(), 'kywai-powershell-' + process.pid)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'ayudante.ps1')
  writeFileSync(file, SCRIPT)
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true })
  proc = child
  child.stdout.setEncoding('utf8')
  let buf = ''
  let onReady: (() => void) | null = null
  ready = new Promise<void>((resolve, reject) => {
    onReady = resolve
    const t = setTimeout(() => reject(new Error('PowerShell no arrancó a tiempo')), READY_MS)
    t.unref?.()
    child.once('error', reject)
    child.once('exit', () => reject(new Error('PowerShell se cerró al arrancar')))
  })
  child.stdout.on('data', (chunk: string) => {
    buf += chunk
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const msg = parsePsLine(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
      if (!msg) continue
      if ('ready' in msg) {
        onReady?.()
        continue
      }
      const p = pending.get(msg.id)
      if (!p) continue
      pending.delete(msg.id)
      clearTimeout(p.timer)
      if ('error' in msg) p.fail(new Error(msg.error))
      else p.ok(msg.out)
    }
  })
  child.stderr.on('data', () => {})
  child.on('exit', () => {
    if (proc === child) {
      proc = null
      ready = null
    }
    failAll(new Error('PowerShell se cerró'))
  })
  ready.catch(() => {
    brokenUntil = Date.now() + 5 * 60_000
    if (proc === child) stopPowershell()
  })
  return ready
}

/** ¿Se puede usar el PowerShell caliente? (solo Windows y si no falló hace poco). */
export function powershellUsable(platform: NodeJS.Platform = process.platform, now = Date.now()): boolean {
  return platform === 'win32' && now >= brokenUntil
}

/** Manda una orden al PowerShell caliente. Lanza un Error si no puede (quien llama usa entonces el camino de siempre). */
export async function psRun(op: string, args: Record<string, unknown> = {}): Promise<string> {
  if (!powershellUsable()) throw new Error('PowerShell caliente no disponible')
  await start()
  const child = proc
  if (!child) throw new Error('PowerShell caliente no disponible')
  touch()
  const id = nextId++
  return new Promise<string>((ok, fail) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      fail(new Error('PowerShell no contestó a tiempo'))
      // Atascado: se apaga y la próxima vez arranca de nuevo.
      stopPowershell()
    }, REPLY_MS)
    timer.unref?.()
    pending.set(id, { ok, fail, timer })
    child.stdin.write(`${JSON.stringify({ id, op, ...args })}\n`)
  })
}

/** Lo prepara antes de que haga falta (al encender «Manos libres»): la primera orden ya no espera a compilar. */
export function warmPowershell(): void {
  if (powershellUsable()) void start().catch(() => {})
}
