// «Compartir en el chat»: una tarjeta o un archivo de kywai Colab va a una conversación (queda en el cuadro de
// escribir) o al chat de un amigo (se manda).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PizarraItem } from '@shared/pizarraItems'

const fx = vi.hoisted(() => ({
  enviados: [] as Array<{ code: string; text: string }>,
  abiertas: [] as Array<{ projectId: string; id: string }>,
  guardados: [] as string[],
  subidas: [] as Array<{ code: string; nombre: string; texto: string }>
}))

vi.mock('@/lib/api', () => ({
  isWeb: true,
  api: {
    recentConversations: async () => [
      { id: 'c-actual', projectId: 'p1', title: 'Plan del curso', createdAt: 1, updatedAt: 2, messageCount: 4 },
      { id: 'c-otra', projectId: 'p2', title: 'Ideas de logo', createdAt: 1, updatedAt: 1, messageCount: 3 },
      { id: 'c-vacia', projectId: 'p2', title: 'Sin nada', createdAt: 1, updatedAt: 1, messageCount: 0 }
    ],
    friendsState: async () => ({
      available: true,
      yo: { codigo: 'ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Yo' },
      amigos: [{ codigo: 'JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Ana' }],
      recibidas: [], enviadas: [], pendientes: 0
    }),
    friendsSend: async (code: string, text: string) => {
      fx.enviados.push({ code, text })
      return { id: 1, mio: true, texto: text, creado: 1 }
    },
    openConversation: async (projectId: string, id: string) => {
      fx.abiertas.push({ projectId, id })
      return { project: { id: projectId }, conversation: { id, title: 'Ideas de logo', createdAt: 1 } }
    },
    savePastedFile: async (name: string) => {
      fx.guardados.push(name)
      return '/tmp/' + name
    }
  }
}))
vi.mock('@/lib/friendUpload', () => ({
  uploadFriendFile: async (code: string, file: File, texto: string) => {
    fx.subidas.push({ code, nombre: file.name, texto })
    return { id: 2, mio: true, texto, creado: 1 }
  }
}))

import { useCowork } from '@/store/cowork'
import { useComposer } from '../../left/composerStore'
import { PizarraCompartirChat } from './PizarraCompartirChat'

let root: Root
let host: HTMLDivElement

const item = (kind: PizarraItem['kind'], data: Record<string, unknown>): PizarraItem => ({
  id: 'x', kind, x: 0, y: 0, w: 200, h: 100, rotation: 0, z: 1, locked: false, data, creadoPor: 'ana', creado: 1, actualizado: 1
})

const tick = async (n = 12): Promise<void> => {
  await act(async () => {
    for (let i = 0; i < n; i++) await Promise.resolve()
  })
}
const texto = (): string => document.body.textContent ?? ''
const radio = (con: string): HTMLInputElement =>
  (Array.from(document.querySelectorAll('label')).find((l) => (l.textContent ?? '').includes(con)) as HTMLLabelElement).querySelector('input') as HTMLInputElement
const boton = (con: string): HTMLButtonElement => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').includes(con)) as HTMLButtonElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fx.enviados = []
  fx.abiertas = []
  fx.guardados = []
  fx.subidas = []
  useComposer.setState({ text: '', files: [] })
  // El cambio de conversación de verdad lo hace el almacén; aquí basta con saber que se pidió.
  useCowork.setState({ loadProjectState: () => undefined })
  useCowork.setState((s) => ({ live: { ...s.live, project: { id: 'p1', name: 'Curso' } as never, conversation: { id: 'c-actual', title: 'Plan del curso', createdAt: 1 } } }))
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const abrir = async (it: PizarraItem, alAviso = vi.fn(), obtenerArchivo = async () => new File(['hola'], 'plan.pdf', { type: 'application/pdf' })) => {
  const alCerrar = vi.fn()
  act(() => root.render(<PizarraCompartirChat item={it} obtenerArchivo={obtenerArchivo} alAviso={alAviso} alCerrar={alCerrar} />))
  await tick()
  return { alAviso, alCerrar }
}

describe('PizarraCompartirChat', () => {
  it('lista la conversación actual, las otras con mensajes y los amigos', async () => {
    await abrir(item('stickyNote', { texto: 'Idea' }))
    expect(texto()).toContain('Esta conversación')
    expect(texto()).toContain('Plan del curso')
    expect(texto()).toContain('Otras conversaciones')
    expect(texto()).toContain('Ideas de logo')
    expect(texto()).not.toContain('Sin nada')
    expect(texto()).toContain('Ana')
    // Sin elegir destino no se puede enviar.
    expect(boton('Poner en el chat').disabled).toBe(true)
  })

  it('una tarjeta a la conversación actual: su texto queda en el cuadro de escribir, sin enviarse', async () => {
    useComposer.setState({ text: 'Mira esto' })
    const { alAviso, alCerrar } = await abrir(item('stickyNote', { texto: 'Reunión el lunes' }))
    await act(async () => radio('Plan del curso').click())
    await act(async () => boton('Poner en el chat').click())
    await tick()
    expect(useComposer.getState().text).toBe('Mira esto\n\nReunión el lunes')
    expect(fx.abiertas).toEqual([])
    expect(alAviso).toHaveBeenCalled()
    expect(alCerrar).toHaveBeenCalled()
  })

  it('un archivo a otra conversación: la abre y lo deja adjunto en el cuadro de escribir', async () => {
    const { alCerrar } = await abrir(item('file', { src: 'abc', nombre: 'plan.pdf' }))
    await act(async () => radio('Ideas de logo').click())
    await act(async () => boton('Poner en el chat').click())
    await tick()
    expect(fx.abiertas).toEqual([{ projectId: 'p2', id: 'c-otra' }])
    expect(fx.guardados).toEqual(['plan.pdf'])
    expect(useComposer.getState().files).toEqual(['/tmp/plan.pdf'])
    expect(alCerrar).toHaveBeenCalled()
  })

  it('una tarjeta a un amigo: se manda su texto con el mensaje que pongas', async () => {
    const { alAviso } = await abrir(item('stickyNote', { texto: 'Reunión el lunes' }))
    await act(async () => radio('Ana').click())
    const campo = document.querySelector('input[aria-label="Mensaje (opcional)"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, '¿Te viene bien?')
      campo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(boton('Enviar a Ana')).toBeDefined()
    await act(async () => boton('Enviar a Ana').click())
    await tick()
    expect(fx.enviados).toEqual([{ code: 'JKLMNPQR', text: '¿Te viene bien?\n\nReunión el lunes' }])
    expect(alAviso).toHaveBeenCalledWith('Enviado a Ana.')
  })

  it('un archivo a un amigo: se sube a su chat', async () => {
    await abrir(item('image', { src: 'abc', nombre: 'foto.png' }))
    await act(async () => radio('Ana').click())
    await act(async () => boton('Enviar a Ana').click())
    await tick()
    expect(fx.subidas).toEqual([{ code: 'JKLMNPQR', nombre: 'plan.pdf', texto: '' }])
  })

  it('una tabla va como tabla de texto y Esc cierra sin hacer nada', async () => {
    const { alCerrar } = await abrir(item('table', { celdas: [['A', 'B'], ['1', '2']] }))
    expect(texto()).toContain('| A | B |')
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(alCerrar).toHaveBeenCalled()
    expect(fx.enviados).toEqual([])
  })

  it('si falla el envío al amigo lo dice y no cierra', async () => {
    const { alCerrar } = await abrir(item('image', { src: 'abc', nombre: 'foto.png' }), vi.fn(), async () => {
      throw new Error('Sin conexión con el archivo')
    })
    await act(async () => radio('Ana').click())
    await act(async () => boton('Enviar a Ana').click())
    await tick()
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Sin conexión con el archivo')
    expect(alCerrar).not.toHaveBeenCalled()
  })
})
