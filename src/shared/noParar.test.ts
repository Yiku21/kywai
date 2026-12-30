import { describe, expect, it } from 'vitest'
import { LoopWatch, SAME_FAIL_LIMIT, SAME_STEP_LIMIT } from './bucles'
import { hasRoom, wontLast } from './cuotaAntes'
import { announcesWork, stoppedHalfway } from './noParar'

describe('announcesWork', () => {
  it.each(['He leído los archivos.\n\nAhora voy a pasar las pruebas.', 'Listo. Paso a corregir el formulario:', 'Let me check the tests.', "Next, I'll update the config.", '**Voy a revisar el menú**'])('sigue: %s', (t) =>
    expect(announcesWork(t)).toBe(true)
  )
  it.each([
    'He cambiado el formulario y las pruebas pasan.',
    'Si quieres, voy a cambiar también el pie.',
    'Voy a esperar a que acabe la compilación.',
    'Voy a seguir cuando me digas el nombre.',
    '¿Quieres que siga? Voy a dejarlo así.',
    'Let me know if you need anything else.',
    'El usuario dijo «voy a venderlo» y lo cambié.',
    ''
  ])('acaba: %s', (t) => expect(announcesWork(t)).toBe(false))
})

describe('stoppedHalfway', () => {
  it('mira el plan solo si de verdad quedaba bastante', () => {
    expect(stoppedHalfway('Hecho.', 0.4)).toBe('plan')
    expect(stoppedHalfway('Hecho.', 0.8)).toBeNull()
    expect(stoppedHalfway('Hecho.', 0)).toBeNull()
    expect(stoppedHalfway('Hecho.', undefined)).toBeNull()
    expect(stoppedHalfway('¿Qué color prefieres?', 0.4)).toBeNull()
  })
})

describe('LoopWatch', () => {
  let n = 0
  const run = (w: LoopWatch, body: string, ok: boolean, output = 'Error: x'): string | null => {
    const id = `c${++n}`
    return w.see({ type: 'tool', id, tool: 'command', title: 'Ejecutando', body }) ?? w.see({ type: 'result', id, ok, output })
  }
  it('la misma orden que falla igual, aunque cambien los tiempos y haga otras cosas en medio', () => {
    const w = new LoopWatch()
    for (let i = 1; i < SAME_FAIL_LIMIT; i++) {
      expect(run(w, 'npm test', false, `falla en ${i * 7} ms`)).toBeNull()
      expect(run(w, `ls ${i}`, true)).toBeNull()
    }
    expect(run(w, 'npm test', false, 'falla en 99 ms')).toBe('npm test')
  })
  it('arreglar y volver a probar no es un bucle', () => {
    const w = new LoopWatch()
    for (const o of ['fallan a, b y c', 'fallan b y c', 'falla c', 'falla d', 'falla e', 'falla f']) expect(run(w, 'npm test', false, o)).toBeNull()
  })
  it('el mismo paso sin nada en medio; esperar a algo no cuenta', () => {
    const w = new LoopWatch()
    for (let i = 1; i < SAME_STEP_LIMIT; i++) expect(run(w, 'cat a.txt', true)).toBeNull()
    expect(run(w, 'cat a.txt', true)).toBe('cat a.txt')
    const v = new LoopWatch()
    for (let i = 0; i < 20; i++) expect(run(v, 'gh run view 12', false)).toBeNull()
  })
})

describe('cuota antes de empezar', () => {
  const now = 1_000_000
  it('se mueve si no va a llegar y no se renueva ya', () => {
    expect(wontLast({ pct: 4 }, 10, false, now)).toBe(true)
    expect(wontLast({ pct: 4, resetsAt: now + 5 * 60_000 }, 10, false, now)).toBe(false)
    expect(wontLast({ pct: 4 }, 10, true, now)).toBe(false)
    expect(wontLast({ pct: 40 }, 10, false, now)).toBe(false)
    expect(wontLast({ pct: null }, 10, false, now)).toBe(false)
    expect(wontLast({ pct: 0, unlimited: true }, 10, false, now)).toBe(false)
  })
  it('solo a quien le sobra', () => {
    expect(hasRoom({ pct: 60 }, 20)).toBe(true)
    expect(hasRoom({ pct: 25 }, 20)).toBe(false)
    expect(hasRoom({ pct: null }, 20)).toBe(false)
  })
})
