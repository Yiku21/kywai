// @vitest-environment node
// 29 dic 2026: Aider no pudo con una tarea, Claude (que la revisaba) la vio con fallos, la retomó y la terminó. Sin
// nadie más que la revisara, la tarjeta siguió diciendo «Requiere intervención: Claude sigue viendo fallos» con las notas
// de antes de arreglarla, y el resumen, «2 de 4 tareas no salieron bien».
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunAgentOptions, RunAgentResult } from './agents/types'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunIds, refreshPresence, retakeWhenFree, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { actInbox, initInbox, listInbox, openInbox } from './inbox'
import { memoryOf } from './memory'

vi.setConfig({ testTimeout: 60_000 })
const usage = { input: 1, output: 1 }
const ok = (text: string): RunAgentResult => ({ ok: true, text, usage })
let projectId = ''
let title = ''
let titles: string[] = []
const work: string[] = []
const reviews: string[] = []
const prompts: string[] = []
const off = new Set<string>()
let review: (o: RunAgentOptions, n: number) => RunAgentResult = () => ok('VEREDICTO: CUMPLE\nok')
let doWork: (o: RunAgentOptions) => RunAgentResult | null = () => null

async function fakeRun(o: RunAgentOptions): Promise<RunAgentResult> {
  if (o.mode === 'plan') {
    if (o.prompt.includes('«VEREDICTO: CUMPLE»')) {
      reviews.push(o.agent.id)
      return review(o, reviews.length)
    }
    if (o.prompt.includes('Redacta la respuesta final para el usuario')) return ok('Está todo listo y comprobado.')
    if (o.prompt.includes('No has visto la conversación')) return ok('SIN HUECOS')
    if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
    return ok(JSON.stringify({ reply: 'Va.', tasks: titles.map((x, i) => ({ key: `t${i}`, title: x, description: `Escribe ${i}.md`, agent: 'codex', difficulty: 'medium', dependsOn: i ? [`t${i - 1}`] : [], deliverable: 'file' })) }))
  }
  work.push(o.agent.id)
  prompts.push(o.prompt)
  const bad = doWork(o)
  if (bad) return bad
  writeFileSync(join(o.cwd, `nota-${work.length}.md`), `# ${work.length}\n`)
  o.onFile?.(join(o.cwd, `nota-${work.length}.md`))
  return ok('Hecho: la nota.')
}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-caducada-'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude', 'gemini', 'codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({ presence: async (a) => (off.has(a.id) ? 'sin conexión' : null), run: fakeRun, transientDelays: [0, 0] })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  work.length = 0
  reviews.length = 0
  prompts.length = 0
  off.clear()
  doWork = () => null
})

const task = (name = title) => store.snapshotProject(projectId).tasks.find((t) => t.title === name)!
const card = () => openInbox().find((i) => i.taskId === task().id && i.kind === 'verify-failed')
const pending = () => memoryOf(projectId).filter((e) => e.kind === 'pending' && e.taskId === task().id)
async function idle(): Promise<void> {
  for (let i = 0; i < 4000 && activeRunIds().length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}
async function go(...names: string[]): Promise<string> {
  titles = names
  title = names[0]
  const before = store.snapshotProject(projectId).messages.length
  await sendMessage({ projectId, text: `Prepara: ${names.join(' y ')}`, filePaths: [] })
  await idle()
  return store.snapshotProject(projectId).messages.slice(before).map((m) => m.text).join('\n---\n')
}

describe('una revisión de antes de corregir no vale para lo corregido', () => {
  it('tras el relevo nadie más puede revisar: «sin volver a revisar», no «requiere intervención»', async () => {
    const autores = new Set<string>()
    doWork = (o) => (autores.add(o.agent.id), null)
    // Suspende todo lo del primer autor; tras el relevo, los revisores se quedan sin cuota.
    review = () => (autores.size > 1 ? { ok: false, text: '', usage, errorKind: 'failed', errorMessage: 'no respondió' } : ok('VEREDICTO: FALLOS\n- falta la nota de parche'))
    const chat = await go('Integrar el inventario', 'Repasar el almacén')
    expect(work.filter((a) => a === 'codex').length).toBeGreaterThanOrEqual(3)
    expect(task().status).toBe('done')
    expect(task().verification).toMatchObject({ status: 'unverified', notRechecked: true })
    expect(chat).toContain('⚠ Sin volver a revisar')
    expect(chat).not.toContain('Requiere intervención')
    expect(chat).not.toContain('no salieron bien')
    expect(chat).not.toContain('no salió bien')
    expect(chat).toMatch(/1 de 2 tareas está hecha, pero quedó sin revisar/)
    expect(listInbox().some((i) => i.taskId === task().id && i.kind === 'verify-failed')).toBe(false)
  })

  it('si el revisor falla, lo revisa otro', async () => {
    review = (_o, n) => (n === 1 ? { ok: false, text: '', usage, errorKind: 'failed', errorMessage: 'no le cabe' } : ok('VEREDICTO: CUMPLE\nok'))
    await go('Ordenar las facturas')
    expect(reviews).toHaveLength(2)
    expect(reviews[0]).not.toBe(reviews[1])
    expect(task().verification).toMatchObject({ status: 'passed' })
  })

  it('si quien la retoma tampoco pasa la revisión, sí requiere intervención', async () => {
    review = () => ok('VEREDICTO: FALLOS\n- sigue mal')
    const chat = await go('Cuadrar la caja')
    expect(chat).toContain('Requiere intervención')
    expect(task().verification).toMatchObject({ status: 'failed', needsAttention: true })
  })

  it('no le cabe en su modelo: pasa a otro sin gastar correcciones', async () => {
    review = () => ok('VEREDICTO: CUMPLE\nok')
    doWork = (o) => (o.agent.id === 'codex' ? { ok: false, text: '', usage, errorKind: 'failed', tooBig: true, errorMessage: 'demasiado largo' } : null)
    await go('Juntar los cambios')
    expect(work).toHaveLength(2)
    expect(work[1]).not.toBe('codex')
    expect(task().verification).toMatchObject({ status: 'passed', fixes: 0 })
  })
})

// 29 dic 2026: «Te necesita» le pedía decidir sobre líneas de código, dos horas después de que la tarea siguiente ya
// hubiera arreglado parte, porque «no había otro agente fuerte libre».
describe('una tarea que no pasa la revisión la resuelve kywai, no tú', () => {
  it('al acabar las demás se retoma con lo que hay ahora: si ya está bien, ni aviso ni pendiente', async () => {
    let integrated = false
    review = (o) => {
      if (o.prompt.includes('## La tarea: Integrar la puerta')) integrated = true
      else if (!integrated) return ok('VEREDICTO: FALLOS\n- src/lib.rs:766: la marca se borra antes')
      return ok('VEREDICTO: CUMPLE\nok')
    }
    const chat = await go('Proteger la puerta', 'Integrar la puerta')
    expect(prompts[prompts.length - 1]).toContain('puede que alguno ya esté arreglado')
    expect(prompts[prompts.length - 1]).toContain('src/lib.rs:766')
    expect(task().verification).toMatchObject({ status: 'passed' })
    expect(chat).not.toContain('Requiere intervención')
    expect(chat).not.toMatch(/no sali(ó|eron) bien/)
    expect(card()).toBeUndefined()
    expect(pending()).toHaveLength(0)
  })

  it('sin nadie más libre, avisa sin pedir nada y lo retoma solo cuando vuelve otro agente', async () => {
    off.add('gemini')
    await refreshPresence()
    review = () => ok(work.includes('gemini') ? 'VEREDICTO: CUMPLE\nok' : 'VEREDICTO: FALLOS\n- sigue mal')
    await go('Cerrar la caja fuerte')
    expect(card()?.detail).toContain('No tienes que hacer nada')
    expect(card()?.detail).toContain('Gemini')
    expect(pending()).toHaveLength(1)
    // Sigue sin estar: no se lanza nada.
    const n = work.length
    await retakeWhenFree()
    expect(work).toHaveLength(n)
    off.clear()
    await refreshPresence()
    await retakeWhenFree()
    await idle()
    expect(work[n]).toBe('gemini')
    expect(prompts[n]).toContain('- sigue mal')
    expect(task().verification).toMatchObject({ status: 'passed' })
    expect(card()).toBeUndefined()
    expect(pending()).toHaveLength(0)
  })

  it('si tampoco sale, lo dice claro, no insiste sin fin y deja pedir otro intento', async () => {
    review = () => ok('VEREDICTO: FALLOS\n- sigue mal')
    await go('Contar las monedas')
    expect(card()?.detail).not.toContain('No tienes que hacer nada')
    const n = work.length
    expect(n).toBeLessThanOrEqual(5)
    await retakeWhenFree()
    expect(work).toHaveLength(n)
    await actInbox(card()!.id, 'retake-failed')
    await idle()
    expect(work).toHaveLength(n + 1)
    expect(card()).toBeDefined()
  })
})
