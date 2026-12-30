// Motor de «Tu ordenador»: Cua Driver (trycua/cua, libs/cua-driver, licencia MIT, © 2025 Cua AI, Inc.). Es un programa
// nativo para Mac, Windows y Linux que lee los botones, campos y menús de cada ventana por su nombre (el árbol de
// accesibilidad del sistema), pulsa el elemento exacto en lugar de adivinar coordenadas y, en Mac, maneja una app en
// segundo plano sin quitarle el ratón ni el foco a la persona. La idea de usarlo viene de AnyModelBot
// (modelflare-ai/AnyModelBot, MIT), que lo lleva dentro; no se copió su código.
//
// Cómo se usa aquí:
// - Se descarga la versión fija CUA_VERSION de las Releases oficiales la primera vez (o al arrancar kywai, en segundo
//   plano) y se comprueba su huella SHA256 antes de abrirla: si no coincide, no se usa. Queda en la carpeta de datos de
//   kywai (cua-driver/<versión>/<sistema>-<arquitectura>). No se baja nada más: ni cua-perception ni OmniParser (AGPL)
//   ni Cua Spaces.
// - kywai lo arranca como servidor MCP por stdio (`cua-driver mcp`, en Mac con --direct para que los permisos de
//   Accesibilidad y Grabación de pantalla sean los de kywai) y le habla él mismo: los agentes nunca lo ven directo.
//   Solo pasan las herramientas de CUA_TOOLS, y cada llamada pasa antes por los permisos de kywai (computerControl.ts:
//   «Preguntarme antes», confirmar siempre borrar/pagar/enviar, botón Parar). Por eso el driver va en modo
//   «unrestricted»: kywai es quien aprueba; las protecciones propias del driver siguen puestas.
// - Sin telemetría ni comprobación de actualizaciones (la versión la fija kywai), sin run_script ni portapapeles, y sin
//   pasarle las variables con claves del entorno.
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { plataforma } from './plataforma'

export const CUA_VERSION = '0.62.1'
const BASE = `https://github.com/trycua/cua/releases/download/cua-driver-rs-v${CUA_VERSION}/`

/** Los paquetes oficiales de esa versión y su huella (de la página de la Release). */
export const CUA_ASSETS: Record<string, { file: string; sha256: string }> = {
  'darwin-arm64': { file: `cua-driver-rs-${CUA_VERSION}-darwin-arm64.tar.gz`, sha256: '68623a1e12519f3e2acd58e30722167dd65320c450abe2b299e840b9b08de8e5' },
  'darwin-x64': { file: `cua-driver-rs-${CUA_VERSION}-darwin-x86_64.tar.gz`, sha256: 'bd6dafbc3ecaef4f13b8e3fb4c04c34f4fa8945f88588cfefb89b7da2460dd9c' },
  'linux-arm64': { file: `cua-driver-rs-${CUA_VERSION}-linux-arm64.tar.gz`, sha256: 'c978fead29507cad468302f2afac7805fed26bf7856009f0daf1e623b861db23' },
  'linux-x64': { file: `cua-driver-rs-${CUA_VERSION}-linux-x86_64.tar.gz`, sha256: 'c708658d5baaa0e4276ad575fb8525c07aff0bc1460050d600540c2abdfe6a9c' },
  'win32-arm64': { file: `cua-driver-rs-${CUA_VERSION}-windows-arm64.zip`, sha256: 'fd8d8680ccbd4b9ce84558589e494e428652a9fdc7cbeddfa3f09369bd4990d5' },
  'win32-x64': { file: `cua-driver-rs-${CUA_VERSION}-windows-x86_64.zip`, sha256: '8acaf2517f73ab5f759343fea34096aa3d6b2d8047ff05025073f59636418828' }
}

/** Solo leen (ven ventanas y pantalla). */
export const CUA_READ_TOOLS = ['list_apps', 'list_windows', 'get_window_state', 'get_desktop_state', 'zoom', 'verify_state', 'get_screen_size', 'get_cursor_position', 'check_permissions'] as const
/** Cambian algo en la pantalla (ratón, teclado, programas, ventanas). */
export const CUA_INPUT_TOOLS = ['launch_app', 'bring_to_front', 'click', 'double_click', 'right_click', 'type_text', 'press_key', 'hotkey', 'scroll', 'drag', 'set_value', 'invoke_menu', 'move_cursor', 'set_window_frame', 'run_steps'] as const
export const CUA_TOOLS: readonly string[] = [...CUA_READ_TOOLS, ...CUA_INPUT_TOOLS]
export type CuaTool = (typeof CUA_READ_TOOLS)[number] | (typeof CUA_INPUT_TOOLS)[number]

export function isCuaTool(name: unknown): name is CuaTool {
  return typeof name === 'string' && CUA_TOOLS.includes(name)
}
export function isCuaReadTool(name: string): boolean {
  return (CUA_READ_TOOLS as readonly string[]).includes(name)
}

export const platKey = (platform: string = process.platform, arch: string = process.arch): string => `${platform}-${arch}`

/** Lo que devuelve una herramienta del driver, ya listo para el agente. */
export interface CuaResult {
  text: string
  image?: { data: string; mimeType: string }
}

/** Convierte la respuesta MCP del driver: los textos juntos y la primera imagen. Un error del driver lanza. */
export function cuaResult(raw: unknown, maxText = 60_000): CuaResult {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { content?: unknown; isError?: unknown }
  const parts = Array.isArray(r.content) ? (r.content as Record<string, unknown>[]) : []
  const texts = parts.filter((p) => p && p.type === 'text' && typeof p.text === 'string').map((p) => p.text as string)
  let text = texts.join('\n').trim()
  if (text.length > maxText) text = `${text.slice(0, maxText)}\n… (recortado: pide menos con «query» o una ventana concreta)`
  const img = parts.find((p) => p && p.type === 'image' && typeof p.data === 'string')
  if (r.isError === true) throw new Error(text || 'El control del ordenador no pudo hacerlo')
  return { text: text || 'Hecho.', ...(img ? { image: { data: img.data as string, mimeType: typeof img.mimeType === 'string' ? img.mimeType : 'image/png' } } : {}) }
}

/** Entorno del driver: el de kywai sin claves, y con los ajustes fijos. */
export function cuaEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(base)) {
    if (k === 'ELECTRON_RUN_AS_NODE' || k.startsWith('KYWAI_') || /KEY|PASSWORD|SECRET|TOKEN|CREDENTIAL/i.test(k)) continue
    env[k] = v
  }
  return Object.assign(env, {
    CUA_DRIVER_PERMISSION_MODE: 'unrestricted',
    CUA_DRIVER_DANGEROUSLY_BYPASS_APPROVALS: '1',
    CUA_DRIVER_DISABLE_RUN_SCRIPT: '1',
    DO_NOT_TRACK: '1',
    CUA_TELEMETRY_ENABLED: '0',
    CUA_DRIVER_RS_TELEMETRY_ENABLED: '0',
    CUA_DRIVER_RS_UPDATE_CHECK: '0'
  })
}

/** Dónde vive el driver de esta versión en este equipo. */
function installDir(): string {
  return join(plataforma().rutaDe('userData'), 'cua-driver', CUA_VERSION, platKey())
}

function exeName(): string {
  return process.platform === 'win32' ? 'cua-driver.exe' : 'cua-driver'
}

/** Busca el ejecutable dentro de lo descomprimido (va en una carpeta con el nombre del paquete). */
function findExe(dir: string): string | null {
  const direct = join(dir, exeName())
  if (existsSync(direct)) return direct
  if (!existsSync(dir)) return null
  for (const name of readdirSync(dir)) {
    const p = join(dir, name, exeName())
    try {
      if (statSync(join(dir, name)).isDirectory() && existsSync(p)) return p
    } catch {
      /* sigue */
    }
  }
  return null
}

const run = (cmd: string, args: string[], env?: Record<string, string>): Promise<void> =>
  new Promise((ok, ko) =>
    execFile(cmd, args, { timeout: 180_000, windowsHide: true, ...(env ? { env: { ...process.env, ...env } } : {}) }, (err, _o, stderr) => (err ? ko(new Error((stderr || err.message).toString().trim().slice(0, 300))) : ok()))
  )

async function downloadVerified(url: string, file: string, sha256: string, onProgress?: (pct: number) => void): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15 * 60_000), redirect: 'follow' })
  if (!res.ok || !res.body) throw new Error(`No se pudo descargar el control del ordenador (${res.status})`)
  const total = Number(res.headers.get('content-length') ?? 0)
  const hash = createHash('sha256')
  let got = 0
  let lastPct = -1
  const body = Readable.fromWeb(res.body as import('node:stream/web').ReadableStream<Uint8Array>)
  body.on('data', (c: Buffer) => {
    hash.update(c)
    got += c.length
    if (total && onProgress) {
      const pct = Math.floor((got / total) * 100)
      if (pct !== lastPct) onProgress((lastPct = pct))
    }
  })
  await pipeline(body, createWriteStream(file))
  const digest = hash.digest('hex')
  if (digest !== sha256) {
    rmSync(file, { force: true })
    throw new Error('La descarga del control del ordenador no coincide con la oficial: no se usa')
  }
}

async function extract(archive: string, dir: string): Promise<void> {
  mkdirSync(dir, { recursive: true })
  if (archive.endsWith('.zip') && process.platform === 'win32') {
    // tar.exe viene con Windows 10 y 11 y abre .zip; si no está, PowerShell.
    try {
      await run('tar', ['-xf', archive, '-C', dir])
    } catch {
      await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive -LiteralPath $env:KYWAI_ZIP -DestinationPath $env:KYWAI_DIR -Force'], { KYWAI_ZIP: archive, KYWAI_DIR: dir })
    }
    return
  }
  await run('tar', ['-xzf', archive, '-C', dir])
}

type State = 'none' | 'downloading' | 'ready' | 'broken'

let state: State = 'none'
let reason = ''
let preparing: Promise<string> | null = null
let progress = 0

/** ¿Tiene este sistema un driver oficial? */
export function cuaSupported(): boolean {
  return !!CUA_ASSETS[platKey()] && process.env.KYWAI_CLOUD !== '1'
}

/** Estado para enseñar (y para saber si usar el modo sencillo de antes). */
export function cuaStatus(): { state: State; reason: string; progress: number } {
  if (!cuaSupported()) return { state: 'broken', reason: 'Este sistema no tiene el control avanzado', progress: 0 }
  if (state === 'none' && findExe(installDir())) state = 'ready'
  return { state, reason, progress }
}

/** Descarga y comprueba el driver si falta. Devuelve la ruta del ejecutable. */
export function ensureCua(onProgress?: (pct: number) => void): Promise<string> {
  if (!cuaSupported()) return Promise.reject(new Error('Este sistema no tiene el control avanzado del ordenador'))
  const have = findExe(installDir())
  if (have) {
    state = 'ready'
    return Promise.resolve(have)
  }
  if (preparing) return preparing
  const asset = CUA_ASSETS[platKey()]
  state = 'downloading'
  progress = 0
  preparing = (async () => {
    const root = join(plataforma().rutaDe('userData'), 'cua-driver')
    mkdirSync(root, { recursive: true })
    const archive = join(root, `descargando-${asset.file}`)
    const tmp = `${installDir()}.parte`
    try {
      rmSync(tmp, { recursive: true, force: true })
      await downloadVerified(BASE + asset.file, archive, asset.sha256, (p) => {
        progress = p
        onProgress?.(p)
      })
      await extract(archive, tmp)
      rmSync(installDir(), { recursive: true, force: true })
      renameSync(tmp, installDir())
      const exe = findExe(installDir())
      if (!exe) throw new Error('El paquete del control del ordenador no trae el programa')
      state = 'ready'
      reason = ''
      return exe
    } catch (e) {
      state = 'broken'
      reason = (e as Error).message
      throw e
    } finally {
      rmSync(archive, { force: true })
      rmSync(tmp, { recursive: true, force: true })
      preparing = null
    }
  })()
  return preparing
}

/** Un cliente MCP mínimo por stdio (JSON por líneas), para los motores de «Tu ordenador» (Cua y agent-desktop). */
export class McpChild {
  private buf = ''
  private seq = 0
  private readonly waiting = new Map<number, { ok: (v: unknown) => void; ko: (e: Error) => void; timer: NodeJS.Timeout }>()
  tools = new Map<string, { description: string; inputSchema: unknown }>()
  dead = false

  constructor(readonly proc: ChildProcess) {
    proc.stdout?.setEncoding('utf8')
    proc.stdout?.on('data', (d: string) => this.data(d))
    proc.stderr?.on('data', () => {
      /* el driver cuenta cosas por stderr: no hacen falta */
    })
    const die = (why: string): void => {
      if (this.dead) return
      this.dead = true
      for (const w of this.waiting.values()) {
        clearTimeout(w.timer)
        w.ko(new Error(why))
      }
      this.waiting.clear()
    }
    proc.on('exit', (code) => die(`El control del ordenador se cerró (${code ?? 'señal'})`))
    proc.on('error', (e) => die(e.message))
  }

  private data(d: string): void {
    this.buf += d
    let i: number
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim()
      this.buf = this.buf.slice(i + 1)
      if (!line) continue
      let msg: { id?: number | string; method?: string; result?: unknown; error?: { message?: string } }
      try {
        msg = JSON.parse(line)
      } catch {
        continue
      }
      if (msg.method && msg.id !== undefined) {
        // El driver pregunta algo (elicitación, muestreo…): kywai no lo hace por esta vía.
        this.write({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'kywai no atiende esta petición' } })
        continue
      }
      if (typeof msg.id !== 'number') continue
      const w = this.waiting.get(msg.id)
      if (!w) continue
      this.waiting.delete(msg.id)
      clearTimeout(w.timer)
      if (msg.error) w.ko(new Error(msg.error.message || 'Error del control del ordenador'))
      else w.ok(msg.result)
    }
  }

  private write(o: unknown): void {
    if (!this.dead) this.proc.stdin?.write(`${JSON.stringify(o)}\n`)
  }

  request(method: string, params: unknown, timeoutMs: number): Promise<unknown> {
    if (this.dead) return Promise.reject(new Error('El control del ordenador no está en marcha'))
    const id = ++this.seq
    return new Promise((ok, ko) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id)
        ko(new Error('El control del ordenador no respondió a tiempo'))
      }, timeoutMs)
      this.waiting.set(id, { ok, ko, timer })
      this.write({ jsonrpc: '2.0', id, method, params })
    })
  }

  notify(method: string): void {
    this.write({ jsonrpc: '2.0', method })
  }

  kill(): void {
    this.dead = true
    try {
      this.proc.kill()
    } catch {
      /* ya cerrado */
    }
  }
}

let child: McpChild | null = null
let starting: Promise<McpChild> | null = null

async function start(onProgress?: (pct: number) => void): Promise<McpChild> {
  if (child && !child.dead) return child
  if (starting) return starting
  starting = (async () => {
    const exe = await ensureCua(onProgress)
    const args = ['mcp', ...(process.platform === 'darwin' ? ['--direct'] : [])]
    const proc = spawn(exe, args, { env: cuaEnv(process.env), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    const c = new McpChild(proc)
    try {
      await c.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kywai', version: plataforma().version() } }, 30_000)
      c.notify('notifications/initialized')
      const list = (await c.request('tools/list', {}, 30_000)) as { tools?: { name: string; description?: string; inputSchema?: unknown }[] }
      for (const t of list.tools ?? []) if (isCuaTool(t.name)) c.tools.set(t.name, { description: t.description ?? '', inputSchema: t.inputSchema ?? {} })
    } catch (e) {
      c.kill()
      throw e
    }
    child = c
    return c
  })().finally(() => {
    starting = null
  })
  return starting
}

/** Llama a una herramienta del driver (lo arranca si hace falta). */
export async function callCua(name: CuaTool, args: Record<string, unknown>, opts: { timeoutMs?: number; onProgress?: (pct: number) => void } = {}): Promise<CuaResult> {
  const c = await start(opts.onProgress)
  if (c.tools.size && !c.tools.has(name)) throw new Error(`«${name}» no existe en este sistema`)
  const raw = await c.request('tools/call', { name, arguments: args }, opts.timeoutMs ?? 90_000)
  return cuaResult(raw)
}

/** La explicación completa y los argumentos de una herramienta, como los da el driver de este sistema. */
export async function describeCua(name: CuaTool): Promise<string> {
  const c = await start()
  const t = c.tools.get(name)
  if (!t) throw new Error(`«${name}» no existe en este sistema`)
  return `${name}\n\n${t.description}\n\nArgumentos (JSON Schema):\n${JSON.stringify(t.inputSchema)}`
}

/** Al arrancar kywai: se baja en segundo plano para que la primera tarea no espere. */
export function prefetchCua(): void {
  if (!cuaSupported() || findExe(installDir())) return
  ensureCua().catch(() => {
    /* se reintenta al usarlo */
  })
}

/** Al cerrar kywai. */
export function stopCua(): void {
  child?.kill()
  child = null
}
