import { describe, expect, it } from 'vitest'
import { parseSips, parseSize, screenAccessScript } from './pantallaSO'
import { macLayerScript } from './pantallaEncimaMac'

describe('Pantalla sin Electron (kywai 2.0)', () => {
  it('lee el tamaño «ancho alto»', () => {
    expect(parseSize('1440 900\n')).toEqual({ width: 1440, height: 900 })
    expect(parseSize('nada')).toBeNull()
    expect(parseSize('0 900')).toBeNull()
  })

  it('lee sips aunque la ruta lleve números', () => {
    const out = '/var/folders/x1/kywai-captura-a9B3/pantalla.png\n  pixelWidth: 2880\n  pixelHeight: 1800\n'
    expect(parseSips(out)).toEqual({ width: 2880, height: 1800 })
    expect(parseSips('/tmp/123/pantalla.png\n')).toBeNull()
  })

  it('enlaza las funciones de permiso de pantalla que JXA no trae', () => {
    expect(screenAccessScript(false)).toContain("ObjC.bindFunction('CGPreflightScreenCaptureAccess', ['bool', []])")
    expect(screenAccessScript(true)).toContain("$.CGRequestScreenCaptureAccess()")
  })

  it('la capa del Mac lee las órdenes del archivo y no tapa los clics', () => {
    const js = macLayerScript('/tmp/kywai-capa-1/ordenes.json')
    expect(js).toContain('"/tmp/kywai-capa-1/ordenes.json"')
    expect(js).toContain('setIgnoresMouseEvents(true)')
    expect(macLayerScript('/tmp/o.json', '/tmp/logo.png')).toContain("o.kind === 'escucha'")
  })

  it('la capa del Mac pinta el cursor del agente y la píldora de estado (Manos libres)', () => {
    const js = macLayerScript('/tmp/o.json', '/tmp/logo.png', '/tmp/cursor.png')
    expect(js).toContain('"/tmp/cursor.png"')
    expect(js).toContain("o.kind === 'cursor'")
    expect(js).toContain("o.kind === 'estado'")
    // Es JavaScript válido (osascript lo rechazaría entero por un solo error).
    expect(() => new Function(js)).not.toThrow()
  })
})
