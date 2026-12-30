import { describe, expect, it } from 'vitest'
import { faceSeed, faceUri, randomFace } from './myFace'

describe('tu cara en el chat', () => {
  it('sale de la cara elegida, si no del nombre del ordenador y si no de una común', () => {
    expect(faceSeed('cara-1', 'Mac mini')).toBe('cara-1')
    expect(faceSeed(undefined, 'Mac mini')).toBe('Mac mini')
    expect(faceSeed('  ', '')).toBe('kywai')
  })

  it('el mismo texto da siempre la misma cara y otro texto, otra', () => {
    const a = faceUri('noa@example.com')
    expect(a.startsWith('data:image/svg+xml')).toBe(true)
    expect(faceUri('noa@example.com')).toBe(a)
    expect(faceUri('otra@example.com')).not.toBe(a)
  })

  it('la cara está animada (respira y parpadea) y se queda quieta con «reducir movimiento»', () => {
    const svg = decodeURIComponent(faceUri('noa@example.com').split(',')[1])
    expect(svg).toContain('class="k-cara"')
    expect(svg).toContain('class="k-ojos"')
    expect(svg).toContain('prefers-reduced-motion')
    expect(svg.trim().endsWith('</svg>')).toBe(true)
  })

  it('«Otra cara» da un texto nuevo cada vez', () => {
    expect(randomFace()).toMatch(/^cara-[0-9a-f]{12}$/)
    expect(randomFace()).not.toBe(randomFace())
  })
})
