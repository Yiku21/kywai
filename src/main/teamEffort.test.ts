// @vitest-environment node
// «Equipo a fondo» en el selector de esfuerzo (idea del modo Multiagent de Perplexity): como «Máximo» y además el
// coordinador reparte entre agentes de programas distintos, que se pasan hallazgos y objeciones por la pizarra.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const calls: { prompt: string; agent: string }[] = []
let projectId = ''
const PLAN = JSON.stringify({
  reply: 'Lo miramos entre los dos.',
  tasks: [
    { key: 't1', title: 'Fuentes oficiales', description: 'Busca las cifras oficiales', agent: 'claude', difficulty: 'medium', deliverable: 'text' },
    { key: 't2', title: 'Prensa y análisis', description: 'Busca lo que dice la prensa', agent: 'codex', difficulty: 'medium', deliverable: 'text' }
  ]
})

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-team-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ prompt: o.prompt, agent: o.agent.id })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      if (o.prompt.includes('"addTo"')) return { ok: true, text: PLAN, usage: { input: 1, output: 1 } }
      return { ok: true, text: 'VEREDICTO: CUMPLE\nHecho.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('Equipo a fondo', () => {
  it('pide al coordinador repartir entre programas distintos y a cada agente usar la pizarra con los demás', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'investiga el precio medio de la vivienda en Madrid', filePaths: [], effort: 'team' })
    await settle()
    // Sin triaje (como «Máximo»): directo al plan.
    expect(calls.some((c) => c.prompt.includes('Antes de nada decides cómo atender'))).toBe(false)
    const plan = calls.find((c) => c.prompt.includes('"addTo"'))!
    expect(plan.prompt).toContain('«Equipo a fondo»')
    expect(plan.prompt).toMatch(/Disponibles ahora, por programa: .*claude: "claude".*codex: "codex"|Disponibles ahora, por programa: .*codex: "codex".*claude: "claude"/)
    const work = calls.filter((c) => c.prompt.includes('Fuentes oficiales') && c.agent === 'claude' && !c.prompt.includes('"addTo"'))
    expect(work[0].prompt).toContain('Modo «Equipo a fondo»')
    expect(work[0].prompt).toContain('si algo no cuadra con lo tuyo')
  })

  it('con «Máximo» no cambia nada de esto', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'investiga el precio medio del alquiler en Madrid', filePaths: [], effort: 'high' })
    await settle()
    const plan = calls.find((c) => c.prompt.includes('"addTo"'))!
    expect(plan.prompt).not.toContain('«Equipo a fondo»')
    expect(calls.some((c) => c.prompt.includes('Modo «Equipo a fondo»'))).toBe(false)
  })

  it('escribir «a fondo» vale como el selector «Equipo a fondo» (15 dic 2026)', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'a fondo: crea un revisor de los PRs de GitHub por etiquetas', filePaths: [] })
    await settle()
    const plan = calls.find((c) => c.prompt.includes('"addTo"'))!
    expect(plan.prompt).toContain('«Equipo a fondo»')
    expect(plan.prompt).toContain('«Está muy enlazado» no basta')
  })

  it('«a fondo» con «un solo agente» respeta lo de un solo agente', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'hazlo a fondo pero con un solo agente: revisa el login', filePaths: [] })
    await settle()
    const plan = calls.find((c) => c.prompt.includes('"addTo"'))!
    expect(plan.prompt).not.toContain('El usuario ha elegido «Equipo a fondo»')
    expect(plan.prompt).not.toContain('REPARTO POR DEFECTO')
  })

  it('sin pedir equipo, se reparte lo que así acaba antes, y lo revisa otro (29 dic 2026)', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'crea una landing page para la cafetería Luna con menú, horarios y formulario de contacto', filePaths: [] })
    await settle()
    const plan = calls.find((c) => c.prompt.includes('"addTo"'))!
    expect(plan.prompt).toContain('¿SE PUEDE HACER A LA VEZ Y SE ACABA ANTES?')
    expect(plan.prompt).toMatch(/Disponibles ahora, por programa: /)
    expect(plan.prompt).not.toContain('«Está muy enlazado» no basta')
    expect(plan.prompt).not.toContain('El usuario ha elegido «Equipo a fondo»')
  })
})
