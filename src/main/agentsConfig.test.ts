import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_AGENTS } from '@shared/defaults'

const home = mkdtempSync(join(tmpdir(), 'cowork-agentscfg-'))
// Una configuración que ya existía (con el equipo de fábrica): una instalación nueva empieza sin agentes.
mkdirSync(join(home, 'workspace'), { recursive: true })
writeFileSync(join(home, 'workspace', 'config.json'), '{"configVersion":10,"setupDone":true}')
vi.mock('./sistema', () => ({ app: { getAppPath: () => home, getPath: () => home } }))
const config = await import('./config')

afterAll(() => rmSync(home, { recursive: true, force: true }))

const custom = { command: 'miagente', promptVia: 'stdin' as const, args: ['run'] }

describe('agentes añadidos y quitados', () => {
  it('un agente a medida se añade, aparece con su estación, puede coordinar y sobrevive a recargar', () => {
    config.loadConfig()
    const added = config.addAgent({ custom, name: 'Mi agente' })
    const agent = added.agents.find((a) => a.id === 'miagente')!
    expect(agent.provider).toBe('cli')
    expect(agent.quotaGroupId).toBe('agent-miagente')
    expect(added.quotaGroups.find((g) => g.id === agent.quotaGroupId)).toMatchObject({ label: 'Mi agente', provider: 'cli' })
    expect(added.stations.some((s) => s.id === agent.stationId)).toBe(true)
    expect(added.plannerOrder).toContain('miagente')

    const coordinator = config.setCoordinator('miagente')
    expect(coordinator.plannerOrder[0]).toBe('miagente')

    // Recargar desde el disco lo conserva todo.
    const again = config.loadConfig()
    expect(again.agents.find((a) => a.id === 'miagente')?.cli?.command).toBe('miagente')
    expect(again.plannerOrder[0]).toBe('miagente')
    expect(again.stations.some((s) => s.id === 'st-miagente')).toBe(true)
    expect(again.agents.find((a) => a.id === 'miagente')?.quotaGroupId).toBe(agent.quotaGroupId)
    expect(again.quotaGroups.filter((g) => g.id === agent.quotaGroupId)).toHaveLength(1)
    config.setQuotaBudget(agent.quotaGroupId!, { limit: 10, unit: 'solicitudes', period: 'diario' })
    expect(config.loadConfig().quotaGroups.find((g) => g.id === agent.quotaGroupId)?.budget?.limit).toBe(10)
  })

  it('quitar un agente de fábrica no lo trae de vuelta al recargar, ni su estación; volver a añadirlo sí', () => {
    config.loadConfig()
    const removed = config.removeAgent('muse')
    expect(removed.agents.some((a) => a.id === 'muse')).toBe(false)
    expect(removed.stations.some((s) => s.id === 'st-muse')).toBe(false)
    expect(removed.plannerOrder).not.toContain('muse')

    const again = config.loadConfig()
    expect(again.agents.some((a) => a.id === 'muse')).toBe(false)
    expect(again.stations.some((s) => s.id === 'st-muse')).toBe(false)
    expect(again.removedAgents).toContain('muse')

    const back = config.addAgent({ presetId: 'muse' })
    expect(back.agents.some((a) => a.id === 'muse')).toBe(true)
    expect(back.stations.some((s) => s.id === 'st-muse')).toBe(true)
    expect(back.removedAgents ?? []).not.toContain('muse')
  })

  it('quitar el coordinador pasa la coordinación al siguiente, y no se puede dejar al equipo sin quien trabaje', () => {
    const cfg = config.loadConfig()
    config.setCoordinator('claude')
    expect(config.getConfig().plannerOrder[0]).toBe('claude')
    expect(config.removeAgent('claude').plannerOrder[0]).not.toBe('claude')
    // Dejar solo al coordinador (que no trabaja) no se permite.
    for (const a of cfg.agents.filter((x) => !x.plannerOnly)) {
      try {
        config.removeAgent(a.id)
      } catch {
        /* ya no está, o es el último */
      }
    }
    const last = config.getConfig().agents.filter((a) => !a.plannerOnly)
    expect(last.length).toBe(1)
    expect(() => config.removeAgent(last[0].id)).toThrow(/al menos un agente/)
  })

  it('una ficha de catálogo rota en el disco se descarta en vez de romper el arranque', () => {
    const bad = { ...DEFAULT_AGENTS[1], id: 'roto', provider: 'cli', cli: { command: 'a;b', promptVia: 'stdin', args: [] } }
    const good = {
      ...DEFAULT_AGENTS[1],
      id: 'bueno',
      provider: 'cli',
      cli: { command: 'aider', versionArgs: ['--version'], promptVia: 'file', args: ['--message-file', '{promptFile}'] }
    }
    const cfg = config.mergeConfig({ configVersion: 10, agents: [bad, good] }, home)
    expect(cfg.agents.some((a) => a.id === 'roto')).toBe(false)
    expect(cfg.agents.some((a) => a.id === 'bueno')).toBe(true)
  })

  it('el Agente sin censura (retirado el 29 nov 2026) se quita solo de un equipo que lo tenía, con su estación y su turno de coordinar', () => {
    const sc = { ...DEFAULT_AGENTS[1], id: 'kywai-sc', name: 'Agente sin censura', provider: 'kywai', model: 'sincensura', stationId: 'st-kywai-sc' }
    // También si lo habían renombrado o le habían cambiado el id: manda su modelo.
    const otro = { ...sc, id: 'mi-sc', name: 'Mi agente', stationId: 'st-mi-sc' }
    const station = { id: 'st-kywai-sc', name: 'Agente sin censura', position: [3, 3], color: '#fe7c13' }
    const cfg = config.mergeConfig({ configVersion: 10, agents: [...DEFAULT_AGENTS.slice(0, 2), sc, otro], stations: [station], plannerOrder: ['kywai-sc', DEFAULT_AGENTS[0].id] }, home)
    expect(cfg.agents.some((a) => a.id === 'kywai-sc' || a.id === 'mi-sc' || a.model === 'sincensura')).toBe(false)
    expect(cfg.agents.length).toBeGreaterThanOrEqual(2)
    expect(cfg.stations.some((s) => s.id === 'st-kywai-sc')).toBe(false)
    expect(cfg.plannerOrder).not.toContain('kywai-sc')
    expect(cfg.plannerOrder.length).toBeGreaterThan(0)
  })
})

describe('instalación nueva', () => {
  it('Hermes como primer agente también trabaja (no hay nadie más a quien repartir)', () => {
    writeFileSync(join(home, 'workspace', 'config.json'), '{"configVersion":10,"agents":[],"removedAgents":' + JSON.stringify(DEFAULT_AGENTS.map((a) => a.id)) + '}')
    config.loadConfig()
    const cfg = config.addAgent({ presetId: 'hermes' })
    const hermes = cfg.agents.find((a) => a.id === 'hermes')!
    expect(hermes.plannerOnly).toBe(false)
    expect(cfg.plannerOrder[0]).toBe('hermes')
    // Con alguien que ya trabaja, Hermes vuelve a ser solo coordinador.
    writeFileSync(join(home, 'workspace', 'config.json'), '{"configVersion":10,"agents":[],"removedAgents":' + JSON.stringify(DEFAULT_AGENTS.map((a) => a.id)) + '}')
    config.loadConfig()
    config.addAgent({ presetId: 'claude' })
    expect(config.addAgent({ presetId: 'hermes' }).agents.find((a) => a.id === 'hermes')!.plannerOnly).toBe(true)
  })
})

describe('kywai Cloud: el Agente kywai viene con el espacio', () => {
  const file = join(home, 'workspace', 'config.json')
  const cloud = (on: boolean): void => {
    if (on) Object.assign(process.env, { KYWAI_HEADLESS: '1', KYWAI_CLOUD: '1' })
    else for (const k of ['KYWAI_HEADLESS', 'KYWAI_CLOUD']) delete process.env[k]
  }
  afterAll(() => cloud(false))
  const ids = (cfg: { agents: { id: string }[] }): string[] => cfg.agents.map((a) => a.id)

  it('un espacio nuevo empieza con él, con su sitio, y coordina mientras no haya nadie más', () => {
    cloud(true)
    rmSync(file, { force: true })
    const cfg = config.loadConfig()
    expect(ids(cfg)).toEqual(['kywai'])
    expect(cfg.agents[0]).toMatchObject({ provider: 'kywai', enabled: true, model: 'ornith' })
    expect(cfg.stations.some((s) => s.id === cfg.agents[0].stationId)).toBe(true)
    expect(cfg.plannerOrder).toEqual(['kywai'])
    expect(config.includedAgentIds()).toEqual(['kywai'])
    // Queda guardado y al reabrir no se duplica.
    expect(ids(config.loadConfig())).toEqual(['kywai'])
  })

  it('el primer agente que se conecta pasa a coordinar; los siguientes, a la cola', () => {
    cloud(true)
    rmSync(file, { force: true })
    config.loadConfig()
    expect(config.addAgent({ presetId: 'claude' }).plannerOrder).toEqual(['claude', 'kywai'])
    expect(config.addAgent({ presetId: 'codex' }).plannerOrder).toEqual(['claude', 'kywai', 'codex'])
  })

  it('Hermes como primer agente conectado también trabaja: el Agente kywai no cuenta como equipo', () => {
    cloud(true)
    rmSync(file, { force: true })
    config.loadConfig()
    const cfg = config.addAgent({ presetId: 'hermes' })
    expect(cfg.agents.find((a) => a.id === 'hermes')!.plannerOnly).toBe(false)
    expect(cfg.plannerOrder[0]).toBe('hermes')
  })

  it('un espacio de antes lo recibe al actualizarse, sin quitarle la coordinación a quien ya la tenía', () => {
    cloud(true)
    const claude = DEFAULT_AGENTS.find((a) => a.id === 'claude')!
    writeFileSync(file, JSON.stringify({ configVersion: 10, setupDone: true, agents: [claude], stations: [{ id: claude.stationId, label: 'Claude', position: [0, 0] }], plannerOrder: ['claude'] }))
    const cfg = config.loadConfig()
    expect(ids(cfg)).toEqual(['claude', 'kywai'])
    expect(cfg.plannerOrder).toEqual(['claude', 'kywai'])
    const [a, b] = cfg.stations.map((s) => s.position)
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(3)
  })

  it('quien lo quita no lo vuelve a ver solo, y puede volver a añadirlo desde el catálogo', () => {
    cloud(true)
    rmSync(file, { force: true })
    config.loadConfig()
    config.addAgent({ presetId: 'claude' })
    expect(config.removeAgent('kywai').removedAgents).toContain('kywai')
    expect(ids(config.loadConfig())).toEqual(['claude'])
    const back = config.addAgent({ presetId: 'kywai' })
    expect(ids(back)).toEqual(['claude', 'kywai'])
    expect(back.removedAgents ?? []).not.toContain('kywai')
  })

  it('fuera de kywai Cloud no se añade', () => {
    cloud(false)
    writeFileSync(file, '{"configVersion":10,"agents":[],"removedAgents":' + JSON.stringify(DEFAULT_AGENTS.map((a) => a.id)) + '}')
    expect(ids(config.loadConfig())).toEqual([])
  })
})
