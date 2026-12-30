import { describe, expect, it } from 'vitest'
import { FLOATING_VIDEO_NAME, cleanBounds, floatingFeatures, isFloatingVideoOpen } from './floatingVideo'

describe('vídeo flotante', () => {
  it('solo reconoce su propia ventana en blanco', () => {
    expect(isFloatingVideoOpen('about:blank', FLOATING_VIDEO_NAME)).toBe(true)
    expect(isFloatingVideoOpen('', FLOATING_VIDEO_NAME)).toBe(true)
    expect(isFloatingVideoOpen('https://evil.example/', FLOATING_VIDEO_NAME)).toBe(false)
    expect(isFloatingVideoOpen('about:blank', 'otra')).toBe(false)
  })

  it('solo acepta un sitio guardado razonable', () => {
    expect(cleanBounds({ x: 10.4, y: -20, width: 640, height: 388 })).toEqual({ x: 10, y: -20, width: 640, height: 388 })
    expect(cleanBounds({ x: 0, y: 0, width: 10, height: 10 })).toBeNull()
    expect(cleanBounds({ x: 'a', y: 0, width: 640, height: 388 })).toBeNull()
    expect(cleanBounds(null)).toBeNull()
  })

  it('abre con el sitio recordado o con el tamaño de partida', () => {
    expect(floatingFeatures(null)).toBe('popup,width=480,height=298')
    expect(floatingFeatures({ x: 5, y: 6, width: 640, height: 388 })).toBe('popup,width=640,height=388,left=5,top=6')
  })
})
