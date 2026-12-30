import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONTEXT_THRESHOLD, bigTextView, chunkText, indexText, issueLines, lineRange, loadBig, searchIndex, terms } from './contextMode'

/** Un registro de pruebas grande con un fallo en medio. */
function bigLog(): string {
  const lines: string[] = []
  for (let i = 0; i < 3000; i++) lines.push(`✓ src/modulo${i}.test.ts > pasa la prueba número ${i} (3 ms)`)
  lines.splice(1500, 0, 'FAIL src/pagos/cobro.test.ts > cobra con tarjeta caducada', 'AssertionError: expected 402 to be 200', '    at cobrarTarjeta (src/pagos/cobro.ts:88:11)')
  lines.push('Test Files  1 failed | 2999 passed')
  return lines.join('\n')
}

describe('Modo contexto', () => {
  it('parte en palabras sin tildes y separa camelCase', () => {
    expect(terms('connectionTimeoutError en Petición')).toEqual(['connection', 'timeout', 'error', 'en', 'peticion'])
  })

  it('trocea sin perder líneas', () => {
    const text = bigLog()
    const chunks = chunkText(text)
    expect(chunks[0].from).toBe(1)
    expect(chunks[chunks.length - 1].to).toBe(text.split('\n').length)
    for (let i = 1; i < chunks.length; i++) expect(chunks[i].from).toBe(chunks[i - 1].to + 1)
  })

  it('encuentra el trozo del fallo, también por un trozo de palabra', () => {
    const idx = indexText(bigLog())
    expect(searchIndex(idx, 'cobro tarjeta caducada')[0].text).toContain('FAIL src/pagos/cobro.test.ts')
    expect(searchIndex(idx, 'cobrarTarjeta')[0].text).toContain('cobro.ts:88')
    expect(searchIndex(idx, 'zzzqqq')).toEqual([])
  })

  it('saca las líneas de error sin repetirlas', () => {
    const issues = issueLines('ok\nError: x 1\nError: x 2\nwarning: algo\nbien')
    expect(issues).toEqual(['2: Error: x 1', '4: warning: algo'])
  })

  it('lo que ve el agente es mucho más pequeño que el archivo y trae el fallo y el final', () => {
    const text = bigLog()
    const idx = indexText(text)
    const view = bigTextView('salidas/pruebas.log', text, idx, '')
    expect(view.length).toBeLessThan(text.length / 20)
    expect(view).toContain('AssertionError: expected 402 to be 200')
    expect(view).toContain('Test Files  1 failed | 2999 passed')
  })

  it('pequeño pasa entero; grande se indexa; y da líneas concretas', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ctx-'))
    writeFileSync(join(dir, 'corto.txt'), 'hola\nmundo')
    expect(loadBig(join(dir, 'corto.txt'))).toEqual({ text: 'hola\nmundo', idx: null })
    writeFileSync(join(dir, 'largo.log'), bigLog())
    const big = loadBig(join(dir, 'largo.log'))
    expect(big.idx).not.toBeNull()
    expect(Buffer.byteLength(big.text)).toBeGreaterThan(CONTEXT_THRESHOLD)
    expect(lineRange('a\nb\nc\nd', 2, 3)).toBe('2: b\n3: c')
  })
})
