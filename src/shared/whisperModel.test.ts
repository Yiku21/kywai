import { describe, expect, it } from 'vitest'
import { WHISPER_SMALL, WHISPER_TURBO, pickWhisperModel } from './whisperModel'

const GB = 1024 ** 3

describe('pickWhisperModel', () => {
  it('usa turbo en equipos con memoria de sobra y small en los justos', () => {
    expect(pickWhisperModel(16 * GB)).toBe(WHISPER_TURBO)
    expect(pickWhisperModel(8 * GB)).toBe(WHISPER_SMALL)
  })
  it('respeta KYWAI_WHISPER si es un modelo válido', () => {
    expect(pickWhisperModel(32 * GB, 'small')).toBe('small')
    expect(pickWhisperModel(4 * GB, ' large-v3-turbo ')).toBe('large-v3-turbo')
  })
  it('ignora valores raros (nada de colar opciones en la orden)', () => {
    expect(pickWhisperModel(32 * GB, 'small --device cuda')).toBe(WHISPER_TURBO)
    expect(pickWhisperModel(4 * GB, '')).toBe(WHISPER_SMALL)
  })
})
