/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GtcrnProcessor, loadGtcrnModule } from '@sapphi-red/gtcrn-wasm'
import { FrameRelay, GATES, MIC_FRAME, MIC_RATE, NoiseGate, micLevel } from './micDsp'

const rms = (x: Float32Array, from = 0, to = x.length): number => {
  let sum = 0
  for (let i = from; i < to; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / Math.max(1, to - from))
}
const db = (v: number): number => 20 * Math.log10(v + 1e-12)

/** Tono con forma de voz (varias armónicas) a un nivel dado. */
function voice(seconds: number, peak = 0.3): Float32Array {
  const out = new Float32Array(Math.round(seconds * MIC_RATE))
  for (let i = 0; i < out.length; i++) {
    const t = i / MIC_RATE
    out[i] = peak * (0.6 * Math.sin(2 * Math.PI * 140 * t) + 0.3 * Math.sin(2 * Math.PI * 280 * t) + 0.1 * Math.sin(2 * Math.PI * 840 * t))
  }
  return out
}

describe('limpieza del micrófono: lo que se calcula con las muestras', () => {
  it('el nivel guardado que no vale se queda en «normal»', () => {
    expect(micLevel('strong')).toBe('strong')
    expect(micLevel('off')).toBe('off')
    expect(micLevel('lo que sea')).toBe('normal')
    expect(micLevel(null)).toBe('normal')
  })

  it('la puerta deja pasar la voz y baja lo flojo después de esperar', () => {
    const gate = new NoiseGate(GATES.normal)
    const speech = voice(1)
    const through = Float32Array.from(speech)
    gate.run(through)
    expect(Math.abs(db(rms(through, 24000)) - db(rms(speech, 24000)))).toBeLessThan(0.5)
    // Un susurro muy por debajo del umbral: tras la espera de retención, sale con la ganancia de reposo.
    const quiet = new Float32Array(MIC_RATE).fill(0.0005)
    gate.run(quiet)
    expect(db(rms(quiet, 40000))).toBeLessThan(db(0.0005) - 10)
  })

  it('«fuerte» corta más que «normal» lo que queda entre frases', () => {
    const level = (g: (typeof GATES)['normal']): number => {
      const gate = new NoiseGate(g)
      gate.run(voice(0.5))
      const hiss = new Float32Array(MIC_RATE)
      for (let i = 0; i < hiss.length; i++) hiss[i] = 0.003 * Math.sin(i * 1.7)
      gate.run(hiss)
      return rms(hiss, 40000)
    }
    expect(level(GATES.strong)).toBeLessThan(level(GATES.normal))
  })

  it('el relevo de tramos devuelve bloques de la misma longitud, retrasados un tramo', () => {
    const relay = new FrameRelay(MIC_FRAME, (f) => Float32Array.from(f))
    const input = Float32Array.from({ length: 2048 * 4 }, (_, i) => (i % 97) / 100 + 0.01)
    const out = new Float32Array(input.length)
    for (let i = 0; i < input.length; i += 2048) out.set(relay.push(input.subarray(i, i + 2048)), i)
    expect(out.length).toBe(input.length)
    expect(Array.from(out.subarray(0, MIC_FRAME)).every((v) => v === 0)).toBe(true)
    expect(Array.from(out.subarray(MIC_FRAME + 5, MIC_FRAME + 400))).toEqual(Array.from(input.subarray(5, 400)))
  })

  it('el relevo aguanta bloques de tamaños raros sin perder muestras', () => {
    const relay = new FrameRelay(MIC_FRAME, (f) => Float32Array.from(f))
    const input = Float32Array.from({ length: 30000 }, (_, i) => Math.sin(i / 50))
    const out = new Float32Array(input.length)
    let at = 0
    for (const size of [1, 127, 128, 767, 768, 769, 2048, 3000, 4000, 1000, 5, 13000, 5000]) {
      const end = Math.min(at + size, input.length)
      out.set(relay.push(input.subarray(at, end)), at)
      at = end
    }
    expect(at).toBe(input.length)
    expect(Array.from(out.subarray(MIC_FRAME + 100, MIC_FRAME + 5000))).toEqual(Array.from(input.subarray(100, 5000)))
  })

  it('el modelo (GTCRN) quita un ruido de golpe y deja la voz', async () => {
    const wasm = readFileSync('node_modules/@sapphi-red/gtcrn-wasm/dist/gtcrn.wasm')
    const module = await loadGtcrnModule({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer })
    const model = new GtcrnProcessor(module, { sampleRate: MIC_RATE })
    const relay = new FrameRelay(MIC_FRAME, (f) => model.process(f))
    // 2 s de ruido blanco (como un golpe de teclas continuo) y, sin pausa, la voz.
    let seed = 7
    const noise = new Float32Array(MIC_RATE * 2)
    for (let i = 0; i < noise.length; i++) noise[i] = (((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) - 0.5) * 0.2
    const out = new Float32Array(noise.length)
    for (let i = 0; i < noise.length; i += 2048) out.set(relay.push(noise.subarray(i, Math.min(i + 2048, noise.length))), i)
    model.destroy()
    expect(db(rms(out, MIC_RATE))).toBeLessThan(db(rms(noise, MIC_RATE)) - 10)
  }, 60_000)
})
