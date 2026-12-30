// La voz elegida para leer: la muestra ▶ no se disfraza con la de reserva, y al leer de verdad se avisa si no salió.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: { voice: string | null; strict: boolean; reserve: boolean }[] = []
let working = new Set<string>()
vi.mock('./api', () => ({
  api: {
    readAloud: async (_text: string, voice: string | null, opts?: { strict?: boolean; reserve?: boolean }) => {
      calls.push({ voice, strict: !!opts?.strict, reserve: !!opts?.reserve })
      if (opts?.strict && !working.has(voice ?? 'predeterminada')) throw new Error('No se pudo instalar Piper')
      return 'data:audio/mpeg;base64,AAAA'
    }
  }
}))

class FakeAudio {
  volume = 1
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  pause(): void {}
  play(): Promise<void> {
    setTimeout(() => this.onended?.(), 0)
    return Promise.resolve()
  }
}
;(globalThis as unknown as { Audio: unknown }).Audio = FakeAudio
URL.createObjectURL = () => 'blob:x'
URL.revokeObjectURL = () => undefined

const { readText, useReadAloud } = await import('./readAloud')

describe('voz para leer', () => {
  beforeEach(() => {
    calls.length = 0
    working = new Set(['piper-dave', 'predeterminada'])
    useReadAloud.getState().setVoice(null)
    useReadAloud.setState({ error: null, fallback: null })
  })

  it('la muestra de una voz que no sale da su error, sin leer con la de reserva', async () => {
    await readText('m', 'Hola, así te leeré.', 'piper-claudia', { sample: true })
    expect(calls).toEqual([{ voice: 'piper-claudia', strict: true, reserve: false }])
    expect(useReadAloud.getState().error).toContain('Piper')
  })

  it('al leer de verdad, si la voz no sale, lee con la de reserva y lo avisa', async () => {
    await readText('r1', 'Ya está el informe.', 'piper-claudia', { asked: true })
    expect(calls).toEqual([
      { voice: 'piper-claudia', strict: true, reserve: false },
      { voice: 'piper-claudia', strict: false, reserve: true }
    ])
    expect(useReadAloud.getState().fallback).toContain('Piper')
    calls.length = 0
    // La siguiente ya no lo vuelve a intentar con esa voz en esta sesión.
    await readText('r2', 'Otra respuesta.', 'piper-claudia', { asked: true })
    expect(calls).toEqual([{ voice: 'piper-claudia', strict: false, reserve: true }])
  })

  it('una voz que sí sale se lee con ella', async () => {
    await readText('r3', 'Hola.', 'piper-dave', { asked: true })
    expect(calls).toEqual([{ voice: 'piper-dave', strict: true, reserve: false }])
    expect(useReadAloud.getState().fallback).toBeNull()
  })

  it('si la voz predeterminada no sale, también se avisa', async () => {
    working.delete('predeterminada')
    await readText('r4', 'Hola.', null, { asked: true })
    expect(calls).toEqual([
      { voice: null, strict: true, reserve: false },
      { voice: null, strict: false, reserve: true }
    ])
    expect(useReadAloud.getState().fallback).toContain('Piper')
  })
})
