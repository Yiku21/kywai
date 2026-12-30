import { beforeEach, describe, expect, it, vi } from 'vitest'
import { claudeModelOptions, claudeOptions, parseClaudeModels, resetClaudeModels } from './claudeModels'

// Lo que contesta Claude Code 2.1.358 a «initialize» (recortado).
const reply = (version = '2.1.358', opus = 'claude-opus-5-6'): unknown => ({
  claude_code_version: version,
  models: [
    { value: 'default', resolvedModel: 'claude-sonnet-5-6', displayName: 'Default (recommended)' },
    { value: 'opus', resolvedModel: opus, displayName: 'Opus' },
    { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5' },
    { value: 'claude-opus-5', resolvedModel: 'claude-opus-5', displayName: 'Opus 5' },
    { value: 'malo; rm', displayName: 'x' }
  ]
})
const claude = { provider: 'claude' as const }

beforeEach(resetClaudeModels)

describe('modelos de Claude', () => {
  it('Opus 5.6 se puede elegir, y «Opus» dice cuál es el más nuevo', () => {
    const o = claudeOptions(parseClaudeModels(reply()))
    expect(o.find((x) => x.id === 'opus')).toMatchObject({ label: 'Opus', now: 'Opus 5.6' })
    expect(o.find((x) => x.id === 'claude-opus-5-6')?.label).toBe('Opus 5.6')
    expect(o.map((x) => x.id)).not.toContain('default')
    expect(o.some((x) => x.id.includes('rm'))).toBe(false)
    expect(new Set(o.map((x) => x.id)).size).toBe(o.length)
  })
  it('un modelo que kywai no conoce sale solo', () => {
    const o = claudeOptions(parseClaudeModels(reply('2.2.0', 'claude-opus-7')))
    expect(o.find((x) => x.id === 'claude-opus-7')?.label).toBe('Opus 7')
    // Con un programa al día, lo que no está en su lista es que tu plan no lo tiene.
    expect(o.map((x) => x.id)).not.toContain('claude-opus-5-6')
  })
  it('con un Claude Code antiguo se ofrece Opus 5.6 igualmente', () => {
    const o = claudeOptions(parseClaudeModels(reply('2.1.332', 'claude-opus-5-5')))
    expect(o.find((x) => x.id === 'opus')?.now).toBe('Opus 5.5')
    expect(o.map((x) => x.id)).toEqual(expect.arrayContaining(['claude-opus-5-6', 'claude-opus-5-5']))
  })
  it('si el programa no contesta o falla, sale el respaldo', async () => {
    const o = await claudeModelOptions(claude, async () => Promise.reject(new Error('no está')))
    expect(o.map((x) => x.id)).toEqual(expect.arrayContaining(['opus', 'claude-opus-5-6']))
  })
  it('pregunta una sola vez aunque abran varias tarjetas, y no espera para siempre', async () => {
    const probe = vi.fn(() => new Promise<unknown>((r) => setTimeout(() => r(reply()), 60)))
    const now = 5 * 3600_000
    const first = await claudeModelOptions(claude, probe, now, 10)
    expect(first.find((x) => x.id === 'opus')?.now).toBeUndefined()
    const [a, b] = await Promise.all([claudeModelOptions(claude, probe, now), claudeModelOptions(claude, probe, now)])
    expect(a.find((x) => x.id === 'opus')?.now).toBe('Opus 5.6')
    expect(b).toEqual(a)
    expect(probe).toHaveBeenCalledTimes(1)
  })
})
