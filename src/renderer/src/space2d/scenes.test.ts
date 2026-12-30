import { describe, expect, it } from 'vitest'
import { isLight, lookFor, sceneFolder } from './scenes'

describe('escenas 2D', () => {
  it('la Ciudad digital tiene una carpeta por color y la Oficina, una de día y otra de noche', () => {
    expect((['clasico', 'marfil', 'oficina', 'sede'] as const).map(sceneFolder)).toEqual(['ciudad-clasico', 'ciudad-marfil', 'oficina', 'sede'])
  })
  it('sabe si el decorado es claro', () => {
    expect((['clasico', 'marfil', 'oficina', 'sede'] as const).map((id) => isLight(lookFor(id)))).toEqual([false, true, true, false])
  })
})
