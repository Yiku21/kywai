import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// PNG de 2×1 píxeles.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIGBgAJ/ID/ZZbeY4AAAAASUVORK5CYII=', 'base64')
const view = { w: 800, h: 600 }
const at = vi.fn()
const mark = vi.fn()

vi.mock('./browser', () => ({ markAtForUser: (x: number, y: number) => at(x, y), markForAgent: () => mark() }))
vi.mock('./htmlShot', () => ({
  htmlToPng: async (_html: string, _size: unknown, out: string) => {
    writeFileSync(out, PNG)
    return true
  },
  htmlFileToPdf: async () => false
}))

import { __forgetManualsForChecks, parseManualRequest, startManual } from './manual'
import { flushYo, narrate, startYo, stopYo, yoActive } from './manualYo'
import { tapPointer, userInputTap } from './tapUsuario'

const shot = (o: Record<string, unknown> = {}) => ({ png: PNG, view, url: 'https://app.ejemplo.com/', title: 'App', box: { x: 10, y: 10, w: 80, h: 20 }, editable: false, secret: false, ...o })

describe('/manual yo: lo haces tú y kywai graba', () => {
  let root = ''
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'kywai-yo-'))
    at.mockReset()
    mark.mockReset()
  })
  afterEach(() => {
    stopYo()
    __forgetManualsForChecks()
    rmSync(root, { recursive: true, force: true })
  })

  it('se pide con «/manual yo» o con palabras', () => {
    expect(parseManualRequest('/manual yo midominio.com')).toEqual({ kind: 'start', rest: 'midominio.com', yo: true })
    expect(parseManualRequest('/manual lo hago yo')).toEqual({ kind: 'start', rest: '', yo: true })
    expect(parseManualRequest('graba lo que hago en midominio.com')).toEqual({ kind: 'start', rest: 'midominio.com', yo: true })
    expect(parseManualRequest('record what I do')).toEqual({ kind: 'start', rest: '', yo: true })
    expect(parseManualRequest('/manual yogur')).toEqual({ kind: 'start', rest: 'yogur' })
  })

  it('cada clic es un paso con la captura de antes; lo escrito en un campo lo convierte en «Escribe…»', async () => {
    const s = startManual({ projectId: 'p', conversationId: 'c', root, lang: 'español' })
    const said: Array<[number, string, string | null]> = []
    startYo(s, (st, rel) => said.push([st.n, st.ask, rel]))
    expect(yoActive(s)).toBe(true)
    const tap = userInputTap()!
    at.mockResolvedValueOnce(shot({ label: 'Correo', editable: true, target: { tag: 'input', role: 'textbox', name: 'Correo' } }))
    await tapPointer(100, 20)
    tap.text('ana@')
    tap.text('correo.ess')
    tap.key('Backspace', [])
    tap.key('Enter', [])
    at.mockResolvedValueOnce(shot({ label: 'Guardar', target: { tag: 'button', role: 'button', name: 'Guardar' } }))
    await tapPointer(300, 400)
    await flushYo()
    expect(s.steps.map((x) => x.ask)).toEqual(['Escribe «ana@correo.es» en «Correo»', 'Haz clic en «Guardar»'])
    expect(s.steps[0].keys).toEqual(['Enter'])
    expect(s.steps[0].shots[0].action).toBe('escribir')
    expect(s.steps[1].shots[0].target).toEqual({ tag: 'button', role: 'button', name: 'Guardar' })
    expect(said.map(([n, , rel]) => [n, !!rel])).toEqual([
      [1, true],
      [2, true]
    ])
  })

  it('las contraseñas salen como •••• y el clic sin texto en un campo es un clic', async () => {
    const s = startManual({ projectId: 'p', conversationId: 'c2', root, lang: 'español' })
    startYo(s, () => undefined)
    const tap = userInputTap()!
    at.mockResolvedValueOnce(shot({ editable: true, secret: true }))
    await tapPointer(1, 1)
    tap.text('superclave')
    at.mockResolvedValueOnce(shot({ label: 'Buscar', editable: true }))
    await tapPointer(2, 2)
    await flushYo()
    expect(s.steps[0].typed).toBe('••••')
    expect(s.steps[0].secret).toBe(true)
    expect(JSON.stringify(s)).not.toContain('superclave')
    expect(s.steps[1].ask).toBe('Haz clic en «Buscar»')
  })

  it('abrir una dirección con la barra es un paso, y lo escrito en el chat explica el último', async () => {
    const s = startManual({ projectId: 'p', conversationId: 'c3', root, lang: 'español' })
    startYo(s, () => undefined)
    mark.mockResolvedValueOnce(shot({ url: 'https://midominio.com/' }))
    userInputTap()!.navigated('https://midominio.com/')
    await flushYo()
    expect(s.steps[0].shots[0].action).toBe('abrir')
    expect(narrate(s, 'Aquí empieza todo')?.n).toBe(1)
    expect(s.steps[0].note).toContain('Aquí empieza todo')
  })

  it('al parar deja de escuchar tus clics', () => {
    const s = startManual({ projectId: 'p', conversationId: 'c4', root, lang: 'español' })
    startYo(s, () => undefined)
    stopYo()
    expect(userInputTap()).toBeNull()
    expect(yoActive(s)).toBe(false)
  })
})
