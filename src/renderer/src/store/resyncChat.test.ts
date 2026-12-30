import { describe, expect, it, vi } from 'vitest'
import type { ProjectState } from '@shared/types'

// El motor simulado: lo que enviaste ya está guardado allí aunque el evento no llegara a esta ventana.
const fake = vi.hoisted(() => ({ loadProject: vi.fn(), getConversation: vi.fn() }))
vi.mock('@/lib/api', () => ({ api: fake }))

const { useCowork } = await import('./cowork')

function state(projectId: string, texts: string[]): ProjectState {
  return {
    project: { id: projectId, name: 'Proyecto', createdAt: 0 },
    messages: texts.map((text, i) => ({ id: `m${i}`, projectId, runId: `r${i}`, author: { type: 'user' }, text, createdAt: i })),
    tasks: [],
    artifacts: [],
    attachments: [],
    conversation: { id: 'c1', title: '', createdAt: 0 }
  } as unknown as ProjectState
}

describe('resyncChat: lo enviado sale en el chat aunque se pierda el evento', () => {
  it('vuelve a pedir la conversación abierta y pinta el mensaje y la respuesta', async () => {
    useCowork.getState().loadProjectState(state('p1', []))
    fake.loadProject.mockResolvedValueOnce(state('p1', ['todo bien ?', '¡Muy bien!']))
    await useCowork.getState().resyncChat()
    expect(fake.loadProject).toHaveBeenCalledWith('p1')
    expect(useCowork.getState().live.messages.map((m) => m.text)).toEqual(['todo bien ?', '¡Muy bien!'])
  })

  it('no pisa otro proyecto si cambiaste mientras llegaba la respuesta', async () => {
    useCowork.getState().loadProjectState(state('p1', []))
    let answer: (s: ProjectState) => void = () => {}
    fake.loadProject.mockReturnValueOnce(new Promise<ProjectState>((ok) => (answer = ok)))
    const pending = useCowork.getState().resyncChat()
    useCowork.getState().loadProjectState(state('p2', ['otro']))
    answer(state('p1', ['viejo']))
    await pending
    expect(useCowork.getState().live.project?.id).toBe('p2')
    expect(useCowork.getState().live.messages.map((m) => m.text)).toEqual(['otro'])
  })

  it('sin conexión no rompe nada', async () => {
    useCowork.getState().loadProjectState(state('p1', ['hola']))
    fake.loadProject.mockRejectedValueOnce(new Error('sin red'))
    await expect(useCowork.getState().resyncChat()).resolves.toBeUndefined()
    expect(useCowork.getState().live.messages.map((m) => m.text)).toEqual(['hola'])
  })
})
