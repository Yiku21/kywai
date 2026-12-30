// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { orbStateFor } from './GlassOrb'
import { RITMOS, acercar, encenderOrbe, volumen } from './orbe'

describe('orbe de «Hablar con kywai»', () => {
  it('sigue lo que pasa en la llamada', () => {
    expect(orbStateFor('error', true)).toBe('error')
    expect(orbStateFor('speaking', true)).toBe('speaking')
    expect(orbStateFor('hearing', true)).toBe('idle')
    expect(orbStateFor('hearing', false)).toBe('listening')
    expect(orbStateFor('connecting', false)).toBe('thinking')
  })

  it('pensando va más deprisa que en reposo y solo el fallo se pone rojo', () => {
    expect(RITMOS.thinking.velocidad).toBeGreaterThan(RITMOS.idle.velocidad)
    expect(Object.entries(RITMOS).filter(([, r]) => r.aviso > 0).map(([e]) => e)).toEqual(['error'])
  })

  it('cambia igual de suave a 30 que a 120 fotogramas por segundo', () => {
    const tras = (fps: number): number => Array.from({ length: fps }).reduce<number>((v) => acercar(v, 1, 1 / fps), 0)
    expect(tras(30)).toBeCloseTo(tras(120), 6)
  })

  it('un volumen raro no lo rompe', () => {
    expect([volumen(NaN), volumen(-1), volumen(9), volumen(0.4)]).toEqual([0, 0, 1, 0.4])
  })

  it('sin WebGL no se dibuja y no falla', () => {
    const cv = { getContext: () => null } as unknown as HTMLCanvasElement
    expect(encenderOrbe(cv, 'idle', () => 0)).toBeNull()
  })
})
