import { afterEach, describe, expect, it, vi } from 'vitest'
import { forceFrameSymbols, hexOf, keepFrameSymbols, symbolFor } from './windowFrame'

describe('símbolos de los botones de ventana', () => {
  afterEach(() => {
    delete (window as unknown as { coworkFrame?: unknown }).coworkFrame
    vi.useRealTimers()
  })

  it('entiende los colores de la cabecera', () => {
    expect(hexOf('rgb(6, 10, 18)')).toBe('#060a12')
    expect(hexOf('rgba(233, 227, 214, 1)')).toBe('#e9e3d6')
    expect(hexOf('#ABC')).toBe('#aabbcc')
    expect(hexOf('rgba(0, 0, 0, 0)')).toBeNull()
    expect(hexOf('transparent')).toBeNull()
  })

  it('símbolos claros en fondo oscuro y oscuros en fondo claro', () => {
    expect(symbolFor('#060a12')).toBe('#eef1f7')
    expect(symbolFor('#e9e3d6')).toBe('#1b1d22')
  })

  it('sin la app de escritorio no hace nada', () => {
    const header = document.createElement('header')
    expect(() => keepFrameSymbols(header)()).not.toThrow()
  })

  it('avisa del color de los símbolos, lo cambia con el tema y lo fija bajo una pantalla oscura', async () => {
    vi.useFakeTimers()
    const setSymbols = vi.fn()
    ;(window as unknown as { coworkFrame: unknown }).coworkFrame = { platform: 'win', setSymbols }
    const header = document.createElement('header')
    document.body.appendChild(header)
    header.style.backgroundColor = 'rgb(6, 10, 18)'
    const stop = keepFrameSymbols(header)
    expect(setSymbols).toHaveBeenLastCalledWith('#eef1f7')
    header.style.backgroundColor = 'rgb(233, 227, 214)'
    document.documentElement.dataset['theme'] = 'claro-prueba'
    await Promise.resolve()
    vi.advanceTimersByTime(400)
    expect(setSymbols).toHaveBeenLastCalledWith('#1b1d22')
    // Video/Imagen/Música cubre la cabecera con su pantalla oscura: símbolos claros mientras esté abierta.
    const release = forceFrameSymbols('#eef1f7')
    expect(setSymbols).toHaveBeenLastCalledWith('#eef1f7')
    release()
    expect(setSymbols).toHaveBeenLastCalledWith('#1b1d22')
    stop()
    header.remove()
    delete document.documentElement.dataset['theme']
  })
})
