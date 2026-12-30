import { describe, expect, it } from 'vitest'
import { hermesArgs } from './hermes'
import { genericArgs, unsupportedEffort } from './generic'

// 3 dic 2026: Hermes trae «medium» en su configuración; un «hola» directo va con «--reasoning low».
describe('razonamiento de Hermes', () => {
  it('charla corta: --reasoning low con sus herramientas de siempre', () => {
    const a = hermesArgs('/tmp/q.txt', 'm', 'work', undefined, [], false, [], false, true)
    expect(a.join(' ')).toContain('--reasoning low')
    expect(a).toContain('-t')
  })
  it('sin charla corta, sin --reasoning; la consulta rápida sigue con none', () => {
    expect(hermesArgs('/tmp/q.txt', 'm', 'work').join(' ')).not.toContain('--reasoning')
    expect(hermesArgs('/tmp/q.txt', 'm', 'plan', undefined, [], false, [], true, true).join(' ')).toContain('--reasoning none')
    expect(hermesArgs('/tmp/q.txt', 'm', 'plan', undefined, [], false, [], true, true).join(' ')).not.toContain('--reasoning low')
  })
})

describe('razonamiento de NVIDIA (OpenCode)', () => {
  it('charla corta: --variant none; el resto, como siempre (sin --variant)', async () => {
    const { catalogEntry } = await import('@shared/agentCatalog')
    const spec = catalogEntry('nvidia')!.cli!
    const args = (effort?: 'low' | 'medium' | 'high') => genericArgs(spec, { mode: 'work', model: 'nvidia/nvidia/nemotron-3-ultra-550b-a55b', effort }, { prompt: 'hola', promptFile: '' })
    expect(args('low').join(' ')).toContain('--variant none')
    expect(args('medium').join(' ')).toContain('--variant medium')
    expect(args('high').join(' ')).not.toContain('--variant')
    expect(args(undefined).join(' ')).not.toContain('--variant')
  })
  it('sin tabla de valores, {effort} va tal cual (OpenClaw)', async () => {
    const a = genericArgs({ command: 'x', args: [], versionArgs: [], promptVia: 'arg', effortArgs: ['--thinking', '{effort}'] }, { mode: 'work', model: '', effort: 'low' }, { prompt: '', promptFile: '' })
    expect(a).toEqual(['--thinking', 'low'])
  })
})

describe('razonamiento bajo en la charla corta para el resto del catálogo', () => {
  it('cada CLI con nivel de razonamiento recibe «low» solo en la charla corta', async () => {
    const { GENERIC_CATALOG: AGENT_CATALOG } = await import('@shared/agentCatalogData')
    const conNivel = AGENT_CATALOG.filter((a) => a.cli?.effortArgs?.length)
    const ids = conNivel.map((a) => a.id)
    for (const id of ['aider', 'deepseek', 'grok-api', 'opencode', 'kilo', 'amp', 'qoder', 'droid', 'auggie', 'nvidia']) expect(ids).toContain(id)
    for (const a of conNivel) {
      const spec = a.cli!
      const bajo = genericArgs(spec, { mode: 'work', model: '', effort: 'low' }, { prompt: 'p', promptFile: 'f' })
      if (spec.effortValues) expect(genericArgs(spec, { mode: 'work', model: '', effort: 'medium' }, { prompt: 'p', promptFile: 'f' })).toContain('medium')
      expect(bajo.join(' ')).toContain(spec.effortArgs![0])
      // Fuera de la charla corta, cada agente sigue con su nivel por defecto.
      const alto = genericArgs(spec, { mode: 'work', model: '', effort: 'high' }, { prompt: 'p', promptFile: 'f' })
      if (spec.effortValues) expect(alto).not.toContain(spec.effortArgs![0])
    }
  })

  it('reconoce el error de nivel no admitido para repetir sin él', () => {
    expect(unsupportedEffort('Unsupported reasoning effort provided')).toBe(true)
    expect(unsupportedEffort('Invalid enum value for --thinking')).toBe(true)
    expect(unsupportedEffort('401 invalid api key')).toBe(false)
  })
})
