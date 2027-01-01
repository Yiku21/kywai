import { describe, expect, it } from 'vitest'
import { fuerzaVoz, sigueNivel } from './nivelVoz'

describe('nivel de la voz', () => {
  it('el silencio no mueve nada y un grito no se sale', () => {
    expect(fuerzaVoz(0)).toBe(0)
    expect(fuerzaVoz(0.01)).toBe(0)
    expect(fuerzaVoz(5)).toBe(1)
    expect(fuerzaVoz(NaN)).toBe(0)
    expect(fuerzaVoz(0.3)).toBeGreaterThan(fuerzaVoz(0.1))
  })

  it('sube más deprisa de lo que baja, sin pasarse', () => {
    const sube = sigueNivel(0, 1, 0.016)
    const baja = 1 - sigueNivel(1, 0, 0.016)
    expect(sube).toBeGreaterThan(baja * 2)
    expect(sigueNivel(0, 1, 10)).toBeLessThanOrEqual(1)
    // El primer fotograma puede llevar una hora anterior a la de partida.
    expect(sigueNivel(0.5, 1, -0.01)).toBe(0.5)
  })
})
