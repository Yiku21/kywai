import { describe, it, expect } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { inLang } from './i18nMain'
import { diagnoseAgent, diagnoseAll, diagnosisReport, stepForFailure, type DiagDeps } from './diagnostics'

const agent = (id: string, provider = 'claude'): AgentConfig => ({ id, name: id, provider, enabled: true }) as unknown as AgentConfig
const deps = (over: Partial<DiagDeps> = {}): DiagDeps => ({
  presence: async () => null,
  online: async () => true,
  probe: async () => ({ ok: true, reply: 'hola' }),
  isLocal: (a) => a.provider === 'ollama',
  ...over
})

describe('diagnóstico paso a paso', () => {
  it('todo bien: cuatro pasos en verde y la respuesta', async () => {
    const d = await diagnoseAgent(agent('claude'), deps())
    expect(d.ok).toBe(true)
    expect(d.steps.map((s) => s.ok)).toEqual([true, true, true, true])
    expect(d.steps[3].detail).toBe('«hola»')
  })

  it('sin su programa: se para ahí y lo demás queda sin probar', async () => {
    let probed = false
    const d = await diagnoseAgent(agent('codex'), deps({ presence: async () => 'No se encontró el CLI de Codex', probe: async () => ((probed = true), { ok: true }) }))
    expect(d.stuckAt).toBe('program')
    expect(d.steps.map((s) => s.ok)).toEqual([false, null, null, null])
    expect(d.steps[0].hint).toBeTruthy()
    expect(probed).toBe(false)
  })

  it('sin internet no prueba el agente; un modelo local no necesita internet', async () => {
    expect((await diagnoseAgent(agent('gemini'), deps({ online: async () => false }))).stuckAt).toBe('internet')
    const local = await diagnoseAgent(agent('ollama', 'ollama'), deps({ online: async () => false }))
    expect(local.ok).toBe(true)
    expect(local.steps[1].ok).toBeNull()
  })

  it('una clave mala o sin saldo se queda en «Cuenta o clave», y el detalle va sin la clave', async () => {
    const d = await diagnoseAgent(agent('deepseek'), deps({ probe: async () => ({ ok: false, kind: 'auth', error: 'Invalid API key sk-abcdefghijklmnopqrstuvwxyz123456' }) }))
    expect(d.stuckAt).toBe('account')
    expect(d.steps.map((s) => s.ok)).toEqual([true, true, false, null])
    expect(d.steps[2].detail).not.toContain('sk-abcdefghijklmnopqrstuvwxyz123456')
    expect(stepForFailure('quota')).toBe('account')
    expect(stepForFailure('offline')).toBe('internet')
    expect(stepForFailure('failed')).toBe('reply')
  })

  it('el informe que se copia no lleva claves', async () => {
    const list = await diagnoseAll([agent('a'), agent('b')], deps({ probe: async (a) => (a.id === 'a' ? { ok: true, reply: 'ok' } : { ok: false, error: 'token \u0067hp_abcdefghijklmnopqrstuvwxyz0123456789 caducado' }) }))
    const r = diagnosisReport(['kywai 1.21.10'], list)
    expect(r).toContain('✓ a')
    expect(r).toContain('✗ b')
    expect(r).not.toContain('\u0067hp_abcdefghijklmnopqrstuvwxyz0123456789')
  })

  it('una «otra cuenta» sin sesión lo cuenta en claro, no con el «Not logged in» del programa', async () => {
    const b = { ...agent('claude-b'), accountId: 'claude-b' } as AgentConfig
    const d = await diagnoseAgent(b, deps({ probe: async () => ({ ok: false, kind: 'auth', error: 'Not logged in · Please run /login' }) }))
    expect(d.stuckAt).toBe('account')
    expect(d.steps[2].detail).toBe('La sesión de esta cuenta no está iniciada o caducó.')
    expect(d.steps[2].detail).not.toContain('Not logged in')
    expect(d.steps[2].hint).toContain('Conéctalo')
    // Un agente de siempre conserva el detalle y el consejo de antes.
    const own = await diagnoseAgent(agent('claude'), deps({ probe: async () => ({ ok: false, kind: 'auth', error: 'Not logged in' }) }))
    expect(own.steps[2].detail).toBe('Not logged in')
  })

  it('los pasos salen en el idioma de quien lo pide, aunque el motor tenga otro', async () => {
    const probe = async () => ({ ok: false, kind: 'auth', error: 'x' })
    const en = await inLang('en', () => diagnoseAgent(agent('claude'), deps({ probe })))
    expect(en.steps.map((s) => s.label)).toEqual(['Its program', 'Internet connection', 'Account or key', 'Answers'])
    const es = await inLang('es', () => diagnoseAgent(agent('claude'), deps({ probe })))
    expect(es.steps.map((s) => s.label)).toEqual(['Su programa', 'Conexión a internet', 'Cuenta o clave', 'Responde'])
  })
})
