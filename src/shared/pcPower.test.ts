import { describe, expect, it } from 'vitest'
import { blendSeconds, estimateSeconds, finishSeconds, pcLabel, pcVerdict } from './pcPower'
import type { HardwareInfo } from './modelAdvisor'

const nvidia: HardwareInfo = { platform: 'win32', arch: 'x64', cpu: 'AMD Ryzen 7 7700X', cores: 16, ramGB: 32, gpu: { kind: 'nvidia', name: 'RTX 4070', vramGB: 12 } }
const m4: HardwareInfo = { platform: 'darwin', arch: 'arm64', cpu: 'Apple M4', cores: 10, ramGB: 16, gpu: { kind: 'apple', name: 'Apple M4' } }
const laptop: HardwareInfo = { platform: 'linux', arch: 'x64', cpu: 'Intel Core i5', cores: 8, ramGB: 8 }

describe('potencia de cada equipo', () => {
  it('cualquier equipo puede trabajar: sin tarjeta gráfica solo tarda más', () => {
    expect(estimateSeconds(laptop, 'imagen')).toBeGreaterThan(estimateSeconds(m4, 'imagen'))
    expect(estimateSeconds(m4, 'imagen')).toBeGreaterThan(estimateSeconds(nvidia, 'imagen'))
    expect(Number.isFinite(estimateSeconds(undefined, 'video'))).toBe(true)
    expect(pcVerdict(laptop)).not.toMatch(/no sirve/)
  })

  it('molesta menos usar el equipo libre que el que tienes delante', () => {
    const a = { id: 'a', name: 'A', hardware: m4, pending: 0, idleSec: 5 }
    const b = { id: 'b', name: 'B', hardware: m4, pending: 0, idleSec: 900 }
    expect(finishSeconds(a, 'video')).toBeGreaterThan(finishSeconds(b, 'video'))
  })

  it('la media sigue a lo último', () => {
    expect(blendSeconds(undefined, 20)).toBe(20)
    expect(blendSeconds(20, 10)).toBe(16)
    expect(blendSeconds(20, 0)).toBe(20)
  })

  it('nombra el equipo por lo que tiene', () => {
    expect(pcLabel(m4)).toBe('Apple M4 · 16 GB')
    expect(pcLabel(nvidia)).toBe('AMD Ryzen 7 7700X · 32 GB · RTX 4070 12 GB')
    expect(pcVerdict(nvidia)).toBe('Rápido para imágenes y vídeo')
  })
})
