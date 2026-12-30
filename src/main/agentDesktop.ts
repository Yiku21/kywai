// Segundo motor de «Tu ordenador»: agent-desktop (vercel-labs/agent-desktop, licencia Apache-2.0, © Vercel Inc.).
// Lee el árbol de accesibilidad de cada ventana (UI Automation en Windows, AT-SPI en Linux, AX en Mac), da a cada botón o
// campo una referencia «@<snapshot_id>:eN» y pulsa o escribe en ella con la propia accesibilidad del sistema: SIN mover el
// puntero de la persona ni quitarle la ventana (modo sin cabeza, el de serie). Cua Driver (cuaDriver.ts) sigue siendo el
// motor del Mac y el de reserva para lo que solo se hace con el ratón (arrastrar, coordenadas, capturas).
//
// Cómo se usa aquí:
// - Se descarga UNA versión fija (AD_VERSION) del paquete oficial de npm, se comprueba su huella sha512 (la del
//   registro) y, después, la sha256 del programa de este sistema. Se guarda en la carpeta de datos de kywai
//   (agent-desktop/<versión>/<sistema>-<arquitectura>). No se instala nada más ni se ejecuta el postinstall del paquete.
// - kywai lo arranca como servidor MCP por stdio (`agent-desktop mcp`) y le habla él mismo; los agentes solo ven
//   «ordenador_elementos» con las acciones de AD_ACTIONS, y cada una pasa antes por los permisos de kywai. Sin
//   portapapeles, sin ratón físico, sin cajas de arena, sin sesiones ni trazas.
// - Su estado (las instantáneas pueden tener texto privado de la pantalla) vive en la carpeta de datos de kywai
//   (AGENT_DESKTOP_HOME), no en la carpeta personal, y no se le pasan las variables con claves del entorno.
import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { McpChild, platKey } from './cuaDriver'
import { plataforma } from './plataforma'

export const AD_VERSION = '1.3.1'
const TARBALL = `https://registry.npmjs.org/agent-desktop/-/agent-desktop-${AD_VERSION}.tgz`
/** La huella del paquete tal como la publica el registro de npm (dist.integrity). */
export const AD_INTEGRITY = 'sha512-5pBKkFkdB/VIAWRfqoA8lYp5/fenfxUHI15Pc4k8Nn2LmLxxo1PkAb0WLypknyOCczuIwuzFp/rZHGGawEV+hw=='

/** El programa de cada sistema dentro del paquete y su sha256 (los .sha256 que trae el propio paquete). */
export const AD_BINS: Record<string, { file: string; sha256: string; helper?: { file: string; sha256: string; as: string } }> = {
  'win32-x64': { file: 'agent-desktop-win32-x64.exe', sha256: 'a7ef5e539fb97287a35eb9ed49d3803b4d6bd705bc4106eb28617229f9be679e' },
  'win32-arm64': { file: 'agent-desktop-win32-arm64.exe', sha256: 'd3c93ca08a335b1b3bb1854200e17b639f8c914fabb1f721c8df6814a5cce087' },
  'linux-x64': { file: 'agent-desktop-linux-x64', sha256: '21cd3a0c28d76a6f5999970b2bd1c11fd843b8b95147832d33e60a1128240452' },
  'linux-arm64': { file: 'agent-desktop-linux-arm64', sha256: '60b3898739534bb3106bcd81a2ca0114b76b27b884b30915dbc8755a69802463' },
  'darwin-arm64': {
    file: 'agent-desktop-darwin-arm64',
    sha256: '9a6b0829736a486da532a9d1ceed1e07192fa8967326c7b27125646adab6baf7',
    helper: { file: 'agent-desktop-macos-helper-darwin-arm64', sha256: '87348178e546974ee0f96b74dd03410f61f4972cae5eb5fbd36bf04d2cb50a42', as: 'agent-desktop-macos-helper' }
  },
  'darwin-x64': {
    file: 'agent-desktop-darwin-x64',
    sha256: 'f762f8ed6a14b114f8a50b902205d3ecb6bcf554d8031f67abd7938af88663cb',
    helper: { file: 'agent-desktop-macos-helper-darwin-x64', sha256: '95eb80c7a18119319e3345a0ab6587c508e5999985cb7f1bdf1fb887553ea072', as: 'agent-desktop-macos-helper' }
  }
}

/** Solo miran (no cambian nada). */
export const AD_READ_ACTIONS = ['list_apps', 'list_windows', 'snapshot', 'find', 'get', 'is', 'wait', 'list_surfaces'] as const
/** Actúan sobre un elemento por su referencia, sin ratón. */
export const AD_REF_ACTIONS = ['click', 'right_click', 'type', 'set_value', 'clear', 'select', 'toggle', 'check', 'uncheck', 'expand', 'collapse', 'scroll_to'] as const
/** Otras que cambian algo: teclas a un programa (sin traerlo al frente) y abrir programas. */
export const AD_OTHER_ACTIONS = ['press', 'launch'] as const
export const AD_ACTIONS: readonly string[] = [...AD_READ_ACTIONS, ...AD_REF_ACTIONS, ...AD_OTHER_ACTIONS]
export type AdAction = (typeof AD_READ_ACTIONS)[number] | (typeof AD_REF_ACTIONS)[number] | (typeof AD_OTHER_ACTIONS)[number]

export const isAdAction = (a: unknown): a is AdAction => typeof a === 'string' && AD_ACTIONS.includes(a)
export const isAdReadAction = (a: string): boolean => (AD_READ_ACTIONS as readonly string[]).includes(a)
export const isAdRefAction = (a: string): boolean => (AD_REF_ACTIONS as readonly string[]).includes(a)

/** ¿Va este motor para pulsar y escribir sin ratón en este sistema? (Windows y Linux; el Mac sigue con Cua). */
export function adSupported(platform: string = process.platform, arch: string = process.arch): boolean {
  return (platform === 'win32' || platform === 'linux') && !!AD_BINS[platKey(platform, arch)] && process.env.KYWAI_CLOUD !== '1'
}

/** ¿Puede leer y contestar los avisos del sistema aquí? (también en Mac: el Centro de notificaciones). */
export function adNotifySupported(platform: string = process.platform, arch: string = process.arch): boolean {
  return !!AD_BINS[platKey(platform, arch)] && process.env.KYWAI_CLOUD !== '1'
}

/** Entorno del motor: sin claves, y con su estado dentro de la carpeta de kywai. */
export function adEnv(base: NodeJS.ProcessEnv, home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(base)) {
    if (k === 'ELECTRON_RUN_AS_NODE' || k.startsWith('KYWAI_') || k.startsWith('AGENT_DESKTOP_') || /KEY|PASSWORD|SECRET|TOKEN|CREDENTIAL/i.test(k)) continue
    env[k] = v
  }
  return Object.assign(env, { AGENT_DESKTOP_HOME: home, DO_NOT_TRACK: '1' })
}

const root = (): string => join(plataforma().rutaDe('userData'), 'agent-desktop')
const installDir = (): string => join(root(), AD_VERSION, platKey())
const exePath = (): string => join(installDir(), process.platform === 'win32' ? 'agent-desktop.exe' : 'agent-desktop')
// En Windows el ejecutable crea su carpeta privada con su propia DACL. Una carpeta creada
// con mkdir de Node hereda permisos y el motor puede rechazar todas las capturas.
const homeDir = (): string => join(root(), process.platform === 'win32' ? 'estado-privado' : 'estado')

const sha256File = (p: string): string => createHash('sha256').update(readFileSync(p)).digest('hex')

/** tar del sistema (en Windows, el de System32: el de otros programas confunde las letras de unidad). */
function tarCmd(): string {
  if (process.platform !== 'win32') return 'tar'
  const sys = process.env.SystemRoot || process.env.windir
  const inBox = sys ? join(sys, 'System32', 'tar.exe') : ''
  return inBox && existsSync(inBox) ? inBox : 'tar'
}

const run = (cmd: string, args: string[]): Promise<void> =>
  new Promise((ok, ko) => execFile(cmd, args, { timeout: 180_000, windowsHide: true }, (err, _o, stderr) => (err ? ko(new Error((stderr || err.message).toString().trim().slice(0, 300))) : ok())))

type State = 'none' | 'downloading' | 'ready' | 'broken'
let state: State = 'none'
let reason = ''
let preparing: Promise<string> | null = null

export function adStatus(): { state: State; reason: string } {
  if (!adNotifySupported()) return { state: 'broken', reason: 'Este sistema no tiene el control sin ratón' }
  if (state === 'none' && existsSync(exePath())) state = 'ready'
  return { state, reason }
}

/** Descarga, comprueba y deja listo el programa si falta. Devuelve su ruta. */
export function ensureAd(): Promise<string> {
  const bin = AD_BINS[platKey()]
  if (!bin || process.env.KYWAI_CLOUD === '1') return Promise.reject(new Error('Este sistema no tiene el control sin ratón'))
  if (existsSync(exePath())) {
    state = 'ready'
    return Promise.resolve(exePath())
  }
  if (preparing) return preparing
  state = 'downloading'
  preparing = (async () => {
    mkdirSync(root(), { recursive: true })
    const tgz = join(root(), `descargando-${AD_VERSION}.tgz`)
    const tmp = `${installDir()}.parte`
    try {
      rmSync(tmp, { recursive: true, force: true })
      const res = await fetch(TARBALL, { signal: AbortSignal.timeout(15 * 60_000), redirect: 'follow' })
      if (!res.ok) throw new Error(`No se pudo descargar el control sin ratón (${res.status})`)
      const buf = Buffer.from(await res.arrayBuffer())
      if (`sha512-${createHash('sha512').update(buf).digest('base64')}` !== AD_INTEGRITY) throw new Error('La descarga del control sin ratón no coincide con la oficial: no se usa')
      writeFileSync(tgz, buf)
      mkdirSync(tmp, { recursive: true })
      const members = [`package/bin/${bin.file}`, ...(bin.helper ? [`package/bin/${bin.helper.file}`] : [])]
      await run(tarCmd(), ['-xzf', tgz, '-C', tmp, ...members])
      const exe = join(tmp, process.platform === 'win32' ? 'agent-desktop.exe' : 'agent-desktop')
      const place = (file: string, sha: string, to: string): void => {
        const from = join(tmp, 'package', 'bin', file)
        if (!existsSync(from) || sha256File(from) !== sha) throw new Error('El paquete del control sin ratón no trae el programa esperado: no se usa')
        copyFileSync(from, to)
        if (process.platform !== 'win32') chmodSync(to, 0o755)
      }
      place(bin.file, bin.sha256, exe)
      if (bin.helper) place(bin.helper.file, bin.helper.sha256, join(tmp, bin.helper.as))
      rmSync(join(tmp, 'package'), { recursive: true, force: true })
      rmSync(installDir(), { recursive: true, force: true })
      renameSync(tmp, installDir())
      state = 'ready'
      reason = ''
      return exePath()
    } catch (e) {
      state = 'broken'
      reason = (e as Error).message
      throw e
    } finally {
      rmSync(tgz, { force: true })
      rmSync(tmp, { recursive: true, force: true })
      preparing = null
    }
  })()
  return preparing
}

/** Lo que devuelve agent-desktop: un sobre JSON con ok, data o error. */
export interface AdEnvelope {
  ok: boolean
  command?: string
  data?: Record<string, unknown>
  error?: { code?: string; message?: string; suggestion?: string; details?: Record<string, unknown>; disposition?: { delivery?: string; retry?: string } }
}

/** Saca el sobre de la respuesta MCP (el texto es el JSON del comando). */
export function adEnvelope(raw: unknown): AdEnvelope {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { content?: unknown; isError?: unknown }
  const parts = Array.isArray(r.content) ? (r.content as Record<string, unknown>[]) : []
  const text = parts
    .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('\n')
    .trim()
  try {
    const env = JSON.parse(text) as AdEnvelope
    if (env && typeof env === 'object' && typeof env.ok === 'boolean') return env
  } catch {
    /* no es JSON */
  }
  return r.isError === true ? { ok: false, error: { code: 'ACTION_FAILED', message: text.slice(0, 600) || 'El control sin ratón no pudo hacerlo' } } : { ok: true, data: { texto: text.slice(0, 20_000) } }
}

let child: McpChild | null = null
let starting: Promise<McpChild> | null = null

async function start(): Promise<McpChild> {
  if (child && !child.dead) return child
  if (starting) return starting
  starting = (async () => {
    const exe = await ensureAd()
    // El motor exige que su carpeta de estado (y la de encima) sean solo de esta persona.
    for (const d of process.platform === 'win32' ? [root()] : [root(), homeDir()]) {
      mkdirSync(d, { recursive: true, mode: 0o700 })
      if (process.platform !== 'win32') chmodSync(d, 0o700)
    }
    const proc = spawn(exe, ['mcp'], { env: adEnv(process.env, homeDir()), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    const c = new McpChild(proc)
    try {
      await c.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kywai', version: plataforma().version() } }, 30_000)
      c.notify('notifications/initialized')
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

/** Llama a un comando de agent-desktop («snapshot», «click»…) y devuelve su sobre. */
export async function callAd(action: string, args: Record<string, unknown>, timeoutMs = 60_000): Promise<AdEnvelope> {
  const c = await start()
  const raw = await c.request('tools/call', { name: `desktop_${action}`, arguments: args }, timeoutMs)
  return adEnvelope(raw)
}

/**
 * Un comando suelto con --headed (puede mover el ratón un momento). Solo para descartar un aviso o pulsar su botón
 * cuando el sistema no deja hacerlo por dentro (Linux, y donde el motor lo pida): el panel de avisos es del sistema.
 */
export async function runAdHeaded(args: string[]): Promise<AdEnvelope> {
  const exe = await ensureAd()
  if (process.platform !== 'win32') mkdirSync(homeDir(), { recursive: true, mode: 0o700 })
  return new Promise((ok) =>
    execFile(exe, ['--headed', ...args], { env: adEnv(process.env, homeDir()), timeout: 60_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (_err, stdout) => {
      ok(adEnvelope({ content: [{ type: 'text', text: String(stdout ?? '') }], isError: !stdout }))
    })
  )
}

/** Al arrancar kywai (Windows y Linux): se baja en segundo plano para que la primera tarea no espere. */
export function prefetchAd(): void {
  if (!adSupported() || existsSync(exePath())) return
  ensureAd().catch(() => {
    /* se reintenta al usarlo */
  })
}

export function stopAd(): void {
  child?.kill()
  child = null
}
