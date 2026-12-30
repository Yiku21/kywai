// ytm-rs (app de escritorio de YouTube Music, https://github.com/grapedjuice/ytm-rs, GPL-3.0) dentro de la música de
// kywai, sin que nadie la instale ni abra su ventana:
// - kywai usa su propia copia, una versión fija (YTMRS_TAG) compilada en el fork público Yiku21/ytm-rs, que añade a su
//   mando las órdenes que hacen falta (poner, cola, posición, letra, ventana, cerrar) y un modo «por dentro»
//   (YTM_EMBEDDED). La descarga de su Release la primera vez, comprueba su huella SHA256 (si no coincide no se usa) y la
//   deja en la carpeta de datos de kywai (ytm-rs/<versión>/), con sus datos aparte (ytm-rs/datos).
// - La abre escondida, con su mando en 127.0.0.1:YTMRS_PORT (no el 26540, para no chocar con un ytm-rs propio de la
//   persona), sin claves en el entorno y sin que se actualice sola: la versión la fija kywai. Al cerrar kywai se cierra.
// - Le habla por ese mando (WebSocket sin cabecera Origin, que ytm-rs rechaza para que una web no la maneje). Las
//   órdenes salen siempre de @shared/ytmrs (JSON fijo, sin texto del usuario).
// En kywai cloud no: suena en el ordenador de la persona, desde la app de escritorio o el cliente (client:ytmrs).
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { plataforma } from './plataforma'
import { tr } from '@shared/i18n'
import { checkAction, extraNeeded, parseSnapshot, ytmrsCommand, YTMRS_PORT, YTMRS_TAG, type YtmrsAction, type YtmrsStatus } from '@shared/ytmrs'
import { fromYtmrsLyrics, type Lyrics } from '@shared/lyrics'

const CONNECT_TIMEOUT_MS = 1500
const START_WAIT_MS = 20_000
const AFTER_COMMAND_MS = 350

const VERSION = YTMRS_TAG.replace(/^v/, '').replace(/-kywai\..*$/, '')
const BASE = `https://github.com/Yiku21/ytm-rs/releases/download/${YTMRS_TAG}/`

/** Los paquetes portables de esa versión y su huella (de su Release; GitHub la enseña en cada archivo). Sin huella, ese sistema no tiene ytm-rs. */
export const YTMRS_ASSETS: Record<string, { file: string; sha256: string }> = {
  'win32-x64': { file: `ytm-rs-portable-${VERSION}.zip`, sha256: '00750d88c18a0d08541d7bee484aa5416ba3019c1122d44abc36fbdde42fa0d5' },
  'win32-arm64': { file: `ytm-rs-portable-${VERSION}-arm64.zip`, sha256: '21a8100b8999c645a5644be7fcd401ba2e3be172e8ed61fc40d23e809cf35e0c' },
  'darwin-arm64': { file: `ytm-rs-portable-${VERSION}-macos-aarch64.zip`, sha256: '11c470212b315df2eb9abb71d08b4030fda527b7962d39c41a47dacaa945c8e0' },
  'darwin-x64': { file: `ytm-rs-portable-${VERSION}-macos-x86_64.zip`, sha256: 'edb929604345f013c596e693afba341f232ce727bf0e3f15ba18aaf522ee83cc' },
  'linux-x64': { file: `ytm-rs-portable-${VERSION}-linux-x86_64.tar.gz`, sha256: 'bdfb7b99b42ac3901404df6aee57e164d3df984e7b4072110ff3927deaf2b6ca' }
}

const platKey = (platform: string = process.platform, arch: string = process.arch): string => `${platform}-${arch}`

type Snapshot = NonNullable<ReturnType<typeof parseSnapshot>>

/** ¿Hay ytm-rs para este equipo? (en el servidor de kywai cloud no: suena en el ordenador de la persona). */
export function ytmrsSupported(platform: string = process.platform, arch: string = process.arch): boolean {
  return !!YTMRS_ASSETS[platKey(platform, arch)]?.sha256 && process.env.KYWAI_CLOUD !== '1'
}

const home = (): string => join(plataforma().rutaDe('userData'), 'ytm-rs')
const installDir = (): string => join(home(), YTMRS_TAG)

/** El programa dentro de lo descomprimido: suelto, en la carpeta del paquete o, en el Mac, dentro de ytm-rs.app. */
export function findYtmrsIn(dir: string, platform: string = process.platform): string | null {
  const inside = platform === 'darwin' ? ['ytm-rs.app', 'Contents', 'MacOS', 'ytm-rs'] : [platform === 'win32' ? 'ytm-rs.exe' : 'ytm-rs']
  const direct = join(dir, ...inside)
  if (existsSync(direct)) return direct
  if (!existsSync(dir)) return null
  for (const name of readdirSync(dir)) {
    const p = join(dir, name, ...inside)
    try {
      if (statSync(join(dir, name)).isDirectory() && existsSync(p)) return p
    } catch {
      /* sigue */
    }
  }
  return null
}

const run = (cmd: string, args: string[]): Promise<void> =>
  new Promise((ok, ko) =>
    execFile(cmd, args, { timeout: 180_000, windowsHide: true }, (err, _o, stderr) => (err ? ko(new Error((stderr || err.message).toString().trim().slice(0, 300))) : ok()))
  )

async function downloadVerified(url: string, file: string, sha256: string, onProgress: (pct: number) => void): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15 * 60_000), redirect: 'follow' })
  if (!res.ok || !res.body) throw new Error(tr('No se pudo descargar ytm-rs ({status}). Prueba otra vez en un momento.', { status: res.status }))
  const total = Number(res.headers.get('content-length') ?? 0)
  const hash = createHash('sha256')
  let got = 0
  const body = Readable.fromWeb(res.body as import('node:stream/web').ReadableStream<Uint8Array>)
  body.on('data', (c: Buffer) => {
    hash.update(c)
    got += c.length
    if (total) onProgress(Math.min(99, Math.floor((got / total) * 100)))
  })
  await pipeline(body, createWriteStream(file))
  if (hash.digest('hex') !== sha256) {
    rmSync(file, { force: true })
    throw new Error(tr('La descarga de ytm-rs no coincide con la de kywai: no se usa.'))
  }
}

async function extract(archive: string, dir: string): Promise<void> {
  mkdirSync(dir, { recursive: true })
  if (process.platform === 'darwin') return run('ditto', ['-x', '-k', archive, dir])
  if (archive.endsWith('.zip')) {
    // tar.exe viene con Windows 10 y 11 y abre .zip; si no está, PowerShell.
    try {
      return await run('tar', ['-xf', archive, '-C', dir])
    } catch {
      return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${archive.replace(/'/g, "''")}' -DestinationPath '${dir.replace(/'/g, "''")}' -Force`])
    }
  }
  return run('tar', ['-xzf', archive, '-C', dir])
}

let preparing: Promise<string> | null = null
let progress = 0

/** Descarga y comprueba la copia de kywai si falta. Devuelve la ruta del programa. */
function ensureYtmrs(): Promise<string> {
  const have = findYtmrsIn(installDir())
  if (have) return Promise.resolve(have)
  if (preparing) return preparing
  const asset = YTMRS_ASSETS[platKey()]
  progress = 0
  preparing = (async () => {
    mkdirSync(home(), { recursive: true })
    const archive = join(home(), `descargando-${asset.file}`)
    const tmp = `${installDir()}.parte`
    try {
      rmSync(tmp, { recursive: true, force: true })
      await downloadVerified(BASE + asset.file, archive, asset.sha256, (p) => (progress = p))
      await extract(archive, tmp)
      rmSync(installDir(), { recursive: true, force: true })
      renameSync(tmp, installDir())
      // Versiones anteriores: fuera (los datos, en ytm-rs/datos, se quedan).
      for (const old of readdirSync(home())) {
        if (old.startsWith('v') && old !== YTMRS_TAG) rmSync(join(home(), old), { recursive: true, force: true })
      }
      const exe = findYtmrsIn(installDir())
      if (!exe) throw new Error(tr('El paquete de ytm-rs no trae el programa.'))
      return exe
    } finally {
      rmSync(archive, { force: true })
      rmSync(tmp, { recursive: true, force: true })
      preparing = null
    }
  })()
  return preparing
}

/** Entorno de ytm-rs: el de kywai sin claves, y el modo «por dentro». */
export function ytmrsEnv(base: NodeJS.ProcessEnv, dataDir: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(base)) {
    if (k.startsWith('ELECTRON_') || k.startsWith('KYWAI_') || k.startsWith('YTM_') || /KEY|PASSWORD|SECRET|TOKEN|CREDENTIAL/i.test(k)) continue
    env[k] = v
  }
  return Object.assign(env, { YTM_EMBEDDED: '1', YTM_REMOTE_PORT: String(YTMRS_PORT), YTM_DATA_DIR: dataDir })
}

let child: ChildProcess | null = null

/** La enciende escondida (sin ventana): suena y se maneja desde kywai. */
function launch(exe: string): void {
  if (child && child.exitCode === null && !child.killed) return
  const dataDir = join(home(), 'datos')
  mkdirSync(dataDir, { recursive: true })
  const proc = spawn(exe, [], { env: ytmrsEnv(process.env, dataDir), stdio: 'ignore', windowsHide: true })
  proc.on('error', () => undefined)
  proc.on('exit', () => {
    if (child === proc) child = null
  })
  child = proc
}

// Una sola conexión con el mando, abierta mientras responda; ytm-rs manda lo que suena al conectar y en cada cambio.
let socket: WebSocket | null = null
let last: Snapshot | null = null
/** Cuándo llegó `last` (para positionAgeMs). */
let lastAt = 0
let changed: Array<() => void> = []
// La letra que enseña ytm-rs (si su mando sabe «lyrics»): la manda al pedírsela una vez y luego en cada cambio.
// En qué idioma se pidió (undefined: aún no se ha pedido).
let lyricsAsked: string | null | undefined
let lastLyrics: { videoId: string | null; lyrics: Lyrics | null } | undefined
let lyricsChanged: Array<() => void> = []

function notifyChange(): void {
  const waiting = changed
  changed = []
  for (const fn of waiting) fn()
}

function connect(): Promise<boolean> {
  if (socket && socket.readyState === WebSocket.OPEN) return Promise.resolve(true)
  if (typeof WebSocket !== 'function') return Promise.resolve(false)
  return new Promise((resolve) => {
    let done = false
    const finish = (ok: boolean): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(ok)
    }
    let ws: WebSocket
    try {
      ws = new WebSocket(`ws://127.0.0.1:${YTMRS_PORT}`)
    } catch {
      resolve(false)
      return
    }
    const timer = setTimeout(() => {
      try {
        ws.close()
      } catch {
        // Ya cerrada.
      }
      finish(false)
    }, CONNECT_TIMEOUT_MS)
    ws.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string') return
      // Un mensaje de letra va aparte de lo que suena: {"lyrics": {...}} (null si no hay letra para la canción).
      if (ev.data.startsWith('{"lyrics"')) {
        try {
          const frame = (JSON.parse(ev.data) as { lyrics?: unknown }).lyrics as { video_id?: unknown } | null
          lastLyrics = { videoId: typeof frame?.video_id === 'string' ? frame.video_id : null, lyrics: fromYtmrsLyrics(frame) }
        } catch {
          return
        }
        const waiting = lyricsChanged
        lyricsChanged = []
        for (const fn of waiting) fn()
        return
      }
      const snap = parseSnapshot(ev.data)
      if (!snap) return
      last = snap
      lastAt = Date.now()
      notifyChange()
      finish(true)
    }
    ws.onerror = () => finish(false)
    ws.onclose = () => {
      if (socket === ws) {
        socket = null
        last = null
        lyricsAsked = undefined
        lastLyrics = undefined
      }
      finish(false)
    }
    socket = ws
  })
}

function waitForChange(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      changed = changed.filter((f) => f !== done)
      resolve()
    }, ms)
    const done = (): void => {
      clearTimeout(timer)
      resolve()
    }
    changed.push(done)
  })
}

/** Espera a que su mando responda después de abrirla. */
async function waitForRemote(): Promise<boolean> {
  const until = Date.now() + START_WAIT_MS
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 700))
    if (await connect()) return true
  }
  return false
}

/** La letra que enseña ytm-rs para lo que suena: se suscribe la primera vez y espera un poco a que llegue. */
async function readLyrics(status: YtmrsStatus, lang?: string): Promise<Lyrics | null> {
  if (!socket || socket.readyState !== WebSocket.OPEN) return null
  const matches = (): boolean => !!lastLyrics && (!status.videoId || !lastLyrics.videoId || lastLyrics.videoId === status.videoId)
  // La primera vez, o si cambia el idioma de kywai: ytm-rs la vuelve a mandar traducida a ese.
  if (lyricsAsked !== (lang ?? null)) {
    if (lyricsAsked !== undefined) lastLyrics = undefined
    lyricsAsked = lang ?? null
    socket.send(ytmrsCommand({ kind: 'lyrics', lang }) ?? '{"cmd":"lyrics"}')
  }
  if (!matches()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        lyricsChanged = lyricsChanged.filter((f) => f !== done)
        resolve()
      }, CONNECT_TIMEOUT_MS)
      const done = (): void => {
        clearTimeout(timer)
        resolve()
      }
      lyricsChanged.push(done)
    })
  }
  return matches() ? (lastLyrics?.lyrics ?? null) : null
}

/** Al cerrar kywai: que se cierre también (guardando lo que sonaba); si no contesta, se para. */
export function stopYtmrs(): void {
  const proc = child
  child = null
  if (socket && socket.readyState === WebSocket.OPEN) {
    try {
      socket.send(JSON.stringify({ cmd: 'quit' }))
      return
    } catch {
      /* se para abajo */
    }
  }
  if (proc && proc.exitCode === null) proc.kill()
}

async function readStatus(): Promise<YtmrsStatus> {
  const installed = !!findYtmrsIn(installDir())
  if (installed && (await connect())) {
    if (!last) await waitForChange(CONNECT_TIMEOUT_MS)
    if (last) return { supported: true, installed, running: true, remote: true, ...last, positionAgeMs: Math.max(0, Date.now() - lastAt) }
  }
  const running = !!child && child.exitCode === null
  return { supported: true, installed, running, remote: false, state: 'stopped', ...(preparing ? { preparing: progress } : {}) }
}

/**
 * Lo que pide el panel de Música: el estado («status»), encenderla (descargándola la primera vez), enseñar su ventana o
 * una orden (pausa, siguiente, volumen, me gusta, poner una canción…). Siempre devuelve cómo ha quedado.
 */
export async function ytmrs(input: unknown): Promise<YtmrsStatus> {
  const action: YtmrsAction | null = checkAction(input)
  if (!action) throw new Error(tr('Orden de ytm-rs no válida'))
  if (!ytmrsSupported()) return { supported: false, installed: false, running: false, remote: false, state: 'stopped' }
  let status = await readStatus()
  if (action.kind === 'status') return status
  if (!status.remote) {
    launch(await ensureYtmrs())
    if (!(await waitForRemote())) throw new Error(tr('ytm-rs no ha arrancado. Prueba otra vez en un momento.'))
    status = await readStatus()
  }
  if (action.kind === 'open') return status
  const extra = extraNeeded(action)
  if (extra && !status.extras?.includes(extra)) throw new Error(tr('Tu versión de ytm-rs todavía no sabe hacer esto desde kywai. Hazlo en su ventana.'))
  if (action.kind === 'lyrics') return { ...status, lyrics: await readLyrics(status, action.lang) }
  const cmd = ytmrsCommand(action)
  if (cmd && socket && socket.readyState === WebSocket.OPEN) {
    const after = waitForChange(AFTER_COMMAND_MS * (action.kind === 'play' ? 6 : 1))
    socket.send(cmd)
    await after
  }
  return readStatus()
}
