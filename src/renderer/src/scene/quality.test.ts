import { describe, expect, it } from 'vitest'
import { QUALITY, qualityRange, sceneQuality } from './quality'

describe('sceneQuality', () => {
  it('el ajuste automático no quita el bloom ni las luces de los puestos de un equipo capaz', () => {
    const q = sceneQuality('low', 'high')
    expect(q.bloom).toBe(true)
    expect(q.stationLights).toBe(true)
    expect(q.dpr).toEqual(QUALITY.low.dpr)
    expect(q.particles).toBe(QUALITY.low.particles)
    // El suavizado y la resolución del brillo son los del equipo: cambiarlos rehacía los efectos con un tirón.
    expect(q.msaa).toBe(QUALITY.high.msaa)
    expect(q.bloomScale).toBe(QUALITY.high.bloomScale)
  })

  it('en Normal los efectos pesan menos que en Máxima', () => {
    expect(QUALITY.medium.msaa).toBe(2)
    expect(QUALITY.medium.bloomScale).toBe(0.5)
    expect(QUALITY.high.msaa).toBe(4)
    expect(QUALITY.high.bloomScale).toBe(1)
  })

  it('un equipo modesto sigue sin bloom ni luces aunque suba de nivel', () => {
    const q = sceneQuality('low', 'low')
    expect(q.bloom).toBe(false)
    expect(q.stationLights).toBe(false)
  })

  it('en su nivel de partida, igual que la tabla', () => {
    expect(sceneQuality('high', 'high')).toEqual(QUALITY.high)
    expect(sceneQuality('medium', 'medium')).toEqual(QUALITY.medium)
  })

  it('la calidad media también tiene sombras (más ligeras) pero no sombreado de contacto', () => {
    const q = sceneQuality('medium', 'medium')
    expect(q.shadows).toBe(true)
    expect(q.shadowMap).toBe(1024)
    expect(q.ao).toBe(false)
    expect(sceneQuality('low', 'high').shadowMap).toBe(2048)
  })
})

describe('qualityRange', () => {
  it('automática va como mucho a media aunque el equipo dé para alta', () => {
    expect(qualityRange('auto', 'high')).toEqual({ level: 'medium', max: 'medium' })
    expect(qualityRange('auto', 'low')).toEqual({ level: 'low', max: 'low' })
  })

  it('las elecciones fijas no se mueven', () => {
    expect(qualityRange('high', 'low')).toEqual({ level: 'high', max: 'high' })
    expect(qualityRange('low', 'high')).toEqual({ level: 'low', max: 'low' })
  })
})
