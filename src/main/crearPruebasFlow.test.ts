// @vitest-environment node
// Al terminar, si el equipo cambió código sin tocar pruebas en un proyecto que las tiene, el chat ofrece «Crear pruebas».
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '', files: {} as Record<string, string> }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, sendMessage } from './orchestrator'
import { tapEvents } from './events'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const plan = JSON.stringify({ reply: 'Lo hace Claude.', tasks: [{ key: 't1', title: 'Calcular portes', description: 'Programa el cálculo', agent: 'claude', difficulty: 'medium', deliverable: 'file' }] })
const code = (name: string): string => Array.from({ length: 30 }, (_, i) => `export const ${name}${i} = (x) => x + ${i}`).join('\n')

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-pruebas-'))
  const cfg = loadConfig()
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
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      // Quien verifica también puede ir en modo de trabajo: se mira antes.
      if (o.prompt.includes('«VEREDICTO: CUMPLE»')) return { ok: true, text: 'VEREDICTO: CUMPLE\nTodo bien.', usage: { input: 1, output: 1 } }
      if (o.mode === 'work') {
        for (const [rel, text] of Object.entries(env.files)) {
          mkdirSync(join(o.cwd, rel, '..'), { recursive: true })
          writeFileSync(join(o.cwd, rel), text)
          o.onFile?.(join(o.cwd, rel))
        }
        return { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
      }
      if (o.prompt.includes('## Qué debes responder')) return { ok: true, text: plan, usage: { input: 1, output: 1 } }
      return { ok: true, text: '', usage: { input: 1, output: 1 } }
    }
  })
})

async function pedir(nombre: string, texto: string, files: Record<string, string>, conPruebas = true) {
  const p = store.createProject(nombre)
  if (conPruebas) writeFileSync(join(store.workRoot(p.id), 'package.json'), JSON.stringify({ scripts: { test: 'node -e 0' } }))
  env.files = files
  let parar = (): void => {}
  const fin = new Promise<void>((resolve) => {
    parar = tapEvents((e) => {
      if (e.kind === 'run.finished' && e.projectId === p.id) resolve()
    })
  })
  await sendMessage({ projectId: p.id, text: texto, filePaths: [] })
  await fin
  parar()
  // Terminó bien de verdad: si no, que no salga el botón no diría nada.
  expect(store.snapshotProject(p.id).tasks.map((t) => [t.status, t.verification?.status, (t.changes?.files ?? 0) > 0])).toEqual([['done', 'passed', true]])
  return store.snapshotProject(p.id).messages.filter((m) => m.testsOffer)
}

describe('«Crear pruebas» al terminar', () => {
  it('lo ofrece una vez si cambió código y ninguna prueba', async () => {
    const offers = await pedir('Tienda', 'Programa el cálculo de los portes de la tienda', { 'src/portes.js': code('a') })
    expect(offers.map((m) => m.testsOffer)).toEqual([{ files: ['src/portes.js'] }])
    expect(offers[0].text).toContain('src/portes.js')
  }, 30_000)

  it('no, si el equipo ya hizo pruebas', async () => {
    expect(await pedir('Con pruebas', 'Programa el cálculo de los portes', { 'src/portes.js': code('b'), 'src/portes.test.js': code('c') })).toEqual([])
  }, 30_000)

  it('no, si la petición ya hablaba de pruebas', async () => {
    expect(await pedir('Ya pedidas', 'Programa el cálculo de los portes y luego le haré pruebas', { 'src/portes.js': code('e') })).toEqual([])
  }, 30_000)

  it('un solo botón: si toca revisar la seguridad, va ese', async () => {
    expect(await pedir('Pagos', 'Programa el cobro de la tienda', { 'src/server.js': `const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY)\n${code('f')}` })).toEqual([])
    const p = store.listProjects().find((x) => x.name === 'Pagos')!
    expect(store.snapshotProject(p.id).messages.filter((m) => m.securityOffer)).toHaveLength(1)
  }, 30_000)

  it('no, si el proyecto no tiene pruebas', async () => {
    expect(await pedir('Sin pruebas', 'Programa el cálculo de los portes', { 'src/portes.js': code('d') }, false)).toEqual([])
  }, 30_000)
})
