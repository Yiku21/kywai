import { describe, expect, it } from 'vitest'
import { parsePsLine, powershellUsable, SCRIPT } from './powershellCaliente'

describe('PowerShell caliente (Windows)', () => {
  it('lee las respuestas del proceso', () => {
    expect(parsePsLine('{"ready":true}')).toEqual({ ready: true })
    expect(parsePsLine('{"id":3,"out":"1440 900 2880"}')).toEqual({ id: 3, out: '1440 900 2880' })
    expect(parsePsLine('{"id":4,"error":"no"}')).toEqual({ id: 4, error: 'no' })
    expect(parsePsLine('ADVERTENCIA: algo')).toBeNull()
    expect(parsePsLine('{"id":"x","out":"1"}')).toBeNull()
  })

  it('solo en Windows', () => {
    expect(powershellUsable('win32', Date.now())).toBe(true)
    expect(powershellUsable('darwin', Date.now())).toBe(false)
  })

  it('prepara el C# y Windows Forms una sola vez, fuera del bucle de órdenes', () => {
    const loop = SCRIPT.indexOf('while ($true)')
    expect(SCRIPT.indexOf('Add-Type -Namespace')).toBeLessThan(loop)
    expect(SCRIPT.lastIndexOf('Add-Type')).toBeLessThan(loop)
    for (const op of ['capture', 'click', 'keys', 'cursor', 'open']) expect(SCRIPT).toContain(`'${op}'`)
  })
})
