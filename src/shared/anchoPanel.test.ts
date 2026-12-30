import { describe, expect, it } from 'vitest'
import { PANEL_MIN, clampPanelWidth, readPanelWidth } from './anchoPanel'

describe('ancho del panel de hilos', () => {
  it('se queda entre el mínimo y el máximo', () => {
    expect(clampPanelWidth(100, 2000)).toBe(PANEL_MIN)
    expect(clampPanelWidth(500, 2000)).toBe(500)
    expect(clampPanelWidth(5000, 2000)).toBe(900)
  })
  it('no se come el chat en una ventana pequeña', () => {
    expect(clampPanelWidth(800, 1000)).toBe(700)
    expect(clampPanelWidth(800, 200)).toBe(PANEL_MIN)
  })
  it('lo guardado roto vuelve al de siempre', () => {
    expect(readPanelWidth(null, 300)).toBe(300)
    expect(readPanelWidth('abc', 300)).toBe(300)
    expect(readPanelWidth('-5', 420)).toBe(420)
    expect(readPanelWidth('512', 300)).toBe(512)
    expect(clampPanelWidth(NaN, 1000)).toBe(PANEL_MIN)
  })
})
