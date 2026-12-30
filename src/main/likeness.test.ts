import { describe, expect, it } from 'vitest'
import { isPublicWebUrl, likeness, likenessVerdict, luma, sideBySide } from './likeness'

const W = 32
const H = 32
/** Una «página»: fondo claro con una barra oscura arriba y un bloque en (x, y). */
function page(x: number, y: number, bar = true): Float32Array {
  const out = new Float32Array(W * H).fill(240)
  for (let i = 0; i < W * H; i++) {
    const px = i % W
    const py = Math.floor(i / W)
    if (bar && py < 6) out[i] = 30
    if (px >= x && px < x + 10 && py >= y && py < y + 10) out[i] = 90 + ((px * 7 + py * 3) % 40)
  }
  return out
}

describe('parecido entre capturas', () => {
  it('dos iguales dan 100', () => {
    expect(likeness(page(4, 12), page(4, 12), W, H)).toBe(100)
  })

  it('cuanto más se mueve o falta algo, menos se parece', () => {
    const same = likeness(page(4, 12), page(4, 12), W, H)
    const moved = likeness(page(4, 12), page(16, 20), W, H)
    const noBar = likeness(page(4, 12), page(16, 20, false), W, H)
    expect(moved).toBeLessThan(same)
    expect(noBar).toBeLessThan(moved)
    expect(noBar).toBeGreaterThanOrEqual(0)
  })

  it('no compara imágenes de tamaños distintos', () => {
    expect(() => likeness(page(0, 0), new Float32Array(10), W, H)).toThrow()
  })

  it('lee la luminosidad en el orden de Electron (BGRA) y en RGBA', () => {
    const red = new Uint8Array([0, 0, 255, 255])
    expect(Math.round(luma(red, 1, 1, 'bgra')[0])).toBe(76)
    expect(Math.round(luma(red, 1, 1, 'rgba')[0])).toBe(29)
  })

  it('pone las dos capturas lado a lado con una franja en medio', () => {
    const a = new Uint8Array(2 * 1 * 4).fill(10)
    const b = new Uint8Array(2 * 1 * 4).fill(200)
    const both = sideBySide(a, b, 2, 1, 1)
    expect(both.length).toBe(5 * 4)
    expect(both[0]).toBe(10)
    expect(both[2 * 4]).toBe(0x80)
    expect(both[3 * 4]).toBe(200)
    expect(both[3]).toBe(255)
  })

  it('da un veredicto en palabras', () => {
    expect(likenessVerdict(95)).toBe('muy parecida')
    expect(likenessVerdict(40)).toBe('todavía muy distinta')
  })
})

describe('qué original se puede abrir', () => {
  it('solo webs públicas', () => {
    expect(isPublicWebUrl('https://www.ejemplo.com/precios')).toBe(true)
    expect(isPublicWebUrl('http://93.184.216.34/')).toBe(true)
    for (const u of [
      'http://localhost:3000', 'http://127.0.0.1', 'http://192.168.1.1', 'http://10.0.0.5', 'http://172.20.0.1',
      'http://100.101.1.2', 'http://169.254.169.254/latest', 'http://router.local', 'http://intranet', 'http://[::1]/',
      'file:///etc/passwd', 'https://usuario:clave@ejemplo.com', 'javascript:alert(1)', 'no es una web'
    ]) expect(isPublicWebUrl(u), u).toBe(false)
  })
})
