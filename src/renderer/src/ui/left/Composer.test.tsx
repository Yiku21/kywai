import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'

// Motor de escritorio simulado: registra los mensajes enviados.
const fake = vi.hoisted(() => {
  const sent: unknown[] = []
  const asked: unknown[] = []
  const access_: unknown[] = []
  const usage = { runs: [] as unknown[] }
  const answer = { resolve: (_text: string) => {}, reject: (_e: Error) => {} }
  const methods: Record<string, (...args: unknown[]) => Promise<unknown>> = {
    requestMicrophone: async () => true,
    getUsageRuns: async () => usage.runs,
    setProjectAccess: async (id, access) => {
      access_.push([id, access])
      return { id, name: 'P', ...(access ? { agentAccess: access } : {}) }
    },
    corregirTexto: async (input) => {
      asked.push(input)
      return new Promise((resolve, reject) => Object.assign(answer, { resolve, reject }))
    },
    sendMessage: async (input) => {
      sent.push(input)
      return { runId: 'r1' }
    }
  }
  ;(window as unknown as { cowork: unknown }).cowork = new Proxy(methods, {
    get: (t, k: string) => t[k] ?? (async () => undefined)
  })
  return { sent, asked, answer, access: access_, usage }
})

// Dictado de mentira: el micrófono y Whisper se prueban en lib/dictadoVivo.test.ts; aquí, lo que hace el cuadro con el texto.
const dictation = vi.hoisted(() => ({
  o: null as null | { onText(text: string): void; onError(e: unknown): void },
  said: '',
  missing: false,
  end: () => {},
  cancelled: 0,
  say(text: string) {
    this.said = text
    this.o!.onText(text)
  }
}))
vi.mock('@/lib/recorder', async (original) => ({ ...(await original<object>()), canRecord: true }))
// La página puede ser un hilo o el chat de al lado (?chatProject=…&chatConversation=…): cada prueba elige cuál.
const pane = vi.hoisted(() => ({ bound: null as null | { projectId: string; conversationId: string; embedded: boolean; hilo?: boolean } }))
vi.mock('@/lib/chatPane', async (original) => ({
  ...(await original<object>()),
  get boundChat() {
    return pane.bound
  }
}))
vi.mock('@/lib/dictadoVivo', async (original) => ({
  ...(await original<object>()),
  startLiveDictation: async (o: never) => {
    Object.assign(dictation, { o, said: '', missing: false, cancelled: 0 })
    return {
      text: () => dictation.said,
      missing: () => dictation.missing,
      release: () => void (dictation.said = ''),
      cancel: () => void dictation.cancelled++,
      finish: () => new Promise<void>((r) => (dictation.end = r))
    }
  }
}))

import { useCowork } from '@/store/cowork'
import { Composer } from './Composer'
import { useComposer } from './composerStore'
import { resetTemplateBarPref, setTemplateBarShown } from '@/lib/templateBarPref'

let root: Root
let host: HTMLDivElement

const agent = (id: string, name: string, extra: Partial<AgentConfig> = {}): AgentConfig =>
  ({ id, name, provider: 'claude', model: '', modelLabel: `${name} modelo`, color: '#123456', stationId: 's', role: '', strengths: [], enabled: true, ...extra }) as AgentConfig

const textarea = (): HTMLTextAreaElement => host.querySelector('textarea')!
const options = (): string[] => [...host.querySelectorAll('[role="option"]')].map((o) => o.querySelector('span:nth-child(2)')?.textContent ?? '')

async function type(text: string): Promise<void> {
  await act(async () => useComposer.getState().setText(text))
}

async function key(k: string): Promise<void> {
  await act(async () => {
    textarea().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
  })
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fake.sent.length = 0
  fake.asked.length = 0
  const agents = [agent('qwen', 'Qwen', { provider: 'lmstudio' }), agent('lmstudio', 'LM Studio'), agent('claude', 'Claude'), agent('claude-becario-1', 'Becario', { isSubagent: true })]
  const s = useCowork.getState()
  useCowork.setState({
    mode: 'live',
    live: {
      ...s.live,
      agents: Object.fromEntries(agents.map((a) => [a.id, a])),
      agentOrder: agents.map((a) => a.id),
      messages: [],
      project: { id: 'p1', name: 'P' } as never
    }
  })
  useComposer.getState().clear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root.render(<Composer />))
})
afterEach(async () => {
  pane.bound = null
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
  resetTemplateBarPref()
})

describe('«@» en el cuadro del chat', () => {
  it('al escribir @ salen los agentes (sin becarios) y se filtran', async () => {
    await type('@')
    expect(options()).toEqual(['Qwen', 'LM Studio', 'Claude'])
    expect(host.textContent).toContain('sin pasar por el coordinador')
    await type('@stu')
    expect(options()).toEqual(['LM Studio'])
    await type('@LMStudio hola')
    expect(options()).toEqual([])
  })

  it('con las flechas e Intro se elige uno y queda «@Nombre »; Escape cierra la lista', async () => {
    await type('@')
    await key('ArrowDown')
    await key('Enter')
    expect(useComposer.getState().text).toBe('@LMStudio ')
    expect(fake.sent).toEqual([])
    await type('@q')
    await key('Escape')
    expect(options()).toEqual([])
  })

  it('también sale al escribir @ en medio o al final del mensaje', async () => {
    await type('Revisa el archivo y dime qué ves @cl')
    expect(options()).toEqual(['Claude'])
    await key('Enter')
    expect(useComposer.getState().text).toBe('Revisa el archivo y dime qué ves @Claude ')
    await type('Escribe a yo@cor')
    expect(options()).toEqual([])
  })

  it('el mensaje se envía tal cual al motor (él decide que es directo)', async () => {
    await type('@Qwen hola')
    await key('Enter')
    expect(fake.sent).toEqual([{ projectId: 'p1', text: '@Qwen hola', filePaths: [] }])
  })
})

describe('plantillas de tareas encima del cuadro', () => {
  const tpl = (id: string, name: string, prompt: string, extra: Record<string, unknown> = {}) => ({ id, name, command: name.toLowerCase().replace(/\s+/g, '-'), prompt, createdAt: 1, updatedAt: 1, ...extra })

  beforeEach(async () => {
    // El popover para rellenar los huecos se recoloca con ResizeObserver (jsdom no lo trae).
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver
    setTemplateBarShown(true)
    await act(async () =>
      useCowork.setState({
        templates: [
          tpl('t1', 'Actualizar', 'Actualiza las dependencias.', { icon: '📦' }),
          tpl('t2', 'Revisar PR', 'Revisa el PR {pr} del repo {repo}'),
          tpl('t3', 'De otro', 'x', { projectId: 'p2' })
        ]
      })
    )
  })

  const chips = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')]

  it('de fábrica la fila no sale (más sitio para el chat) y vuelve al activarla en Ajustes', async () => {
    await act(async () => setTemplateBarShown(false))
    expect(host.querySelector('[role="toolbar"]')).toBeNull()
    await act(async () => setTemplateBarShown(true))
    expect(chips().length).toBeGreaterThan(0)
  })

  it('salen las del proyecto y las generales, y un toque envía la que no tiene huecos', async () => {
    expect(chips().map((b) => b.textContent)).toEqual(['📦Actualizar', 'Revisar PR', 'Hazlo con kywai', ''])
    await act(async () => chips()[0].click())
    expect(fake.sent).toEqual([{ projectId: 'p1', text: 'Actualiza las dependencias.', filePaths: [], templateId: 't1' }])
  })

  it('con huecos, antes pide rellenarlos y envía el texto relleno', async () => {
    await act(async () => chips()[1].click())
    const inputs = [...document.body.querySelectorAll<HTMLInputElement>('form input')]
    expect(inputs).toHaveLength(2)
    const send = [...document.body.querySelectorAll<HTMLButtonElement>('form button[type="submit"]')][0]
    expect(send.disabled).toBe(true)
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      for (const [i, v] of ['42', 'kywai'].entries()) {
        setValue.call(inputs[i], v)
        inputs[i].dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
    await act(async () => send.click())
    expect(fake.sent).toEqual([{ projectId: 'p1', text: 'Revisa el PR 42 del repo kywai', filePaths: [], templateId: 't2' }])
  })

  it('«Hazlo con kywai» abre la galería y «Construir» manda el encargo de esa app', async () => {
    await act(async () => chips()[2].click())
    await act(async () => {
      for (let i = 0; i < 500 && !document.body.querySelector('[role="dialog"] li'); i++) await new Promise((r) => setTimeout(r, 20))
    })
    const cards = [...document.body.querySelectorAll<HTMLLIElement>('[role="dialog"] li')]
    expect(cards.length).toBeGreaterThan(100)
    const build = cards[0].querySelector<HTMLButtonElement>('button')!
    await act(async () => build.click())
    expect(fake.sent).toHaveLength(1)
    expect(fake.sent[0]).toMatchObject({ projectId: 'p1', filePaths: [] })
    expect((fake.sent[0] as { text: string }).text).toMatch(/^Hazme mi propia versión de /)
    expect(fake.sent[0]).not.toHaveProperty('templateId')
  })

  it('al escribir «/» salen sus órdenes y se elige una', async () => {
    await type('/rev')
    expect([...host.querySelectorAll('#composer-commands [role="option"]')].map((o) => o.textContent)).toEqual(['/revisar-prRevisar PR'])
    await key('Enter')
    expect(useComposer.getState().text).toBe('/revisar-pr ')
    expect(fake.sent).toEqual([])
  })

  it('con «/» sola salen todas las órdenes, cada una con lo que hace', async () => {
    await type('/')
    const rows = [...host.querySelectorAll('#composer-commands [role="option"]')]
    const names = rows.map((o) => o.querySelector('span:nth-child(2)')?.textContent ?? '')
    // Primero arreglar y seguridad (kywai es para desarrolladores), luego el resto en su orden; nada se esconde.
    expect(names.slice(0, 2)).toEqual(['/arreglar fallo o enlace · vigilar dueño/repo', '/seguridad qué mirar'])
    expect(names).not.toContain('/video tema')
    expect(names).toContain('/juego [móvil] de qué va')
    expect(names).toContain('/revisar-pr')
    expect(rows.every((o) => (o.querySelector('span:nth-child(3)')?.textContent ?? '').length > 0)).toBe(true)
    expect(rows[1].textContent).toContain('Auditoría de seguridad')
  })

  it('una orden sin nada detrás se hace al elegirla, sin ir a los agentes', async () => {
    await type('/mod')
    await key('Enter')
    expect(useCowork.getState().hermesModelOpen).toBe(true)
    expect(useComposer.getState().text).toBe('')
    expect(fake.sent).toEqual([])
  })
})

describe('«Adjuntar al mensaje» desde Archivos o Resultados', () => {
  it('el archivo sale como adjunto, va con el siguiente mensaje y luego se quita', async () => {
    await act(async () => {
      useComposer.getState().addDeliverable({ kind: 'artifact', id: 'a1', name: 'guion.md', projectId: 'p1' })
      useComposer.getState().addDeliverable({ kind: 'attachment', id: 'f1', name: 'foto.png', projectId: 'p1' })
      // Uno de otro proyecto sustituye a los de este y no sale aquí.
      useComposer.getState().addDeliverable({ kind: 'artifact', id: 'otro', name: 'otro.md', projectId: 'p2' })
    })
    expect(host.querySelector('[aria-label="Archivos para adjuntar"]')).toBeNull()
    await act(async () => {
      useComposer.getState().addDeliverable({ kind: 'artifact', id: 'a1', name: 'guion.md', projectId: 'p1' })
      useComposer.getState().addDeliverable({ kind: 'artifact', id: 'a1', name: 'guion.md', projectId: 'p1' })
      useComposer.getState().addDeliverable({ kind: 'attachment', id: 'f1', name: 'foto.png', projectId: 'p1' })
    })
    expect(host.querySelector('[aria-label="Archivos para adjuntar"]')?.textContent).toBe('guion.mdfoto.png')
    await type('mejora el gancho de este documento')
    await key('Enter')
    expect(fake.sent).toEqual([{ projectId: 'p1', text: 'mejora el gancho de este documento', filePaths: [], artifactIds: ['a1'], attachmentIds: ['f1'] }])
    expect(useComposer.getState().deliverables).toEqual([])
  })
})

describe('lo siguiente que pedirías', () => {
  const withNext = async (next: string): Promise<void> => {
    await act(async () => {
      const st = useCowork.getState()
      useCowork.setState({
        live: { ...st.live, activeRunIds: [], messages: [{ id: 'm1', projectId: 'p1', author: { type: 'agent', agentId: 'claude' }, text: 'Hecha la web.', createdAt: 1, next }] }
      })
    })
  }

  it('sale en gris en el cuadro vacío y Tab la pone para editarla', async () => {
    await withNext('Ahora pruébala en el móvil')
    expect(textarea().placeholder).toContain('Ahora pruébala en el móvil')
    await key('Tab')
    expect(useComposer.getState().text).toBe('Ahora pruébala en el móvil')
    expect(fake.sent.length).toBe(0)
  })

  it('Esc la quita y escribir otra cosa la oculta', async () => {
    await withNext('Haz la versión en inglés')
    await type('otra cosa')
    expect(textarea().placeholder).not.toContain('Haz la versión en inglés')
    await type('')
    expect(textarea().placeholder).toContain('Haz la versión en inglés')
    await key('Escape')
    expect(textarea().placeholder).not.toContain('Haz la versión en inglés')
  })
})

describe('el menú «+» del cuadro del chat', () => {
  beforeEach(() => useComposer.setState({ masOpen: false }))
  const plus = (): HTMLButtonElement => host.querySelector('[data-mas-toggle]') as HTMLButtonElement
  const item = (label: string): HTMLElement => [...host.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((b) => b.textContent?.includes(label)) as HTMLElement

  it('tiene subir, entregas, Google Drive, Funciones, Conectores e Investigación', async () => {
    await act(async () => plus().click())
    for (const label of ['Subir archivos', 'Tus entregas', 'Agregar desde Google Drive', 'Funciones', 'Conectores', 'Investigación']) expect(item(label)).toBeTruthy()
    expect(plus().getAttribute('aria-expanded')).toBe('true')
  })

  it('Funciones abre su submenú con buscador; al elegir una, el cuadro la enseña como etiqueta sin la orden', async () => {
    await act(async () => plus().click())
    await act(async () => item('Funciones').click())
    expect(host.textContent).toContain('Presentación')
    const search = host.querySelector<HTMLInputElement>('#mas-funciones-buscar')!
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(search, 'powerpoint')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(host.textContent).toContain('Presentación')
    expect(host.textContent).not.toContain('Revisar la seguridad')
    await act(async () => (host.querySelector('#mas-funcion-presentacion') as HTMLElement).click())
    expect(host.querySelector('[data-testid="mas-menu"]')).toBeNull()
    expect(useComposer.getState().text).toBe('/presentacion ')
    expect(textarea().value).toBe('')
    expect(host.textContent).toContain('Presentación')
    expect(host.textContent).not.toContain('/presentacion')
  })

  it('las flechas recorren todas las opciones, también Investigación', async () => {
    await act(async () => plus().click())
    const menu = host.querySelector<HTMLElement>('[data-testid="mas-menu"]')!
    await act(async () => menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })))
    expect(document.activeElement?.textContent).toContain('Investigación')
  })

  it('Investigación se enciende con su etiqueta y el mensaje va como investigación', async () => {
    await act(async () => plus().click())
    await act(async () => item('Investigación').click())
    expect(host.textContent).toContain('busca en varias fuentes y las cita')
    await type('precios de la competencia')
    await key('Enter')
    expect(fake.sent.at(-1)).toMatchObject({ text: 'precios de la competencia', research: true })
  })

  it('lo escrito va detrás de la orden y borrar al principio quita la función', async () => {
    await type('/presentacion ')
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
      set.call(textarea(), 'algo gracioso')
      textarea().dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(useComposer.getState().text).toBe('/presentacion algo gracioso')
    expect(textarea().value).toBe('algo gracioso')
    textarea().setSelectionRange(0, 0)
    await key('Backspace')
    expect(useComposer.getState().text).toBe('algo gracioso')
  })
})

describe('pegar un texto muy largo', () => {
  function paste(text: string): ClipboardEvent {
    const ev = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent
    Object.defineProperty(ev, 'clipboardData', { value: { files: [], getData: (k: string) => (k === 'text/plain' ? text : '') } })
    return ev
  }

  it('va como archivo .md adjunto y no llena el cuadro', async () => {
    const saved: Array<[string, Uint8Array]> = []
    const cowork = (window as unknown as { cowork: Record<string, unknown> }).cowork
    const prev = cowork.savePastedFile
    const prevSizes = cowork.fileSizes
    cowork.fileSizes = async (paths: string[]) => paths.map(() => 1200)
    cowork.savePastedFile = async (name: string, data: Uint8Array) => {
      saved.push([name, data])
      return `/tmp/${name}`
    }
    try {
      const largo = 'Ideas\n'.repeat(100)
      const ev = paste(largo)
      await act(async () => {
        textarea().dispatchEvent(ev)
      })
      expect(ev.defaultPrevented).toBe(true)
      expect(saved).toHaveLength(1)
      expect(saved[0][0]).toMatch(/^texto-pegado-\d{6}\.md$/)
      expect(new TextDecoder().decode(saved[0][1])).toBe(largo)
      expect(useComposer.getState().files).toEqual([`/tmp/${saved[0][0]}`])
      expect(useComposer.getState().text).toBe('')
    } finally {
      cowork.savePastedFile = prev
      cowork.fileSizes = prevSizes
    }
  })

  it('un texto corto se pega como siempre', async () => {
    const ev = paste('hola')
    await act(async () => {
      textarea().dispatchEvent(ev)
    })
    expect(ev.defaultPrevented).toBe(false)
    expect(useComposer.getState().files).toEqual([])
  })
})

describe('dictado en directo', () => {
  const button = (label: string): HTMLButtonElement => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
  const click = (label: string): Promise<void> => act(async () => button(label).click())
  const say = (text: string): Promise<void> => act(async () => dictation.say(text))
  const end = (): Promise<void> => act(async () => dictation.end())

  it('lo que dices se va escribiendo detrás de lo que había; ■ lo deja para corregir, sin enviarlo', async () => {
    await type('Mira:')
    await click('Dictar')
    expect(button('Parar de dictar').getAttribute('aria-pressed')).toBe('true')
    await say('ola')
    expect(textarea().value).toBe('Mira: ola')
    await say('Hola a todos.')
    expect(textarea().value).toBe('Mira: Hola a todos.')
    await click('Parar de dictar')
    await end()
    expect(button('Dictar')).toBeTruthy()
    expect(textarea().value).toBe('Mira: Hola a todos.')
    expect(fake.sent).toEqual([])
  })

  it('Intro mientras dictas envía también lo último, que llega después', async () => {
    await click('Dictar')
    await say('Abre el')
    await key('Enter')
    expect(fake.sent).toEqual([])
    await say('Abre el proyecto.')
    await end()
    expect(fake.sent).toMatchObject([{ text: 'Abre el proyecto.' }])
    expect(textarea().value).toBe('')
  })

  it('✕ deja el cuadro como estaba', async () => {
    await type('antes')
    await click('Dictar')
    await say('no quería decir esto')
    await click('Descartar lo dictado')
    expect(textarea().value).toBe('antes')
    expect(dictation.cancelled).toBe(1)
  })

  it('si escribes a mano, el dictado se para y no pisa tu texto', async () => {
    await click('Dictar')
    await say('hola')
    await type('hola, corregido')
    expect(button('Dictar')).toBeTruthy()
    await say('Hola.')
    expect(textarea().value).toBe('hola, corregido')
  })

  it('si no se entiende nada lo dice, y al enviar no sale un mensaje vacío', async () => {
    await click('Dictar')
    await click('Parar de dictar')
    await end()
    expect(host.textContent).toContain('No se entendió nada')
    expect(fake.sent).toEqual([])
  })
})

describe('corregir por voz', () => {
  const find = (label: string): HTMLButtonElement | undefined =>
    [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === label || b.textContent === label)
  const click = (label: string): Promise<void> => act(async () => find(label)!.click())
  const say = (text: string): Promise<void> => act(async () => dictation.say(text))
  const end = (): Promise<void> => act(async () => dictation.end())
  const answer = (text: string): Promise<void> => act(async () => fake.answer.resolve(text))

  it('lo que pides no se escribe en el cuadro: cambia el texto, sin enviarlo, y se puede deshacer', async () => {
    expect(find('Corregir por voz')).toBeUndefined()
    await type('Hola a todos los que estáis hoy aquí')
    await click('Corregir por voz')
    await say('Acórtalo.')
    expect(textarea().value).toBe('Hola a todos los que estáis hoy aquí')
    expect(host.textContent).toContain('«Acórtalo.»')
    await key('Enter')
    await end()
    expect(fake.asked).toEqual([{ text: 'Hola a todos los que estáis hoy aquí', order: 'Acórtalo.' }])
    await answer('Hola a todos')
    expect(textarea().value).toBe('Hola a todos')
    expect(fake.sent).toEqual([])
    await click('Deshacer')
    expect(textarea().value).toBe('Hola a todos los que estáis hoy aquí')
    expect(find('Deshacer')).toBeUndefined()
  })

  it('«borra todo» y «deshazlo» se hacen al momento, sin preguntar a ningún agente', async () => {
    await type('uno dos')
    await click('Corregir por voz')
    await say('Borra todo.')
    await click('Aplicar la corrección')
    await end()
    expect(textarea().value).toBe('')
    await click('Deshacer')
    expect(textarea().value).toBe('uno dos')
    expect(fake.asked).toEqual([])
  })

  it('si escribes mientras corrige, manda lo tuyo; si falla, el texto se queda', async () => {
    await type('uno')
    await click('Corregir por voz')
    await say('más largo')
    await click('Aplicar la corrección')
    await end()
    await type('uno, a mano')
    await answer('otra cosa')
    expect(textarea().value).toBe('uno, a mano')

    await click('Corregir por voz')
    await say('más largo')
    await click('Aplicar la corrección')
    await end()
    await act(async () => fake.answer.reject(new Error('Ningún agente')))
    expect(textarea().value).toBe('uno, a mano')
    expect(host.textContent).toContain('Ningún agente')
    expect(find('Corregir por voz')).toBeTruthy()
  })

  it('desde el dictado: primero lo termina y luego escucha el cambio', async () => {
    await act(async () => find('Dictar')!.click())
    await say('hola equipo')
    await click('Corregir por voz')
    await end()
    await say('más formal')
    expect(textarea().value).toBe('hola equipo')
    await click('Aplicar la corrección')
    await end()
    await answer('Estimado equipo:')
    expect(textarea().value).toBe('Estimado equipo:')
  })
})

describe('permisos del proyecto y gasto de cada modo', () => {
  const button = (label: string): HTMLButtonElement => host.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)!
  const rows = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')]
  const click = (b: HTMLElement): Promise<void> => act(async () => b.click())

  beforeEach(() => {
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver
    fake.access.length = 0
    fake.usage.runs = []
    useCowork.setState({ usageRuns: {} })
  })

  it('el botón cambia los permisos solo de este proyecto y vuelve al ajuste general', async () => {
    await click(button('Permisos en este proyecto: ajuste general'))
    expect(rows().map((r) => r.querySelector('strong')!.textContent)).toEqual(['Ajuste general', 'Acceso completo', 'Preguntarme antes', 'Solo el proyecto'])
    expect(rows()[0].getAttribute('aria-checked')).toBe('true')
    await click(rows()[2])
    expect(fake.access).toEqual([['p1', 'ask']])
    await click(button('Permisos en este proyecto: Preguntarme antes'))
    await click(rows()[0])
    expect(fake.access).toEqual([['p1', 'ask'], ['p1', null]])
    expect(button('Permisos en este proyecto: ajuste general')).toBeTruthy()
  })

  it('el selector de esfuerzo dice cuánto gasta cada modo solo si hay datos', async () => {
    await click(button('Esfuerzo'))
    expect(document.body.textContent).not.toContain('gasta ×')
    await click(button('Esfuerzo'))
    const run = (id: string, output: number, effort?: string) => ({ runId: id, status: 'ok', lane: 'full', calls: [{ input: 0, cached: 0, output }], ...(effort ? { effort } : {}) })
    fake.usage.runs = [1, 2, 3, 4, 5].flatMap((i) => [run(`a${i}`, 100), run(`h${i}`, 250, 'high')])
    await click(button('Esfuerzo'))
    expect(rows().map((r) => r.querySelector('strong')!.textContent)).toEqual(['Automáticogasta ×1', 'Rápido', 'Máximogasta ×2,5', 'Equipo a fondo'])
  })
})

describe('«Detener» solo en la conversación que trabaja', () => {
  const stop = () => host.querySelector('[aria-label="Detener el trabajo en curso"], [aria-label^="Detener:"]')
  const conversation = { id: 'c-principal', title: 'Chat', createdAt: 1, updatedAt: 1 }
  const runs = async (ids: string[], owners: Record<string, string>): Promise<void> => {
    await act(async () => {
      const st = useCowork.getState()
      useCowork.setState({ runConversations: owners, live: { ...st.live, activeRunIds: ids, conversation: conversation as never } })
    })
  }

  it('un hilo trabajando no pone «Detener» en el chat principal', async () => {
    await runs(['r-hilo'], { 'r-hilo': 'c-hilo' })
    expect(stop()).toBeNull()
  })

  it('lo del chat principal sí, y solo cuenta lo suyo', async () => {
    await runs(['r-chat', 'r-hilo'], { 'r-chat': 'c-principal', 'r-hilo': 'c-hilo' })
    expect(stop()?.getAttribute('aria-label')).toBe('Detener el trabajo en curso')
  })

  it('una petición de la que no se sabe la conversación sigue saliendo', async () => {
    await runs(['r-x'], {})
    expect(stop()).not.toBeNull()
  })
})

describe('botones de una respuesta (requestSend)', () => {
  const press = async (text: string): Promise<void> => {
    await act(async () => useComposer.getState().requestSend(text, useComposer.getState().text))
    // Unas vueltas más: si el mensaje fuera a salir dos veces, saldría aquí.
    for (let i = 0; i < 3; i++) await act(async () => {})
  }

  it('en el chat principal envía el texto una vez y devuelve lo que estabas escribiendo', async () => {
    await type('a medias')
    await press('Empieza por la seguridad')
    expect(fake.sent).toEqual([{ projectId: 'p1', text: 'Empieza por la seguridad', filePaths: [] }])
    expect(useComposer.getState().text).toBe('a medias')
    expect(useComposer.getState().pendingSend).toBeNull()
  })

  it('en un hilo (y en el chat de al lado) lo envía una vez a esa conversación', async () => {
    pane.bound = { projectId: 'p1', conversationId: 'c-hilo', embedded: true, hilo: true }
    await act(async () => {
      const st = useCowork.getState()
      useCowork.setState({ live: { ...st.live, conversation: { id: 'c-hilo', title: 'Hilo', createdAt: 1, updatedAt: 1 } as never } })
    })
    await press('Empieza por la seguridad')
    expect(fake.sent).toEqual([{ projectId: 'p1', text: 'Empieza por la seguridad', filePaths: [], conversationId: 'c-hilo' }])
    expect(useComposer.getState().pendingSend).toBeNull()
  })
})
