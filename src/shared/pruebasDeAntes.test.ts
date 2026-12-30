import { describe, expect, it } from 'vitest'
import { againstBefore, failingTests, onlyOld, type CheckRun } from './pruebasDeAntes'

const failed = (failing: string[] | null, output = ''): CheckRun => ({ status: 'failed', failing, output })

describe('failingTests', () => {
  it.each([
    [' FAIL  src/a.test.ts > suma > con letras', 'src/a.test.ts > suma > con letras'],
    ['   \u001b[31m×\u001b[39m con letras 12ms', 'con letras'],
    ['  ✕ con letras (5 ms)', 'con letras'],
    ['not ok 3 - con letras', 'con letras'],
    ['FAILED tests/test_a.py::test_x - AssertionError: 1 != 2', 'tests/test_a.py::test_x'],
    ['--- FAIL: TestSuma (0.00s)', 'TestSuma'],
    ['test suma::letras ... FAILED', 'suma::letras']
  ])('lee %s', (line, name) => expect(failingTests(`algo\n${line}\nfin`)).toEqual([name]))
  it('sin nombres, null (y las cabeceras no son pruebas)', () => {
    expect(failingTests('Error: exit 1')).toBeNull()
    expect(failingTests('✖ failing tests:')).toBeNull()
  })
})

describe('againstBefore', () => {
  it('separa lo que ya fallaba de lo nuevo', () => {
    const c = againstBefore(failed(['a', 'b']), failed(['a', 'z']))
    expect(c).toEqual({ old: ['a'], fresh: ['b'] })
    expect(onlyOld(c)).toBe(false)
    expect(onlyOld(againstBefore(failed(['a']), failed(['a'])))).toBe(true)
  })
  it('si antes pasaban, todo es nuevo, aunque no haya nombres', () => {
    const c = againstBefore(failed(null), { status: 'passed', output: 'ok' })
    expect(c).toEqual({ old: [], fresh: [] })
    expect(onlyOld(c)).toBe(false)
  })
  it('no afirma nada sin pruebas de ello', () => {
    expect(againstBefore(failed(['a']), { status: 'unavailable', output: '' })).toBeNull()
    expect(againstBefore(failed(null), failed(['a']))).toBeNull()
    expect(againstBefore(failed(['a']), failed(null))).toBeNull()
    // A la copia le faltaba algo que no va en la instantánea (dist, .env…): ese rojo no es del código de antes.
    expect(againstBefore(failed(['a']), failed(['a'], "Error: Cannot find module './dist/x.js'"))).toBeNull()
  })
})
