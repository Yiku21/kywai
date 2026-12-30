import { describe, expect, it } from 'vitest'
import { ADVICE_ANSWER_MAX, saverApplies, startAdviceNote, startAdvicePrompt, wantsStartAdvice } from './advisor'

describe('consejo al empezar', () => {
  it('solo en las tareas difíciles normales y si no está apagado', () => {
    expect(wantsStartAdvice({ difficulty: 'hard' }, undefined)).toBe(true)
    expect(wantsStartAdvice({ difficulty: 'hard' }, true)).toBe(true)
    expect(wantsStartAdvice({ difficulty: 'hard' }, false)).toBe(false)
    expect(wantsStartAdvice({ difficulty: 'medium' }, true)).toBe(false)
    expect(wantsStartAdvice({ difficulty: 'hard', quick: true }, true)).toBe(false)
    expect(wantsStartAdvice({ difficulty: 'hard', direct: true }, true)).toBe(false)
    expect(wantsStartAdvice({ difficulty: 'hard', special: true }, true)).toBe(false)
    expect(wantsStartAdvice({ difficulty: 'hard', fixing: true }, true)).toBe(false)
  })

  it('el encargo al consejero pide enfoque, riesgos y cómo comprobarlo, sin tocar nada', () => {
    const p = startAdvicePrompt({ advisor: 'Codex', asker: 'Claude', taskTitle: 'Migrar la base', description: 'Pasar a Postgres', acceptance: 'Los tests pasan', language: 'Responde en español.' })
    expect(p).toContain('Codex')
    expect(p).toContain('«Migrar la base»')
    expect(p).toContain('No hagas la tarea ni cambies nada')
    expect(p).toContain('Pasar a Postgres')
    expect(p).toContain('Los tests pasan')
  })

  it('la nota del consejo se recorta y vacía no añade nada', () => {
    expect(startAdviceNote('Codex', '   ')).toBe('')
    const n = startAdviceNote('Codex', 'x'.repeat(ADVICE_ANSWER_MAX + 50))
    expect(n).toContain('Consejo de Codex antes de empezar')
    expect(n.length).toBeLessThan(ADVICE_ANSWER_MAX + 400)
  })

  it('modo ahorro: solo en difíciles con modelo potente y si está encendido', () => {
    expect(saverApplies(true, 'hard', 'claude-fable-5-2')).toBe(true)
    expect(saverApplies(undefined, 'hard', 'claude-fable-5-2')).toBe(false)
    expect(saverApplies(true, 'medium', 'claude-fable-5-2')).toBe(false)
    expect(saverApplies(true, 'hard', null)).toBe(false)
  })
})
