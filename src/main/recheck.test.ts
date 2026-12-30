// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { markReviewerBroken, recheckLines, reviewBlockedReason, reviewerIsBroken, waitsForParts } from './orchestrator'

describe('segunda revisión de una tarea', () => {
  it('la primera vez no añade nada; después, lleva lo que se vio y qué cuenta como fallo', () => {
    expect(recheckLines()).toEqual([])
    const text = recheckLines({ byName: 'Codex', notes: 'a.js: suma mal' }).join('\n')
    expect(text).toContain('Codex vio estos fallos')
    expect(text).toContain('a.js: suma mal')
    expect(text).toContain('si falta algo que el usuario pidió')
  })
})

describe('un revisor cuya herramienta falla', () => {
  it('no se le pide otra revisión durante una hora', () => {
    markReviewerBroken('codex-x', 1000)
    expect(reviewerIsBroken('codex-x', 2000)).toBe(true)
    expect(reviewerIsBroken('codex-x', 1000 + 61 * 60_000)).toBe(false)
  })

  it('la caja de Codex en Windows no es un fallo de la tarea', () => {
    const out = { ok: true, text: 'VEREDICTO: FALLOS\nNo pude leer los archivos: CreateProcessAsUserW failed: 5' }
    expect(reviewBlockedReason(out as never)).toBeTruthy()
    expect(reviewBlockedReason({ ok: true, text: 'VEREDICTO: FALLOS\n- a.js: suma mal' } as never)).toBeUndefined()
  })
})

describe('partes que se hacen a la vez', () => {
  it('las pruebas de una parte esperan a que otra tarea las junte', () => {
    const join = { status: 'pending' as const, dependsOn: ['a', 'b'] }
    expect(waitsForParts({ id: 'a', dependsOn: [] }, [join])).toBe(true)
    expect(waitsForParts({ id: 'c', dependsOn: [] }, [join])).toBe(false)
    expect(waitsForParts({ id: 'a', dependsOn: [] }, [{ ...join, dependsOn: ['a'] }])).toBe(false)
    expect(waitsForParts({ id: 'a', dependsOn: [] }, [{ ...join, status: 'done' }])).toBe(false)
  })
})
