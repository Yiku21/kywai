import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVoiceDetector, VAD_FRAME, voiceDetector, VOICE_ON } from './detectorVoz'

const file = readFileSync(resolve(__dirname, 'silero-vad-16k.bin'))
const weights = new Float32Array(new Uint8Array(file).buffer)

/** Una «a» sintética: pulsos de la garganta (unos 120 Hz) por tres resonancias, subiendo y bajando. */
function vowel(frames: number): Float32Array {
  const tubes = [
    [730, 90],
    [1090, 110],
    [2440, 170]
  ].map(([f, width]) => {
    const r = Math.exp((-Math.PI * width) / 16000)
    return [2 * r * Math.cos((2 * Math.PI * f) / 16000), -r * r, 0, 0]
  })
  let phase = 0
  return Float32Array.from({ length: frames * VAD_FRAME }, (_, i) => {
    phase += (120 + 15 * Math.sin(i / 2600)) / 16000
    const pulse = phase >= 1 ? 1 : 0
    phase -= pulse
    let sum = 0
    for (const c of tubes) {
      const y = pulse + c[0] * c[2] + c[1] * c[3]
      c[3] = c[2]
      c[2] = y
      sum += y
    }
    return sum * 0.03 * (0.55 + 0.45 * Math.sin(i / 1300))
  })
}

const frame = (x: Float32Array, i: number): Float32Array => x.slice(i * VAD_FRAME, (i + 1) * VAD_FRAME)

afterEach(() => vi.unstubAllGlobals())

describe('detector de voz (Silero VAD)', () => {
  it('da lo mismo que el modelo oficial', () => {
    const detect = createVoiceDetector(weights)
    const x = vowel(40)
    const got = Array.from({ length: 40 }, (_, i) => detect(frame(x, i)))
    // Sacado de silero_vad_16k_op15.onnx con onnxruntime, con la misma señal.
    const official = [
      0.98, 0.983, 0.986, 0.975, 0.947, 0.913, 0.939, 0.928, 0.924, 0.952, 0.945, 0.903, 0.821, 0.873, 0.847, 0.777, 0.605, 0.422, 0.264, 0.544, 0.346, 0.506,
      0.432, 0.265, 0.246, 0.219, 0.226, 0.172, 0.176, 0.175, 0.091, 0.06, 0.054, 0.06, 0.045, 0.052, 0.056, 0.029, 0.052, 0.054
    ]
    got.forEach((p, i) => expect(p).toBeCloseTo(official[i], 2))
  })

  it('un ruido fuerte y seguido no es una voz', () => {
    const detect = createVoiceDetector(weights)
    let seed = 1
    const noise = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6
    for (let i = 0; i < 60; i++) expect(detect(Float32Array.from({ length: VAD_FRAME }, noise))).toBeLessThan(VOICE_ON)
  })

  it('da igual el tamaño de los trozos que lleguen del micrófono', () => {
    const x = vowel(8)
    const whole = createVoiceDetector(weights)
    const split = createVoiceDetector(weights)
    const a = whole(x)
    let b = 0
    for (let i = 0; i < x.length; i += 300) b = split(x.subarray(i, i + 300))
    expect(b).toBe(a)
  })

  it('un modelo cortado no se usa', () => {
    expect(() => createVoiceDetector(weights.slice(1))).toThrow()
  })

  it('si el modelo no llega, no contesta y lo vuelve a intentar la próxima vez', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    const broken = voiceDetector()
    await new Promise((r) => setTimeout(r, 0))
    expect(broken(vowel(1))).toBeUndefined()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => weights.slice().buffer }))
    const good = voiceDetector()
    await new Promise((r) => setTimeout(r, 0))
    expect(good(vowel(1))).toBeGreaterThan(VOICE_ON)
    warn.mockRestore()
  })
})
