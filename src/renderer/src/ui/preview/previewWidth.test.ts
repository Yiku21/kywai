import { afterEach, describe, expect, it } from 'vitest'
import { clampPreviewWidth, PREVIEW_CHAT_MIN, PREVIEW_MIN, readPreviewWidth, savePreviewWidth } from './previewWidth'

describe('ancho de la vista previa', () => {
  afterEach(() => localStorage.clear())

  it('no baja del mínimo ni deja el chat por debajo del suyo', () => {
    expect(clampPreviewWidth(100, 1000)).toBe(PREVIEW_MIN)
    expect(clampPreviewWidth(900, 1000)).toBe(1000 - PREVIEW_CHAT_MIN)
    expect(clampPreviewWidth(500.4, 1000)).toBe(500)
  })

  it('en un sitio muy pequeño manda el mínimo', () => {
    expect(clampPreviewWidth(500, 500)).toBe(PREVIEW_MIN)
  })

  it('se guarda y se recupera; null vuelve al automático', () => {
    expect(readPreviewWidth()).toBeNull()
    savePreviewWidth(480.6)
    expect(readPreviewWidth()).toBe(481)
    savePreviewWidth(null)
    expect(readPreviewWidth()).toBeNull()
  })

  it('ignora lo guardado que no vale', () => {
    localStorage.setItem('ai-cowork.previewWidth', '120')
    expect(readPreviewWidth()).toBeNull()
    localStorage.setItem('ai-cowork.previewWidth', 'abc')
    expect(readPreviewWidth()).toBeNull()
  })
})
