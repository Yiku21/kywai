import { describe, expect, it } from 'vitest'
import { DEFAULT_PTT_KEY, isPttDown, isPttUp, keyFromCode, liveListenMode, parsePttKey, pttKey, pttKeyFromEvent, pttKeyLabel } from './pushToTalk'

const ev = (code: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods
})

describe('pulsar para hablar', () => {
  it('modo: micrófono abierto salvo que se elija pulsar para hablar', () => {
    expect(liveListenMode('ptt')).toBe('ptt')
    expect(liveListenMode(null)).toBe('open')
    expect(liveListenMode('otra cosa')).toBe('open')
  })

  it('nombres de tecla que no dependen de la distribución del teclado', () => {
    expect(keyFromCode('KeyK')).toBe('K')
    expect(keyFromCode('Digit5')).toBe('5')
    expect(keyFromCode('F8')).toBe('F8')
    expect(keyFromCode('ArrowUp')).toBe('Up')
    expect(keyFromCode('ShiftLeft')).toBeNull()
  })

  it('una letra sola no vale (escribiría en el chat); con Ctrl, Alt o Mayús sí, y las de función solas también', () => {
    expect(parsePttKey('K')).toBeNull()
    expect(parsePttKey('Space')).toBeNull()
    expect(parsePttKey('F8')).toEqual({ ctrl: false, alt: false, shift: false, meta: false, key: 'F8' })
    expect(parsePttKey('Control+Shift+k')?.key).toBe('K')
    expect(parsePttKey('Control+Shift')).toBeNull()
    expect(parsePttKey('Control+K+J')).toBeNull()
    expect(pttKey('basura')).toBe(DEFAULT_PTT_KEY)
    expect(pttKey('Shift+Control+K')).toBe('Control+Shift+K')
  })

  it('elegir la tecla pulsándola', () => {
    expect(pttKeyFromEvent(ev('F9'))).toBe('F9')
    expect(pttKeyFromEvent(ev('KeyK', { ctrlKey: true, shiftKey: true }))).toBe('Control+Shift+K')
    expect(pttKeyFromEvent(ev('KeyK'))).toBeNull()
    expect(pttKeyFromEvent(ev('ControlLeft', { ctrlKey: true }))).toBeNull()
    expect(pttKeyFromEvent(ev('Space', { altKey: true }))).toBe('Alt+Space')
  })

  it('pulsar con exactamente esa combinación; soltar la tecla o una de la combinación termina', () => {
    expect(isPttDown(ev('F8'), 'F8')).toBe(true)
    expect(isPttDown(ev('F8', { ctrlKey: true }), 'F8')).toBe(false)
    expect(isPttDown(ev('KeyK', { ctrlKey: true, shiftKey: true }), 'Control+Shift+K')).toBe(true)
    expect(isPttDown(ev('KeyK', { ctrlKey: true }), 'Control+Shift+K')).toBe(false)
    expect(isPttUp('KeyK', 'Control+Shift+K')).toBe(true)
    expect(isPttUp('ShiftRight', 'Control+Shift+K')).toBe(true)
    expect(isPttUp('AltLeft', 'Control+Shift+K')).toBe(false)
    expect(isPttUp('F7', 'F8')).toBe(false)
  })

  it('cómo se enseña la tecla', () => {
    expect(pttKeyLabel('Control+Shift+K', false, { shift: 'Mayús', space: 'Espacio' })).toBe('Ctrl + Mayús + K')
    expect(pttKeyLabel('Control+Alt+Space', true)).toBe('⌃ ⌥ Space')
    expect(pttKeyLabel('F8', false)).toBe('F8')
  })
})
