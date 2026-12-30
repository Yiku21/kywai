import { describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { hermesSecrets } from './index'

const hermes = (modelProvider?: string): AgentConfig => ({ id: 'hermes', provider: 'hermes', modelProvider } as AgentConfig)
const saved: Record<string, string> = { 'cloud:hermes': 'sk-nube-123456', hermes: 'sk-equipo-123456' }
const keyOf = (id: string): string | null => saved[id] ?? null

describe('hermesSecrets', () => {
  it('pasa la clave de OmniRoute o de la dirección propia en KYWAI_HERMES_KEY', () => {
    expect(hermesSecrets(hermes('omniroute'), keyOf)).toEqual({ KYWAI_HERMES_KEY: 'sk-nube-123456' })
    expect(hermesSecrets(hermes('kywai-propio'), (id) => (id === 'hermes' ? 'sk-equipo-123456' : null))).toEqual({ KYWAI_HERMES_KEY: 'sk-equipo-123456' })
  })
  it('con OpenRouter, en su variable; con Nous o un proveedor propio de Hermes, nada', () => {
    expect(hermesSecrets(hermes('openrouter'), keyOf)).toEqual({ OPENROUTER_API_KEY: 'sk-nube-123456' })
    expect(hermesSecrets(hermes('nous'), keyOf)).toEqual({})
    expect(hermesSecrets(hermes('omnirouter'), keyOf)).toEqual({})
    expect(hermesSecrets({ id: 'x', provider: 'claude' } as AgentConfig, keyOf)).toEqual({})
  })
  it('sin clave guardada no pone nada', () => {
    expect(hermesSecrets(hermes('omniroute'), () => null)).toEqual({})
  })
})
