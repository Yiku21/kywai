import { describe, expect, it } from 'vitest'
import type { TraceEntry } from './types'
import { CODE_LINES, isFresh, lastStep, pastSteps, revealStep, screenFor, screenText, screensLayout, splitFileBody } from './liveScreen'

const e = (id: string, p: Partial<TraceEntry>): TraceEntry => ({
  id,
  ts: 1000,
  kind: 'tool',
  title: 't',
  ...p
})

describe('splitFileBody', () => {
  it('separa la ruta del contenido', () => {
    expect(splitFileBody('src/a.ts\n\nconst a = 1\nconst b = 2')).toEqual({
      path: 'src/a.ts',
      content: 'const a = 1\nconst b = 2'
    })
  })
  it('sin cuerpo no hay nada', () => {
    expect(splitFileBody(undefined)).toEqual({ content: '' })
    expect(splitFileBody('src/a.ts')).toEqual({
      path: 'src/a.ts',
      content: ''
    })
  })
})

describe('lastStep', () => {
  it('se salta las notas y los archivos nuevos', () => {
    const list = [e('1', { kind: 'thinking' }), e('2', { kind: 'note' }), e('3', { kind: 'files' })]
    expect(lastStep(list)?.id).toBe('1')
    expect(lastStep([])).toBeUndefined()
  })
})

describe('screenFor', () => {
  it('una edición enseña el archivo y lo que se escribe, con el diff marcado', () => {
    const s = screenFor(
      [
        e('1', {
          tool: 'edit',
          title: 'Editando a.ts',
          body: 'src/a.ts\n\n- viejo\n+ nuevo\n  igual'
        })
      ],
      true
    )!
    expect(s.kind).toBe('code')
    expect(s.path).toBe('src/a.ts')
    expect(s.lines).toEqual([{ text: 'viejo', mark: 'del' }, { text: 'nuevo', mark: 'add' }, { text: '  igual' }])
    expect(s.running).toBe(true)
  })
  it('enseña solo el final de un archivo largo', () => {
    const body = 'x.ts\n\n' + Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n')
    const s = screenFor([e('1', { tool: 'write', body })], true)!
    expect(s.lines).toHaveLength(CODE_LINES)
    expect(s.lines.at(-1)?.text).toBe('l39')
  })
  it('un comando sin resultado está en marcha; con resultado, no', () => {
    const run = screenFor([e('1', { tool: 'command', body: 'npm test' })], true)!
    expect(run).toMatchObject({
      kind: 'terminal',
      command: 'npm test',
      running: true,
      output: []
    })
    const done = screenFor([e('1', { tool: 'command', body: 'npm test', output: 'a\nb', ok: true })], true)!
    expect(done).toMatchObject({
      running: false,
      ok: true,
      output: ['a', 'b']
    })
  })
  it('una tarea terminada ya no está en marcha', () => {
    expect(screenFor([e('1', { tool: 'command', body: 'ls' })], false)!.running).toBe(false)
  })
  it('razonamiento y respuesta', () => {
    expect(screenFor([e('1', { kind: 'thinking', body: 'pienso' })], true)).toMatchObject({ kind: 'think', running: true })
    expect(screenFor([e('1', { kind: 'text', body: 'listo' })], false)).toMatchObject({ kind: 'text', running: false })
  })
  it('un error se enseña como fallo', () => {
    expect(screenFor([e('1', { kind: 'error', title: 'Falló' })], true)).toMatchObject({ ok: false, running: false })
  })
  it('sin pasos no hay pantalla', () => {
    expect(screenFor([], true)).toBeNull()
  })
})

describe('screenText y revealStep', () => {
  it('el texto de un comando lleva el comando y su salida', () => {
    const s = screenFor([e('1', { tool: 'command', body: 'ls', output: 'a\nb', ok: true })], true)!
    expect(screenText(s)).toBe('ls\na\nb')
  })
  it('avanza, acelera si va atrás y nunca pasa del total', () => {
    expect(revealStep(0, 100, 16)).toBeGreaterThanOrEqual(1)
    expect(revealStep(0, 100_000, 16)).toBeGreaterThan(revealStep(0, 100, 16))
    expect(revealStep(98, 100, 5000)).toBe(100)
    expect(revealStep(100, 100, 16)).toBe(100)
    expect(revealStep(150, 100, 16)).toBe(100)
  })
  it('lo escrito hace rato no se vuelve a teclear', () => {
    expect(isFresh(1000, 2000)).toBe(true)
    expect(isFresh(1000, 60_000)).toBe(false)
  })
})

describe('screensLayout', () => {
  // Cuántas pantallas hay en cada fila, según el reparto.
  const perRows = (n: number): number[] => {
    const { columns, spans } = screensLayout(n)
    const out: number[] = []
    let used = columns
    for (const sp of spans) {
      if (used + sp > columns) {
        out.push(0)
        used = 0
      }
      out[out.length - 1]++
      used += sp
    }
    return out
  }

  it('reparte a partes iguales: 1 entera, 2 mitad y mitad, 3 dos y una, 4 dos y dos', () => {
    expect(screensLayout(0).spans).toEqual([])
    expect(perRows(1)).toEqual([1])
    expect(perRows(2)).toEqual([2])
    expect(perRows(3)).toEqual([2, 1])
    expect(perRows(4)).toEqual([2, 2])
    expect(perRows(5)).toEqual([3, 2])
    expect(perRows(6)).toEqual([3, 3])
    expect(perRows(9)).toEqual([3, 3, 3])
  })

  it('la última fila corta se estira hasta llenar el ancho', () => {
    for (let n = 1; n <= 12; n++) {
      const { columns, rows, spans } = screensLayout(n)
      expect(spans.reduce((a, b) => a + b, 0)).toBe(columns * rows)
    }
    expect(screensLayout(3).spans).toEqual([1, 1, 2])
  })
})

describe('pastSteps', () => {
  it('lo ya hecho, en orden y sin el paso de ahora, con las notas y los archivos nuevos', () => {
    const list = [
      e('1', { kind: 'note', title: 'Antigravity empieza con Auto' }),
      e('2', { tool: 'command', title: 'Ejecutando: ls', ok: true }),
      e('3', { kind: 'thinking', title: 'Razonando' }),
      e('4', { kind: 'thinking', title: 'Razonando' }),
      e('5', { kind: 'text', title: 'Respuesta', body: '\nVoy a escribir\nmás' }),
      e('6', { tool: 'write', title: 'Creando a.md' }),
      e('7', { kind: 'files', title: 'Archivo nuevo', body: '[{"name":"a.md"}]' })
    ]
    expect(pastSteps(list).map((p) => [p.kind, p.title])).toEqual([
      ['note', 'Antigravity empieza con Auto'],
      ['step', 'Ejecutando: ls'],
      ['think', 'Razonando'],
      ['text', 'Voy a escribir'],
      ['file', 'a.md']
    ])
    expect(pastSteps(list, 2)).toHaveLength(2)
    expect(pastSteps([])).toEqual([])
  })
})
