import { describe, expect, it } from 'vitest'
import { dropWhisperPhantoms, isWhisperPhantom } from './whisperPhantoms'

describe('frases fantasma de Whisper', () => {
  it('quita los créditos de Amara.org (lo que salía con una nota de voz en silencio)', () => {
    expect(dropWhisperPhantoms('Subtítulos por la comunidad de Amara.org')).toBe('')
    expect(dropWhisperPhantoms('Subtítulos realizados por la comunidad de Amara.org')).toBe('')
    expect(dropWhisperPhantoms(' Sous-titres réalisés para la communauté d\'Amara.org ')).toBe('')
    expect(dropWhisperPhantoms('Subtitles by the Amara.org community')).toBe('')
    expect(dropWhisperPhantoms('字幕由Amara.org社区提供')).toBe('')
  })

  it('quita las despedidas de vídeo y las marcas de sonido', () => {
    expect(dropWhisperPhantoms('¡Gracias por ver el vídeo!')).toBe('')
    expect(dropWhisperPhantoms('Suscríbete al canal.')).toBe('')
    expect(dropWhisperPhantoms('Thank you for watching.')).toBe('')
    expect(dropWhisperPhantoms('[Música]')).toBe('')
    expect(dropWhisperPhantoms('...')).toBe('')
  })

  it('deja lo que dijo el usuario aunque Whisper añada un fantasma al final', () => {
    expect(dropWhisperPhantoms('Revisa el informe de ventas. Subtítulos realizados por la comunidad de Amara.org')).toBe('Revisa el informe de ventas.')
  })

  it('no toca frases normales', () => {
    const said = 'Hola, haz un vídeo sobre los subtítulos de la serie y dime gracias cuando acabes.'
    expect(dropWhisperPhantoms(said)).toBe(said)
    expect(dropWhisperPhantoms('Gracias.')).toBe('Gracias.')
    expect(isWhisperPhantom('Pon subtítulos al vídeo')).toBe(false)
    expect(isWhisperPhantom('Subtítulos de la serie: tradúcelos al inglés')).toBe(false)
    expect(isWhisperPhantom('Gracias por ver el informe tan rápido')).toBe(false)
  })
})
