// @vitest-environment node
// «consultar_agente» con «agente»: preguntar a uno concreto por su nombre o por su oficio (idea de SuperBot).
import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getAppPath: () => '', getPath: () => '' } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { namedAdvisor } from './orchestrator'
import type { AgentConfig } from '@shared/types'

const agent = (id: string, name: string, role: string, specialty?: string): AgentConfig =>
  ({ id, name, role, provider: 'cli', strengths: [], enabled: true, color: '#000000', stationId: 's', ...(specialty ? { specialty: { id: specialty, engine: 'claude' } } : {}) }) as unknown as AgentConfig

describe('preguntar a un agente concreto', () => {
  const team = [agent('gemini', 'Gemini', 'Investiga y lee mucho'), agent('investigador', 'Lupa', 'Investigador de mercado', 'investigador'), agent('codex', 'Codex', 'Programa')]
  it('por su nombre, sin tildes ni mayúsculas, o por su oficio', () => {
    expect(namedAdvisor(team, 'gemini')?.id).toBe('gemini')
    expect(namedAdvisor(team, 'el investigador')?.id).toBe('investigador')
    expect(namedAdvisor(team, 'Códex')?.id).toBe('codex')
    expect(namedAdvisor(team, 'Hermes')).toBeNull()
  })
})
