import { expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({ loadProject: vi.fn(), getConversation: vi.fn() }))
vi.mock('@/lib/api', () => ({ api: fake }))
const { useCowork } = await import('./cowork')

const state = (id: string, c: string): never => ({ project: { id, name: id, createdAt: 0 }, messages: [], tasks: [], artifacts: [], attachments: [], conversation: { id: c, title: '', createdAt: 0 } }) as never

it('una respuesta que llega tarde no te saca del proyecto que acabas de elegir', async () => {
  useCowork.getState().loadProjectState(state('A', 'a1'))
  let answer: (s: never) => void = () => {}
  fake.loadProject.mockReturnValueOnce(new Promise((r) => (answer = r as never)))
  useCowork.getState().applyEvent({ id: 'e', ts: 1, kind: 'chat.cleared', projectId: 'A', conversationId: 'a2' } as never)
  useCowork.getState().loadProjectState(state('B', 'b1'))
  answer(state('A', 'a2'))
  await new Promise((r) => setTimeout(r, 0))
  expect(useCowork.getState().live.project?.id).toBe('B')
})
