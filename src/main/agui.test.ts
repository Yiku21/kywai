import { describe, expect, it } from 'vitest'
import type { ChatMessage, CoworkEvent, Task } from '@shared/types'
import { AguiTranslator, parseAguiInput, sseLine } from './agui'

const base = { id: 'e', ts: 0 }
const msg = (text: string, extra: Partial<ChatMessage> = {}): CoworkEvent => ({ ...base, kind: 'message.upsert', message: { id: 'm1', projectId: 'p', runId: 'r', author: { type: 'agent', agentId: 'claude' }, text, createdAt: 0, ...extra } })
const task = (status: Task['status']): CoworkEvent => ({ ...base, kind: 'task.upsert', task: { id: 't1', runId: 'r', title: 'Escribir el informe', status } as Task })

describe('AG-UI', () => {
  it('lee el último mensaje del usuario (texto o partes) y rechaza lo que no vale', () => {
    expect(parseAguiInput({ threadId: 'h', runId: 'r 1', messages: [{ role: 'user', content: 'viejo' }, { role: 'assistant', content: 'x' }, { role: 'user', content: [{ type: 'text', text: 'nuevo' }, { type: 'image' }] }] })).toEqual({ threadId: 'h', runId: 'r1', text: 'nuevo' })
    expect(() => parseAguiInput({ runId: 'r', messages: [{ role: 'assistant', content: 'x' }] })).toThrow(/role/)
    expect(() => parseAguiInput({ runId: '', messages: [{ role: 'user', content: 'x' }] })).toThrow(/runId/)
    expect(() => parseAguiInput([])).toThrow()
  })

  it('manda solo lo nuevo del texto, los pasos y el final', () => {
    const t = new AguiTranslator('h', 'ra', 'p', 'r')
    const out = [
      ...t.start(),
      ...t.feed(msg('Hola', { streaming: true })),
      ...t.feed(msg('Hola, mundo', { streaming: true })),
      ...t.feed(task('running')),
      ...t.feed(task('running')),
      ...t.feed(task('done')),
      ...t.feed(msg('Hola, mundo.')),
      ...t.feed({ ...base, kind: 'message.upsert', message: { id: 'otro', projectId: 'p', runId: 'otra', author: { type: 'agent', agentId: 'x' }, text: 'no', createdAt: 0 } }),
      ...t.feed({ ...base, kind: 'run.finished', runId: 'r', projectId: 'p', ok: true })
    ]
    expect(out).toEqual([
      { type: 'RUN_STARTED', threadId: 'h', runId: 'ra' },
      { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Hola' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: ', mundo' },
      { type: 'STEP_STARTED', stepName: 'Escribir el informe' },
      { type: 'STEP_FINISHED', stepName: 'Escribir el informe' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: '.' },
      { type: 'TEXT_MESSAGE_END', messageId: 'm1' },
      { type: 'RUN_FINISHED', threadId: 'h', runId: 'ra' }
    ])
    expect(t.done).toBe(true)
    expect(t.feed(msg('más'))).toEqual([])
  })

  it('un fallo cierra el mensaje abierto y acaba en RUN_ERROR; un plan que aprobar termina la ejecución', () => {
    const t = new AguiTranslator('h', 'ra', 'p', 'r')
    t.feed(msg('A medias', { streaming: true }))
    expect(t.feed({ ...base, kind: 'run.finished', runId: 'r', projectId: 'p', ok: false })).toEqual([{ type: 'TEXT_MESSAGE_END', messageId: 'm1' }, expect.objectContaining({ type: 'RUN_ERROR' })])
    const p = new AguiTranslator('h', 'ra', 'p', 'r')
    const out = p.feed(msg('Te propongo esto', { proposal: { tasks: [] } as never }))
    expect(out.map((e) => e.type)).toEqual(['TEXT_MESSAGE_START', 'TEXT_MESSAGE_CONTENT', 'TEXT_MESSAGE_END', 'CUSTOM', 'RUN_FINISHED'])
    expect(out.at(-1)).toEqual(expect.objectContaining({ result: { waitingFor: 'plan', messageId: 'm1' } }))
    expect(sseLine({ type: 'STEP_STARTED', stepName: 'x' })).toBe('data: {"type":"STEP_STARTED","stepName":"x"}\n\n')
  })
})
