import { describe, expect, it } from 'vitest'
import { newerVersion } from './updateChannel'

describe('comparar versiones', () => {
  it('compara número a número, no como texto', () => {
    expect(newerVersion('0.1.1150', '0.1.987')).toBe(true)
    expect(newerVersion('2.10.0', '2.9.9')).toBe(true)
    expect(newerVersion('2.479.0', '2.479.0')).toBe(false)
    expect(newerVersion('2.478.0', '2.479.0')).toBe(false)
  })

  it('las cifras que faltan cuentan como cero', () => {
    expect(newerVersion('2.1', '2.1.0')).toBe(false)
    expect(newerVersion('2.1.1', '2.1')).toBe(true)
  })
})
