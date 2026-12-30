import { describe, expect, it } from 'vitest'
import type { TraceEntry } from './types'
import { MANY_STEPS, traceProblems } from './traceProblems'

let n = 0
const tool = (tool: TraceEntry['tool'], body: string, ok?: boolean): TraceEntry => ({ id: `e${++n}`, ts: n, kind: 'tool', tool, title: body, body, ok })
const note = (title: string): TraceEntry => ({ id: `e${++n}`, ts: n, kind: 'note', title })
const text = (body: string): TraceEntry => ({ id: `e${++n}`, ts: n, kind: 'text', title: body.slice(0, 40), body })
const ids = (e: TraceEntry[]): string[] => traceProblems(e).map((p) => p.id)

describe('problemas de una tarea', () => {
  it('una tarea normal no tiene avisos', () => {
    expect(ids([tool('read', 'a.ts', true), tool('command', 'npm test', true), text('Hecho, las pruebas pasan.')])).toEqual([])
  })

  it('repetir el mismo comando', () => {
    expect(ids([tool('command', 'npm test', true), tool('command', 'npm  test', true), tool('command', 'npm test', true)])).toContain('repite')
  })

  it('relanzar un comando que acaba de fallar', () => {
    const p = ids([tool('command', 'npm run build', false), tool('command', 'npm run build', false)])
    expect(p).toContain('falla-repetido')
    expect(p).toContain('errores')
  })

  it('insistir tras un permiso denegado', () => {
    expect(ids([note('Permiso para ejecutar un comando: denegado (lo decidiste tú)'), note('Permiso para ejecutar un comando: permitido (lo decidiste tú)')])).toContain('insiste')
    expect(ids([note('Permiso para ejecutar un comando: denegado (lo decidiste tú)')])).not.toContain('insiste')
  })

  it('«todo bien» sin comprobar nada', () => {
    expect(ids([tool('edit', 'a.ts', true), text('Listo: no hay errores.')])).toContain('sin-comprobar')
    expect(ids([tool('command', 'npm test', true), text('Listo: no hay errores.')])).not.toContain('sin-comprobar')
  })

  it('revisor en pausa y tareas muy largas', () => {
    expect(ids([note('Revisor de permisos en pausa en esta petición: …')])).toContain('revisor-pausa')
    expect(ids(Array.from({ length: MANY_STEPS }, (_, i) => tool('read', `f${i}`, true)))).toContain('muchos-pasos')
  })
})
