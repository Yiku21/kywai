// @vitest-environment node
// Antes de gastar una revisión, las pruebas (27 dic 2026): si fallan, la tarea vuelve al autor sin llamar a quien revisa; si
// pasan, revisa otro agente con el esfuerzo que pide lo que cambió, viendo los cambios y sin las claves del proyecto.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
vi.mock('./agents/secretScope', async (real) => ({ ...(await real<typeof import('./agents/secretScope')>()), secretEnvFor: () => ({ CLAVE_PAGOS: 'valor-secreto-123' }), alwaysSecretsFor: () => ['CLAVE_PAGOS'] }))

import type { RunAgentOptions } from './agents/types'
import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { __setProjectCheckRunnerForChecks } from './projectChecks'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const works: RunAgentOptions[] = []
const reviews: RunAgentOptions[] = []
let writes = 'src/cvv.js'
let verdicts: string[] = []
let checks: ('passed' | 'failed')[] = []
let runs = 0
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-riesgo-'))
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
      if (o.prompt.includes('acaba de hacer una tarea y tú compruebas')) {
        reviews.push(o)
        return { ok: true, text: verdicts.shift() ?? 'VEREDICTO: CUMPLE\nLeído.', usage }
      }
      if (o.mode === 'plan')
        return { ok: true, text: o.prompt.includes('Antes de nada decides cómo atender') ? 'PLAN' : JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Cambiar el proyecto', description: 'Cambia lo pedido', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'npm test pasa' }] }), usage }
      works.push(o)
      const file = join(o.cwd, writes)
      mkdirSync(join(file, '..'), { recursive: true })
      writeFileSync(file, `linea nueva ${Date.now()} ${works.length}\n`)
      o.onFile?.(file)
      return { ok: true, text: 'Hecho.', usage }
    }
  })
  __setProjectCheckRunnerForChecks(async (dir, command) => {
    if (/antes-/.test(dir)) return { status: 'unavailable', command, ms: 5, output: '' }
    const status = checks[Math.min(runs++, checks.length - 1)]
    return { status, command, ms: 5, failing: status === 'failed' ? ['cvv.test.js > acepta letras'] : null, output: status === 'failed' ? 'FAIL cvv.test.js > acepta letras' : 'ok' }
  })
  projectId = store.listProjects()[0].id
  writeFileSync(join(store.workRoot(projectId), 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'vitest run' } }))
})

afterAll(() => __setProjectCheckRunnerForChecks(null))
beforeEach(() => {
  works.length = reviews.length = runs = 0
  verdicts = []
})

async function go(text: string) {
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 1000 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  return store.snapshotProject(projectId).tasks.at(-1)!
}

it('con las pruebas en rojo vuelve al autor sin gastar revisión; en verde, revisa otro agente', async () => {
  writes = 'src/cvv.js'
  checks = ['failed', 'passed']
  const t = await go('arregla la validación del CVV en el código')
  expect(works).toHaveLength(2)
  expect(works[1].prompt).toContain('FAIL cvv.test.js')
  expect(reviews).toHaveLength(1)
  expect(reviews[0].agent.id).toBe('claude')
  expect(t.verification).toMatchObject({ status: 'passed', byName: 'Claude', fixes: 0 })
})

it('esa vuelta no gasta las correcciones de quien revisa, y solo pasa una vez', async () => {
  checks = ['failed', 'passed', 'failed', 'passed']
  verdicts = ['VEREDICTO: FALLOS\n- src/cvv.js: a', 'VEREDICTO: FALLOS\n- src/cvv.js: b']
  const t = await go('arregla otra vez la validación del CVV en el código')
  // Autor, vuelta por las pruebas y las dos correcciones de siempre.
  expect(works).toHaveLength(4)
  expect(reviews).toHaveLength(3)
  expect(t.verification).toMatchObject({ status: 'passed', fixes: 2 })
})

it('quien revisa ve los cambios y no recibe las claves del proyecto', async () => {
  checks = ['passed']
  await go('cambia el mensaje de error del código')
  expect(works[0].secrets).toHaveProperty('CLAVE_PAGOS')
  expect(reviews[0].secrets).toBeUndefined()
  expect(reviews[0].prompt).not.toContain('valor-secreto-123')
  expect(reviews[0].prompt).toContain('Lo que cambió en la carpeta')
  expect(reviews[0].prompt).toContain('+linea nueva')
  expect(reviews[0].effort).toBe('high')
})

it('textos y estilos con las pruebas en verde se revisan igual, con menos esfuerzo; lo delicado avisa', async () => {
  checks = ['passed']
  writes = 'docs/guia.md'
  await go('mejora el texto de la guía')
  expect(reviews).toHaveLength(1)
  expect(reviews[0].effort).toBe('low')
  writes = 'src/auth/login.js'
  await go('cambia el código del inicio de sesión')
  expect(reviews[1].effort).toBe('high')
  expect(reviews[1].prompt).toContain('toca algo delicado')
})
