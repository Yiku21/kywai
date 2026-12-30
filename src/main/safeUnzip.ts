// Abrir un ZIP sin riesgos (adjuntos del chat). Antes de sacar nada se lee el índice del ZIP y se rechaza entero si
// trae rutas que se salen de la carpeta («../», absolutas, «C:\»), enlaces simbólicos, archivos cifrados, más de
// 2.000 archivos o más de 200 MB descomprimidos. Al sacar se cuenta lo que de verdad sale (un ZIP puede mentir sobre
// su tamaño) y hay un tope de 60 s. Si algo falla a medias, se borra todo lo extraído: o sale entero o no sale nada.
import { promises as fsp } from 'fs'
import { dirname, relative, resolve, sep, isAbsolute } from 'path'
import { Inflate } from 'fflate'

export const ZIP_LIMITS = { maxBytes: 200 * 1024 * 1024, maxFiles: 2000, maxMs: 60_000 }
export type ZipLimits = typeof ZIP_LIMITS

export type ZipProblem = 'not-zip' | 'too-many' | 'too-big' | 'bad-path' | 'symlink' | 'encrypted' | 'unsupported' | 'timeout' | 'broken'

export class ZipRefused extends Error {
  constructor(
    readonly problem: ZipProblem,
    readonly entry?: string
  ) {
    super(`zip: ${problem}${entry ? ` (${entry})` : ''}`)
  }
}

export interface ZipEntry {
  name: string
  dir: boolean
  method: number
  compressed: number
  size: number
  offset: number
}

const u16 = (b: Uint8Array, o: number): number => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number): number => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

/** Ruta segura dentro de la carpeta: sin «..», sin raíz, sin unidad de Windows, sin caracteres de control. */
export function safeEntryPath(name: string): string | null {
  if (!name || name.length > 400 || /[\0-\x1f]/.test(name)) return null
  const parts = name.replace(/\\/g, '/').split('/')
  if (parts[0] === '' && parts.length > 1) return null // «/etc/…»
  if (/^[A-Za-z]:/.test(parts[0])) return null // «C:…»
  const clean: string[] = []
  for (const p of parts) {
    if (p === '' || p === '.') continue
    if (p === '..') return null
    if (/[<>:"|?*]/.test(p) || /[. ]$/.test(p)) return null // nombres que Windows no deja (o reinterpreta)
    clean.push(p)
  }
  return clean.length ? clean.join('/') : null
}

/** Lee el índice (directorio central) y comprueba cada entrada antes de sacar nada. */
export function readZipIndex(buf: Uint8Array, limits: ZipLimits = ZIP_LIMITS): ZipEntry[] {
  // Fin del directorio central: 22 bytes + comentario (hasta 64 KB) al final del archivo.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (u32(buf, i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new ZipRefused('not-zip')
  const count = u16(buf, eocd + 10)
  const cdSize = u32(buf, eocd + 12)
  const cdOff = u32(buf, eocd + 16)
  // Los ZIP64 (más de 65.535 archivos o 4 GB) se pasan de los límites de todas formas.
  if (count === 0xffff || cdOff === 0xffffffff || cdSize === 0xffffffff) throw new ZipRefused('too-big')
  if (count > limits.maxFiles) throw new ZipRefused('too-many')
  if (cdOff + cdSize > buf.length) throw new ZipRefused('broken')
  const out: ZipEntry[] = []
  const seen = new Set<string>()
  let total = 0
  let o = cdOff
  for (let n = 0; n < count; n++) {
    if (o + 46 > buf.length || u32(buf, o) !== 0x02014b50) throw new ZipRefused('broken')
    const madeBy = u16(buf, o + 4) >> 8
    const flags = u16(buf, o + 8)
    const method = u16(buf, o + 10)
    const compressed = u32(buf, o + 20)
    const size = u32(buf, o + 24)
    const nameLen = u16(buf, o + 28)
    const extraLen = u16(buf, o + 30)
    const commentLen = u16(buf, o + 32)
    const external = u32(buf, o + 38)
    const offset = u32(buf, o + 42)
    const raw = buf.subarray(o + 46, o + 46 + nameLen)
    const name = flags & 0x800 ? new TextDecoder().decode(raw) : Array.from(raw, (c) => String.fromCharCode(c)).join('')
    o += 46 + nameLen + extraLen + commentLen
    if (flags & 0x1 || flags & 0x40 || method === 99) throw new ZipRefused('encrypted', name)
    // Enlace simbólico: hecho en Unix (3) o macOS (19) con el tipo de archivo «enlace» en los atributos.
    if ((madeBy === 3 || madeBy === 19) && ((external >>> 16) & 0o170000) === 0o120000) throw new ZipRefused('symlink', name)
    const safe = safeEntryPath(name)
    if (!safe) throw new ZipRefused('bad-path', name)
    const dir = name.endsWith('/') || name.endsWith('\\')
    if (!dir && method !== 0 && method !== 8) throw new ZipRefused('unsupported', name)
    if (size === 0xffffffff || compressed === 0xffffffff || offset === 0xffffffff) throw new ZipRefused('too-big', name)
    total += size
    if (total > limits.maxBytes) throw new ZipRefused('too-big')
    // Dos entradas con el mismo nombre (sin distinguir mayúsculas, como en Windows y macOS): una pisaría a la otra.
    const key = safe.toLowerCase()
    if (!dir && seen.has(key)) throw new ZipRefused('bad-path', name)
    seen.add(key)
    out.push({ name: safe, dir, method, compressed, size, offset })
  }
  return out
}

function entryData(buf: Uint8Array, e: ZipEntry): Uint8Array {
  const o = e.offset
  if (o + 30 > buf.length || u32(buf, o) !== 0x04034b50) throw new ZipRefused('broken', e.name)
  const start = o + 30 + u16(buf, o + 26) + u16(buf, o + 28)
  if (start + e.compressed > buf.length) throw new ZipRefused('broken', e.name)
  return buf.subarray(start, start + e.compressed)
}

/** Descomprime contando lo que sale: si pasa de lo que el ZIP dijo (o del tope total), se corta. */
function inflateCapped(data: Uint8Array, declared: number, room: number, name: string): Uint8Array {
  const cap = Math.min(declared, room)
  const chunks: Uint8Array[] = []
  let got = 0
  const inf = new Inflate((chunk) => {
    got += chunk.length
    if (got > cap) throw new ZipRefused(got > room ? 'too-big' : 'broken', name)
    chunks.push(chunk)
  })
  try {
    inf.push(data, true)
  } catch (e) {
    if (e instanceof ZipRefused) throw e
    throw new ZipRefused('broken', name)
  }
  if (got !== declared) throw new ZipRefused('broken', name)
  const out = new Uint8Array(got)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

export interface UnzipResult {
  files: number
  bytes: number
}

/**
 * Saca el ZIP en `dest` (que no debe existir: se crea). Si algo va mal, borra `dest` y lanza ZipRefused.
 * Cede el turno entre archivos para no congelar la app y para que el tope de tiempo se cumpla.
 */
export async function safeUnzip(buf: Uint8Array, dest: string, limits: ZipLimits = ZIP_LIMITS, now: () => number = Date.now): Promise<UnzipResult> {
  const start = now()
  const entries = readZipIndex(buf, limits)
  const root = resolve(dest)
  await fsp.mkdir(root, { recursive: false })
  let files = 0
  let bytes = 0
  try {
    for (const e of entries) {
      if (now() - start > limits.maxMs) throw new ZipRefused('timeout')
      const target = resolve(root, ...e.name.split('/'))
      const rel = relative(root, target)
      if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) throw new ZipRefused('bad-path', e.name)
      if (e.dir) {
        await fsp.mkdir(target, { recursive: true })
        continue
      }
      const data = entryData(buf, e)
      const out = e.method === 0 ? (e.compressed === e.size ? data : null) : inflateCapped(data, e.size, limits.maxBytes - bytes, e.name)
      if (!out) throw new ZipRefused('broken', e.name)
      bytes += out.length
      if (bytes > limits.maxBytes) throw new ZipRefused('too-big')
      await fsp.mkdir(dirname(target), { recursive: true })
      // «wx»: nunca se escribe encima de algo que ya esté (ni de un enlace que alguien hubiera dejado ahí).
      await fsp.writeFile(target, out, { flag: 'wx' })
      files++
      await new Promise<void>((r) => setImmediate(r))
    }
    if (now() - start > limits.maxMs) throw new ZipRefused('timeout')
  } catch (e) {
    await fsp.rm(root, { recursive: true, force: true }).catch(() => {})
    throw e instanceof ZipRefused ? e : new ZipRefused('broken')
  }
  return { files, bytes }
}

/** Carpeta hermana donde se saca «fotos.zip» → «fotos-zip» (o «fotos-zip-2» si ya existe). */
export function zipFolderName(fileName: string, exists: (name: string) => boolean): string {
  const base = fileName.replace(/\.zip$/i, '') || 'zip'
  let name = `${base}-zip`
  for (let i = 2; exists(name) && i < 1000; i++) name = `${base}-zip-${i}`
  return name
}

