import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '@shared/types'
import { findResult, resultTag, takeResultRef } from './resultRef'

const msg = (id: string, o: Partial<ChatMessage> = {}): ChatMessage => ({ id, projectId: 'p', runId: 'r1', author: { type: 'agent', agentId: 'codex' }, text: 'Informe.', createdAt: 1, ...o })
const result = (id: string, title: string, o: { runId?: string; folded?: true; status?: 'running' | 'done' | 'failed' } = {}): ChatMessage =>
  msg(id, { runId: o.runId ?? 'r1', work: { taskId: `t-${id}`, title, status: o.status ?? 'done', startedAt: 1, ...(o.folded ? { folded: true } : {}) } as unknown as ChatMessage['work'] })

describe('un resultado se señala, no se vuelve a resumir', () => {
  it('la marca sale del texto y da el título, venga como venga escrita', () => {
    expect(takeResultRef('Hay 3 fallos.\nVER_RESULTADO: Revisar la web')).toEqual({ text: 'Hay 3 fallos.', title: 'Revisar la web' })
    expect(takeResultRef('Hay 3 fallos.\n\n**VER_RESULTADO:** «Revisar la web»')).toEqual({ text: 'Hay 3 fallos.', title: 'Revisar la web' })
    expect(takeResultRef('Sin marca.')).toEqual({ text: 'Sin marca.', title: '' })
  })

  it('solo se marcan los resultados terminados', () => {
    expect(resultTag(result('a', 'Revisar la web'))).toBe(' [resultado de «Revisar la web»]')
    expect(resultTag(result('a', 'Revisar la web', { status: 'running' }))).toBe('')
    expect(resultTag(msg('a'))).toBe('')
  })

  it('encuentra el mensaje aunque el título llegue con algún cambio, y el más reciente si se repite', () => {
    const chat = { messages: [result('a', 'Revisar la web de la tienda'), result('b', 'Calcular costes'), result('c', 'Revisar la web de la tienda', { runId: 'r2' })] }
    expect(findResult('Revisar web de la tienda', [chat])?.messageId).toBe('c')
    expect(findResult('Escribir el contrato', [chat])).toBeNull()
    expect(findResult('', [chat])).toBeNull()
  })

  it('si el informe está plegado lleva a la respuesta final, también en otro hilo', () => {
    const hilo = { conversationId: 'c-hilo', messages: [result('a', 'Revisar la web', { folded: true }), msg('final', { text: 'La web va bien.' }), msg('otra', { runId: 'r2' })] }
    expect(findResult('Revisar la web', [{ messages: [] }, hilo])).toEqual({ messageId: 'final', conversationId: 'c-hilo', title: 'Revisar la web' })
  })
})
