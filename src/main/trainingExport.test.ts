// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '@shared/types'
import { cleanForTraining, parseTrainingExport, toJsonl, trainingPairs } from './trainingExport'

const msg = (p: Partial<ChatMessage>): ChatMessage => ({ id: Math.random().toString(36), projectId: 'p', runId: 'r', author: { type: 'user' }, text: '', createdAt: 1, ...p }) as ChatMessage

describe('exportar ejemplos para ajustar el Agente kywai', () => {
  it('reconoce la orden', () => {
    expect(parseTrainingExport('/exportar-entrenamiento')).toBe(true)
    expect(parseTrainingExport('/entrenamiento ')).toBe(true)
    expect(parseTrainingExport('/exportar-entrenamiento ya')).toBe(false)
  })

  it('tapa lo personal y quita «Para la memoria»', () => {
    const t = cleanForTraining('Escribe a ana@ejemplo.com o al +34 612 345 678 con \u0073k-ant-abcdefghijklmnopqrstuvwx\n\n## Para la memoria\n- hecho: x')
    expect(t).not.toMatch(/ana@ejemplo|612 345|sk-ant|Para la memoria/)
    expect(t).toContain('[correo]')
    expect(t).toContain('[teléfono]')
  })

  it('une cada respuesta valorada con lo que se pidió en esa petición', () => {
    const chat = [
      msg({ runId: 'a', text: 'Haz el test del login' }),
      msg({ runId: 'a', author: { type: 'agent', agentId: 'k' } as ChatMessage['author'], text: 'Hecho: test en login.test.ts', rating: 'up' }),
      msg({ runId: 'b', text: 'Resume el README' }),
      msg({ runId: 'b', author: { type: 'agent', agentId: 'k' } as ChatMessage['author'], text: 'No puedo', rating: 'down' }),
      msg({ runId: 'c', author: { type: 'agent', agentId: 'k' } as ChatMessage['author'], text: 'Sin petición', rating: 'up' }),
      msg({ runId: 'd', text: 'Sin valorar' }),
      msg({ runId: 'd', author: { type: 'agent', agentId: 'k' } as ChatMessage['author'], text: 'Respuesta' })
    ]
    const { good, bad } = trainingPairs(chat)
    expect(good).toEqual([{ messages: [{ role: 'user', content: 'Haz el test del login' }, { role: 'assistant', content: 'Hecho: test en login.test.ts' }] }])
    expect(bad).toHaveLength(1)
    expect(toJsonl(good).trim().split('\n')).toHaveLength(1)
    expect(toJsonl([])).toBe('')
  })
})
