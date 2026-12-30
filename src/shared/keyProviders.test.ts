import { describe, expect, it } from 'vitest'
import type { AgentConfig } from './types'
import { catalogEntry } from './agentCatalog'
import { endpointAgent, normalizeEndpoint } from './agentEndpoint'
import { KEY_PROVIDERS, agentForProvider, chatModels, keyProvider, providerOfAgent } from './keyProviders'

const agent = (p: Partial<AgentConfig>): AgentConfig => ({ id: 'x', name: 'X', provider: 'cli', model: '', modelLabel: '', color: '#fff', stationId: 's', role: '', strengths: [], enabled: true, ...p })
const cli = (presetId: string, endpoint?: string): AgentConfig['cli'] => ({ command: presetId, promptVia: 'stdin', args: [], presetId, ...(endpoint ? { endpoint } : {}) }) as unknown as AgentConfig['cli']

describe('proveedores con clave', () => {
  it('cada uno tiene un agente del catálogo que sabe usar su clave', () => {
    for (const p of KEY_PROVIDERS) {
      expect(catalogEntry(p.preset), p.id).toBeTruthy()
      if (p.via === 'endpoint') expect(endpointAgent(p.preset), p.id).toBe(true)
      // La dirección se guarda ya normalizada: así se reconoce el agente que va con ella.
      if (p.via === 'endpoint' && p.base) expect(normalizeEndpoint(p.base), p.id).toBe(p.base)
    }
  })

  it('nunca pone una clave en el Claude o el Codex de la suscripción', () => {
    const team = [agent({ id: 'claude', provider: 'claude' }), agent({ id: 'codex', provider: 'codex' })]
    expect(agentForProvider(keyProvider('anthropic')!, team)).toBeUndefined()
    expect(agentForProvider(keyProvider('openai')!, team)).toBeUndefined()
    expect(KEY_PROVIDERS.some((p) => p.preset === 'claude' || p.preset === 'codex')).toBe(false)
  })

  it('reutiliza el agente que ya va con ese proveedor y no otro del mismo programa', () => {
    const groq = agent({ id: 'qwen-code-2', cli: cli('qwen-code', 'https://api.groq.com/openai/v1') })
    const team = [agent({ id: 'qwen-code', cli: cli('qwen-code') }), groq]
    expect(agentForProvider(keyProvider('groq')!, team)).toBe(groq)
    expect(agentForProvider(keyProvider('openai')!, team)).toBeUndefined()
    expect(agentForProvider(keyProvider('custom')!, team, 'https://api.groq.com/openai/v1/')).toBe(groq)
    expect(providerOfAgent(groq)?.id).toBe('groq')
    expect(providerOfAgent(agent({ cli: cli('qwen-code', 'https://otro.example/v1') }))).toBeUndefined()
  })

  it('quita los modelos que no conversan, sin dejar la lista vacía', () => {
    expect(chatModels(['gpt-5', 'text-embedding-3', 'whisper-1', 'gpt-image-1'])).toEqual(['gpt-5'])
    expect(chatModels(['whisper-1'])).toEqual(['whisper-1'])
  })
})
