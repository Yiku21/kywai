// Acceso web por Tailscale: sirve la interfaz y la misma API que usa la app de escritorio a los demás
// dispositivos de tu red de Tailscale (móvil, portátil). Escucha solo en 127.0.0.1 y en la IP de Tailscale
// del equipo (nunca en la red local ni en internet) y exige el código de acceso en cada petición.
import { mirarReposo } from './reposo'
import { VUELTA_APP } from './appsDirectas'
import { omniRouteViewerOpened } from './omniroute'
import { hermesViewerOpened } from './agents/hermesGateway'
import { lookFilePath } from './agentLookFiles'
import { esErrorNoDisponible } from './noDisponible'
import { createReadStream, statSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createServer as createTlsServer, type Server as TlsServer } from 'node:https'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { hostname, networkInterfaces, tmpdir } from 'node:os'
import { basename, dirname, extname, join, normalize, sep } from 'node:path'
import { plataforma } from './plataforma'
import type { AgentConfig, CoworkEvent, WebAccessInfo } from '@shared/types'
import { tapEvents, tapMobileEvents } from './events'
import { PASTE_ROOT, savePastedFile } from './local'
import * as store from './projects'
import { prepareArtifactDownload, writeArtifactDownload } from './artifactDownloads'
import { modPanelResponse, modScriptResponse } from './mods'
import { cachedPdf, previewCacheDir } from './officePreview'
import type { TlsPair } from './selfCert'
import { MobileApi } from './mobileApi'
import { handleRoutineWebhook } from './routines'
import { PocketBackend } from './pocketBackend'
import { MobileError } from './mobileErrors'
import { rejectUpgrade } from './mobileWebSocket'
import type { DeviceRegistry } from './devices'
import { createHash, randomBytes as randomId } from 'node:crypto'
import { createWriteStream, mkdirSync as makeDir, renameSync as renameFile, rmSync as removeFile, utimesSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { isExcluded } from '@shared/sync'
import { KYWAI_VOICE_PATH } from '@shared/liveVoice'
import { acceptsGzip, gzipStatic } from './staticGzip'
import { listDirectory, listRoots, normalizePath, walkTree, withinAny, writeZip, type AccessEntry } from './serverFiles'
import { contienePrivadas, esPrivada, privadaAlRecorrer, rutaReal } from './rutasPrivadas'
import { handleMoveRoute } from './mudanzaNube'
import { PANEL_PREFIX, isPanelHost, panelHostWriteAllowed, panelUpstreamPath, proxyToPanel } from './omniRoutePanelProxy'
import { isKywaiPanelPath, serveKywaiPanel } from './omniRouteOAuthHelper'
import { findShare, resultPage, sharePage } from './shareLinks'
import { createFriends, friendsPortal } from './friends'
import { type Duplex, Readable } from 'node:stream'
import { lang, locale, tr } from '@shared/i18n'

export type WebMethod = (...args: unknown[]) => unknown

/** Métodos de la API disponibles por web (los registra index.ts junto con los de la app). */
export const webMethods = new Map<string, WebMethod>()
/**
 * lo que es solo de la ventana de este equipo (acceso desde otros dispositivos, emparejar Órbita,
 * abrir carpetas con los programas del equipo…). Solo lo puede llamar la ventana de Tauri de este mismo equipo
 * (ventanaDeEsteEquipo), nunca un móvil, un cliente emparejado ni algo que llegue por un proxy.
 */
export const deskMethods = new Map<string, WebMethod>()

/**
 * La copia de seguridad hecha o cargada desde otro dispositivo (copiaLocalApp.ts lo rellena): el archivo listo para
 * descargar y la carpeta donde se sube la copia que se quiere cargar. null mientras no hay nada.
 */
export const backupFiles: { download: () => string | null; uploadDir: () => string | null } = { download: () => null, uploadDir: () => null }

/** La puerta en Rust avisa con esta cabecera de que sabe servir ella el archivo; por debajo de este tamaño no compensa. */
const PUERTA_SIRVE = 'x-kywai-puerta-sirve'
const PUERTA_DESDE = 256 * 1024

const COOKIE = 'cowork_token'
/** La ventana de la app de escritorio entra por aquí en su espacio de kywai Cloud (src-tauri/src/lib.rs lo usa). */
export const NUBE_ENTRAR = '/__kywai/entrar-nube'
/** Mi cuenta vuelve aquí, en el navegador de este equipo, tras iniciar sesión desde «Inicia sesión» (nubeCliente.ts). */
export const NUBE_VUELTA = '/__kywai/vuelta-nube'
/** Cambia en cada arranque de la app: la versión web lo usa para recargarse sola tras un reinicio. */
const BOOT_ID = randomBytes(6).toString('hex')
const MAX_JSON = 4 * 1024 * 1024
const MAX_UPLOAD = 25 * 1024 * 1024
/** Exportaciones de ChatGPT o Claude.ai para importar (con imágenes pasan de 1 GB): van a disco, no a memoria. */
const MAX_IMPORT_UPLOAD = 8 * 1024 * 1024 * 1024

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.opus': 'audio/ogg',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp'
}

export function newWebToken(): string {
  return randomBytes(18).toString('base64url')
}

/** IPv4 de Tailscale de este equipo (rango 100.64.0.0/10), si está conectado. */
export function tailscaleIPv4(): string | null {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== 'IPv4' || a.internal) continue
      const [p, q] = a.address.split('.').map(Number)
      if (p === 100 && q >= 64 && q <= 127) return a.address
    }
  }
  return null
}

let servers: Server[] = []
let boundIp: string | null = null
// Versión HTTPS con certificado propio en el puerto siguiente (la que deja usar el micrófono desde otro equipo).
let tlsServers: TlsServer[] = []
const tlsIps = new Set<string>()
let tls: TlsPair | null = null
let certFor: ((ips: string[]) => TlsPair) | null = null
let current: { port: number; token: string } | null = null
let retryTimer: NodeJS.Timeout | null = null
let untap: (() => void) | null = null
let untapMobile: (() => void) | null = null
const clients = new Set<ServerResponse>()
let heartbeat: NodeJS.Timeout | null = null
let mobile: MobileApi | null = null
/** Página que salta a `to` desde el mismo sitio (ver el enlace de acceso ?t=… en handle). `to` es siempre una ruta nuestra. */
export function accessJumpPage(to: string): string {
  const safe = to.replace(/[^A-Za-z0-9/_?=.-]/g, '')
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safe}"></head>` +
    `<body><script>location.replace(${JSON.stringify(safe)})</script></body></html>`
}

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function cookieToken(req: IncomingMessage): string {
  const m = (req.headers.cookie ?? '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))
  return m ? decodeURIComponent(m[1]) : ''
}

/** Qué ofrece este servidor a los clientes: archivos del disco (todos o solo los de los proyectos) y su registro. */
export interface FsAccess {
  /** null: todo el disco; si no, solo estas carpetas. */
  allowedRoots(): string[] | null
  projects(): { name: string; dir: string }[]
  log(entry: Omit<AccessEntry, 't'>): void
  /** Manda un archivo o carpeta a la papelera de este equipo (nunca lo borra del todo). */
  trash(path: string): Promise<void>
}

let fsAccess: FsAccess | null = null

/** Lo que deja un programa o código ajeno listo para correr en este equipo: servidores MCP y mods con sus permisos. */
const PONEN_PROGRAMAS = new Set(['saveMcpServer', 'testMcpServer', 'importAgentMcp', 'installModLink', 'installModFolder', 'allowModHooks', 'allowModScript', 'setupGeminiKey'])

type UpgradeHandler = (req: IncomingMessage, socket: Duplex, head: Buffer) => void
let kywaiVoice: UpgradeHandler | null = null
/** El puente de la voz de kywai para «Hablar con kywai» (vozKywaiPuente.ts): entra con su permiso de un solo uso. */
export function setKywaiVoiceBridge(handler: UpgradeHandler | null): void {
  kywaiVoice = handler
}

export function setFsAccess(access: FsAccess | null): void {
  fsAccess = access
}

/** Quién llama a la API de archivos: el dueño (código de acceso, navegador) o un cliente emparejado. */
function whoIs(req: IncomingMessage): { name: string; id?: string } {
  if (!current) return { name: 'Desconocido' }
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  const token = cookieToken(req) || bearer
  if (sameToken(token, current.token)) return { name: 'Código de acceso (navegador)' }
  return mobile?.clientDeviceFor(token, req.socket.remoteAddress) ?? { name: 'Desconocido' }
}

/** El mensaje con el equipo desde el que se envía (`deviceId` de la llave que llama) y sin el que dijera la página. */
export function withOrigin(input: Record<string, unknown>, deviceId: string | undefined): Record<string, unknown> {
  const { fromDevice: _ignored, ...rest } = input
  void _ignored
  return deviceId ? { ...rest, fromDevice: deviceId } : rest
}

/**
 * ¿Está dentro de una de esas carpetas, también siguiendo los enlaces? Lo que aún no existe se mira por la carpeta donde
 * se crearía: un enlace dentro del proyecto no sirve para escribir fuera.
 */
function dentroDe(abs: string, bases: string[]): boolean {
  if (!withinAny(abs, bases)) return false
  const real = rutaReal(abs)
  return real !== null && withinAny(real, bases.map((b) => rutaReal(b) ?? b))
}

/**
 * Los archivos que un cliente pide adjuntar por su ruta (mensajes, notas de voz y «Nuevo proyecto»): se copian al
 * proyecto y desde ahí se descargan, así que pasan por lo mismo que el explorador. Devuelve por qué no, o null.
 */
export function adjuntosNoPermitidos(args: unknown[], restricted: string[] | null): string | null {
  for (const a of args) {
    const paths = a && typeof a === 'object' ? (a as { filePaths?: unknown }).filePaths : undefined
    if (!Array.isArray(paths)) continue
    for (const p of paths) {
      const abs = normalizePath(p)
      if (!abs) continue
      if (esPrivada(abs)) return 'Ese archivo es de la propia app y no se comparte'
      // Lo pegado o subido desde el propio cliente (savePastedFile) sí vale.
      if (restricted && !dentroDe(abs, [...restricted, PASTE_ROOT])) return 'Este servidor limita a los clientes a las carpetas de los proyectos'
    }
  }
  return null
}

const FS_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox', 'Cache-Control': 'no-store' }

/** Lo que bajan clientes y navegadores del disco del servidor: ver, leer y bajar carpetas como zip. */
async function handleFs(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (!fsAccess) return json(res, 503, { error: 'Este servidor no comparte archivos' })
  const writes = req.method === 'PUT' || req.method === 'POST'
  if (req.method !== 'GET' && !writes) return json(res, 405, { error: 'Método no permitido' })
  const who = whoIs(req)
  const access = fsAccess
  const log = (action: AccessEntry['action'], path: string, extra: Partial<AccessEntry> = {}): void =>
    access.log({ device: who.name, ...(who.id ? { deviceId: who.id } : {}), ...(req.socket.remoteAddress ? { ip: req.socket.remoteAddress } : {}), action, path, ...extra })
  const restricted = access.allowedRoots()
  const sub = url.pathname.slice('/api/fs/'.length)

  if (writes !== (sub === 'file' || sub === 'mkdir' || sub === 'trash')) return json(res, 405, { error: 'Método no permitido' })

  if (sub === 'roots') {
    const roots = listRoots({ projects: access.projects() }).filter((r) => !restricted || r.kind === 'project')
    return json(res, 200, { roots, restricted: !!restricted, platform: process.platform, sep })
  }

  const abs = normalizePath(url.searchParams.get('path'))
  if (!abs) return json(res, 400, { error: 'Ruta no válida' })
  if (esPrivada(abs) || (sub === 'trash' && contienePrivadas(abs))) {
    log('denied', abs, { note: 'archivo de la propia app' })
    return json(res, 403, { error: 'Ese archivo es de la propia app y no se comparte' })
  }
  if (restricted && !dentroDe(abs, restricted)) {
    log('denied', abs, { note: 'restringido a las carpetas de los proyectos' })
    return json(res, 403, { error: 'Este servidor limita a los clientes a las carpetas de los proyectos' })
  }
  // Escribir: subir un archivo (con su fecha), crear una carpeta o mandar algo a la papelera.
  if (sub === 'file') {
    let existing
    try {
      existing = statSync(abs)
    } catch {
      existing = null
    }
    if (existing?.isDirectory()) return json(res, 400, { error: 'Es una carpeta' })
    const expect = url.searchParams.get('expect')
    if (expect === 'none' && existing) return json(res, 409, { error: 'Ya existe en el servidor', mtime: Math.round(existing.mtimeMs), size: existing.size })
    if (expect && expect !== 'none') {
      const wanted = Number(expect)
      if (!existing || !Number.isFinite(wanted) || Math.abs(Math.round(existing.mtimeMs) - wanted) > 2) {
        return json(res, 409, { error: 'Cambió en el servidor mientras tanto', ...(existing ? { mtime: Math.round(existing.mtimeMs), size: existing.size } : {}) })
      }
    }
    const tmp = join(dirname(abs), `.cowork-${randomId(6).toString('hex')}.part`)
    try {
      makeDir(dirname(abs), { recursive: true })
      await pipeline(req, createWriteStream(tmp))
      const mtime = Number(url.searchParams.get('mtime'))
      if (Number.isFinite(mtime) && mtime > 0) utimesSync(tmp, mtime / 1000, mtime / 1000)
      renameFile(tmp, abs)
      const done = statSync(abs)
      log('write', abs, { bytes: done.size })
      return json(res, 200, { size: done.size, mtime: Math.round(done.mtimeMs) })
    } catch (e) {
      try {
        removeFile(tmp, { force: true })
      } catch {
        /* nada que limpiar */
      }
      return json(res, 500, { error: (e as Error).message })
    }
  }
  if (sub === 'mkdir') {
    try {
      makeDir(abs, { recursive: true })
      log('mkdir', abs)
      return json(res, 200, { ok: true })
    } catch (e) {
      return json(res, 500, { error: (e as Error).message })
    }
  }
  if (sub === 'trash') {
    try {
      statSync(abs)
    } catch {
      return json(res, 404, { error: 'No existe' })
    }
    try {
      await access.trash(abs)
      log('trash', abs)
      return json(res, 200, { ok: true })
    } catch (e) {
      return json(res, 500, { error: (e as Error).message })
    }
  }

  let st
  try {
    st = statSync(abs)
  } catch {
    return json(res, 404, { error: 'No existe' })
  }

  // Todo lo que hay bajo una carpeta (para sincronizar); y la huella de un archivo para saber si dos son iguales.
  if (sub === 'tree') {
    if (!st.isDirectory()) return json(res, 400, { error: 'No es una carpeta' })
    const patterns = (url.searchParams.get('exclude') ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 100)
    const privada = privadaAlRecorrer(abs)
    const tree = await walkTree(abs, { skip: (rel, full) => isExcluded(rel, patterns) || privada(full) })
    return json(res, 200, tree)
  }
  if (sub === 'hash') {
    if (!st.isFile()) return json(res, 400, { error: 'No es un archivo' })
    const hash = createHash('sha256')
    try {
      await pipeline(createReadStream(abs), hash)
      return json(res, 200, { sha256: hash.digest('hex'), size: st.size })
    } catch (e) {
      return json(res, 500, { error: (e as Error).message })
    }
  }

  if (sub === 'list') {
    if (!st.isDirectory()) return json(res, 400, { error: 'No es una carpeta' })
    try {
      const { entries, truncated } = await listDirectory(abs)
      log('list', abs)
      const parent = dirname(abs)
      const up = parent === abs || (restricted && !withinAny(parent, restricted)) ? null : parent
      return json(res, 200, { path: abs, parent: up, entries, truncated })
    } catch (e) {
      return json(res, 403, { error: (e as NodeJS.ErrnoException).code === 'EACCES' ? 'Sin permiso para ver esta carpeta' : (e as Error).message })
    }
  }

  if (sub === 'read') {
    if (!st.isFile()) return json(res, 400, { error: 'No es un archivo' })
    const type = TYPES[extname(abs).toLowerCase()] ?? 'application/octet-stream'
    const name = encodeURIComponent(basename(abs))
    const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline'
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    let start = 0
    let end = st.size - 1
    let status = 200
    if (range && st.size > 0) {
      start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2] || 0))
      end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` })
        return void res.end()
      }
      status = 206
    }
    const length = st.size === 0 ? 0 : end - start + 1
    // Permisos, registro y cabeceras se deciden siempre aquí; con la puerta en Rust delante, un archivo grande lo lee
    // ella (pasarela.rs) y este hilo queda libre para el chat y la voz.
    const loSirveLaPuerta = length >= PUERTA_DESDE && req.headers[PUERTA_SIRVE] === '1' && isLoopback(req.socket.remoteAddress)
    res.writeHead(status, {
      ...FS_HEADERS,
      'Content-Type': type,
      ...(loSirveLaPuerta
        ? { 'Content-Length': 0, 'X-Kywai-Archivo': encodeURIComponent(abs), 'X-Kywai-Desde': start, 'X-Kywai-Largo': length }
        : { 'Content-Length': length }),
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `${disposition}; filename*=UTF-8''${name}`,
      ...(status === 206 ? { 'Content-Range': `bytes ${start}-${end}/${st.size}` } : {})
    })
    log('read', abs, { bytes: length })
    if (st.size === 0 || loSirveLaPuerta) return void res.end()
    createReadStream(abs, { start, end }).on('error', () => res.destroy()).pipe(res)
    return
  }

  if (sub === 'zip') {
    const name = encodeURIComponent(`${basename(abs) || 'disco'}.zip`)
    res.writeHead(200, { ...FS_HEADERS, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` })
    try {
      const r = await writeZip(abs, res, { skip: privadaAlRecorrer(abs) })
      log('zip', abs, { bytes: r.bytes, note: `${r.files} archivos${r.skipped ? `, ${r.skipped} omitidos` : ''}` })
    } catch (e) {
      log('zip', abs, { note: `cortado: ${(e as Error).message}` })
      res.destroy()
    }
    return
  }

  return json(res, 404, { error: 'Función no válida' })
}

/** Solo quien tiene el código de acceso del servidor (no la llave de un dispositivo) puede publicar instaladores. */
/** ¿La petición sale de este mismo equipo? */
export function isLoopback(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

/** La ventana de kywai 2.0 (Tauri) en este mismo equipo: entra con el código de acceso, sin proxy y por 127.0.0.1. */
function ventanaDeEsteEquipo(req: IncomingMessage): boolean {
  return process.env.KYWAI_TAURI === '1' && isOwner(req) && !req.headers['x-forwarded-for'] && isLoopback(req.socket.remoteAddress)
}

function isOwner(req: IncomingMessage): boolean {
  if (!current) return false
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  return sameToken(cookieToken(req) || bearer, current.token)
}

/**
 * kywai cloud: la llave con la que el espacio entra al panel de su OmniRoute (la pone index.ts; sin ella no hay panel).
 * El panel solo se sirve a una app de escritorio emparejada (llega con su llave de dispositivo), nunca a un navegador:
 * ni con la cookie del portal, para que ninguna página pueda abrirlo. En el
 * navegador se abre en su propia dirección (servePanelHost), nunca bajo /api/omniroute-panel/ del espacio.
 */
let omniRoutePanelKey: (() => Promise<string>) | null = null
export function setOmniRoutePanelKey(provider: (() => Promise<string>) | null): void {
  omniRoutePanelKey = provider
}

async function serveOmniRoutePanel(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const upstream = panelUpstreamPath(req.url ?? '')
  const bearer = /^Bearer\s+\S+$/i.test(req.headers.authorization ?? '')
  if (process.env.KYWAI_CLOUD !== '1' || !omniRoutePanelKey || !upstream) return json(res, 404, { error: 'No disponible' })
  if (!bearer || cookieToken(req) || !authorized(req)) return json(res, 401, { error: 'Sin acceso' })
  // Conectar cuentas sin copiar direcciones: espera la vuelta del inicio de sesión en las apps de escritorio conectadas.
  if (isKywaiPanelPath(upstream)) return serveKywaiPanel(req, res, upstream)
  let key: string
  try {
    key = await omniRoutePanelKey()
  } catch (e) {
    return json(res, 503, { error: (e as Error).message })
  }
  proxyToPanel(req, res, upstream, key)
}

/**
 * kywai cloud, el panel en el navegador (panel-<uid>.<dominio>, abierto desde Mi cuenta): el portal comprobó la cookie
 * del panel y Caddy llega con la llave del espacio (no con la de un equipo). Va entero al panel, en su raíz.
 */
async function servePanelHost(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const path = req.url ?? '/'
  if (!omniRoutePanelKey || !path.startsWith('/') || /[\r\n]/.test(path)) return json(res, 404, { error: 'No disponible' })
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (!current || !bearer || cookieToken(req) || !sameToken(bearer, current.token)) return json(res, 401, { error: 'Sin acceso' })
  if (!panelHostWriteAllowed(req.method, req.headers.host, req.headers.origin)) return json(res, 403, { error: 'Origen no válido' })
  if (isKywaiPanelPath(path)) return serveKywaiPanel(req, res, path)
  let key: string
  try {
    key = await omniRoutePanelKey()
  } catch (e) {
    return json(res, 503, { error: (e as Error).message })
  }
  proxyToPanel(req, res, path, key)
}

function authorized(req: IncomingMessage): boolean {
  if (!current) return false
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  const supplied = cookieToken(req) || bearer
  // El código de acceso (navegador) o el token de un cliente de escritorio emparejado (revocable por separado).
  return sameToken(supplied, current.token) || (mobile?.acceptsClient(supplied, req.socket.remoteAddress) ?? false)
}

function send(res: ServerResponse, status: number, body: string | Buffer, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...extra })
  res.end(body)
}

function json(res: ServerResponse, status: number, data: unknown): void {
  send(res, status, JSON.stringify(data), 'application/json; charset=utf-8')
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > limit) {
        reject(new Error('Demasiado grande'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

const LOGIN_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>kywai</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#060a12;color:#e9eef8;font:15px system-ui,sans-serif}
form{width:min(340px,90vw);padding:28px;border-radius:16px;background:#0e1524;border:1px solid #23324d}h1{margin:0 0 6px;font-size:20px}
p{margin:0 0 18px;color:#9aa8bf;line-height:1.45}input{width:100%;box-sizing:border-box;height:42px;padding:0 12px;border-radius:10px;border:1px solid #2c3d5c;background:#0a101d;color:#e9eef8;font-size:15px}
button{margin-top:12px;width:100%;height:42px;border:0;border-radius:10px;background:#38d6ff;color:#04121c;font-weight:650;font-size:15px}</style></head>
<body><form method="get" action="/"><h1>kywai</h1><p>Abre el enlace de acceso que muestra kywai en el Mac (⚙ → Ajustes → Acceso desde otros dispositivos), o pega aquí su código.</p>
<input name="t" placeholder="Código de acceso" autocomplete="off" autofocus required><button>Entrar</button></form></body></html>`

function rendererDir(): string {
  return join(plataforma().rutaApp(), 'out', 'renderer')
}

/** Archivos de la interfaz (sin salir de out/renderer). index.html avisa a la interfaz de que va por web. */
async function serveStatic(res: ServerResponse, pathname: string, acceptEncoding?: string | string[]): Promise<void> {
  const root = rendererDir()
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1))
  const abs = normalize(join(root, rel))
  if (!abs.startsWith(root + sep) && abs !== root) return send(res, 403, 'Forbidden')
  let st
  try {
    st = await stat(abs)
  } catch {
    return send(res, 404, 'Not found')
  }
  if (!st.isFile()) return send(res, 404, 'Not found')
  if (rel === 'index.html') {
    const html = (await readFile(abs, 'utf8')).replace('<script type="module"', '<script src="/__cowork_web.js"></script>\n    <script type="module"')
    return send(res, 200, html, TYPES['.html'])
  }
  const headers = {
    'Content-Type': TYPES[extname(abs).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    Vary: 'Accept-Encoding'
  }
  // Comprimida: la interfaz baja en menos de un tercio (cuenta por Tailscale: navegador y clientes).
  const gz = acceptsGzip(acceptEncoding) ? await gzipStatic(abs, st).catch(() => null) : null
  if (gz) {
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': gz.length })
    res.end(gz)
    return
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size })
  createReadStream(abs).pipe(res)
}

/** Archivos de un proyecto (adjuntos, resultados, carpeta de trabajo). Se sirven aislados (sandbox). */
function serveProjectFile(req: IncomingMessage, res: ServerResponse, pathname: string): void {
  const segments = pathname.slice('/api/file/'.length).split('/').filter(Boolean).map((s) => decodeURIComponent(s))
  const [projectId, ...rest] = segments
  if (!store.isValidProjectId(projectId) || !rest.length || rest.some((s) => s === '..' || s.includes('\\') || s.includes('\0'))) {
    return send(res, 403, 'Forbidden')
  }
  let abs: string | null = null
  try {
    abs = store.resolveProjectFile(projectId, rest.join('/'))
  } catch {
    abs = null
  }
  if (!abs) return send(res, 404, 'Not found')
  const st = statSync(abs)
  if (!st.isFile()) return send(res, 404, 'Not found')
  streamFile(req, res, abs, st.size, {
    // Un HTML creado por un agente no puede usar la sesión de kywai aunque se abra directamente. Un PDF no ejecuta
    // nada de la página y el visor de PDF del navegador no abre dentro de un sandbox.
    ...(extname(abs).toLowerCase() === '.pdf' ? {} : { 'Content-Security-Policy': 'sandbox allow-scripts' }),
    'Cache-Control': 'no-cache'
  })
}

const friends = createFriends({ portal: () => friendsPortal() })

/**
 * Archivos entre amigos de kywai Cloud (panel «Amigos»): se suben y se bajan pasando por el portal de Mi cuenta, que
 * es quien los guarda. Aquí no se queda nada: el cuerpo se reenvía tal cual en los dos sentidos.
 *   POST /api/amigos-archivo/<ID>?nombre=…&texto=…   (el cuerpo es el archivo)
 *   GET  /api/amigos-archivo/<ID>/<n>[?ver=1]
 */
async function serveFriendFile(req: IncomingMessage, res: ServerResponse, pathname: string, url: URL): Promise<void> {
  const [code, id, ...rest] = pathname.slice('/api/amigos-archivo/'.length).split('/').map((s) => decodeURIComponent(s))
  try {
    if (req.method === 'POST' && code && id === undefined) {
      const size = Number(req.headers['content-length'])
      const body = Readable.toWeb(req) as ReadableStream<Uint8Array>
      const message = await friends.sendFile(code, url.searchParams.get('nombre'), url.searchParams.get('texto') ?? '', body, size)
      return json(res, 200, { mensaje: message })
    }
    if (req.method === 'GET' && code && id && !rest.length && /^\d{1,12}$/.test(id)) {
      const upstream = await friends.file(code, Number(id), url.searchParams.get('ver') === '1')
      if (!upstream.ok || !upstream.body) {
        await upstream.body?.cancel()
        return send(res, upstream.status === 410 ? 410 : 404, 'Not found')
      }
      const headers: Record<string, string> = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }
      for (const name of ['content-type', 'content-length', 'content-disposition', 'content-security-policy']) {
        const value = upstream.headers.get(name)
        if (value) headers[name] = value
      }
      headers['content-security-policy'] ??= "default-src 'none'; sandbox"
      res.writeHead(200, headers)
      await pipeline(Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream<Uint8Array>), res)
      return
    }
    return send(res, 404, 'Not found')
  } catch (e) {
    if (res.headersSent) return void res.destroy()
    req.resume()
    return json(res, 400, { error: tr((e as Error).message || 'No se pudo enviar. Inténtalo de nuevo.') })
  }
}

/** Manda un archivo entero o por partes (Range): los vídeos y audios se pueden adelantar. */
function streamFile(req: IncomingMessage, res: ServerResponse, abs: string, size: number, headers: Record<string, string>): void {
  const st = { size }
  const ext = extname(abs).toLowerCase()
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
  let start = 0
  let end = st.size - 1
  let status = 200
  if (range && st.size > 0 && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2] || 0))
    end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1
    if (start > end || start >= st.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` })
      return void res.end()
    }
    status = 206
  }
  res.writeHead(status, {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Content-Length': st.size === 0 ? 0 : end - start + 1,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
    ...(status === 206 ? { 'Content-Range': `bytes ${start}-${end}/${st.size}` } : {})
  })
  if (st.size === 0 || req.method === 'HEAD') return void res.end()
  createReadStream(abs, { start, end }).on('error', () => res.destroy()).pipe(res)
}

// ---------- Enlaces para compartir (/v/<código>, shareLinks.ts) ----------

/** En kywai Cloud, la dirección pública del espacio (se apunta de las peticiones que llegan por Caddy). */
let cloudHost: string | null = null
const CLOUD_HOST_RE = /^[a-z0-9-]{1,63}\.nube\.kywai\.app$/

function noteCloudHost(req: IncomingMessage): void {
  if (process.env.KYWAI_CLOUD !== '1') return
  const host = String(req.headers.host ?? '').toLowerCase().replace(/:\d+$/, '')
  if (CLOUD_HOST_RE.test(host)) cloudHost = host
}

/** La dirección pública del espacio en kywai Cloud, o null en un equipo propio. */
export function origenNube(): string | null {
  return process.env.KYWAI_CLOUD === '1' && cloudHost ? `https://${cloudHost}` : null
}

/**
 * Por dónde se abre un enlace para compartir: en la nube, la dirección pública del espacio; en casa, la de kywai en
 * Tailscale (con el nombre del equipo si lo hay). null si el acceso desde otros dispositivos está apagado.
 */
export function shareBaseUrl(): string | null {
  if (process.env.KYWAI_PUBLIC_URL && /^https?:\/\/[^\s/]+$/.test(process.env.KYWAI_PUBLIC_URL)) return process.env.KYWAI_PUBLIC_URL
  if (cloudHost) return `https://${cloudHost}`
  if (!current || process.env.KYWAI_CLOUD === '1') return null
  const ip = boundIp ?? tailscaleIPv4()
  if (!ip) return null
  const name = hostname().replace(/\.local$/i, '').toLowerCase()
  return `http://${/^[a-z0-9-]{1,63}$/.test(name) ? name : ip}:${current.port}`
}

const SHARE_PATH_RE = /^\/v\/([A-Za-z0-9_-]{24})(\/video|\/f\/\d{1,2})?\/?$/

/** Quien abre el enlace no necesita el código de acceso: solo ve la página del vídeo y el propio vídeo. */
function serveShare(req: IncomingMessage, res: ServerResponse, path: string, url: URL): void {
  const m = SHARE_PATH_RE.exec(path)
  const share = m ? findShare(m[1]) : null
  const safe = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' }
  if (!m || !share) {
    res.writeHead(404, { 'Content-Type': TYPES['.html'], ...safe })
    return void res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>kywai</title><p style="font:16px system-ui;padding:24px">${tr('Este enlace ya no existe o ha caducado.')}</p>`)
  }
  if (share.kind === 'result') {
    const until = new Date(share.expires).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
    if (!m[2]) {
      const html = resultPage(share, { download: tr('Descargar'), until: tr('Disponible hasta el {date}', { date: until }), madeWith: tr('Hecho con kywai'), files: tr('Entregables'), steps: tr('Cómo se hizo') }, lang())
      res.writeHead(200, {
        'Content-Type': TYPES['.html'],
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        ...safe
      })
      return void res.end(req.method === 'HEAD' ? undefined : html)
    }
    const n = /^\/f\/(\d{1,2})$/.exec(m[2])
    const f = n ? share.files?.[Number(n[1])] : undefined
    let size = -1
    try {
      size = f ? statSync(f).size : -1
    } catch {
      size = -1
    }
    if (!f || size < 0) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...safe })
      return void res.end()
    }
    const fname = basename(f)
    streamFile(req, res, f, size, {
      'Content-Security-Policy': "default-src 'none'; sandbox",
      ...safe,
      ...(url.searchParams.get('descargar') === '1' ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fname)}` } : {})
    })
    return
  }
  if (m[2] && m[2] !== '/video') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...safe })
    return void res.end()
  }
  if (!m[2]) {
    const until = new Date(share.expires).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
    const html = sharePage(share, { download: tr('Descargar'), until: tr('Disponible hasta el {date}', { date: until }), madeWith: tr('Hecho con kywai') }, lang())
    res.writeHead(200, {
      'Content-Type': TYPES['.html'],
      'Content-Security-Policy': "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      ...safe
    })
    return void res.end(req.method === 'HEAD' ? undefined : html)
  }
  const ext = extname(share.file).toLowerCase()
  const name = `${share.title.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 80) || 'video'}${ext}`
  streamFile(req, res, share.file, statSync(share.file).size, {
    'Content-Security-Policy': "default-src 'none'; sandbox",
    ...safe,
    ...(url.searchParams.get('descargar') === '1' ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {})
  })
}

/** Cada cuánto late la conexión de eventos de la versión web (ver openEvents). */
const SSE_PING_MS = 20_000

function openEvents(req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  })
  res.write('retry: 3000\n\n')
  res.write(`event: hello\ndata: ${JSON.stringify({ boot: BOOT_ID })}\n\n`)
  clients.add(res)
  mirarReposo()
  // Latido cada 20 s: los proxies (Caddy, Cloudflare, la red de casa) no cortan una conexión que «habla», y la página
  // sabe que sigue viva; si deja de oírlo, abre otra y se pone al día (lib/api.ts del renderer).
  const beat = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) res.write('event: ping\ndata: {}\n\n')
  }, SSE_PING_MS)
  beat.unref?.()
  // En kywai cloud, con kywai abierto OmniRoute se despierta ya y no se duerme: Hermes contesta sin esperar su arranque.
  // Y el gateway de Hermes (en la nube y en la app de escritorio), que se apaga tras 10 min sin uso y tarda de 13 a 35 s en volver.
  const closeViewer = omniRouteViewerOpened()
  const closeHermes = hermesViewerOpened()
  req.on('close', () => {
    clearInterval(beat)
    clients.delete(res)
    closeViewer()
    closeHermes()
  })
}

/**
 * Lo que sale por web nunca lleva el código de acceso: la interfaz web no lo necesita y, si lo llevara, un cliente
 * emparejado (cuya llave se puede revocar) podría quedarse con él y seguir entrando tras revocarlo.
 */
export function withoutAccessCode(e: CoworkEvent): CoworkEvent {
  if (e.kind !== 'config.updated') return e
  return { ...e, config: { ...e.config, webAccess: { ...e.config.webAccess, token: '' } } }
}

/** Respuesta de un método por web: getConfig sin el código y, para quien no es el dueño, el enlace HTTPS sin él. */
export function webResult(name: string, result: unknown, owner: boolean): unknown {
  if (name === 'getConfig' && result && typeof result === 'object' && 'webAccess' in result) {
    const config = result as { webAccess: Record<string, unknown> }
    return { ...config, webAccess: { ...config.webAccess, token: '' } }
  }
  if (name === 'getHttpsLink' && !owner && result && typeof result === 'object' && 'url' in result) {
    const link = result as { url: string }
    return { ...link, url: link.url.replace(/\/\?t=[^&#]*$/, '/') }
  }
  return result
}

/** La página que ve el navegador al volver de Mi cuenta: ya está, la app sigue sola. */
function vueltaPage(ok: boolean, app = false): string {
  const title = ok ? tr('Listo, ya puedes volver a kywai') : app ? tr('No se pudo conectar') : tr('Este enlace no es de esta app')
  const text = app ? (ok ? tr('Puedes cerrar esta pestaña.') : tr('Vuelve a kywai e inténtalo otra vez.')) : ok ? tr('Tu sesión se abrió en la app. Puedes cerrar esta pestaña.') : tr('Vuelve a la app de kywai e inténtalo otra vez. Si abriste el enlace del correo en otro equipo, escribe en la app el código que viene en el correo.')
  const esc = (v: string): string => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>kywai</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f4f5;color:#1a1c1f;font:15px/1.55 Inter,system-ui,sans-serif}
@media(prefers-color-scheme:dark){body{background:#141517;color:#ededee}p{color:#b9bcc1}}main{max-width:420px;padding:24px;text-align:center}
h1{font:400 34px/1.1 'Instrument Serif',Georgia,serif;margin:0 0 12px}p{color:#464a50;margin:0}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(text)}</p></main></body></html>`
}

/** ¿Alguien usa este equipo: una ventana o pestaña con su interfaz, un móvil o un kywai pocket? */
export function hayVentanaAbierta(): boolean {
  return clients.size > 0 || (mobile?.conectados ?? 0) > 0
}

function broadcast(e: CoworkEvent): void {
  // Un fallo de un consumidor móvil no debe impedir la entrega SSE que ya usa la interfaz web.
  try { mobile?.broadcast(e) } catch (error) { console.error('[cowork] mobile event', error) }
  if (!clients.size) return
  const msg = `data: ${JSON.stringify(withoutAccessCode(e))}\n\n`
  for (const c of clients) c.write(msg)
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // El panel de OmniRoute en su propia dirección: no comparte nada más con el espacio (ni webhooks ni la interfaz).
  if (process.env.KYWAI_CLOUD === '1' && isPanelHost(req.headers.host)) return servePanelHost(req, res)
  // Webhooks de las rutinas: se identifican con el secreto de cada rutina, nunca con el código de acceso.
  if (await handleRoutineWebhook(req, res)) return
  if (mobile && await mobile.handle(req, res)) return
  const url = new URL(req.url ?? '/', 'http://cowork')
  const path = url.pathname
  noteCloudHost(req)
  // El panel de OmniRoute del espacio: antes de lo demás, porque su propio panel usa «?t=…» y otras rutas de /api/.
  if (path.startsWith(PANEL_PREFIX)) return serveOmniRoutePanel(req, res)
  // Enlaces para compartir un vídeo: sin código de acceso, solo ese archivo (shareLinks.ts).
  if (path.startsWith('/v/') && (req.method === 'GET' || req.method === 'HEAD')) return serveShare(req, res, path, url)

  // La vuelta de Mi cuenta tras iniciar sesión con Google o Microsoft: llega desde el navegador de este equipo, sin el
  // código de acceso (va antes de «?t=», que aquí es el permiso de Mi cuenta). Solo cuenta si es de la petición en curso.
  if (path === NUBE_VUELTA && req.method === 'GET') {
    const vuelta = webMethods.get('nubeClienteVuelta')
    const ok = process.env.KYWAI_TAURI === '1' && !req.headers['x-forwarded-for'] && isLoopback(req.socket.remoteAddress) && !!vuelta &&
      (await vuelta(url.searchParams.get('c'), url.searchParams.get('t'))) === true
    res.writeHead(ok ? 200 : 404, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    res.end(vueltaPage(ok))
    return
  }

  // La vuelta de una app conectada sin Composio en kywai Cloud (appsDirectas.ts): llega del servicio, sin el código de
  // acceso. Solo cuenta si lleva el `state` de la petición en curso, y una sola vez.
  if (path === VUELTA_APP && req.method === 'GET' && process.env.KYWAI_CLOUD === '1') {
    const ok = (await webMethods.get('appsDirectasVuelta')?.(req.url ?? '')) === true
    res.writeHead(ok ? 200 : 400, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    res.end(vueltaPage(ok, true))
    return
  }

  // Enlace de acceso (?t=…): guarda el código en una cookie y limpia la dirección.
  const t = url.searchParams.get('t')
  if (t != null && req.method === 'GET') {
    if (current && sameToken(t.trim(), current.token)) {
      // Una página que guarda la cookie y salta ella misma, en vez de un 302: si la ventana llega desde otro sitio
      // (la pantalla de carga de la app en tauri://), WebKit en el Mac no manda una cookie SameSite=Strict en el
      // salto de un 302 y volvía a salir «Código de acceso». Saltando desde esta página, el salto ya es del mismo sitio.
      // La app de escritorio entra así en su espacio de kywai Cloud al abrirse (src-tauri/src/lib.rs).
      res.writeHead(200, {
        'Set-Cookie': `${COOKIE}=${encodeURIComponent(current.token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`,
        'Content-Type': TYPES['.html'],
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer'
      })
      res.end(accessJumpPage(path === NUBE_ENTRAR ? `${NUBE_ENTRAR}?inicio=1` : '/'))
      return
    }
    return send(res, 401, LOGIN_PAGE, TYPES['.html'])
  }

  if (!authorized(req)) {
    if (path.startsWith('/api/')) return json(res, 401, { error: 'Sin acceso: abre el enlace de acceso de kywai' })
    return send(res, 401, LOGIN_PAGE, TYPES['.html'])
  }

  if (path === NUBE_ENTRAR && req.method === 'GET') {
    // «Usar kywai Cloud en esta app»: la ventana entra en tu espacio con un pase nuevo de Mi cuenta (mudanzaEnvio.ts).
    const escritorio = process.env.KYWAI_TAURI === '1' && isOwner(req) && !req.headers['x-forwarded-for'] && isLoopback(req.socket.remoteAddress)
    const enter = webMethods.get('nubeClienteEntrar')
    if (!escritorio || !enter) return json(res, 403, { error: 'Solo la app de escritorio de este equipo' })
    let to = '/'
    try {
      const r = await enter(url.searchParams.get('inicio') === '1')
      if (typeof r === 'string') to = r
    } catch {
      // sin espacio guardado o sin conexión: la interfaz de este equipo
    }
    res.writeHead(303, { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    res.end()
    return
  }
  if (path === '/__cowork_web.js') {
    // La ventana de la app de escritorio (Tauri) en este mismo equipo: puede usar kywai Cloud y pasar lo de aquí a la nube.
    const escritorio = ventanaDeEsteEquipo(req)
    return send(res, 200, `window.__COWORK_WEB__ = true\nwindow.__COWORK_BOOT__ = ${JSON.stringify(BOOT_ID)}\n${escritorio ? 'window.__KYWAI_ESCRITORIO__ = true\n' : ''}${process.env.KYWAI_CLOUD === '1' ? 'window.__KYWAI_CLOUD__ = true\n' : ''}`, TYPES['.js'])
  }
  // `now`: la hora del servidor, para que el navegador y el cliente cuenten los tiempos con ella (serverClock.ts).
  if (path === '/api/ping' && req.method === 'GET') return json(res, 200, { boot: BOOT_ID, now: Date.now() })
  if (path === '/api/events' && req.method === 'GET') return openEvents(req, res)
  if (path.startsWith('/api/artifact-download/') && req.method === 'GET') {
    try {
      const projectId = decodeURIComponent(path.slice('/api/artifact-download/'.length))
      const download = prepareArtifactDownload(projectId, (url.searchParams.get('ids') ?? '').split(','))
      res.writeHead(200, {
        'Content-Type': download.files.length === 1 ? 'application/octet-stream' : 'application/zip',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(download.name)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      })
      await writeArtifactDownload(download, res)
    } catch (e) {
      if (res.headersSent) res.destroy()
      else json(res, 400, { error: (e as Error).message })
    }
    return
  }
  if (path.startsWith('/api/file/') && req.method === 'GET') return serveProjectFile(req, res, path)
  if (path.startsWith('/api/amigos-archivo/')) return serveFriendFile(req, res, path, url)
  if (path.startsWith('/api/agent-look/') && req.method === 'GET') {
    // Aspecto de un agente hecho con «Crea tu agente» (la app de escritorio usa cowork://look/…).
    const abs = lookFilePath(path.slice('/api/agent-look'.length))
    if (!abs) return send(res, 404, 'Not found')
    const type = abs.endsWith('.glb') ? 'model/gltf-binary' : 'image/png'
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': statSync(abs).size, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' })
    createReadStream(abs).pipe(res)
    return
  }
  if (path.startsWith('/api/preview/') && req.method === 'GET') {
    // PDF de vista previa de un .doc, .ppt… hecho con LibreOffice (lo pide readArtifact con { pdf: true }).
    const pdf = cachedPdf(previewCacheDir(plataforma().rutaDe('userData')), path.slice('/api/preview/'.length))
    if (!pdf) return send(res, 404, 'Not found')
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': statSync(pdf).size, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' })
    createReadStream(pdf).pipe(res)
    return
  }
  if (path.startsWith('/api/mod-script/') && req.method === 'GET') {
    // Código de un mod con permiso (mods.ts): lo carga la interfaz con <script src>, que solo admite su propio origen.
    const r = modScriptResponse(path.slice('/api/mod-script/'.length))
    res.writeHead(r.status, r.headers)
    res.end(r.body)
    return
  }
  if (path.startsWith('/api/mod-panel/') && req.method === 'GET') {
    const r = modPanelResponse(path.slice('/api/mod-panel/'.length))
    res.writeHead(r.status, r.headers)
    res.end(r.body)
    return
  }

  if (path.startsWith('/api/fs/')) return handleFs(req, res, url)

  // Paso desde una self host (solo en kywai Cloud): ver mudanzaNube.ts.
  if (path.startsWith('/api/mudanza/') && process.env.KYWAI_CLOUD === '1') return handleMoveRoute(req, res, path, json, readBody)

  // Copia de seguridad desde otro dispositivo: descargar la que se acaba de hacer y subir la que se quiere cargar.
  if (path === '/api/backup-download' && req.method === 'GET') {
    const file = backupFiles.download()
    if (!file) return json(res, 404, { error: 'No hay ninguna copia lista para descargar' })
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': statSync(file).size,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(basename(file))}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store'
    })
    createReadStream(file).pipe(res)
    return
  }
  if (path === '/api/backup-upload' && req.method === 'POST') {
    const dir = backupFiles.uploadDir()
    if (!dir) return json(res, 404, { error: 'Este servidor no carga copias de seguridad' })
    try {
      const file = join(dir, 'copia.kywai')
      await pipeline(req, createWriteStream(file))
      return json(res, 200, { path: file })
    } catch (e) {
      return json(res, 400, { error: (e as Error).message })
    }
  }

  if (path === '/api/import-upload' && req.method === 'POST') {
    try {
      // Se guarda con su nombre (conversations-000.zip, projects-000.zip…: así se reconoce cada parte), sin rutas.
      const asked = basename((url.searchParams.get('name') ?? '').replace(/\\/g, '/')).replace(/[^\w.-]/g, '_').slice(-100)
      const isJson = asked.toLowerCase().endsWith('.json')
      const name = /^[\w-][\w.-]*\.(zip|json)$/i.test(asked) ? asked : isJson ? 'conversations.json' : 'exportacion.zip'
      const dir = join(tmpdir(), 'kywai-importar', `${Date.now()}-${randomId(4).toString('hex')}`)
      makeDir(dir, { recursive: true })
      const file = join(dir, name)
      let size = 0
      req.on('data', (c: Buffer) => {
        size += c.length
        if (size > MAX_IMPORT_UPLOAD) req.destroy(new Error('Demasiado grande'))
      })
      await pipeline(req, createWriteStream(file))
      return json(res, 200, { path: file })
    } catch (e) {
      return json(res, 400, { error: (e as Error).message })
    }
  }

  if (path === '/api/upload' && req.method === 'POST') {
    try {
      const body = await readBody(req, MAX_UPLOAD)
      return json(res, 200, { path: savePastedFile(url.searchParams.get('name') ?? '', body) })
    } catch (e) {
      return json(res, 400, { error: (e as Error).message })
    }
  }

  if (path.startsWith('/api/call/') && req.method === 'POST') {
    const name = path.slice('/api/call/'.length)
    // Lo de Mi cuenta solo lo llama el portal (desde el propio servidor, sin pasar por Caddy). Configurar y probar un
    // agente del equipo (cloudAgentSetup, cloudAgentKey, cloudAgentState, cloudAgentLogin, cloudAgentForget, checkAgent) sí se puede
    // desde la app conectada al espacio: es la ventana «Añadir un agente».
    if (['cloudTestAgent', 'cloudSaveProfile', 'cloudGetProfile', 'cloudRemoveAgent', 'cloudCodexLoginStart', 'cloudCodexLoginStatus', 'cloudCodexLoginCancel', 'cloudPairingPass', 'cloudListDevices', 'cloudRevokeDevice', 'cloudSetConnectedApps', 'cloudConnectAgent', 'cloudConnectStatus', 'cloudConnectableAgents', 'cloudAccountAgents', 'cloudAccountLoginStart', 'cloudAccountLoginStatus', 'cloudAccountLoginCode', 'cloudAccountLoginCancel', 'cloudCheckAgent', 'cloudAgentProblems', 'cloudOmniRouteStatus', 'cloudOmniRouteLoginStart', 'cloudOmniRouteLoginCode', 'cloudHermesSubscription'].includes(name) && (!isOwner(req) || req.headers['x-forwarded-for'])) {
      return json(res, 403, { error: 'Sin acceso' })
    }
    // «Pasar a kywai cloud» y «Usar kywai Cloud en esta app» (app de escritorio en Tauri): solo la ventana de este
    // equipo, que entra con el código de acceso; nunca un móvil o cliente emparejado ni algo que llegue por un proxy.
    if ((name.startsWith('moveCloud') || name.startsWith('nubeCliente') || name.startsWith('equipo')) && (!isOwner(req) || req.headers['x-forwarded-for'] || !isLoopback(req.socket.remoteAddress))) {
      return json(res, 403, { error: 'Sin acceso' })
    }
    // El pase para enlazar el PC («Manos libres», «Usar los modelos de este ordenador») solo lo pide la página de tu espacio (no un móvil ni otro equipo).
    if ((name === 'manosPase' || name === 'modelosPase' || name === 'manosEspera' || name === 'manosFin') && !isOwner(req)) return json(res, 403, { error: 'Sin acceso' })
    const fn = webMethods.get(name) ?? (ventanaDeEsteEquipo(req) ? deskMethods.get(name) : undefined)
    if (!fn) return json(res, 404, { error: 'Esta función solo está disponible en el Mac' })
    try {
      // El mismo método y los mismos permisos. Solo ahorramos el viaje para obtener la ruta del WAV.
      if (name === 'transcribeAudio' && req.headers['content-type'] === 'audio/wav' && (url.searchParams.get('manos') === '1' || url.searchParams.has('dictado'))) {
        const wav = await readBody(req, 1024 * 1024)
        const pass = url.searchParams.get('dictado')
        const file = savePastedFile(pass === null ? 'manos-libres-000000.wav' : pass === 'borrador' ? 'dictado-borrador-000000.wav' : 'dictado-frase-000000.wav', wav)
        try {
          const text = await fn(file, url.searchParams.get('lang'))
          return json(res, 200, { result: webResult(name, text, isOwner(req)) })
        } finally {
          removeFile(dirname(file), { recursive: true, force: true })
        }
      }
      const body = await readBody(req, MAX_JSON)
      const parsed = body.length ? (JSON.parse(body.toString('utf8')) as { args?: unknown }) : {}
      const args = Array.isArray(parsed.args) ? parsed.args : []
      const restricted = ventanaDeEsteEquipo(req) ? null : (fsAccess?.allowedRoots() ?? null)
      const noAdjuntar = adjuntosNoPermitidos(args, restricted)
      if (noAdjuntar) return json(res, 403, { error: noAdjuntar })
      // Con los clientes restringidos, lo que pone programas a correr solo se hace desde la app de este equipo (quitarlo, sí).
      if (restricted && process.env.KYWAI_CLOUD !== '1' && PONEN_PROGRAMAS.has(name) && !(name.startsWith('allowMod') && args[1] === false)) {
        return json(res, 403, { error: tr('Con los clientes restringidos, esto solo se hace desde la app de ese equipo.') })
      }
      // El chat sabe desde qué app de escritorio le escriben (por la llave de ese equipo), nunca por lo que diga la página.
      if (name === 'sendMessage' && args[0] && typeof args[0] === 'object') args[0] = withOrigin(args[0] as Record<string, unknown>, whoIs(req).id)
      const result = webResult(name, await fn(...args), isOwner(req))
      return json(res, 200, { result: result ?? null })
    } catch (e) {
      if (esErrorNoDisponible(e)) {
        // Aviso claro para el
        // usuario (y nombre interno en el registro), no un fallo técnico.
        console.warn(`[cowork] web: función que necesita la app de escritorio — ${(e as Error).message}`)
        return json(res, 400, { error: tr('Esta función todavía no funciona en esta versión de kywai (necesita una ventana que aún no tiene).') })
      }
      return json(res, 400, { error: (e as Error).message || 'Error' })
    }
  }

  if (req.method === 'GET' && !path.startsWith('/api/')) return serveStatic(res, path, req.headers['accept-encoding'])
  return send(res, 404, 'Not found')
}

function listen(host: string, port: number): Promise<Server>
function listen(host: string, port: number, secure: TlsPair): Promise<TlsServer>
function listen(host: string, port: number, secure?: TlsPair): Promise<Server | TlsServer> {
  return new Promise((resolve, reject) => {
    const onRequest = (req: IncomingMessage, res: ServerResponse): void => {
      handle(req, res).catch((e) => {
        console.error('[cowork] web', e)
        if (!res.headersSent) send(res, 500, 'Error')
      })
    }
    const srv = secure ? createTlsServer({ key: secure.key, cert: secure.cert }, onRequest) : createServer(onRequest)
    srv.on('upgrade', (req, socket, head) => {
      if ((req.url ?? '').split('?')[0] === KYWAI_VOICE_PATH) {
        if (kywaiVoice) return kywaiVoice(req, socket, head)
        return rejectUpgrade(socket, new MobileError(503, 'UNAVAILABLE', 'La voz de kywai no está disponible aquí'))
      }
      if (mobile) mobile.upgrade(req, socket, head)
      else rejectUpgrade(socket, new MobileError(503, 'UNAVAILABLE', 'El acceso remoto está detenido', true))
    })
    srv.once('error', reject)
    srv.listen(port, host, () => resolve(srv))
  })
}

/** Abre la versión HTTPS en estas IPs (con un certificado que las cubra a todas). */
async function startTls(ips: string[]): Promise<void> {
  if (!current || !certFor) return
  const missing = ips.filter((ip) => !tlsIps.has(ip))
  if (!missing.length) return
  try {
    const pair = certFor([...tlsIps, ...missing])
    // Certificado nuevo (con una IP más): lo usan también los servidores que ya estaban abiertos.
    if (tls && pair.cert !== tls.cert) for (const srv of tlsServers) srv.setSecureContext({ key: pair.key, cert: pair.cert })
    tls = pair
    for (const ip of missing) {
      tlsServers.push(await listen(ip, current.port + 1, pair))
      tlsIps.add(ip)
    }
  } catch (e) {
    console.error('[cowork] web: no se pudo abrir la versión HTTPS propia', e)
  }
}

/** Versión HTTPS propia en todas las direcciones (modo contenedor): el certificado nombra a este equipo. */
async function startTlsEverywhere(): Promise<void> {
  if (!current || !certFor || tlsIps.has('0.0.0.0')) return
  try {
    tls = certFor(['127.0.0.1'])
    tlsServers.push(await listen('0.0.0.0', current.port + 1, tls))
    tlsIps.add('0.0.0.0')
  } catch (e) {
    console.error('[cowork] web: no se pudo abrir la versión HTTPS propia', e)
  }
}

let extraBind: string | null = null
/**
 * Dirección extra en la que escucha el acceso web, además de este equipo y Tailscale («0.0.0.0» = todas). La usa el
 * modo sin pantalla dentro de un contenedor, donde el proxy de fuera no llega a 127.0.0.1. Vale desde el próximo arranque.
 */
export function setExtraBind(host: string | null): void {
  extraBind = host
}

/** Código de 6 cifras para emparejar la app del móvil (null si el acceso web está apagado). */
export function mobilePairingPin(): { pin: string; expiresAt: number } | null {
  return mobile?.newPin() ?? null
}

/** kywai Cloud: pase de 60 segundos para que un equipo se conecte con la cuenta kywai (null si el acceso está apagado). */
export function mobilePairingPass(): { pass: string; expiresAt: number } | null {
  return mobile?.newPass() ?? null
}

/** Revoca un dispositivo emparejado (corta también sus conexiones abiertas). */
export function revokeMobileDevice(id: string): boolean {
  return mobile?.revokeDevice(id) ?? false
}

/** Puerto de la versión HTTPS propia, si está abierta en la IP de Tailscale (o en este equipo). */
export function webHttpsPort(): number | null {
  return current && tlsIps.size ? current.port + 1 : null
}

/** Escucha también en la IP de Tailscale en cuanto aparezca (Tailscale puede conectarse después). */
async function bindTailscale(): Promise<void> {
  if (!current || boundIp) return
  const ip = tailscaleIPv4()
  if (!ip) return
  try {
    servers.push(await listen(ip, current.port))
    boundIp = ip
    await startTls([ip])
  } catch (e) {
    console.error('[cowork] web: no se pudo escuchar en Tailscale', e)
  }
}

/**
 * `certificate`: da un certificado para esas IPs (para la versión HTTPS propia, en el puerto siguiente).
 * `mobileKey`: clave guardada para firmar los tokens del móvil (sin ella, los móviles se desemparejan al reiniciar).
 */
export async function startWebServer(
  port: number,
  token: string,
  certificate?: (ips: string[]) => TlsPair,
  agents?: () => AgentConfig[],
  mobileKey?: Buffer,
  devices?: DeviceRegistry
): Promise<void> {
  await stopWebServer()
  current = { port, token }
  mobile = new MobileApi(token, hostname().replace(/\.local$/i, ''), randomBytes(12).toString('hex'), new PocketBackend(webMethods, agents), mobileKey, devices)
  if (process.env.KYWAI_CLOUD === '1') mobile.cloudMode()
  certFor = certificate ?? null
  if (extraBind === '0.0.0.0') {
    // Todas las direcciones (un contenedor): ya incluye este equipo y Tailscale, no hace falta buscarlos aparte.
    servers.push(await listen('0.0.0.0', port))
    await startTlsEverywhere()
  } else {
    servers.push(await listen('127.0.0.1', port))
    await startTls(['127.0.0.1'])
    if (extraBind) {
      try {
        servers.push(await listen(extraBind, port))
        await startTls([extraBind])
      } catch (e) {
        console.error('[cowork] web: no se pudo escuchar en la dirección de KYWAI_BIND', e)
      }
    }
    await bindTailscale()
    retryTimer = setInterval(() => void bindTailscale(), 30_000)
  }
  untap = tapEvents(broadcast)
  // Eventos que la interfaz web aún no conoce: solo al móvil.
  untapMobile = tapMobileEvents((e) => {
    try { mobile?.broadcast(e) } catch (error) { console.error('[cowork] mobile event', error) }
  })
  heartbeat = setInterval(() => {
    for (const c of clients) c.write(': ping\n\n')
  }, 20_000)
}

export async function stopWebServer(): Promise<void> {
  if (retryTimer) clearInterval(retryTimer)
  if (heartbeat) clearInterval(heartbeat)
  retryTimer = heartbeat = null
  untap?.()
  untapMobile?.()
  untap = untapMobile = null
  mobile?.close()
  mobile = null
  for (const c of clients) c.end()
  clients.clear()
  await Promise.all([...servers, ...tlsServers].map((s) => new Promise<void>((r) => s.close(() => r()))))
  servers = []
  tlsServers = []
  tlsIps.clear()
  tls = null
  boundIp = null
  current = null
}

/** Direcciones para abrir kywai desde otros dispositivos de Tailscale. */
export function webAccessInfo(enabled: boolean, port: number, token: string): WebAccessInfo {
  const ip = boundIp ?? tailscaleIPv4()
  // Nombre MagicDNS habitual: el del equipo en minúsculas, sin «.local».
  const name = hostname().replace(/\.local$/i, '').toLowerCase()
  const urls = enabled && current ? [ip && `http://${ip}:${port}`, name && `http://${name}:${port}`].filter((u): u is string => !!u) : []
  const secureUrl = enabled && current && ip && tlsIps.has(ip) ? `https://${ip}:${port + 1}` : null
  return { enabled, running: !!current, port, token: enabled ? token : '', tailscaleIp: ip, urls, listeningOnTailscale: !!boundIp, secureUrl }
}
