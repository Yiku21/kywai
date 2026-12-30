import { describe, expect, it } from 'vitest'
import { parseScene2D, SCENES_2D } from './sceneChoice'

describe('parseScene2D', () => {
  it('acepta las seis escenas y cae en Flujo con lo desconocido', () => {
    for (const sc of SCENES_2D) expect(parseScene2D(sc)).toBe(sc)
    expect(parseScene2D(null)).toBe('flujo')
    expect(parseScene2D('otra')).toBe('flujo')
  })
})
