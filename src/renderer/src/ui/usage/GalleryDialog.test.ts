import { describe, expect, it } from 'vitest'
import { galleryTab } from './GalleryDialog'

describe('galleryTab', () => {
  it('reparte cada resultado en su pestaña', () => {
    expect(galleryTab({ name: 'index.html', kind: 'html' })).toBe('pages')
    expect(galleryTab({ name: 'flujo.mmd', kind: 'text' })).toBe('diagrams')
    expect(galleryTab({ name: 'logo.png', kind: 'image' })).toBe('media')
    expect(galleryTab({ name: 'demo.mp4', kind: 'other' })).toBe('media')
    expect(galleryTab({ name: 'informe.pdf', kind: 'other' })).toBe('docs')
    expect(galleryTab({ name: 'app.ts', kind: 'code' })).toBe('code')
    expect(galleryTab({ name: 'datos.bin', kind: 'other' })).toBeNull()
  })
})
