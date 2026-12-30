import { describe, expect, it } from 'vitest'
import { DexterError, dexterFailOf, dexterRequirements, dexterSupported, parseDexterLine, pointerOrder } from './dexter'

describe('Dexter en Manos libres', () => {
  it('la orden va en inglés, con el gesto delante y sin repetir el verbo', () => {
    expect(pointerOrder('the "Send" button')).toBe('Click the "Send" button')
    expect(pointerOrder('Click the "Send" button.')).toBe('Click the "Send" button')
    expect(pointerOrder('the file "notas.txt"', 'izquierdo', true)).toBe('Double-click the file "notas.txt"')
    expect(pointerOrder('  the   tab  ', 'derecho')).toBe('Right-click the tab')
  })

  it('lee las respuestas del cliente y se salta lo demás', () => {
    expect(parseDexterLine('{"ready": true}')).toEqual({ ready: true })
    expect(parseDexterLine('{"id": 3, "ok": true, "ms": 1200}')).toEqual({ id: 3, ok: true, ms: 1200 })
    expect(parseDexterLine('{"id": 4, "error": "x", "tipo": "persona"}')).toEqual({ id: 4, error: 'x', tipo: 'persona' })
    expect(parseDexterLine('{"id": 5, "error": "x", "tipo": "raro"}')).toEqual({ id: 5, error: 'x', tipo: 'fallo' })
    expect(parseDexterLine('Downloading cpython-3.13 (20.1MiB)')).toBeNull()
    expect(parseDexterLine('{"fatal": "No module named dexter_client"}')).toEqual({ fatal: 'No module named dexter_client' })
  })

  it('el tipo de fallo llega también como texto desde el PC', () => {
    const e = new DexterError('ocupado', 'no hay plaza')
    expect(dexterFailOf(e)).toBe('ocupado')
    expect(dexterFailOf(new Error(e.message))).toBe('ocupado')
    expect(dexterFailOf(new Error('otra cosa'))).toBeNull()
  })

  it('solo Windows x64 y Mac, con el adaptador de cada uno', () => {
    expect(dexterSupported('win32', 'x64')).toBe(true)
    expect(dexterSupported('win32', 'arm64')).toBe(false)
    expect(dexterSupported('darwin', 'arm64')).toBe(true)
    expect(dexterSupported('linux', 'x64')).toBe(false)
    expect(dexterRequirements('win32').at(-1)).toMatch(/^dexter-adapter-windows @ https:\/\/github\.com\/Steelman-Labs\/dexter\/releases\/download\/v0\.1\.2\/dexter_adapter_windows-0\.1\.2-py3-none-any\.whl$/)
    expect(dexterRequirements('darwin').at(-1)).toContain('dexter_adapter_mac-0.1.2')
  })
})
