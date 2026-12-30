// Lo común de las rutas de la API móvil (mobileApi.ts): leer el cuerpo y la consulta y comprobar los campos.
import { isUtf8 } from 'node:buffer'
import type { IncomingMessage } from 'node:http'
import { MobileError } from './mobileErrors'

/** Tope de un cuerpo JSON. */
const MAX_BODY = 256 * 1024

/** Formatos de nota de voz que entiende el dictado (Whisper), por su tipo. */
export const VOICE_TYPES: Record<string, string> = {
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
  'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'm4a',
  'audio/ogg': 'ogg', 'audio/webm': 'webm', 'audio/mpeg': 'mp3'
}

export async function body(req: IncomingMessage, max = MAX_BODY): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type'] ?? '')) throw new MobileError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Usa Content-Type: application/json')
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') throw new MobileError(415, 'UNSUPPORTED_ENCODING', 'Envía JSON sin comprimir')
  const limit = `${Math.round(max / 1024)} KiB`
  if (Number(req.headers['content-length'] ?? 0) > max) { req.resume(); throw new MobileError(413, 'PAYLOAD_TOO_LARGE', `El cuerpo supera ${limit}`) }
  const raw = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    let length = 0
    let tooLarge = false
    req.on('data', (data: Buffer) => {
      if (tooLarge) return
      length += data.length
      if (length > max) {
        tooLarge = true
        chunks.length = 0
        reject(new MobileError(413, 'PAYLOAD_TOO_LARGE', `El cuerpo supera ${limit}`))
        return
      }
      chunks.push(data)
    })
    req.once('end', () => { if (!tooLarge) resolve(Buffer.concat(chunks)) })
    req.once('error', reject)
    req.once('aborted', () => reject(new MobileError(400, 'INVALID_INPUT', 'La petición se interrumpió')))
  })
  if (!isUtf8(raw)) throw new MobileError(400, 'INVALID_JSON', 'El cuerpo debe ser JSON UTF-8')
  let parsed: unknown
  try { parsed = JSON.parse(raw.toString('utf8')) } catch { throw new MobileError(400, 'INVALID_JSON', 'El cuerpo debe ser un objeto JSON válido') }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new MobileError(400, 'INVALID_INPUT', 'El cuerpo debe ser un objeto JSON')
  return parsed as Record<string, unknown>
}

/** El cuerpo tal cual (los trozos del MP4 de un vídeo hecho en el equipo). */
export async function rawBody(req: IncomingMessage, max: number): Promise<Buffer> {
  if (Number(req.headers['content-length'] ?? 0) > max) { req.resume(); throw new MobileError(413, 'PAYLOAD_TOO_LARGE', 'El trozo es demasiado grande') }
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    let length = 0
    req.on('data', (data: Buffer) => {
      length += data.length
      if (length > max) {
        req.destroy()
        reject(new MobileError(413, 'PAYLOAD_TOO_LARGE', 'El trozo es demasiado grande'))
        return
      }
      chunks.push(data)
    })
    req.once('end', () => resolve(Buffer.concat(chunks)))
    req.once('error', reject)
    req.once('aborted', () => reject(new MobileError(400, 'INVALID_INPUT', 'La petición se interrumpió')))
  })
}

export function fields(input: Record<string, unknown>, expected: string[], optional: string[] = []): void {
  if (Object.keys(input).some((key) => !expected.includes(key) && !optional.includes(key)) || expected.some((key) => !Object.hasOwn(input, key))) throw new MobileError(400, 'INVALID_INPUT', 'Los campos no corresponden al contrato')
}

/** Parámetros de consulta: solo los admitidos, cada uno una vez como mucho, y los obligatorios presentes. */
export function query(url: URL, allowed: string[], required: string[] = []): Record<string, string | undefined> {
  const params = url.searchParams
  if ([...params.keys()].some((key) => !allowed.includes(key)) || allowed.some((key) => params.getAll(key).length > 1) || required.some((key) => !params.has(key))) {
    throw new MobileError(400, 'INVALID_INPUT', 'Consulta no válida')
  }
  return Object.fromEntries(allowed.map((key) => [key, params.get(key) ?? undefined]))
}

export function string(input: unknown, name: string, max: number): string {
  if (typeof input !== 'string' || !input.trim() || input.length > max || input.includes('\0')) throw new MobileError(400, 'INVALID_INPUT', `${name} debe ser texto no vacío de hasta ${max} caracteres`)
  return input
}
