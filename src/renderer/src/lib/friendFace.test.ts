import { describe, expect, it } from 'vitest'
import { animarCara } from './caraViva'
import { blobatar } from './blobatar/blob'
import { faceHue, friendFaceSvg, isPurple } from './friendFace'

/** Muchos IDs de amigo posibles (8 letras y números, sin 0/O ni 1/I), repartidos a lo largo del alfabeto. */
const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const seeds = Array.from({ length: 400 }, (_, i) => Array.from({ length: 8 }, (_, j) => ALFABETO[(i * 7 + j * 11 + ((i * j) % 5)) % ALFABETO.length]).join('') + i)

describe('friendFaceSvg', () => {
  it('ninguna cara sale morada', () => {
    for (const seed of seeds) expect(isPurple(faceHue(friendFaceSvg(seed))!)).toBe(false)
  })

  it('la cara morada del ejemplo (F8MV-W49B) pasa a un color de kywai y es siempre la misma', () => {
    const original = blobatar('F8MVW49B', { background: 'circle', title: '' })
    expect(isPurple(faceHue(original)!)).toBe(true)
    const face = friendFaceSvg('F8MVW49B')
    expect(face).not.toBe(original)
    expect(isPurple(faceHue(face)!)).toBe(false)
    expect(friendFaceSvg('F8MVW49B')).toBe(face)
  })

  it('las caras que no eran moradas se quedan igual que las de blobatar (con su animación)', () => {
    let kept = 0
    for (const seed of seeds) {
      const original = blobatar(seed, { background: 'circle', title: '' })
      if (!isPurple(faceHue(original)!)) {
        expect(friendFaceSvg(seed)).toBe(animarCara(original))
        kept++
      }
    }
    expect(kept).toBeGreaterThan(200)
  })

  it('los morados se reparten entre el azul, el verde y el naranja de kywai', () => {
    const hues = new Set<number>()
    for (const seed of seeds) {
      if (isPurple(faceHue(blobatar(seed, { background: 'circle', title: '' }))!)) hues.add(Math.round(faceHue(friendFaceSvg(seed))! / 30))
    }
    expect(hues.size).toBeGreaterThanOrEqual(3)
  })
})
