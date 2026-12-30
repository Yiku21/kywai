// «1 tarea falló hoy»: al pulsarlo se ve qué falló y por qué, y desde ahí se va al chat donde se pidió, aunque sea un hilo.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '@shared/types'

const h = vi.hoisted(() => ({
  api: { getTaskTrace: vi.fn(), conversationOfRun: vi.fn(), openConversation: vi.fn(), loadProject: vi.fn(), onEvent: () => () => undefined }
}))
vi.mock('@/lib/api', async (original) => ({ ...(await original<object>()), api: h.api }))

import { useCowork } from '@/store/cowork'
import { remolinoVistaActual, setRemolinoVista } from './space/RemolinoPortada'
import { StatusBar } from './StatusBar'
import { TareasFallidasDialog } from './trace/TareasFallidasDialog'
import { TaskTraceDialog } from './trace/TaskTraceDialog'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
} as unknown as typeof ResizeObserver
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, projectId: 'p1', runId: `run-${id}`, title: `Tarea ${id}`, description: '', agentId: 'claude', dependsOn: [], status: 'failed', difficulty: 'simple',
  createdAt: Date.now(), finishedAt: Date.now(), artifactIds: [], error: `Motivo ${id}`, ...over
}) as Task

let host: HTMLDivElement
let root: Root
const pinta = async (...tasks: Task[]): Promise<void> => {
  const st = useCowork.getState()
  useCowork.setState({ live: { ...st.live, project: { id: 'p1', name: 'P' } as never, conversation: { id: 'principal' } as never, messages: [], tasks: Object.fromEntries(tasks.map((x) => [x.id, x])) } })
  await act(async () => root.render(<><StatusBar /><TareasFallidasDialog /><TaskTraceDialog /></>))
}
const pulsa = (texto: RegExp): Promise<void> => act(async () => [...document.querySelectorAll('button')].find((x) => texto.test(x.textContent ?? ''))!.click())
const ventana = (id: string): HTMLElement | null => document.querySelector(`[aria-labelledby="${id}"]`)

beforeEach(() => {
  h.api.getTaskTrace.mockReset().mockResolvedValue([])
  h.api.conversationOfRun.mockReset().mockResolvedValue('hilo')
  h.api.openConversation.mockReset().mockImplementation(async (projectId: string, id: string) => ({
    project: { id: projectId, name: 'P' }, conversation: { id, title: '', createdAt: 1 }, tasks: [], artifacts: [], attachments: [],
    messages: [{ id: 'm1', projectId, runId: 'run-a', role: 'agent', text: 'x', createdAt: 1 }]
  }))
  useCowork.setState({ mode: 'live', trace: null, fallidasOpen: null, focusMessage: null, runConversations: {} })
  setRemolinoVista('inicio')
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('«1 tarea falló hoy»', () => {
  it('con una, abre la tarea con el motivo', async () => {
    await pinta(task('a'), task('vieja', { finishedAt: Date.now() - 48 * 3_600_000 }))
    await pulsa(/1 tarea falló hoy/)
    expect(ventana('trace-title')?.textContent).toContain('Tarea a')
    expect(ventana('trace-title')?.textContent).toContain('Motivo a')
  })

  it('«Ir al chat» lleva a su hilo desde Inicio y baja a su mensaje', async () => {
    await pinta(task('a'))
    await pulsa(/1 tarea falló hoy/)
    await pulsa(/Ir al chat/)
    expect(h.api.conversationOfRun).toHaveBeenCalledWith('p1', 'run-a')
    expect(h.api.openConversation).toHaveBeenCalledWith('p1', 'hilo')
    expect(remolinoVistaActual()).toBe('chats')
    expect(useCowork.getState().focusMessage?.id).toBe('m1')
    expect(ventana('trace-title')).toBeNull()
  })

  it('si el chat ya no se puede abrir, lo dice y no cierra la tarea', async () => {
    h.api.openConversation.mockRejectedValue(new Error('Esa conversación ya no existe'))
    await pinta(task('a'))
    await pulsa(/1 tarea falló hoy/)
    await pulsa(/Ir al chat/)
    expect(ventana('trace-title')?.textContent).toContain('Esa conversación ya no existe')
  })

  it('con varias, enseña la lista de hoy y cada una se abre', async () => {
    await pinta(task('a'), task('b', { error: undefined }), task('vieja', { finishedAt: Date.now() - 48 * 3_600_000 }))
    await pulsa(/2 tareas fallaron hoy/)
    const lista = ventana('fallidas-title')!
    expect(lista.querySelectorAll('li')).toHaveLength(2)
    expect(lista.textContent).toContain('El agente no dejó escrito el motivo.')
    await pulsa(/Tarea b/)
    expect(ventana('trace-title')?.textContent).toContain('Tarea b')
  })
})
