import { describe, expect, it } from 'vitest'
import { isDefaultWaves, parseGlassWaves, WAVES_DEFAULT, WAVES_MAX_SPEED, wavePalette } from './glassWaves'

describe('parseGlassWaves', () => {
  it('lo desconocido vuelve a lo de fábrica', () => {
    expect(parseGlassWaves(null)).toEqual(WAVES_DEFAULT)
    expect(parseGlassWaves('x')).toEqual(WAVES_DEFAULT)
    expect(isDefaultWaves(parseGlassWaves({ speed: 'rápido', color: 'rojo' }))).toBe(true)
  })
  it('acota la velocidad y acepta solo colores #rrggbb', () => {
    expect(parseGlassWaves({ speed: 9 }).speed).toBe(WAVES_MAX_SPEED)
    expect(parseGlassWaves({ speed: -1 }).speed).toBe(0)
    expect(parseGlassWaves({ speed: 0 }).speed).toBe(0)
    expect(parseGlassWaves({ color: '#08BA7D' }).color).toBe('#08ba7d')
    expect(parseGlassWaves({ color: '#fff' }).color).toBe(WAVES_DEFAULT.color)
  })
})

describe('wavePalette', () => {
  it('en oscuro el fondo es un grafito liso, algo más oscuro abajo, y la seda más clara que el color', () => {
    const p = wavePalette('#207efe')
    expect(p.top).toBe('rgb(24 25 28)')
    expect(p.bot).toBe('rgb(17 18 20)')
    expect(p.wave[0]).toBeGreaterThan(0x20)
  })
  it('en claro el fondo es casi blanco y las ondas, más suaves que el color', () => {
    const p = wavePalette('#4a90a0', false)
    expect(p.oscuro).toBe(false)
    expect(p.top).toBe('rgb(245 246 247)')
    expect(p.wave[0]).toBeGreaterThan(0x4a)
  })
  it('un color inválido usa el de fábrica', () => {
    expect(wavePalette('azul')).toEqual(wavePalette(WAVES_DEFAULT.color))
  })
})
