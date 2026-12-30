import { describe, expect, it } from 'vitest'
import { autorQueSeRevisa } from './revisorAparte'

const copilot = { id: 'copilot', provider: 'copilot' }
const claude = { id: 'claude', provider: 'claude' }
const codex = { id: 'codex', provider: 'codex' }

describe('revisorAparte', () => {
  it('reconoce las revisiones en varios idiomas y no confunde un arreglo que nombra al revisor', () => {
    for (const title of ['Comprobar que el PR compila', 'Verify the fix', 'Audit the changes', 'Check the build', 'Code review del PR', 'Vérifier la correction', 'Relire le PR'])
      expect(autorQueSeRevisa(title, copilot, [copilot])).toEqual(copilot)
    expect(autorQueSeRevisa('Aplica los cambios que pidió el revisor', copilot, [copilot])).toBeNull()
    expect(autorQueSeRevisa('Checkout de la rama', copilot, [copilot])).toBeNull()
  })

  it('una revisión de lo que hizo el mismo agente se detecta (el caso de los PR del 26 dic)', () => {
    expect(autorQueSeRevisa('Revisar los arreglos de los PR', copilot, [copilot])).toEqual(copilot)
    expect(autorQueSeRevisa('Revisar el commit del PR #1726', codex, [claude, { id: 'codex-becario-1', provider: 'codex' }])?.provider).toBe('codex')
  })

  it('si la hace otra familia, o no es una revisión, se deja como está', () => {
    expect(autorQueSeRevisa('Revisar correcciones de ambos PR', { id: 'antigravity', provider: 'antigravity' }, [copilot, claude])).toBeNull()
    expect(autorQueSeRevisa('Arreglar PR 2839 y PR 2834', copilot, [copilot])).toBeNull()
  })
})
