import { describe, expect, it } from 'vitest'
import { fallosDeRegistro, noArranco, trabajoDeActions } from './diagnosticoCi'

const con = (...l: string[]): string => l.map((x) => `Pruebas\tPaso\t2026-12-27T20:45:00.0000000Z ${x}`).join('\n')
const REPO = 'yo/repo'

describe('qué falló en una comprobación, de su registro', () => {
  it('saca el error de tipos con su archivo y su línea', () => {
    expect(fallosDeRegistro(con("##[error]src/main/cleanPage.ts(40,53): error TS2304: Cannot find name 'Document'.", '##[error]Process completed with exit code 1.'), REPO)).toEqual([
      { texto: "error TS2304: Cannot find name 'Document'.", donde: 'src/main/cleanPage.ts:40' }
    ])
  })

  it('saca la prueba que falla y no el ruido con «Error» de las que pasan', () => {
    const r = con(
      '\x1b[22m\x1b[39m[cowork] la tarea no pudo empezar Error: herramientas rotas',
      ' FAIL  src/a.test.ts > cuentas > suma dos',
      'AssertionError: expected 3 to be 4',
      '##[error]AssertionError: expected 3 to be 4',
      '##[error]Process completed with exit code 1.'
    )
    expect(fallosDeRegistro(r, REPO)).toEqual([{ texto: 'suma dos: AssertionError: expected 3 to be 4', donde: 'src/a.test.ts' }])
  })

  it('entiende las pruebas de Node, pytest, Gradle, Go y Rust, con la ruta desde el repositorio', () => {
    expect(fallosDeRegistro(con('ok 1 - abre', 'not ok 2 - el logo se pulsa', '  ---', "  location: '/Users/x/_work/repo/repo/e2e/app.mjs:62:1'", "  error: 'Timeout 30000ms exceeded.'"), REPO)).toEqual([{ texto: 'el logo se pulsa: Timeout 30000ms exceeded.', donde: 'e2e/app.mjs:62' }])
    expect(fallosDeRegistro(con("FAILED tests/test_a.py::test_uno - KeyError: 'x'"), REPO)).toEqual([{ texto: "test_uno: KeyError: 'x'", donde: 'tests/test_a.py' }])
    expect(fallosDeRegistro(con('I18nTest > everyText FAILED', '    java.lang.AssertionError at I18nTest.kt:38'), REPO)).toEqual([{ texto: 'everyText: java.lang.AssertionError', donde: 'I18nTest.kt:38' }])
    expect(fallosDeRegistro(con('--- FAIL: TestSuma (0.00s)', '    suma_test.go:9: got 3'), REPO)).toEqual([{ texto: 'TestSuma: got 3', donde: 'suma_test.go:9' }])
    expect(fallosDeRegistro(con('error[E0425]: cannot find value `x`', '  --> src/main.rs:4:5'), REPO)).toEqual([{ texto: 'error[E0425]: cannot find value `x`', donde: 'src/main.rs:4' }])
  })

  it('si no lo reconoce, da la última línea con un error; y nunca más de tres ni sin recortar', () => {
    expect(fallosDeRegistro(con('light.exe : error LGHT0216 : Fatal', '##[error]Process completed with exit code 1.'), REPO)).toEqual([{ texto: 'light.exe : error LGHT0216 : Fatal' }])
    expect(fallosDeRegistro(con('todo bien', '##[error]Process completed with exit code 1.'), REPO)).toEqual([])
    const muchos = fallosDeRegistro(con(...[1, 2, 3, 4, 5].map((n) => `src/a.ts(${n},1): error TS1: ${'x'.repeat(400)}`)), REPO)
    expect(muchos).toHaveLength(3)
    expect(muchos[0]!.texto.length).toBeLessThanOrEqual(220)
  })

  it('reconoce el trabajo de GitHub Actions y el que no llegó a arrancar', () => {
    expect(trabajoDeActions('https://github.com/yo/repo/actions/runs/5/job/77')).toBe('77')
    expect(trabajoDeActions('https://otro.example/actions/runs/5/job/77')).toBeNull()
    expect(noArranco('The job was not started because recent account payments have failed')).toBe(true)
  })
})
