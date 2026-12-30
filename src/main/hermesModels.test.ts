import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { hermesArgs } from './agents/hermes'
import { hermesModelLabel, hermesModelsInfo, hermesProviders, parseHermesConfig } from './hermesModels'

// Como el config.yaml y la caché reales de Hermes (sin claves).
const CONFIG = `model:
  base_url: http://localhost:20128/v1
  default: auto/smart
  provider: omnirouter
  key_env: OMNIROUTER_KEY
providers:
  ollama-launch:
    api: http://127.0.0.1:11434/v1
    default_model: gemma4:26b
  omnirouter:
    name: omnirouter
    base_url: http://localhost:20128/v1
    discover_models: true
agent:
  max_turns: 500
`
const CACHE = {
  copilot: { fp: 'x', at: 1791686531.74, models: ['gpt-5.4', 'gpt-5.4-mini'], fallback: true },
  anthropic: { fp: 'y', at: 1791686531.19, models: ['claude-opus-5-5', 'claude-opus-5'] },
  'custom:http://localhost:20128/v1': { fp: 'z', at: 1789684067.41, models: ['auto/best-coding', 'claude/claude-opus-5', 'auto/smart'] },
  'custom:http://desconocido:9/v1': { models: ['x'] },
  vacio: { models: [] }
}

const home = mkdtempSync(join(tmpdir(), 'aicw-hermes-'))
writeFileSync(join(home, 'config.yaml'), CONFIG)
writeFileSync(join(home, 'provider_models_cache.json'), JSON.stringify(CACHE))
afterAll(() => rmSync(home, { recursive: true, force: true }))

describe('modelos de Hermes («/model»)', () => {
  it('lee su modelo y sus proveedores propios de config.yaml, sin claves', () => {
    const cfg = parseHermesConfig(CONFIG)
    expect(cfg.model).toEqual({ provider: 'omnirouter', model: 'auto/smart', baseUrl: 'http://localhost:20128/v1' })
    expect([...cfg.named]).toEqual([
      ['ollama-launch', 'http://127.0.0.1:11434/v1'],
      ['omnirouter', 'http://localhost:20128/v1']
    ])
    expect(JSON.stringify(cfg)).not.toContain('OMNIROUTER_KEY')
  })

  it('lista los proveedores con sus modelos (el actual primero) y lo que usa ahora', () => {
    const info = hermesModelsInfo({ provider: 'hermes', model: '' } as never, home)
    expect(info.installed).toBe(true)
    expect(info.current).toEqual({ provider: 'omnirouter', model: 'auto/smart', fromApp: false })
    expect(info.providers.map((p) => [p.id, p.label, p.models.length])).toEqual([
      ['omnirouter', 'omnirouter', 3],
      ['copilot', 'GitHub Copilot', 2],
      ['anthropic', 'Anthropic', 2]
    ])
    expect(info.updatedAt).toBe(1791686531740)
  })

  it('reconoce la clave nueva de la caché de Hermes («…/v1#huella») aunque config.yaml diga 127.0.0.1', () => {
    const cfg = parseHermesConfig(`model:
  base_url: http://127.0.0.1:20128/v1
  default: cx/gpt-5.6-sol
  provider: omniroute
providers:
  omniroute:
    base_url: http://127.0.0.1:20128/v1
`)
    const providers = hermesProviders(
      {
        anthropic: { models: ['claude-fable-5-1'] },
        'custom:http://127.0.0.1:20128/v1#aff94a1a7f730464': { models: ['cx/gpt-5.6-sol', 'claude/claude-fable-5-1'] },
        'custom:http://localhost:20128/v1/#otra': { models: ['repetido'] }
      },
      cfg
    )
    expect(providers.map((p) => [p.id, p.models.length])).toEqual([
      ['anthropic', 1],
      ['omniroute', 2]
    ])
  })

  it('lo elegido en kywai manda y se le pasa a Hermes con -m y --provider', () => {
    const info = hermesModelsInfo({ provider: 'hermes', model: 'claude-opus-5', modelProvider: 'anthropic' } as never, home)
    expect(info.current).toEqual({ provider: 'anthropic', model: 'claude-opus-5', fromApp: true })
    expect(info.hermesDefault).toEqual({ provider: 'omnirouter', model: 'auto/smart' })
    expect(info.providers[0].id).toBe('anthropic')
    const args = hermesArgs('/tmp/q.txt', 'claude/claude-opus-5', 'plan', 'omnirouter')
    expect(args.slice(-4)).toEqual(['-m', 'claude/claude-opus-5', '--provider', 'omnirouter'])
    // Sin modelo propio, Hermes usa el de su configuración: ni -m ni --provider.
    expect(hermesArgs('/tmp/q.txt', '', 'plan', 'omnirouter')).not.toContain('--provider')
    expect(hermesArgs('/tmp/q.txt', 'x', 'plan', 'mal proveedor; rm')).not.toContain('--provider')
    expect(hermesModelLabel('claude/claude-opus-5')).toBe('claude-opus-5')
  })

  it('sin caché de Hermes (kywai cloud no tiene terminal), «/model» enseña los modelos que kywai guardó del proveedor', () => {
    const vacio = mkdtempSync(join(tmpdir(), 'hermes-vacio-'))
    try {
      writeFileSync(join(vacio, 'config.yaml'), 'model:\n  provider: omniroute\n  default: cc/claude-sonnet-5-5\nproviders:\n  omniroute:\n    base_url: http://127.0.0.1:20128/v1\n')
      const agent = { provider: 'hermes', model: 'cc/claude-sonnet-5-5', modelProvider: 'omniroute' } as never
      expect(hermesModelsInfo(agent, vacio).providers).toEqual([])
      const info = hermesModelsInfo(agent, vacio, (p) => (p === 'omniroute' ? ['cc/claude-sonnet-5-5', 'cc/claude-opus-5-5', 'cc/claude-sonnet-5-5'] : []))
      expect(info.providers).toEqual([{ id: 'omniroute', label: 'omniroute', models: ['cc/claude-sonnet-5-5', 'cc/claude-opus-5-5'] }])
      // Si la caché de Hermes ya trae ese proveedor, manda la caché.
      const conCache = hermesModelsInfo({ provider: 'hermes', model: 'x', modelProvider: 'omnirouter' } as never, home, () => ['no-debe-salir'])
      expect(conCache.providers.find((p) => p.id === 'omnirouter')?.models).toEqual(['auto/best-coding', 'claude/claude-opus-5', 'auto/smart'])
    } finally {
      rmSync(vacio, { recursive: true, force: true })
    }
  })

  it('con capturas adjuntas, Hermes planifica con su herramienta de visión', () => {
    const toolsets = (args: string[]): string => args[args.indexOf('-t') + 1]
    expect(toolsets(hermesArgs('/tmp/q.txt', '', 'plan'))).not.toContain('vision')
    expect(toolsets(hermesArgs('/tmp/q.txt', '', 'plan', undefined, [], true)).split(',')).toContain('vision')
  })

  it('respuesta al momento: Hermes contesta sin razonar y con una sola herramienta', () => {
    const args = hermesArgs('/tmp/q.txt', 'cc/claude-haiku-4-5', 'plan', 'omniroute', [], false, ['obscura'], true)
    expect(args[args.indexOf('-t') + 1]).toBe('todo')
    expect(args[args.indexOf('--reasoning') + 1]).toBe('none')
    // El plan y el trabajo no cambian; con capturas tampoco (las mira con «vision»).
    expect(hermesArgs('/tmp/q.txt', '', 'plan')).not.toContain('--reasoning')
    expect(hermesArgs('/tmp/q.txt', '', 'work', undefined, [], false, [], true)).not.toContain('--reasoning')
    expect(hermesArgs('/tmp/q.txt', '', 'plan', undefined, [], true, [], true)).not.toContain('--reasoning')
  })

  it('al coordinar, Hermes no recibe servidores de Extensiones (su gateway rechazaría la sesión entera)', () => {
    const toolsets = (args: string[]): string[] => args[args.indexOf('-t') + 1].split(',')
    expect(toolsets(hermesArgs('/tmp/q.txt', '', 'plan', undefined, ['kywai-navegador', 'github']))).not.toContain('kywai-navegador')
    expect(toolsets(hermesArgs('/tmp/q.txt', '', 'work', undefined, ['kywai-navegador', 'github']))).toContain('github')
  })

  it('sin Hermes instalado: nada que listar', () => {
    const empty = mkdtempSync(join(tmpdir(), 'aicw-nohermes-'))
    try {
      expect(hermesModelsInfo(undefined, empty)).toEqual({
        installed: false,
        current: { provider: '', model: '', fromApp: false },
        hermesDefault: null,
        providers: [],
        updatedAt: null
      })
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
  })
})
