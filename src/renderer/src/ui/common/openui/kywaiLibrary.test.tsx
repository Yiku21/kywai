import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createParser } from '@openuidev/react-lang'
import { OPENUI_EXAMPLE, OPENUI_GUIDE, OPENUI_PIECES } from '@shared/openuiGuide'
import { OPENUI_DEVTOOLS_OFF } from './guard'
import { barWidths, kywaiLibrary } from './kywaiLibrary'
import { chatActionOf, isOpenUILanguage } from './actions'

describe('piezas de las respuestas interactivas', () => {
  it('la guía del coordinador nombra justo las piezas que el chat sabe dibujar', () => {
    const inLibrary = Object.keys(kywaiLibrary.toJSONSchema().$defs ?? {}).filter((k) => /^[A-Z]/.test(k) && !['ActionExpression', 'OpenUrl', 'ToAssistant'].includes(k))
    expect(OPENUI_PIECES.map(([n]) => n).sort()).toEqual(inLibrary.sort())
  })

  it('el orden de los argumentos de la guía es el de la librería', () => {
    const spec = kywaiLibrary.toJSONSchema().$defs as Record<string, { properties: Record<string, unknown> }>
    for (const [name, sig] of OPENUI_PIECES) {
      const props = Object.keys(spec[name].properties)
      const args = sig.slice(sig.indexOf('(') + 1, sig.lastIndexOf(')')).split(',').map((a) => a.trim().split(/[?[ ]/)[0])
      // Stats(Stat[]), Buttons(Button[]) y Columns(sections[]): un único argumento, la lista.
      expect(args.length, name).toBe(props.length)
    }
  })

  it('el ejemplo de la guía se entiende sin errores', () => {
    const parser = createParser(kywaiLibrary.toJSONSchema(), kywaiLibrary.root)
    const result = parser.parse(OPENUI_EXAMPLE)
    expect(result.root?.typeName).toBe('Card')
    expect(result.meta.errors).toEqual([])
    expect(result.meta.unresolved).toEqual([])
    expect(result.meta.orphaned).toEqual([])
    expect(OPENUI_GUIDE).toContain(OPENUI_EXAMPLE)
  })

  it('las barras se miden contra la mayor', () => {
    expect(barWidths([5, 10, 0])).toEqual([50, 100, 0])
    expect(barWidths([-3, 'x', 4])).toEqual([0, 0, 100])
    expect(barWidths([0, 0])).toEqual([0, 0])
  })

  it('nunca baja el inspector de OpenUI de internet', () => {
    expect((globalThis as Record<symbol, unknown>)[OPENUI_DEVTOOLS_OFF]).toBe(true)
  })
})

describe('qué hace cada botón', () => {
  it('enviar al chat manda su texto', () => {
    expect(chatActionOf({ type: 'continue_conversation', params: {}, humanFriendlyMessage: ' Aprobar ' })).toEqual({ kind: 'send', text: 'Aprobar' })
    expect(chatActionOf({ type: 'continue_conversation', params: {}, humanFriendlyMessage: '  ' })).toBeNull()
  })

  it('solo abre webs http(s)', () => {
    expect(chatActionOf({ type: 'open_url', params: { url: 'https://kywai.app/x' }, humanFriendlyMessage: '' })).toEqual({ kind: 'open', url: 'https://kywai.app/x' })
    expect(chatActionOf({ type: 'open_url', params: { url: 'javascript:alert(1)' }, humanFriendlyMessage: '' })).toBeNull()
    expect(chatActionOf({ type: 'open_url', params: { url: 'file:///etc/passwd' }, humanFriendlyMessage: '' })).toBeNull()
    expect(chatActionOf({ type: 'borrar_todo', params: {}, humanFriendlyMessage: 'x' })).toBeNull()
  })

  it('reconoce el lenguaje del bloque', () => {
    expect(isOpenUILanguage('language-openui')).toBe(true)
    expect(isOpenUILanguage('language-openui-lang')).toBe(true)
    expect(isOpenUILanguage('language-json')).toBe(false)
    expect(isOpenUILanguage(undefined)).toBe(false)
  })
})

describe('en el chat', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  async function show(text: string): Promise<void> {
    const { MarkdownView } = await import('../MarkdownView')
    await act(async () => {
      root.render(<MarkdownView text={text} />)
    })
    // La pieza se carga aparte (React.lazy): esperar a que llegue.
    for (let i = 0; i < 50 && !container.querySelector('[data-openui]'); i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20))
      })
    }
  }

  it('un bloque ```openui se dibuja como tarjeta con su tabla y sus botones, y un botón lo manda al chat', async () => {
    await show(`Aquí lo tienes:\n\n\`\`\`openui\n${OPENUI_EXAMPLE}\n\`\`\``)
    const block = container.querySelector('[data-openui]')
    expect(block).not.toBeNull()
    expect(block?.textContent).toContain('Plan listo')
    expect(container.querySelectorAll('table td').length).toBe(4)
    const buttons = [...container.querySelectorAll('[data-openui] button')] as HTMLButtonElement[]
    expect(buttons.map((b) => b.textContent)).toEqual(['Aprobar', 'Ver los cambios'])
    const { useComposer } = await import('../../left/composerStore')
    await act(async () => buttons[0].click())
    expect(useComposer.getState().pendingSend?.text).toBe('Apruebo el plan')
    expect(buttons[0].disabled).toBe(true)
  })

  it('si el bloque no se entiende, sale como código', async () => {
    await show('```openui\nesto no es nada\n```')
    expect(container.querySelector('pre')?.textContent).toContain('esto no es nada')
    expect(container.querySelector('[data-openui]:not([hidden])')).toBeNull()
  })
})
