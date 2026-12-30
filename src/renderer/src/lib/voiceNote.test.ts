import { describe, expect, it } from 'vitest'
import { voiceNoteSeconds } from '@shared/friends'
import { pickFormat, voiceNoteName } from './voiceNote'

describe('voiceNote', () => {
  it('elige el primer formato que el navegador sabe grabar', () => {
    expect(pickFormat(() => true)).toEqual({ mime: 'audio/webm;codecs=opus', ext: 'webm' })
    expect(pickFormat((m) => m.startsWith('audio/ogg'))).toEqual({ mime: 'audio/ogg;codecs=opus', ext: 'ogg' })
    expect(pickFormat((m) => m === 'audio/mp4')).toEqual({ mime: 'audio/mp4', ext: 'm4a' })
    expect(pickFormat(() => false)).toBeNull()
  })

  it('pone la fecha y la duración en el nombre, y la duración se vuelve a leer', () => {
    const name = voiceNoteName(12.4, 'webm', new Date(2026, 10, 27, 18, 34, 5))
    expect(name).toBe('nota-de-voz-20261127-183405-12s.webm')
    expect(voiceNoteSeconds(name)).toBe(12)
    expect(voiceNoteName(0.2, 'ogg', new Date(2026, 0, 2, 3, 4, 5))).toBe('nota-de-voz-20260102-030405-1s.ogg')
  })
})
