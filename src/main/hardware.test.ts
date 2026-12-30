import { describe, expect, it } from 'vitest'
import { detectHardware, parseNvidiaSmi, parseRadeon, parseVmStat } from './hardware'

describe('hardware de este equipo', () => {
  it('lee nvidia-smi y se queda con la tarjeta con más memoria', () => {
    expect(parseNvidiaSmi('NVIDIA GeForce RTX 3060, 12288\nNVIDIA GeForce GT 1030, 2048\n')).toEqual({ kind: 'nvidia', name: 'NVIDIA GeForce RTX 3060', vramGB: 12 })
    expect(parseNvidiaSmi('')).toBeUndefined()
    expect(parseNvidiaSmi('NVIDIA-SMI has failed')).toBeUndefined()
  })

  it('de las Radeon, solo las que usa Ollama y con su memoria de verdad', () => {
    const gb = (n: number): string => String(n * 1024 ** 3)
    expect(parseRadeon(`AMD Radeon(TM) Graphics|${gb(2)}\r\nAMD Radeon RX 9070 XT|${gb(16)}\r\n`)).toEqual({ kind: 'amd', name: 'AMD Radeon RX 9070 XT', vramGB: 16 })
    expect(parseRadeon(`AMD Radeon RX 580|${gb(8)}`)).toBeUndefined()
    expect(parseRadeon(`Intel(R) Arc(TM) A770|${gb(16)}`)).toBeUndefined()
    expect(parseRadeon('AMD Radeon RX 7800 XT|')).toBeUndefined()
    expect(parseRadeon('')).toBeUndefined()
  })

  it('cuenta la memoria y el disco', async () => {
    const h = await detectHardware()
    expect(h.ramGB).toBeGreaterThan(0)
    expect(h.cores).toBeGreaterThan(0)
  })

  it('en Mac cuenta como libre también lo que el sistema puede soltar', () => {
    const out = 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                 65536.\nPages active:              500000.\nPages inactive:            131072.\nPages speculative:          65536.\nPages purgeable:                0.\n'
    expect(parseVmStat(out)).toBe(4)
    expect(parseVmStat('')).toBeUndefined()
  })
})
