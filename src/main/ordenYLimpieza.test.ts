// @vitest-environment node
// Dos tareas del mismo plan que van a tocar el mismo archivo no van a la vez, y un fallo de kywai a medias no deja a nadie
// «ocupado» para siempre (27 dic 2026).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
const broken = vi.hoisted(() => ({ tools: false, review: false }))
vi.mock('./extensions', async (real) => {
  const m = await real<typeof import('./extensions')>()
  return { ...m, serversFor: (p: never) => { if (broken.tools) throw new Error('herramientas rotas'); return m.serversFor(p) } }
})
vi.mock('./espec', async (real) => {
  const m = await real<typeof import('./espec')>()
  return { ...m, specVerifyLines: (d: string) => { if (broken.review) throw new Error('revisión rota'); return m.specVerifyLines(d) } }
})

import { loadConfig } from './config'
import { getRuntime } from './events'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

let files: string[][] = []
let agents = ['codex', 'claude']
let now = 0
let most = 0
let juntas = false
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-orden-'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude', 'codex']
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
      if (o.prompt.includes('acaba de hacer una tarea y tú compruebas')) return { ok: true, text: 'VEREDICTO: CUMPLE\nLeído.', usage }
      if (o.prompt.includes('El equipo ha terminado la petición del usuario')) return { ok: true, text: 'Todo hecho y contado por quien coordina.', usage }
      if (o.mode === 'plan')
        return {
          ok: true,
          text: o.prompt.includes('Antes de nada decides cómo atender')
            ? 'PLAN'
            : JSON.stringify({ reply: 'Va.', tasks: files.map((f, i) => ({ key: `t${i + 1}`, title: `Parte ${i + 1}`, description: `Haz la parte ${i + 1}`, agent: agents[i], difficulty: 'medium', deliverable: 'file', dependsOn: [], files: f })) }),
          usage
        }
      now++
      most = Math.max(most, now)
      // Con «juntas», la primera espera a que arranque la segunda (sin depender de lo cargado que vaya el equipo).
      for (let i = 0; i < (juntas ? 500 : 30) && most < 2; i++) await new Promise((r) => setTimeout(r, 10))
      const name = `src/${o.agent.id}.js`
      mkdirSync(join(o.cwd, 'src'), { recursive: true })
      writeFileSync(join(o.cwd, name), `// ${Date.now()}\n`)
      o.onFile?.(join(o.cwd, name))
      now--
      return { ok: true, text: 'Hecho del todo, ya se puede mirar.', usage }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  now = most = 0
  juntas = false
  broken.tools = broken.review = false
})

async function go(text: string) {
  const { runId } = await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 1500 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  expect(activeRunsFor(projectId)).toHaveLength(0)
  return store.snapshotProject(projectId).tasks.filter((t) => t.runId === runId)
}

it('el mismo archivo concreto: una espera a la otra; archivos distintos: a la vez', async () => {
  files = [['src/pago.js'], ['src/pago.js', 'src/b.js']]
  expect((await go('haz la tienda en dos partes')).map((t) => t.status)).toEqual(['done', 'done'])
  expect(most).toBe(1)
  most = 0
  juntas = true
  files = [['src/a.js'], ['src/b.js']]
  expect((await go('haz el blog en dos partes')).map((t) => t.status)).toEqual(['done', 'done'])
  expect(most).toBe(2)
}, 30_000)

it('si algo falla antes de lanzar la tarea, se dice y el agente queda libre para la siguiente', async () => {
  files = [['src/a.js']]
  broken.tools = true
  const [bad] = await go('haz la portada en el código')
  expect(bad.status).toBe('failed')
  expect(bad.error).toContain('herramientas rotas')
  broken.tools = false
  expect((await go('haz la cabecera en el código'))[0].status).toBe('done')
}, 30_000)

it('si falla la revisión a medias, quien revisaba no se queda «trabajando»', async () => {
  files = [['src/a.js']]
  broken.review = true
  const [t] = await go('haz el pie en el código')
  expect(t.status).toBe('failed')
  expect(getRuntime('claude').activity).toBe('idle')
  broken.review = false
  expect((await go('haz el menú en el código'))[0].verification?.status).toBe('passed')
}, 30_000)
