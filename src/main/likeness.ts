// Parecido entre dos capturas (22 nov 2026; idea de Craft Anything): cuánto se parece la web que hace un agente a la
// que tiene que igualar. Se compara la luminosidad por bloques (un SSIM sencillo) en una versión pequeña de las dos
// imágenes: mide la disposición, los tamaños y los contrastes, no el color exacto de cada píxel. Aparte, para
// poder probarlo; la parte que hace las fotos está en uiShots.ts.

/** Luminosidad (0–255) de cada píxel de un mapa de bits BGRA (el de nativeImage.toBitmap) o RGBA. */
export function luma(px: Uint8Array, width: number, height: number, order: 'bgra' | 'rgba' = 'bgra'): Float32Array {
  const out = new Float32Array(width * height)
  const [r, b] = order === 'bgra' ? [2, 0] : [0, 2]
  for (let i = 0; i < width * height; i++) {
    const o = i * 4
    out[i] = 0.299 * px[o + r] + 0.587 * px[o + 1] + 0.114 * px[o + b]
  }
  return out
}

const C1 = (0.01 * 255) ** 2
const C2 = (0.03 * 255) ** 2

/**
 * Parecido de 0 a 100 entre dos imágenes del mismo tamaño (en luminosidad): media del SSIM de cada bloque de
 * `block`×`block` píxeles, sin bajar de 0. 100 = iguales; dos páginas distintas suelen quedar por debajo de 50.
 */
export function likeness(a: Float32Array, b: Float32Array, width: number, height: number, block = 8): number {
  if (a.length !== width * height || b.length !== width * height) throw new Error('Las dos imágenes tienen que medir lo mismo')
  let sum = 0
  let n = 0
  for (let by = 0; by + block <= height; by += block) {
    for (let bx = 0; bx + block <= width; bx += block) {
      let ma = 0
      let mb = 0
      for (let y = by; y < by + block; y++) {
        for (let x = bx; x < bx + block; x++) {
          ma += a[y * width + x]
          mb += b[y * width + x]
        }
      }
      const k = block * block
      ma /= k
      mb /= k
      let va = 0
      let vb = 0
      let cov = 0
      for (let y = by; y < by + block; y++) {
        for (let x = bx; x < bx + block; x++) {
          const da = a[y * width + x] - ma
          const db = b[y * width + x] - mb
          va += da * da
          vb += db * db
          cov += da * db
        }
      }
      va /= k - 1
      vb /= k - 1
      cov /= k - 1
      const ssim = ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2))
      sum += Math.max(0, ssim)
      n++
    }
  }
  return n ? Math.round((sum / n) * 1000) / 10 : 0
}

/** Qué se le dice al agente según el parecido. */
export function likenessVerdict(score: number): string {
  if (score >= 90) return 'muy parecida'
  if (score >= 80) return 'parecida, con diferencias que se notan'
  if (score >= 65) return 'se parece en la estructura, pero falta bastante'
  return 'todavía muy distinta'
}

/**
 * Las dos imágenes una al lado de la otra (original a la izquierda, la nueva a la derecha) con una franja de `gap`
 * píxeles en medio, en un mapa de bits de 4 bytes por píxel del mismo orden que los de entrada.
 */
export function sideBySide(left: Uint8Array, right: Uint8Array, width: number, height: number, gap = 12, fill = 0x80): Uint8Array {
  const total = width * 2 + gap
  const out = new Uint8Array(total * height * 4).fill(fill)
  for (let y = 0; y < height; y++) {
    out.set(left.subarray(y * width * 4, (y + 1) * width * 4), y * total * 4)
    out.set(right.subarray(y * width * 4, (y + 1) * width * 4), (y * total + width + gap) * 4)
  }
  // Opaco del todo (la franja también).
  for (let i = 3; i < out.length; i += 4) out[i] = 255
  return out
}

/** Una dirección web pública (no la del propio equipo ni la de la red de casa): lo único que se abre como original. */
export function isPublicWebUrl(u: string): boolean {
  let url: URL
  try {
    url = new URL(u)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host.includes('.') && !host.includes(':')) return false
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan') || host.endsWith('.home.arpa')) return false
  // IPv4 privadas, de bucle, enlace local y CGNAT (Tailscale).
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    if (a === 10 || a === 127 || a === 0 || a >= 224) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 100 && b >= 64 && b <= 127) return false
  }
  // IPv6 de bucle, enlace local y privadas.
  if (host.includes(':') && (host === '::1' || host === '::' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith('::ffff:'))) return false
  return true
}
