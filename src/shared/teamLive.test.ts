import { describe, expect, it } from 'vitest'
import { describeTeamAgent, sameAgents, summarizeAgents, teamBusyLines, teamFileHolders, TEAM_SILENT_MS, type TeamAgent, type TeamTaskInfo } from './teamLive'

const clean = { cleanText: (s: string, max: number) => s.trim().slice(0, max), cleanPath: (s: string) => s }
const task = (over: Partial<TeamTaskInfo> = {}): TeamTaskInfo => ({ agentId: 'claude', agentName: 'Claude', title: 'Cobro con tarjeta', ...over })

describe('summarizeAgents', () => {
  it('una fila por agente, con lo último que hizo', () => {
    const out = summarizeAgents(
      [task({ lastActivity: 'Editando src/pagos.ts', lastActivityAt: 9_000, lastFile: 'src/pagos.ts', note: 'Cambio la ruta' })],
      10_000,
      { discreet: false, ...clean }
    )
    expect(out).toEqual([{ agente: 'claude', nombre: 'Claude', estado: 'trabajando', accion: 'Editando src/pagos.ts', archivo: 'src/pagos.ts', tarea: 'Cobro con tarjeta', aviso: 'Cambio la ruta' }])
  })

  it('si un agente lleva varias tareas, cuenta la más reciente', () => {
    const out = summarizeAgents([task({ title: 'Vieja', lastActivityAt: 1_000 }), task({ title: 'Nueva', lastActivityAt: 5_000 })], 6_000, { discreet: false, ...clean })
    expect(out).toHaveLength(1)
    expect(out[0].tarea).toBe('Nueva')
  })

  it('callado pasado el tiempo sin novedades', () => {
    const t = 100_000
    expect(summarizeAgents([task({ lastActivityAt: t - TEAM_SILENT_MS - 1 })], t, { discreet: false, ...clean })[0].estado).toBe('callado')
    expect(summarizeAgents([task({ lastActivityAt: t - TEAM_SILENT_MS })], t, { discreet: false, ...clean })[0].estado).toBe('trabajando')
  })

  it('en modo discreto solo manda el estado', () => {
    const out = summarizeAgents([task({ lastActivity: 'Editando src/pagos.ts', lastFile: 'src/pagos.ts', note: 'algo', lastActivityAt: 9_000 })], 10_000, { discreet: true, ...clean })
    expect(out[0]).toMatchObject({ estado: 'trabajando', accion: '', archivo: '', tarea: '', aviso: '' })
  })

  it('no manda más de 8 agentes y limpia el id', () => {
    const many = Array.from({ length: 12 }, (_, i) => task({ agentId: `a ${i}!`, agentName: `A${i}` }))
    const out = summarizeAgents(many, 1, { discreet: false, ...clean })
    expect(out).toHaveLength(8)
    expect(out[0].agente).toBe('a0')
  })
})

describe('sameAgents', () => {
  it('compara lista y contenido', () => {
    const a = summarizeAgents([task({ lastActivityAt: 1 })], 2, { discreet: false, ...clean })
    expect(sameAgents(a, a.map((x) => ({ ...x })))).toBe(true)
    expect(sameAgents(a, [{ ...a[0], accion: 'otra' }])).toBe(false)
    expect(sameAgents(a, [])).toBe(false)
  })
})

describe('describeTeamAgent', () => {
  const base: TeamAgent = {
    agente: 'claude', nombre: 'Claude', estado: 'trabajando', accion: 'Editando src/pagos.ts', archivo: 'src/pagos.ts', tarea: 'Cobro', aviso: 'Cambio la ruta',
    persona: { codigo: 'AAAA-BBBB', clave: 'AAAABBBB', nombre: 'Vera' }, mio: false, hace: 8
  }
  it('dice de quién es y qué hace', () => {
    expect(describeTeamAgent(base)).toBe('Claude de Vera · «Cobro» · Editando src/pagos.ts · hace 8 s · dice: Cambio la ruta')
  })
  it('un agente callado o sin acción', () => {
    expect(describeTeamAgent({ ...base, estado: 'callado', aviso: '' })).toContain('callado')
    expect(describeTeamAgent({ ...base, accion: '', tarea: '', aviso: '' })).toBe('Claude de Vera · toca src/pagos.ts · hace 8 s')
    expect(describeTeamAgent({ ...base, mio: true, accion: '', archivo: '', tarea: '', aviso: '' })).toBe('Claude (tuyo) · trabajando · hace 8 s')
  })
})

describe('aviso de solape con otras personas del equipo', () => {
  const other = (over: Partial<TeamAgent> = {}): TeamAgent => ({
    agente: 'claude', nombre: 'Claude', estado: 'trabajando', accion: '', archivo: 'src/pagos.ts', tarea: 'Cobro', aviso: '',
    persona: { codigo: 'C', clave: 'K', nombre: 'Marta' }, mio: false, hace: 10, ...over
  })
  it('teamFileHolders: solo agentes de otras personas, en marcha y con noticias recientes', () => {
    const list = [other(), other({ agente: 'codex', mio: true }), other({ agente: 'gemini', estado: 'libre' }), other({ agente: 'kimi', hace: 500 }), other({ agente: 'qwen', archivo: 'src/otro.ts' })]
    expect(teamFileHolders(list, 'src/pagos.ts').map((a) => a.agente)).toEqual(['claude'])
    expect(teamFileHolders(list, 'README.md')).toEqual([])
  })
  it('teamBusyLines: una línea por archivo ocupado, para el encargo', () => {
    expect(teamBusyLines([other(), other({ agente: 'x', archivo: '' }), other({ mio: true })])).toEqual(['- src/pagos.ts: Claude de Marta («Cobro»)'])
  })
})
