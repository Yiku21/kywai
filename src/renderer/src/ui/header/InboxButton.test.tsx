// «Te necesita»: el número, la lista y la píldora dicen lo mismo; abrir la sección de un aviso lo quita; y las tareas en
// pausa archivadas se recuperan desde el historial.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InboxItem } from '@shared/types'

const h = vi.hoisted(() => ({ api: { listInbox: vi.fn(), actInbox: vi.fn(), openConversation: vi.fn(), loadProject: vi.fn(), onEvent: () => () => undefined } }))
vi.mock('@/lib/api', async (original) => ({ ...(await original<object>()), api: h.api }))

import { useCowork } from '@/store/cowork'
import { useAvisosVistos } from '@/lib/avisosVistos'
import { useComposer } from '../left/composerStore'
import { remolinoVistaActual, setRemolinoVista } from '../space/RemolinoPortada'
import { WaitingPill } from '../StatusBar'
import { InboxButton } from './InboxButton'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
} as unknown as typeof ResizeObserver

const item = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({ id, kind: 'failed', title: id, actions: [{ id: 'dismiss', label: 'Entendido' }], createdAt: Date.now(), ...over })
const grabacion = item('Grabación lista: Reunión', { kind: 'message', key: 'grabacion:1', createdAt: 1 })

function Todo({ seccion }: { seccion?: string }) {
  useAvisosVistos(seccion)
  return (
    <>
      <InboxButton />
      <WaitingPill />
    </>
  )
}

let host: HTMLDivElement
let root: Root
const pinta = (seccion?: string): Promise<void> => act(async () => root.render(<Todo seccion={seccion} />))
const boton = (texto: RegExp): HTMLButtonElement => [...document.querySelectorAll('button')].find((x) => texto.test(x.textContent || x.getAttribute('aria-label') || ''))!
const pulsa = (x: HTMLElement): Promise<void> => act(async () => x.click())
const oculta = (v: boolean): void => void Object.defineProperty(document, 'hidden', { configurable: true, value: v })

beforeEach(() => {
  h.api.listInbox.mockReset().mockResolvedValue([])
  h.api.actInbox.mockReset().mockImplementation(async (id: string) => ({ item: { ...item(id), resolvedAt: 1 } }))
  useCowork.setState({ mode: 'live', inbox: [] })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  oculta(false)
})

describe('«Te necesita»', () => {
  it('el número es el de avisos de la lista, también con más de 9', async () => {
    const abiertos = Array.from({ length: 12 }, (_, n) => item(`a${n}`))
    useCowork.setState({ inbox: [...abiertos, item('hecho', { kind: 'done' }), item('cerrado', { resolvedAt: 1 }), item('fuera', { dismissedAt: 1 })] })
    await pinta()
    expect(document.querySelector('[data-badge]')?.textContent).toBe('12')
    await pulsa(document.querySelector('[data-tour="te-necesita"]')!)
    expect(document.querySelectorAll('[role=dialog] li')).toHaveLength(12)
  })

  it('al abrir Grabaciones se va su aviso, y con él la píldora; los demás siguen', async () => {
    useCowork.setState({ inbox: [grabacion, item('otro')] })
    await pinta('inicio')
    expect(host.textContent).toContain('Grabación lista')
    expect(h.api.actInbox).not.toHaveBeenCalled()
    await pinta('grabaciones')
    expect(h.api.actInbox.mock.calls).toEqual([[grabacion.id, 'dismiss']])
    expect(host.textContent).not.toContain('Grabación lista')
    expect(useCowork.getState().inbox.map((i) => i.id)).toEqual(['otro'])
  })

  it('con la ventana oculta espera a que vuelvas', async () => {
    oculta(true)
    useCowork.setState({ inbox: [grabacion] })
    await pinta('grabaciones')
    expect(h.api.actInbox).not.toHaveBeenCalled()
    oculta(false)
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(h.api.actInbox).toHaveBeenCalledTimes(1)
  })

  it('descartar el aviso quita la píldora', async () => {
    useCowork.setState({ inbox: [grabacion] })
    await pinta()
    await pulsa(document.querySelector('[data-tour="te-necesita"]')!)
    await pulsa(document.querySelector('[aria-label="Descartar este aviso"]')!)
    expect(host.textContent).not.toContain('Grabación lista')
  })

  it('el historial enseña las pausas archivadas y las recupera', async () => {
    h.api.listInbox.mockResolvedValue([item('vieja', { kind: 'paused', resolvedAt: 1, archivedAt: 1 }), item('cerrada', { resolvedAt: 1 })])
    await pinta()
    await pulsa(document.querySelector('[data-tour="te-necesita"]')!)
    await pulsa(boton(/Historial de tareas en pausa · 1/))
    await pulsa(boton(/^Recuperar$/))
    expect(h.api.actInbox.mock.calls[0].slice(0, 2)).toEqual(['vieja', 'restore'])
  })
})

describe('«Lo contesto en el chat»', () => {
  const contesto = { id: 'dismiss', label: 'Lo contesto en el chat' }
  const pregunta = item('q', { kind: 'question', projectId: 'p2', runId: 'r1', conversationId: 'c7', messageId: 'm3', actions: [contesto] })
  const estado = (projectId: string, conversationId: string): unknown => ({ project: { id: projectId }, conversation: { id: conversationId } })
  const carga = vi.fn()
  const real = useCowork.getState().loadProjectState

  beforeEach(() => {
    h.api.openConversation.mockReset().mockImplementation(async (p: string, c: string) => estado(p, c))
    h.api.loadProject.mockReset()
    carga.mockReset()
    useCowork.setState({ loadProjectState: carga, focusMessage: null, leftTab: 'tasks', mobileView: 'space' })
    useComposer.setState({ text: '' })
    setRemolinoVista('inicio')
  })
  afterEach(() => useCowork.setState({ loadProjectState: real }))

  const abreYPulsa = async (i: InboxItem): Promise<void> => {
    useCowork.setState({ inbox: [i] })
    await pinta()
    await pulsa(document.querySelector('[data-tour="te-necesita"]')!)
    await pulsa(boton(/^Lo contesto en el chat$/))
  }

  it('abre la conversación de la pregunta, en su tarjeta, y cierra el aviso', async () => {
    await abreYPulsa(pregunta)
    expect(h.api.openConversation.mock.calls).toEqual([['p2', 'c7']])
    expect(carga).toHaveBeenCalledWith(estado('p2', 'c7'))
    expect(useCowork.getState()).toMatchObject({ leftTab: 'chat', mobileView: 'chat', focusMessage: { id: 'm3' } })
    expect(remolinoVistaActual()).toBe('chats')
    expect(h.api.actInbox.mock.calls[0].slice(0, 2)).toEqual(['q', 'dismiss'])
    expect(useComposer.getState().text).toBe('')
    expect(boton(/^Lo contesto en el chat$/)).toBeUndefined()
  })

  it('una pregunta que no está en el chat sale citada, sin borrar lo que escribías', async () => {
    useComposer.setState({ text: 'a medias' })
    await abreYPulsa({ ...pregunta, messageId: undefined, detail: '¿Qué color?' })
    expect(useComposer.getState().text).toBe('a medias\n\n> ¿Qué color?\n\n')
  })

  it('si el chat ya no existe, lo dice y el aviso se queda', async () => {
    h.api.openConversation.mockRejectedValue(new Error('Esa conversación ya no existe'))
    await abreYPulsa(pregunta)
    expect(document.body.textContent).toContain('Esa conversación ya no existe')
    expect(h.api.actInbox).not.toHaveBeenCalled()
    expect(useCowork.getState().inbox).toHaveLength(1)
  })

  it('el mismo botón interno en otros avisos no lleva a ningún chat', async () => {
    useCowork.setState({ inbox: [item('rutina', { kind: 'question', projectId: 'p2', actions: [{ id: 'dismiss', label: 'Que siga observando' }] })] })
    await pinta()
    await pulsa(document.querySelector('[data-tour="te-necesita"]')!)
    await pulsa(boton(/^Que siga observando$/))
    expect(h.api.openConversation).not.toHaveBeenCalled()
    expect(h.api.actInbox).toHaveBeenCalledTimes(1)
  })
})
