import { describe, expect, it } from 'vitest'
import { agentWeight, independentPieces, rankLookCandidates, siblingGroups, spreadLoad, UNKNOWN_QUOTA_PCT, type SpreadAgent, type SpreadItem } from './loadSpread'

const TH = { alert: 10, warn: 25 }
const agent = (id: string, o: Partial<SpreadAgent> = {}): SpreadAgent => ({ id, terminal: true, local: false, browser: true, pct: 80, slots: 2, busy: 0, ...o })
const items = (n: number, agentId: string): SpreadItem[] => Array.from({ length: n }, (_, i) => ({ key: `t${i + 1}`, agentId }))
const countBy = (moves: { to: string }[], start: Record<string, number>): Record<string, number> => {
  const out = { ...start }
  for (const m of moves) out[m.to] = (out[m.to] ?? 0) + 1
  return out
}

describe('reparto de la carga entre agentes', () => {
  it('diez tareas en Claude se reparten entre los cuatro agentes con terminal', () => {
    const agents = [agent('claude'), agent('codex'), agent('antigravity'), agent('nvidia')]
    const moves = spreadLoad(items(10, 'claude'), agents, TH)
    expect(moves).toHaveLength(7)
    expect(moves.every((m) => m.from === 'claude')).toBe(true)
    const after = countBy(moves, { claude: 3 })
    expect(Math.max(...Object.values(after))).toBeLessThanOrEqual(3)
    expect(Object.keys(after).sort()).toEqual(['antigravity', 'claude', 'codex', 'nvidia'])
  })

  it('no mueve nada si el coordinador ya las repartió', () => {
    const its: SpreadItem[] = [{ key: 'a', agentId: 'claude' }, { key: 'b', agentId: 'codex' }, { key: 'c', agentId: 'claude' }, { key: 'd', agentId: 'codex' }]
    expect(spreadLoad(its, [agent('claude'), agent('codex')], TH)).toEqual([])
  })

  it('un agente casi sin cuota no recibe trabajo y le quitan lo que tenía', () => {
    const agents = [agent('claude', { pct: 5 }), agent('codex'), agent('gemini')]
    const moves = spreadLoad(items(4, 'claude'), agents, TH)
    expect(moves).toHaveLength(4)
    expect(moves.some((m) => m.to === 'claude')).toBe(false)
  })

  it('el que tiene más cuota se lleva más', () => {
    const agents = [agent('a', { pct: 100 }), agent('b', { pct: 30 })]
    const moves = spreadLoad(items(8, 'b'), agents, TH)
    const after = countBy(moves, { b: 8 - moves.length })
    expect(after.a).toBeGreaterThan(after.b)
  })

  it('un agente ocupado con otras cosas recibe menos', () => {
    expect(agentWeight(agent('x', { busy: 3 }), TH)).toBeLessThan(agentWeight(agent('x'), TH))
  })

  it('los de solo texto y los locales no reciben tareas de archivos', () => {
    const agents = [agent('claude'), agent('ollama', { terminal: false }), agent('local', { local: true })]
    expect(spreadLoad(items(6, 'claude'), agents, TH)).toEqual([])
  })

  it('una tarea que necesita el navegador de kywai solo va a quien lo tiene', () => {
    const agents = [agent('claude'), agent('hermes', { browser: false }), agent('codex')]
    const its = items(6, 'claude').map((i) => ({ ...i, needsBrowser: true }))
    const moves = spreadLoad(its, agents, TH)
    expect(moves.length).toBeGreaterThan(0)
    expect(moves.some((m) => m.to === 'hermes')).toBe(false)
  })

  it('lo que está fijado (lo nombró el usuario) no se mueve', () => {
    const its = items(5, 'claude').map((i) => ({ ...i, fixed: true }))
    expect(spreadLoad(its, [agent('claude'), agent('codex')], TH)).toEqual([])
  })

  it('con un solo agente posible no hay nada que repartir', () => {
    expect(spreadLoad(items(5, 'claude'), [agent('claude')], TH)).toEqual([])
    expect(spreadLoad(items(1, 'claude'), [agent('claude'), agent('codex')], TH)).toEqual([])
  })
})

describe('tareas hermanas', () => {
  const t = (key: string, o: Partial<{ dependsOn: string[]; deliverable: string; difficulty: string; continues: boolean }> = {}) => ({ key, dependsOn: [], deliverable: 'text', difficulty: 'medium', ...o })
  it('3 o más iguales e independientes forman un grupo', () => {
    expect(siblingGroups([t('a'), t('b'), t('c'), t('d', { deliverable: 'file' })])).toEqual([['a', 'b', 'c']])
  })
  it('menos de 3, o con otras dependencias, no', () => {
    expect(siblingGroups([t('a'), t('b')])).toEqual([])
    expect(siblingGroups([t('a'), t('b', { dependsOn: ['a'] }), t('c', { dependsOn: ['a'] })])).toEqual([])
  })
  it('las que continúan una tarea no se mueven', () => {
    expect(siblingGroups([t('a', { continues: true }), t('b'), t('c')])).toEqual([])
  })
})

describe("piezas independientes que no son hermanas", () => {
  it("son las que no dependen de nada, no continúan otra y no están ya en un grupo de hermanas", () => {
    const tasks = [
      { key: "a", dependsOn: [] },
      { key: "b", dependsOn: [] },
      { key: "c", dependsOn: ["a"] },
      { key: "d", dependsOn: [], continues: true },
      { key: "e", dependsOn: [] }
    ]
    expect(independentPieces(tasks)).toEqual(["a", "b", "e"])
    expect(independentPieces(tasks, new Set(["e"]))).toEqual(["a", "b"])
  })
  it("con menos de dos piezas no hay nada que repartir", () => {
    expect(independentPieces([{ key: "a", dependsOn: [] }])).toEqual([])
    expect(independentPieces([{ key: "a", dependsOn: [] }, { key: "b", dependsOn: ["a"] }])).toEqual([])
  })
  it("dos piezas que caen en el mismo agente pasan una a otro con cuota", () => {
    const its: SpreadItem[] = [{ key: "codigo", agentId: "claude" }, { key: "textos", agentId: "claude" }]
    const moves = spreadLoad(its, [agent("claude"), agent("codex")], TH)
    expect(moves).toHaveLength(1)
    expect(moves[0].from).toBe("claude")
    expect(moves[0].to).toBe("codex")
  })
})

describe('orden de la consulta rápida', () => {
  it('primero el que no trabaja y tiene más cuota; a igualdad, el orden de antes', () => {
    const cands = [
      { id: 'claude', pct: 82 },
      { id: 'codex', pct: 52 },
      { id: 'gemini', pct: 60 }
    ]
    const order = (busy: string[]) => rankLookCandidates(cands, (id) => busy.includes(id), (a) => a.pct).map((a) => a.id)
    expect(order([])).toEqual(['claude', 'gemini', 'codex'])
    expect(order(['claude'])).toEqual(['gemini', 'codex', 'claude'])
    expect(rankLookCandidates([{ id: 'a', pct: 60 }, { id: 'b', pct: 60 }], () => false, (x) => x.pct).map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('cuota sin medir cuenta como 80 % y, con carga reciente, rota hacia el agente libre con menos tareas y cuota sana', () => {
    expect(UNKNOWN_QUOTA_PCT).toBe(80)
    expect(agentWeight(agent('gemini', { pct: null }), TH)).toBe(agentWeight(agent('claude', { pct: 80 }), TH))
    const cands = [
      { id: 'claude', pct: 82, recent: 12 },
      { id: 'codex', pct: 52, recent: 2 },
      { id: 'gemini', pct: 80, recent: 0 },
      { id: 'low', pct: 15, recent: 0 }
    ]
    const out = rankLookCandidates(cands, () => false, (a) => a.pct, {
      recentOf: (a) => a.recent,
      lowQuota: (a) => a.pct <= 20
    }).map((a) => a.id)
    expect(out).toEqual(['gemini', 'codex', 'claude', 'low'])
  })
})
