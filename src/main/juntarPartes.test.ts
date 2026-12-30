// @vitest-environment node
// 29 dic 2026: que se repartan las tareas, a la vez, sin tardar más, y que otro agente revise. Las partes las junta y
// las prueba kywai, y otro agente revisa el conjunto; el agente de «Integrar y probar» solo trabaja si algo falla.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { __setProjectCheckRunnerForChecks } from './projectChecks'
import { triageResult } from './plan'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const calls: { agent: string; prompt: string; mode: string }[] = []
let projectId = ''
let green = true
let triage = 'PLAN'
let second = 'PLAN'
const CONTRACT = 'GET /api/gastos devuelve { gastos: [] }. package.json es de «Servidor».'
const PLAN = JSON.stringify({
  reply: 'Lo repartimos.',
  contract: CONTRACT,
  tasks: [
    { key: 's', title: 'Servidor', description: 'Haz server.mjs', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file', files: ['server.mjs', 'package.json'] },
    { key: 'p', title: 'Pagina', description: 'Haz public/index.html', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'file', files: ['public/'] },
    { key: 'i', title: 'Integrar y probar', description: 'Junta las partes', agent: 'codex', difficulty: 'medium', dependsOn: ['s', 'p'], deliverable: 'text', join: true }
  ]
})

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-juntar-'))
  const cfg = loadConfig()
  cfg.orquestadorLee = true
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  projectId = store.listProjects()[0].id
  writeFileSync(join(store.workRoot(projectId), 'package.json'), '{"scripts":{"test":"node --test"}}')
  __setProjectCheckRunnerForChecks(async (_dir, command) => ({ command, status: green ? 'passed' : 'failed', output: green ? 'ok' : 'not ok 1 - la página pide otra ruta', ms: 5 }))
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ agent: o.agent.id, prompt: o.prompt, mode: o.mode })
      const usage = { input: 1, output: 1 }
      if (o.mode === 'work') return { ok: true, text: 'Hecho.', usage }
      if (o.prompt.includes('VEREDICTO: CUMPLE')) return { ok: true, text: 'VEREDICTO: CUMPLE\nLeí los archivos.', usage }
      if (o.prompt.includes('Responde solo «PLAN»')) return { ok: true, text: o.prompt.includes('## Segunda lectura') ? second : triage, usage }
      if (o.prompt.includes('## Qué debes responder')) return { ok: true, text: PLAN, usage }
      return { ok: true, text: '{"reply":"Vale.","tasks":[]}', usage }
    }
  })
})

beforeEach(() => {
  triage = 'PLAN'
  second = 'PLAN'
  calls.length = 0
})

async function go(): Promise<{ works: typeof calls; reviews: typeof calls }> {
  await sendMessage({ projectId, text: 'haz un servicio de gastos con su página', filePaths: [] })
  await vi.waitFor(() => expect(calls.some((c) => c.mode === 'work')).toBe(true), { timeout: 10_000, interval: 10 })
  await vi.waitFor(() => expect(activeRunsFor(projectId)).toHaveLength(0), { timeout: 15_000, interval: 20 })
  return { works: calls.filter((c) => c.mode === 'work'), reviews: calls.filter((c) => c.mode === 'plan' && c.prompt.includes('VEREDICTO: CUMPLE')) }
}

describe('repartir, revisar y juntar', () => {
  it('kywai junta las partes sin llamar a nadie y otro agente revisa el trabajo completo, con el contrato', async () => {
    green = true
    const { works, reviews } = await go()
    expect(works.map((c) => c.agent).sort()).toEqual(['claude', 'codex'])
    const by = (title: string) => reviews.filter((c) => c.prompt.includes(`## La tarea: ${title}`)).map((c) => c.agent)
    // Codex hizo lo principal: Claude revisa el trabajo completo. La parte de Claude la revisa Codex, a la vez.
    expect(by('Integrar y probar')).toEqual(['claude'])
    expect(by('Pagina')).toEqual(['codex'])
    expect(by('Servidor')).toEqual([])
    expect(reviews.find((c) => c.prompt.includes('## Es el trabajo completo'))?.prompt).toMatch(/«Servidor»[\s\S]*«Pagina»/)
    for (const c of reviews) expect(c.prompt).toContain(CONTRACT)
  }, 30_000)

  it('si las pruebas del conjunto fallan, las partes no vuelven y lo arregla quien junta, sabiendo qué falla', async () => {
    green = false
    const { works } = await go()
    const join = works.filter((c) => c.prompt.includes('Tu tarea: Integrar y probar'))
    expect(works.filter((c) => c.prompt.includes('Tu tarea: Servidor'))).toHaveLength(1)
    expect(works.filter((c) => c.prompt.includes('Tu tarea: Pagina'))).toHaveLength(1)
    expect(join.length).toBeGreaterThan(0)
    expect(join[0].prompt).toContain('la página pide otra ruta')
  }, 30_000)

  it('el reparto sale de la primera lectura («EQUIPO»), sin esperar al plan, cada pieza a un agente distinto', async () => {
    green = true
    triage = 'EQUIPO: Servicio de gastos\n- Servidor | server.mjs, package.json | la API\n- Pagina | public/index.html | la pide el servidor en /'
    const { works, reviews } = await go()
    expect(calls.filter((c) => c.prompt.includes('"addTo"'))).toEqual([])
    expect(works.map((c) => c.agent).sort()).toEqual(['claude', 'codex'])
    for (const c of works) expect(c.prompt).toContain('- «Pagina»')
    expect(new Set(reviews.map((c) => c.agent))).toEqual(new Set(['claude', 'codex']))
  }, 30_000)

  it('si dice «PLAN» por si acaso, se comprueba una vez y se reparte sin el plan largo', async () => {
    second = 'EQUIPO: Servicio de gastos\n- Servidor | server.mjs, package.json | la API\n- Pagina | public/index.html | la pide el servidor en /'
    const { works } = await go()
    expect(calls.filter((c) => c.prompt.includes('"addTo"'))).toEqual([])
    expect(works.map((c) => c.agent).sort()).toEqual(['claude', 'codex'])
  }, 30_000)

  it('un reparto con archivos repetidos o de una sola pieza va al plan', () => {
    expect(triageResult('EQUIPO: X\n- a | a.js | uno\n- b | a.js | dos').kind).toBe('plan')
    expect(triageResult('EQUIPO: X\n- a | a.js | uno').kind).toBe('plan')
    expect(triageResult('EQUIPO: X\n- a | a.js, a.test.js | uno\n- b | b.js | dos')).toMatchObject({ kind: 'team', title: 'X', pieces: [{ files: ['a.js', 'a.test.js'] }, { name: 'b' }] })
  })
})
