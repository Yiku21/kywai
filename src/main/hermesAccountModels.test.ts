import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { cleanAccountModels, hermesModelsFor, rememberHermesModels, setHermesModelsFile } from './hermesEndpoint'
import { prettyClaude } from './claudeModels'
import { hermesModelOption, modelOptions } from './models'

const hermes = (over: Partial<AgentConfig> = {}): AgentConfig =>
  ({ id: 'hermes-prueba', name: 'Hermes', provider: 'hermes', model: 'claude-opus-5-5', modelProvider: 'anthropic', ...over }) as AgentConfig

afterEach(() => setHermesModelsFile(null))

describe('modelos de Hermes con tu cuenta', () => {
  it('sin lista guardada, ofrece el catálogo de la suscripción de Claude y no solo el actual', () => {
    const ids = modelOptions(hermes({ id: 'sin-lista' })).map((o) => o.id)
    expect(ids).toEqual(expect.arrayContaining(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2']))
    expect(ids.filter((id) => id === 'claude-opus-5-5')).toHaveLength(1)
  })
  it('con ChatGPT, los de Codex', () => {
    const ids = modelOptions(hermes({ id: 'chatgpt', modelProvider: 'openai-codex', model: 'gpt-6-sol' })).map((o) => o.id)
    expect(ids).toEqual(expect.arrayContaining(['gpt-6-luna', 'gpt-6-sol', 'gpt-5.5']))
  })
  it('la lista de la cuenta se guarda en el disco y sobrevive a un reinicio', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kywai-modelos-')), 'kywai-modelos.json')
    setHermesModelsFile(file)
    rememberHermesModels('disco', 'anthropic', ['claude-sonnet-5-5', 'claude-haiku-5-5'])
    expect(JSON.parse(readFileSync(file, 'utf8')).disco.models).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
    // Simula el reinicio: se vuelve a leer del disco.
    setHermesModelsFile(file)
    expect(hermesModelsFor('disco', 'anthropic')).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
    expect(hermesModelsFor('disco', 'openai-codex')).toEqual([])
    const ids = modelOptions(hermes({ id: 'disco', model: 'claude-sonnet-5-5' })).map((o) => o.id)
    expect(ids.slice(0, 2)).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
  })
  it('quita los modelos retirados de Claude', () => {
    expect(cleanAccountModels(['claude-opus-5-5', 'claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307', 'claude-2.1', 'claude-haiku-4-5-20251001'])).toEqual([
      'claude-opus-5-5',
      'claude-haiku-4-5-20251001'
    ])
  })
  it('les pone nombre corto y nota', () => {
    expect(prettyClaude('claude-sonnet-5-5')).toBe('Sonnet 5.5')
    expect(prettyClaude('claude-fable-5-2')).toBe('Fable 5.2')
    expect(prettyClaude('claude-sonnet-5')).toBe('Sonnet 5')
    expect(prettyClaude('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
    expect(prettyClaude('claude-opus-4-20250514')).toBe('Opus 4')
    expect(hermesModelOption('claude-haiku-5-5').note).toBeTruthy()
    expect(hermesModelOption('gpt-6-luna')).toMatchObject({ label: 'GPT-6 Luna' })
    expect(hermesModelOption('omniroute/auto')).toEqual({ id: 'omniroute/auto', label: 'omniroute/auto' })
  })
})

describe('Hermes sin proveedor apuntado', () => {
  it('lo deduce del modelo y ofrece los de tu cuenta', () => {
    const ids = modelOptions(hermes({ id: 'sin-proveedor', modelProvider: undefined })).map((o) => o.id)
    expect(ids).toEqual(expect.arrayContaining(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']))
    const gpt = modelOptions(hermes({ id: 'sin-proveedor-gpt', modelProvider: undefined, model: 'gpt-6-sol' })).map((o) => o.id)
    expect(gpt).toEqual(expect.arrayContaining(['gpt-6-luna', 'gpt-5.5']))
  })
})

describe('Hermes con una lista corta o un alias de proveedor', () => {
  it('si Hermes solo supo decir el modelo actual, se completa con el catálogo', () => {
    rememberHermesModels('corta', 'anthropic', ['claude-opus-5-5'])
    const ids = modelOptions(hermes({ id: 'corta' })).map((o) => o.id)
    expect(ids[0]).toBe('claude-opus-5-5')
    expect(ids).toEqual(expect.arrayContaining(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']))
  })
  it('entiende los alias de Hermes (claude-code, chatgpt)', () => {
    expect(modelOptions(hermes({ id: 'alias', modelProvider: 'claude-code' })).map((o) => o.id)).toContain('claude-haiku-5-5')
    expect(modelOptions(hermes({ id: 'alias2', modelProvider: 'chatgpt', model: 'gpt-6-sol' })).map((o) => o.id)).toContain('gpt-6-luna')
  })
  it('con OmniRoute no mezcla el catálogo de la suscripción', () => {
    rememberHermesModels('omni', 'omniroute', ['auto/smart', 'cc/claude-sonnet-5-5'])
    const ids = modelOptions(hermes({ id: 'omni', modelProvider: 'omniroute', model: 'auto/smart' })).map((o) => o.id)
    expect(ids).toEqual(['auto/smart', 'cc/claude-sonnet-5-5'])
  })
})
