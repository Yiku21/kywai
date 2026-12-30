import { describe, expect, it, vi } from 'vitest'
import { askKywaiHelp, cleanAyudaInput, AYUDA_PREGUNTA_MAX } from './ayudaBot'

type Ask = (prompt: string, signal?: AbortSignal) => Promise<{ ok: true; text: string; agent: string } | { ok: false }>
const ok = (text: string) => vi.fn<Ask>(async () => ({ ok: true, text, agent: 'Hermes' }))

describe('askKywaiHelp (el robot de «Ayuda y guía»)', () => {
  it('contesta lo que dice quien coordina y manda la base de conocimiento con la pregunta', async () => {
    const ask = ok('  Pulsa el botón de la onda junto al micrófono.  ')
    const r = await askKywaiHelp({ question: '¿Cómo hablo por voz?', lang: 'es' }, { ask })
    expect(r).toEqual({ text: 'Pulsa el botón de la onda junto al micrófono.', source: 'agente', agent: 'Hermes' })
    const prompt = ask.mock.calls[0][0]
    expect(prompt).toContain('¿Cómo hablo por voz?')
    expect(prompt).toContain('Hablar en tiempo real')
  })

  it('si no hay agente, tarda o falla, contesta la propia base', async () => {
    for (const ask of [vi.fn<Ask>(async () => ({ ok: false })), vi.fn<Ask>(async () => Promise.reject(new Error('caído'))), ok('   ')]) {
      const r = await askKywaiHelp({ question: '¿Cómo hablo por voz?', lang: 'es' }, { ask })
      expect(r.source).toBe('base')
      expect(r.text).toContain('Hablar en tiempo real')
    }
  })

  it('lleva los extractos del manual cuando el manual viaja con la app', async () => {
    const ask = ok('vale')
    await askKywaiHelp({ question: 'Órbita', lang: 'es' }, { ask, manual: () => ['## Extractos del manual de kywai', 'texto del manual'] })
    expect(ask.mock.calls[0][0]).toContain('texto del manual')
  })

  it('una pregunta vacía o rara no llama a ningún modelo', async () => {
    const ask = ok('no debería')
    for (const input of [null, 'hola', { question: '   ' }, { question: 7 }]) {
      const r = await askKywaiHelp(input, { ask })
      expect(r.source).toBe('base')
    }
    expect(ask).not.toHaveBeenCalled()
  })

  it('en cada idioma las órdenes salen traducidas', async () => {
    const r = await askKywaiHelp({ question: '/presentacion', lang: 'en' }, { ask: vi.fn<Ask>(async () => ({ ok: false })) })
    expect(r.text).toContain('`/presentacion')
    expect(r.text).not.toContain('Una presentación de PowerPoint de verdad')
  })
})

describe('cleanAyudaInput', () => {
  it('recorta la pregunta, se queda con los últimos turnos válidos y el idioma conocido', () => {
    const history = [
      { quien: 'usuario', texto: 'a' },
      { quien: 'intruso', texto: 'b' },
      { quien: 'robot', texto: '' },
      ...Array.from({ length: 10 }, (_, i) => ({ quien: 'robot', texto: `r${i}` }))
    ]
    const r = cleanAyudaInput({ question: ` ${'x'.repeat(AYUDA_PREGUNTA_MAX + 50)} `, history, lang: 'klingon' })!
    expect(r.question).toHaveLength(AYUDA_PREGUNTA_MAX)
    expect(r.lang).toBe('es')
    expect(r.history.map((t) => t.texto)).toEqual(['r4', 'r5', 'r6', 'r7', 'r8', 'r9'])
  })
})
