// @vitest-environment node
// Puerta de «terminado» (testsGate en orchestrator.ts): una tarea que cambió código y que nadie verifica (aquí, porque
// no hay otro agente de otra familia) no se da por hecha con las pruebas del proyecto en rojo. kywai las pasa él mismo
// y, si fallan, la tarea vuelve al autor con la salida. Si el autor dice «YA FALLABA: …», se acepta con el aviso.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { ALREADY_FAILING_RE, __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { __setProjectCheckRunnerForChecks } from './projectChecks'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const prompts: string[] = []
/** Lo que contesta el agente en cada intento (el último se repite) y el archivo que escribe. */
let replies: string[] = []
let writes = 'src/cvv.js'
/** Resultado de las pruebas en cada ejecución de kywai (el último se repite). */
let checks: ('passed' | 'failed')[] = []
const hostRuns: string[] = []
/** Lo que da la misma prueba en la copia de «antes de la tarea» (por defecto, no se puede ejecutar allí). */
let before: { status: 'passed' | 'failed' | 'unavailable'; failing?: string[] } = { status: 'unavailable' }
let beforeCalls = 0
/** Archivo que el agente borra. */
let deletes = ''
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-puerta-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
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
      if (o.mode === 'plan')
        return {
          ok: true,
          text: JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Validar el CVV', description: 'Arregla la validación del CVV', agent: 'codex', difficulty: 'medium', deliverable: 'text', acceptance: 'npm test pasa' }] }),
          usage: { input: 1, output: 1 }
        }
      const text = replies[Math.min(prompts.length, replies.length - 1)]
      prompts.push(o.prompt)
      const file = join(o.cwd, writes)
      mkdirSync(join(file, '..'), { recursive: true })
      writeFileSync(file, `// intento ${prompts.length}\n`)
      o.onFile?.(file)
      if (deletes) rmSync(join(o.cwd, deletes), { force: true })
      return { ok: true, text, usage: { input: 1, output: 1 } }
    }
  })
  __setProjectCheckRunnerForChecks(async (dir, command) => {
    if (/antes-/.test(dir)) {
      beforeCalls++
      return { ...before, command, ms: 5, output: '' }
    }
    const status = checks[Math.min(hostRuns.length, checks.length - 1)]
    hostRuns.push(command)
    return { status, command, ms: 5, failing: status === 'failed' ? ['cvv.test.js > acepta letras'] : null, output: status === 'failed' ? 'FAIL cvv.test.js > acepta letras' : 'ok' }
  })
  projectId = store.listProjects()[0].id
  writeFileSync(join(store.workRoot(projectId), 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'vitest run' } }))
})

afterAll(() => __setProjectCheckRunnerForChecks(null))

async function go(text: string) {
  prompts.length = 0
  hostRuns.length = 0
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  return store.snapshotProject(projectId).tasks.at(-1)!
}

describe('puerta de «terminado»', () => {
  it('las pruebas fallan tras el cambio: la tarea vuelve al autor con la salida y, al pasar, se cierra', async () => {
    replies = ['Hecho: ya valida el CVV.', 'Arreglado: ahora rechaza letras.']
    writes = 'src/cvv.js'
    checks = ['failed', 'passed']
    const t = await go('arregla la validación del CVV')
    expect(hostRuns).toEqual(['npm test', 'npm test'])
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('Las pruebas del proyecto fallan después de tu cambio')
    expect(prompts[1]).toContain('FAIL cvv.test.js')
    expect(t.status).toBe('done')
    // Ya pasan: el fallo de la primera vuelta no se queda en la tarjeta como si siguiera ahí.
    expect(t.verification).toBeUndefined()
    const chat = store.snapshotProject(projectId).messages.filter((m) => m.runId === t.runId).map((m) => m.text).join('\n')
    expect(chat).not.toContain('Requiere intervención')
  })

  it('si el autor dice que ya fallaban antes, se acepta con las pruebas en rojo a la vista', async () => {
    replies = ['Hecho.', 'YA FALLABA: cvv.test.js > acepta letras falla igual en la rama sin mi cambio.']
    writes = 'src/cvv.js'
    checks = ['failed']
    const t = await go('cambia el texto del error del CVV')
    expect(prompts).toHaveLength(2)
    expect(t.status).toBe('done')
    expect(t.verification).toMatchObject({ status: 'passed', byName: 'Codex', tests: { status: 'failed', by: 'cowork' } })
    const chat = store.snapshotProject(projectId).messages.filter((m) => m.runId === t.runId).map((m) => m.text).join('\n')
    expect(chat).toContain('aunque las pruebas fallan (npm test)')
  })

  it('si kywai comprueba que ya fallaba antes, se acepta sin devolver la tarea', async () => {
    replies = ['Hecho.']
    checks = ['failed']
    before = { status: 'failed', failing: ['cvv.test.js > acepta letras'] }
    beforeCalls = 0
    const t = await go('cambia el color del CVV')
    expect(beforeCalls).toBe(1)
    expect(prompts).toHaveLength(1)
    expect(t.verification).toMatchObject({ status: 'passed', byName: 'kywai', tests: { status: 'failed', alreadyFailing: true } })
  })

  it('si antes no fallaba, no vale decir «YA FALLABA»', async () => {
    replies = ['Hecho.', 'YA FALLABA: no es mío.', 'Arreglado.']
    checks = ['failed', 'failed', 'passed']
    before = { status: 'passed' }
    beforeCalls = 0
    await go('cambia la fuente del CVV')
    expect(prompts).toHaveLength(3)
    expect(prompts[1]).toContain('el fallo es nuevo')
    // Lo de antes no cambia: se comprueba una vez aunque la tarea vuelva dos.
    expect(beforeCalls).toBe(1)
    before = { status: 'unavailable' }
  })

  it('si la tarea borró una prueba, se le pregunta una vez y se acepta su explicación', async () => {
    writeFileSync(join(store.workRoot(projectId), 'viejo.test.js'), 'x\n')
    deletes = 'viejo.test.js'
    replies = ['Hecho.', 'Esa prueba era de una función que ya no existe.']
    checks = ['passed']
    const t = await go('limpia el CVV')
    deletes = ''
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('borró el archivo de pruebas viejo.test.js')
    expect(t.status).toBe('done')
  })

  it('sin código cambiado (solo un .md) no se pasan las pruebas', async () => {
    replies = ['Hecho: README actualizado.']
    writes = 'README.md'
    checks = ['failed']
    const t = await go('actualiza el README')
    expect(hostRuns).toEqual([])
    expect(prompts).toHaveLength(1)
    expect(t.verification).toBeUndefined()
  })

  it('reconoce la línea «YA FALLABA:»', () => {
    expect(ALREADY_FAILING_RE.test('YA FALLABA: no es mío')).toBe(true)
    expect(ALREADY_FAILING_RE.test('**YA FALLABA:** no es mío')).toBe(true)
    expect(ALREADY_FAILING_RE.test('Las pruebas ya fallaban antes')).toBe(false)
  })
})
