// @vitest-environment node
// Una sola tarea fácil, entregada, revisada y con las pruebas en verde: quien coordina no la vuelve a contar (27 dic 2026).
// A la mínima duda, cierra él como siempre (15 dic 2026).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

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
let closings = 0
let difficulty = 'easy'
let said = ''
const writes = 'src/cvv.js'
let verdicts: string[] = []
let checks: ('passed' | 'failed')[] = []
let runs = 0
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-simple-'))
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
      if (o.prompt.includes('El equipo ha terminado la petición del usuario')) {
        closings++
        return { ok: true, text: 'Cierre de quien coordina, con todo contado.', usage }
      }
      if (o.mode === 'plan')
        return { ok: true, text: o.prompt.includes('Antes de nada decides cómo atender') ? 'PLAN' : JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Cambiar el proyecto', description: 'Cambia lo pedido', agent: 'codex', difficulty, deliverable: 'file', acceptance: 'npm test pasa' }] }), usage }
      works.push(o)
      const file = join(o.cwd, writes)
      mkdirSync(join(file, '..'), { recursive: true })
      writeFileSync(file, `linea nueva ${Date.now()} ${works.length}\n`)
      o.onFile?.(file)
      return { ok: true, text: said, usage }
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
  closings = 0
  difficulty = 'easy'
  said = 'El botón ya dice «Guardar». Ábrelo y lo verás.'
})

async function go(text: string) {
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 1000 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  return store.snapshotProject(projectId).tasks.at(-1)!
}

const chat = (runId: string) => store.snapshotProject(projectId).messages.filter((m) => m.runId === runId && m.author.type === 'agent')

it('un retoque bien entregado sale una vez, contado por quien lo hizo, sin otra llamada a quien coordina', async () => {
  checks = ['passed']
  const t = await go('cambia el texto del botón a «Guardar»')
  expect(t.verification?.status).toBe('passed')
  expect(closings).toBe(0)
  const told = chat(t.runId).filter((m) => m.text.includes('ya dice «Guardar»'))
  expect(told).toHaveLength(1)
  expect(told[0].work?.folded).toBeFalsy()
  expect(chat(t.runId).some((m) => m.text.includes('Resumen del trabajo'))).toBe(false)
})

it.each([
  ['no es fácil', () => { difficulty = 'medium' }, 'cambia el color del botón a azul'],
  ['deja algo a medias', () => { said = 'El botón ya es azul. Falta el de la otra pantalla.' }, 'cambia el tamaño del botón'],
  ['acaba en pregunta', () => { said = 'El botón ya es azul. ¿Lo quieres también en el pie?' }, 'cambia el borde del botón'],
  ['hubo que corregirla', () => { verdicts = ['VEREDICTO: FALLOS\n- src/cvv.js: a'] }, 'cambia la sombra del botón'],
  ['el trabajo va por fases', () => undefined, 'haz la fase 1 del botón']
])('cierra quien coordina si %s', async (_why, set, text) => {
  checks = ['passed']
  set()
  const t = await go(text)
  expect(closings).toBe(1)
  expect(chat(t.runId).at(-1)?.text).toContain('Cierre de quien coordina')
})
