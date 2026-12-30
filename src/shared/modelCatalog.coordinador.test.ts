import { describe, expect, it } from 'vitest'
import { isSlowCoordinator, pickFastCoordinator } from './modelCatalog'

// 28 nov 2026 (CSV de consumo): Hermes con Opus tardaba 18 s de mediana y hasta 35 s en planificar; Codex y Claude Haiku, 5 a 6 s.
describe('coordinador lento', () => {
  it('Hermes es lento; los demás no', () => {
    expect(isSlowCoordinator({ provider: 'hermes' })).toBe(true)
    for (const provider of ['claude', 'codex', 'gemini', 'kywai'] as const) expect(isSlowCoordinator({ provider })).toBe(false)
  })
  it('un mensaje corto va al primero que no es lento, respetando el orden elegido', () => {
    const list = [{ id: 'hermes', provider: 'hermes' as const }, { id: 'codex', provider: 'codex' as const }, { id: 'claude', provider: 'claude' as const }]
    expect(pickFastCoordinator(list)?.id).toBe('codex')
    expect(pickFastCoordinator(list.slice(2))?.id).toBe('claude')
  })
  it('si todos son lentos, coordina el primero; sin ninguno, nadie', () => {
    expect(pickFastCoordinator([{ id: 'h1', provider: 'hermes' as const }, { id: 'h2', provider: 'hermes' as const }])?.id).toBe('h1')
    expect(pickFastCoordinator([])).toBeUndefined()
  })
})
