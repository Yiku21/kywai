import { blobatar } from './blobatar/blob'
import { animarCara } from './caraViva'

/** Lo que se usa si no hay cara elegida ni nombre de ordenador: todos los kywai empiezan con la misma. */
const FALLBACK = 'kywai'

/**
 * De qué texto sale tu cara: la que elegiste («Otra cara»), si no el nombre que le pusiste al ordenador y si no
 * una común. En kywai cloud la cara inicial es la de tu correo, la misma que ves en Mi cuenta.
 */
export function faceSeed(face?: string, serverName?: string): string {
  return face?.trim() || serverName?.trim() || FALLBACK
}

const cache = new Map<string, string>()

/** La cara como imagen (data: URI) para un <img>. Se calcula una vez por texto. */
export function faceUri(seed: string): string {
  let uri = cache.get(seed)
  if (!uri) {
    uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(animarCara(blobatar(seed, { background: 'circle' })))
    cache.set(seed, uri)
  }
  return uri
}

/** Un texto nuevo al azar para «Otra cara». */
export function randomFace(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return 'cara-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
