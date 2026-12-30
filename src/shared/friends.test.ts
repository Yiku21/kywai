import { describe, expect, it } from 'vitest'
import { VOICE_NOTE_PREFIX, voiceNoteSeconds } from './friends'

describe('notas de voz de amigos', () => {
  it('lee la duración que lleva el nombre del archivo', () => {
    expect(voiceNoteSeconds('nota-de-voz-20261127-183405-12s.webm')).toBe(12)
    expect(voiceNoteSeconds('nota-de-voz-20261127-183405-305s.m4a')).toBe(305)
    expect(voiceNoteSeconds('NOTA-DE-VOZ-1-4s.OGG')).toBe(4)
  })

  it('no confunde otros archivos con una nota de voz', () => {
    expect(voiceNoteSeconds('video-12s.webm')).toBeNull()
    expect(voiceNoteSeconds('nota-de-voz.webm')).toBeNull()
    expect(voiceNoteSeconds('nota-de-voz-20261127-12s.html5')).toBeNull()
    expect(VOICE_NOTE_PREFIX).toBe('nota-de-voz')
  })
})
