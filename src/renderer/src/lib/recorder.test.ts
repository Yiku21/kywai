import { describe, expect, it } from 'vitest'
import { checkVoice } from './recorder'

const RATE = 16000
const tone = (seconds: number, amp: number) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => amp * Math.sin((2 * Math.PI * 220 * i) / RATE))

describe('nota de voz antes de enviarla', () => {
  it('no envía silencio (lo que hacía que Whisper escribiera «Subtítulos por la comunidad de Amara.org»)', () => {
    expect(() => checkVoice(new Float32Array(3 * RATE))).toThrow(expect.objectContaining({ name: 'SilentRecording' }))
    expect(() => checkVoice(tone(3, 0.001))).toThrow(expect.objectContaining({ name: 'SilentRecording' }))
  })

  it('no envía una nota de medio segundo', () => {
    expect(() => checkVoice(tone(0.3, 0.5))).toThrow(expect.objectContaining({ name: 'ShortRecording' }))
  })

  it('sube una voz floja y deja igual una normal', () => {
    const quiet = checkVoice(tone(2, 0.02))
    expect(Math.max(...quiet)).toBeCloseTo(0.4, 2) // ×20 como mucho
    const normal = tone(2, 0.8)
    expect(checkVoice(normal)).toBe(normal)
  })
})
