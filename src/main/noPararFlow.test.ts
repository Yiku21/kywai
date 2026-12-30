// @vitest-environment node
// No parar a medias, cortar bucles y mover la tarea antes de que se acabe la cuota (orchestrator.ts: keepGoingGate,
// loopGuard y quotaMove), con agentes de mentira.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '', left: {} as Record<string, number> }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({
  freshQuotaSnapshot: async () => ({}),
  latestQuotas: () => Object.entries(env.left).map(([id, remainingPct]) => ({ id, remainingPct })),
  refreshQuotas: async () => [],
  recordUsage: () => {},
  setClaudeRateLimit: () => {}
}))

import type { RunAgentOptions, RunAgentResult } from './agents/types'
import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { actInbox, initInbox, listInbox } from './inbox'
import { connectAskedApp, setAppSource, type AppFound } from './pedirApp'

const calls: { agent: string; prompt: string; resume?: string }[] = []
let work: (o: RunAgentOptions, n: number) => Promise<Partial<RunAgentResult>> = async () => ({})
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-seguir-'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'gemini').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex', 'gemini']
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
      const usage = { input: 1, output: 1 }
      if (o.mode === 'plan')
        return {
          ok: true,
          usage,
          text: JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Resumir las notas', description: 'Resume las notas de la reunión', agent: 'codex', difficulty: 'medium', deliverable: 'text', acceptance: 'hay un resumen' }] })
        }
      calls.push({ agent: o.agent.id, prompt: o.prompt, resume: o.resume })
      return { ok: true, usage, text: 'Hecho.', sessionId: `s${calls.length}`, ...(await work(o, calls.length)) }
    }
  })
  projectId = store.listProjects()[0].id
})
beforeEach(() => {
  calls.length = 0
  env.left = {}
})

async function go(text: string) {
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 800 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  return store.snapshotProject(projectId).tasks.at(-1)!
}

describe('no parar a medias', () => {
  it('si acaba diciendo lo que va a hacer, sigue en su misma conversación', async () => {
    work = async (_o, n) => ({ text: n === 1 ? 'He leído las notas. Ahora voy a escribir el resumen.' : 'Resumen: todo bien.' })
    const t = await go('resume las notas de la reunión del lunes')
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ agent: 'codex', resume: 's1' })
    expect(calls[1].prompt).toContain('sin hacerlo')
    expect(t.result).toContain('todo bien')
  })

  it('no insiste sin fin', async () => {
    work = async () => ({ text: 'Ahora voy a escribir el resumen.' })
    const t = await go('resume las notas de la reunión del martes')
    expect(calls).toHaveLength(3)
    expect(t.status).toBe('done')
  })
})

describe('bucles', () => {
  it('corta al que repite la misma orden fallida y le pide otra vía', async () => {
    work = async (o, n) => {
      if (n > 1) return { text: 'Lo hice de otra manera.' }
      for (let i = 0; i < 50 && !o.signal.aborted; i++) {
        o.onTrace?.({ type: 'tool', id: `x${i}`, tool: 'command', title: 'Ejecutando', body: 'make resumen' })
        o.onTrace?.({ type: 'result', id: `x${i}`, ok: false, output: 'no existe la regla' })
      }
      expect(o.signal.aborted).toBe(true)
      return { ok: false, text: '', errorKind: 'cancelled', errorMessage: 'Cancelada' }
    }
    const t = await go('resume las notas de la reunión del miércoles')
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ agent: 'codex', resume: 's1' })
    expect(calls[1].prompt).toContain('make resumen')
    expect(t.status).toBe('done')
  })
})

describe('cuota antes de empezar', () => {
  const group = (id: string): string => getConfig().agents.find((a) => a.id === id)!.quotaGroupId!
  it('con un 4 % empieza ya el que tiene de sobra', async () => {
    work = async () => ({ text: 'Resumen: bien.' })
    env.left = { [group('codex')]: 4, [group('gemini')]: 90 }
    const t = await go('resume las notas de la reunión del jueves')
    expect(calls.map((c) => c.agent)).toEqual(['gemini'])
    expect(t.agentId).toBe('gemini')
  })
  it('si nadie tiene más, lo hace él', async () => {
    env.left = { [group('codex')]: 4, [group('gemini')]: 12 }
    await go('resume las notas de la reunión del viernes')
    expect(calls[0].agent).toBe('codex')
  })
})

describe('falta una app', () => {
  const notion: AppFound = { via: 'directa', slug: 'notion', name: 'Notion', connected: false, canAct: false }
  const pide = async (_o: RunAgentOptions, n: number) => ({ text: n === 1 ? 'CONECTAR: Notion — leer las notas' : 'Resumen: todo bien.' })
  const aviso = async () => {
    for (let i = 0; i < 300; i++) {
      const it = listInbox().find((x) => x.key?.endsWith(':notion') && !x.resolvedAt)
      if (it) return it
      await new Promise((r) => setTimeout(r, 10))
    }
    throw new Error('no salió el botón')
  }

  it('sale el botón en el chat y, al conectarla, sigue en su misma sesión', async () => {
    let on = false
    setAppSource({ find: async () => ({ ...notion, connected: on }), link: async () => ((on = true), { url: 'https://notion.test' }), check: async () => ({ connected: on, canAct: false }), permit: async () => {} })
    work = pide
    const done = go('resume las notas de la reunión del sábado')
    const it = await aviso()
    const m = () => store.snapshotProject(projectId).messages.filter((x) => x.appAsk).at(-1)!
    expect(m().appAsk).toMatchObject({ slug: 'notion', state: 'pending', act: false })
    await connectAskedApp(it.id, false)
    const t = await done
    expect(m().appAsk!.state).toBe('connected')
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ agent: 'codex', resume: 's1' })
    expect(calls[1].prompt).toContain('Notion está conectada')
    expect(t).toMatchObject({ status: 'done' })
  })

  it('«Ahora no»: sigue sin ella y sabe por qué', async () => {
    setAppSource({ find: async () => notion, link: async () => ({ error: 'x' }), check: async () => ({ connected: false, canAct: false }), permit: async () => {} })
    work = pide
    const done = go('resume las notas de la reunión del domingo')
    await actInbox((await aviso()).id, 'app-decline')
    await done
    expect(calls[1].prompt).toContain('no quiere conectar Notion')
  })
})
