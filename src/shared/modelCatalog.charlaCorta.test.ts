import { describe, expect, it } from 'vitest'
import { SHORT_CHAT_CHARS, effortFor, isShortChat } from './modelCatalog'

// 28 nov 2026: un «hola» a Codex con esfuerzo alto y 16 000 tokens de herramientas tardaba 5 s.
describe('mensajes directos cortos', () => {
  it('un saludo o una pregunta suelta es charla corta; lo largo o con adjuntos no', () => {
    expect(isShortChat('hola')).toBe(true)
    expect(isShortChat('  ¿qué hora es en Tokio?  ')).toBe(true)
    expect(isShortChat('x'.repeat(SHORT_CHAT_CHARS))).toBe(true)
    expect(isShortChat('x'.repeat(SHORT_CHAT_CHARS + 1))).toBe(false)
    expect(isShortChat('')).toBe(false)
    expect(isShortChat('   ')).toBe(false)
    expect(isShortChat('mira esta foto', 1)).toBe(false)
  })
  it('Claude, Codex y Muse razonan poco en la charla corta, también en lo difícil', () => {
    for (const who of ['claude', 'codex', 'muse'] as const) {
      expect(effortFor(who, 'medium', { shortChat: true })).toBe('low')
      expect(effortFor(who, 'hard', { shortChat: true })).toBe('low')
    }
  })
  it('sin charla corta, el esfuerzo sigue como siempre', () => {
    expect(effortFor('claude', 'medium')).toBe('high')
    expect(effortFor('codex', 'hard')).toBe('xhigh')
    expect(effortFor('codex', 'medium', { shortChat: false })).toBe('high')
  })
  it('Gemini razona poco en la charla corta, medio en lo fácil y como siempre en el resto (3 dic 2026)', () => {
    expect(effortFor('gemini', 'medium', { shortChat: true })).toBe('low')
    expect(effortFor('gemini', 'easy')).toBe('medium')
    expect(effortFor('gemini', 'medium', { visual: true })).toBe('medium')
    expect(effortFor('gemini', 'medium')).toBeUndefined()
  })
  it('Hermes y los agentes de catálogo con esfuerzo razonan poco en la charla corta', () => {
    expect(effortFor('hermes', 'medium', { shortChat: true })).toBe('low')
    expect(effortFor('hermes', 'hard')).toBeUndefined()
    const openclaw = { provider: 'cli' as const, cli: { effortArgs: ['--thinking', '{effort}'] } }
    expect(effortFor(openclaw, 'hard', { shortChat: true })).toBe('low')
    expect(effortFor(openclaw, 'hard')).toBe('high')
  })
  it('un agente sin esfuerzo por tarea sigue sin él', () => {
    expect(effortFor('ollama', 'medium', { shortChat: true })).toBeUndefined()
  })
})
