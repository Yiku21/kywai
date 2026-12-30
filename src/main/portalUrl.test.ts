import { describe, expect, it } from 'vitest'
import { portalUrlOk } from './portalUrl'

describe('portalUrlOk', () => {
  it('https siempre; http solo contra el propio PC y con KYWAI_COLAB_DEV=1', () => {
    expect(portalUrlOk('https://cuenta.test/api/voz', {})).toBe(true)
    expect(portalUrlOk('http://localhost:5000/api/voz', {})).toBe(false)
    expect(portalUrlOk('http://localhost:5000/api/voz', { KYWAI_COLAB_DEV: '1' })).toBe(true)
    expect(portalUrlOk('http://127.0.0.1:5000/api/voz', { KYWAI_COLAB_DEV: '1' })).toBe(true)
    expect(portalUrlOk('http://localhost.evil.test/api/voz', { KYWAI_COLAB_DEV: '1' })).toBe(false)
    expect(portalUrlOk('http://192.168.1.5:5000/api/voz', { KYWAI_COLAB_DEV: '1' })).toBe(false)
  })
})
