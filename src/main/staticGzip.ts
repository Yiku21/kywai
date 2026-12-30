import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'

const compress = promisify(gzip)

/** Tipos de texto que merece la pena comprimir (las imágenes y fuentes ya van comprimidas). */
const COMPRESSIBLE = new Set(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.map', '.txt'])
const MIN_BYTES = 1024

const cache = new Map<string, { mtimeMs: number; size: number; gz: Promise<Buffer | null> }>()

/** ¿Acepta el navegador gzip? (`Accept-Encoding: gzip, br` o `*`; `gzip;q=0` lo rechaza). */
export function acceptsGzip(header: string | string[] | undefined): boolean {
  const value = Array.isArray(header) ? header.join(',') : (header ?? '')
  return value
    .toLowerCase()
    .split(',')
    .some((part) => {
      const [name, ...params] = part.trim().split(';')
      if (name !== 'gzip' && name !== '*') return false
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
      return !q || Number(q.slice(2)) > 0
    })
}

/**
 * Versión comprimida de un archivo de la interfaz, o null si no compensa. Se comprime una sola vez por versión del
 * archivo (se guarda en memoria mientras no cambie): la interfaz llega al navegador y al cliente en menos de un
 * tercio de lo que pesa. Fuera del hilo del motor: los archivos grandes tardan entre 0,1 y 0,25 s, y hacerlo en él
 * paraba la voz y el chat en vivo mientras alguien abría kywai.
 */
export function gzipStatic(abs: string, st: { mtimeMs: number; size: number }): Promise<Buffer | null> {
  if (st.size < MIN_BYTES || !COMPRESSIBLE.has(extname(abs).toLowerCase())) return Promise.resolve(null)
  const hit = cache.get(abs)
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.gz
  const gz = readFile(abs)
    .then((raw) => compress(raw, { level: 9 }))
    .then((b) => (b.length < st.size ? b : null))
  const entry = { mtimeMs: st.mtimeMs, size: st.size, gz }
  cache.set(abs, entry)
  gz.catch(() => {
    if (cache.get(abs) === entry) cache.delete(abs)
  })
  return gz
}
