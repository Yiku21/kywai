import { describe, expect, it } from 'vitest'
import type { ChatMessage, ConversationSummary } from '@shared/types'
import { citedSessionIds, resolveCitedSessions, type SessionLookupDeps } from './sessionLookup'

const A = '8821be9c-a322-4a40-8053-87a8b67f07a7'
const B = '11111111-2222-4333-8444-555555555555'
const msg = (i: number, type: 'user' | 'agent', text: string): ChatMessage =>
  ({ id: `m${i}`, projectId: 'p', author: type === 'user' ? { type: 'user' } : { type: 'agent', agentId: 'hermes' }, text, createdAt: 1_700_000_000_000 + i }) as ChatMessage
const summary = (projectId: string, id: string, chatSessionId: string): ConversationSummary =>
  ({ id, projectId, title: 'Poner al día la memoria', createdAt: 1, updatedAt: 2, messageCount: 2, chatSessionId }) as ConversationSummary

function deps(extra: Partial<SessionLookupDeps> = {}): SessionLookupDeps {
  return {
    conversations: () => [summary('otro-proyecto', 'c-1', A), summary('este', 'c-2', B)],
    messages: (_p, c) => (c === 'c-1' ? [msg(1, 'user', 'Falla el vídeo, mi clave es \u0073k-proj-AbCdEfGhIjKlMnOpQrStUv123456'), msg(2, 'agent', 'Lo miro')] : [msg(1, 'user', 'otra')]),
    projectName: (id) => (id === 'otro-proyecto' ? 'kywai' : undefined),
    ...extra
  }
}

describe('citar un session id en el chat', () => {
  it('encuentra los ids del texto, sin repetir y en minúsculas', () => {
    expect(citedSessionIds(`Revisa ${A.toUpperCase()} y también ${A} y ${B}.`)).toEqual([A, B])
    expect(citedSessionIds('sin ids, ni 1234-5678')).toEqual([])
  })

  it('una conversación de otro proyecto del mismo equipo llega como copia sin claves', () => {
    const [c] = resolveCitedSessions(`Este es el id de la conversación ${A} para ver cómo lo solucionamos`, deps())
    expect(c.session).toBe(A)
    expect(c.projectId).toBe('otro-proyecto')
    expect(c.fileName).toBe('conversacion-8821be9c.md')
    expect(c.markdown).toContain('Proyecto: kywai')
    expect(c.markdown).toContain('Falla el vídeo')
    expect(c.markdown).not.toContain('sk-proj-AbCd')
  })

  it('no se da a sí misma la conversación donde se escribe, ni resuelve ids que no son de este equipo', () => {
    expect(resolveCitedSessions(`mira ${B}`, deps(), B)).toEqual([])
    expect(resolveCitedSessions('mira 00000000-0000-4000-8000-000000000000', deps())).toEqual([])
  })

  it('una conversación que no se puede leer no tumba el envío', () => {
    const out = resolveCitedSessions(`mira ${A} y ${B}`, deps({ messages: (_p, c) => { if (c === 'c-1') throw new Error('no se lee'); return [msg(1, 'user', 'hola')] } }))
    expect(out.map((x) => x.session)).toEqual([B])
  })

  it('como mucho resuelve tres ids por mensaje', () => {
    const ids = [A, B, '22222222-3333-4444-8555-666666666666', '33333333-4444-4555-8666-777777777777']
    expect(citedSessionIds(ids.join(' '))).toHaveLength(3)
  })
})
