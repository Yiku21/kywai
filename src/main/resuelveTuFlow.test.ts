// @vitest-environment node
// El recorrido entero de «conéctame con AWS» en un PC (24 dic 2026): si alguien contesta con los pasos, no llega al
// usuario; se encarga el trabajo y el agente lo hace.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const PASOS = 'No tienes instalado el CLI de AWS. Estos son los pasos para que lo instales:\n1. Abre la terminal y ejecuta el comando.'
const HECHO = 'He instalado el CLI de AWS y ya está abierta la página para entrar. Entra con tu cuenta.'
const PLAN = JSON.stringify({ reply: 'Me pongo con ello.', tasks: [{ key: 't1', title: 'Conectar AWS', description: 'Instala el CLI y abre el inicio de sesión.', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' }] })
const isTriage = (p: string): boolean => p.includes('Antes de nada decides cómo atender')

let projectId = ''
let calls: Array<{ mode: string; prompt: string }> = []
let answer: (mode: string, prompt: string) => string = () => ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-resuelve-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ mode: o.mode, prompt: o.prompt })
      return { ok: true, text: answer(o.mode, o.prompt), usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  calls = []
  getConfig().agentAccess = 'full'
})

async function ask(text: string): Promise<string> {
  const before = store.snapshotProject(projectId).messages.length
  await sendMessage({ projectId, text, filePaths: [] })
  await vi.waitFor(() => expect(calls.length).toBeGreaterThan(0), { timeout: 20_000, interval: 20 })
  await vi.waitFor(() => expect(activeRunsFor(projectId).length).toBe(0), { timeout: 20_000, interval: 20 })
  return store.snapshotProject(projectId).messages.slice(before).filter((m) => m.author.type !== 'user').map((m) => m.text).join('\n')
}
const work = (): typeof calls => calls.filter((c) => c.mode === 'work')

describe('«conéctame con AWS»', () => {
  it('quien coordina contesta con los pasos (al momento y en el plan): se le devuelve y acaba en trabajo hecho', async () => {
    answer = (mode, p) => (mode === 'work' ? HECHO : isTriage(p) ? PASOS : p.includes('Le devuelve el trabajo al usuario') ? PLAN : JSON.stringify({ reply: PASOS, tasks: [] }))
    const chat = await ask('conéctame con AWS usando aws login')
    expect(work()).toHaveLength(1)
    expect(work()[0].prompt).toContain('RESUÉLVELO TÚ')
    expect(chat).toContain('He instalado el CLI de AWS')
    expect(chat).not.toContain('Estos son los pasos')
  }, 45_000)

  it('el agente contesta con los pasos: se le devuelve una sola vez y lo hace', async () => {
    answer = (mode, p) => (mode !== 'work' ? (isTriage(p) ? 'PLAN' : PLAN) : p.includes('le dejaba al usuario pasos') ? HECHO : PASOS)
    const chat = await ask('conecta mi cuenta de AWS')
    expect(work()).toHaveLength(2)
    expect(chat).toContain('He instalado el CLI de AWS')
    expect(chat).not.toContain('Estos son los pasos')
  }, 45_000)

  it('si insiste, no hay bucle: sale lo que dijo', async () => {
    answer = (mode, p) => (mode === 'work' ? PASOS : isTriage(p) ? 'PLAN' : PLAN)
    const chat = await ask('conecta mi AWS ya')
    expect(work()).toHaveLength(2)
    expect(chat).toContain('No tienes instalado')
  }, 45_000)

  it('si los permisos no dejan instalar, los pasos sí valen', async () => {
    getConfig().agentAccess = 'project'
    answer = (_mode, p) => (isTriage(p) ? PASOS : PLAN)
    expect(await ask('conéctame con mi AWS')).toContain('Estos son los pasos')
    expect(work()).toHaveLength(0)
  }, 45_000)
})
