// @vitest-environment node
// Los fallos del motor que encontró la auditoría del 26 dic 2026, con agentes simulados: trabajo que se perdía al
// integrar, «/explorar», permisos de las rutinas, peticiones que se daban por acabadas antes de empezar…
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '', slow: new Map<string, number>() }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
// Sin red: buscar de verdad una web que no existe (página y luego vídeo con yt-dlp) tardaba más de un minuto en una máquina ocupada.
vi.mock('./learn', async (original) => ({
  ...(await original<typeof import('./learn')>()),
  prepareLearnSource: async () => {
    throw new Error('No se pudo leer esa página')
  }
}))
vi.mock('./projects', async (original) => {
  const m = await original<typeof import('./projects')>()
  return {
    ...m,
    snapshotFiles: async (d: string) => {
      const ms = env.slow.get(d)
      if (ms) await new Promise((r) => setTimeout(r, ms))
      return m.snapshotFiles(d)
    }
  }
})

import { envDeRutina, setGuardaBase } from './agents/guardaMain'
import { PartialApply, Shadow } from './checkpoints'
import { getConfig, loadConfig } from './config'
import * as conv from './conversations'
import { actInbox, initInbox, listInbox } from './inbox'
import { PocketBackend } from './pocketBackend'
import * as orq from './orchestrator'
import * as store from './projects'
import { initTaskTraces } from './taskTrace'
import { initUsageLog } from './usageLog'

type RunOpts = Parameters<Parameters<typeof orq.__setBackendsForChecks>[0]['run'] & {}>[0]
type Result = { ok: boolean; text: string; usage: { input: number; output: number }; errorKind?: string; errorMessage?: string }

let run: (o: RunOpts) => Promise<Result>
let pid = ''
let n = 0
const ok = (text: string): Result => ({ ok: true, text, usage: { input: 1, output: 1 } })
const stopped: Result = { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'cancelled', errorMessage: 'Cancelada' }
const plan = (tasks: unknown[]): Result => ok(JSON.stringify({ reply: 'Va.', tasks }))
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const T = (key: string, agent: string, over = {}): object => ({ key, title: `Tarea ${key}`, description: `Haz la parte ${key}`, agent, difficulty: 'medium', deliverable: 'text', acceptance: 'ok', ...over })
const until = (o: RunOpts, ms: number): Promise<Result> =>
  new Promise((res) => {
    const t = setTimeout(() => res(ok('Hecho')), ms)
    o.signal!.addEventListener('abort', () => (clearTimeout(t), res(stopped)))
  })
const idle = async (p = pid, timeout = 20_000): Promise<void> => {
  await wait(30)
  await vi.waitFor(() => expect(orq.activeRunsFor(p)).toEqual([]), { timeout, interval: 10 })
}
const tasksOf = (p = pid): ReturnType<typeof store.snapshotProject>['tasks'] => store.snapshotProject(p).tasks
const send = (text: string, opts = {}, p = pid): Promise<{ runId: string }> => orq.sendMessage({ projectId: p, text, filePaths: [], effort: 'low' } as never, opts as never)

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'auditoria-'))
  setGuardaBase(join(env.root, 'guarda'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.planApproval = false
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  orq.__setBackendsForChecks({ presence: async () => null, run: (async (o: RunOpts) => run(o)) as never })
})
beforeEach(() => {
  pid = store.createProject(`P${++n}`).id
  env.slow.clear()
  getConfig().planApproval = false
})
afterEach(() => vi.restoreAllMocks())

it('si el trabajo de una copia no se puede integrar, no sale como hecho, se guarda y se puede pasar después', async () => {
  const root = store.workRoot(pid)
  let copy = ''
  run = async (o) => {
    if (o.mode === 'plan') return plan([T('a', 'codex'), T('b', 'claude')])
    if (!o.prompt.includes('Haz la parte')) return ok('CUMPLE')
    if (o.cwd === root) return until(o, 700)
    copy = o.cwd
    writeFileSync(join(o.cwd, 'trabajo.txt'), 'media hora de trabajo')
    return ok('Hecho: trabajo.txt')
  }
  const broken = vi.spyOn(Shadow.prototype, 'apply').mockRejectedValue(new PartialApply('no se pudo escribir en trabajo.txt'))
  await send('haz las dos partes con tareas separadas')
  await idle()
  const t = tasksOf().find((x) => x.unmerged)!
  expect(t.status).toBe('failed')
  expect(existsSync(join(root, 'trabajo.txt'))).toBe(false)
  expect(readFileSync(join(copy, 'trabajo.txt'), 'utf8')).toBe('media hora de trabajo')
  expect(existsSync(`${copy}.guardar`)).toBe(true)

  broken.mockRestore()
  const notice = listInbox().find((i) => i.taskId === t.id)!
  expect(notice.actions?.map((a) => a.id)).toContain('merge-copy')
  await actInbox(notice.id, 'merge-copy')
  expect(readFileSync(join(root, 'trabajo.txt'), 'utf8')).toBe('media hora de trabajo')
  expect(tasksOf().find((x) => x.id === t.id)).toMatchObject({ status: 'done' })
  await vi.waitFor(() => expect(existsSync(copy)).toBe(false))
}, 30_000)

it('un fallo pasajero de git al integrar se reintenta solo', async () => {
  const root = store.workRoot(pid)
  run = async (o) => {
    if (o.mode === 'plan') return plan([T('a', 'codex'), T('b', 'claude')])
    if (!o.prompt.includes('Haz la parte')) return ok('CUMPLE')
    if (o.cwd === root) return until(o, 700)
    writeFileSync(join(o.cwd, 'trabajo.txt'), 'x')
    return ok('Hecho: trabajo.txt')
  }
  vi.spyOn(Shadow.prototype, 'apply').mockRejectedValueOnce(new Error('index.lock: File exists'))
  await send('haz las dos partes con tareas separadas')
  await idle()
  expect(existsSync(join(root, 'trabajo.txt'))).toBe(true)
  expect(tasksOf().map((t) => t.status)).toEqual(['done', 'done'])
}, 30_000)

it('«/explorar» no pone a nadie a trabajar en la carpeta del proyecto si no puede hacer copias', async () => {
  const cwds: string[] = []
  run = async (o) => (cwds.push(o.cwd), ok('Hecho'))
  vi.spyOn(Shadow.prototype, 'snapshot').mockRejectedValue(new Error('demasiados archivos'))
  await expect(send('/explorar 2 arregla el saludo')).rejects.toThrow(/copias/)
  expect(cwds).toEqual([])

  // Y si falla más tarde, al hacer la copia de cada uno, tampoco.
  vi.restoreAllMocks()
  vi.spyOn(Shadow.prototype, 'makeCopy').mockRejectedValue(new Error('disco lleno'))
  await send('/explorar 2 arregla el saludo')
  await idle()
  expect(cwds).toEqual([])
  expect(tasksOf().map((t) => t.status)).toEqual(['failed', 'failed'])
  expect([...orq.busy.keys()]).toEqual([])
}, 30_000)

it('«/explorar» no integra un intento que no pasó la verificación', async () => {
  const root = store.workRoot(pid)
  run = async (o) => {
    if (o.mode === 'work' && o.prompt.includes('arregla el saludo')) writeFileSync(join(o.cwd, 'saludo.txt'), o.agent.id)
    return ok(o.prompt.includes('VEREDICTO') ? 'Borra datos.\n\nVEREDICTO: FALLOS' : 'Hecho')
  }
  await send('/explorar 2 arregla el saludo')
  await idle()
  await wait(100)
  expect(tasksOf().every((t) => t.verification?.status === 'failed')).toBe(true)
  expect(existsSync(join(root, 'saludo.txt'))).toBe(false)
}, 30_000)

it('«/explorar» elige ganador también si kywai se reinicia a medias', async () => {
  const root = store.workRoot(pid)
  let slow = true
  run = async (o) => {
    if (o.mode === 'work' && o.prompt.includes('arregla el saludo') && !o.prompt.includes('VEREDICTO')) {
      writeFileSync(join(o.cwd, 'saludo.txt'), o.agent.id)
      if (slow && o.agent.id === 'claude') return until(o, 20_000)
      return ok('Hecho')
    }
    return ok('Bien.\n\nVEREDICTO: CUMPLE')
  }
  const { runId } = await send('/explorar 2 arregla el saludo')
  await vi.waitFor(() => expect(tasksOf().some((t) => t.status === 'done')).toBe(true), { timeout: 10_000 })
  orq.cancelRun(runId, 'quit')
  await wait(200)
  slow = false
  await orq.resumeRun(pid, runId)
  await idle()
  await vi.waitFor(() => expect(existsSync(join(root, 'saludo.txt'))).toBe(true))
  await vi.waitFor(() => expect(store.snapshotProject(pid).messages.filter((m) => m.text.includes('🏆'))).toHaveLength(1))
}, 40_000)

it('una tarea detenida mientras se comprueba no acaba como hecha', async () => {
  let checking = false
  run = async (o) => {
    if (o.mode === 'plan' && o.agent.id === 'codex') return plan([T('a', 'codex', { deliverable: 'file' })])
    if (o.agent.id === 'codex') {
      writeFileSync(join(o.cwd, 'x.js'), 'a')
      o.onFile?.(join(o.cwd, 'x.js'))
      return ok('Hecho: x.js')
    }
    checking = true
    return until(o, 20_000)
  }
  const { runId } = await orq.sendMessage({ projectId: pid, text: 'crea x.js', filePaths: [] })
  await vi.waitFor(() => expect(checking).toBe(true), { timeout: 10_000 })
  orq.cancelRun(runId, 'pause')
  await wait(500)
  expect(tasksOf()[0].status).toBe('cancelled')
}, 30_000)

it('una rutina conserva sus permisos al aprobar su plan y al retomarse', async () => {
  const seen: string[] = []
  let cut = false
  run = async (o) => {
    if (o.mode === 'plan') return plan([T('a', 'codex')])
    if (o.agent.id === 'codex' && o.prompt.includes('Haz la parte')) {
      seen.push(envDeRutina().KYWAI_RUTINA === '1' ? 'con guarda' : 'sin guarda')
      if (cut) return until(o, 20_000)
    }
    return ok('CUMPLE')
  }
  const approve = async (): Promise<void> => {
    await idle()
    const m = store.snapshotProject(pid).messages.findLast((x) => x.proposal?.status === 'pending')!
    await orq.approvePlan(pid, m.id)
    await idle()
  }
  const r = { id: 'r', name: 'Nocturna' }
  await send('revisa el repo uno', { routine: { ...r, askApproval: true } })
  await approve()
  await send('revisa el repo dos', { routine: { ...r, askApproval: true, allowMain: true } })
  await approve()
  expect(seen).toEqual(['con guarda', 'sin guarda'])

  cut = true
  const { runId } = await send('revisa el repo tres', { routine: r })
  await vi.waitFor(() => expect(seen).toHaveLength(3), { timeout: 10_000 })
  orq.cancelRun(runId, 'quit')
  await wait(200)
  cut = false
  await orq.resumeRun(pid, runId)
  await idle()
  expect(seen.slice(2)).toEqual(['con guarda', 'con guarda'])
}, 40_000)

it('una petición que aún se prepara no se da por acabada porque termine otra', async () => {
  run = async (o) => {
    if (o.mode === 'plan') return plan([T('a', 'codex')])
    await wait(150)
    return ok('Hecho')
  }
  const other = store.createProject('Otro').id
  getConfig().planApproval = true
  await send('escribe el informe')
  await idle()
  const m = store.snapshotProject(pid).messages.find((x) => x.proposal)!
  env.slow.set(store.workRoot(pid), 600)
  await send('@Codex saluda', {}, other)
  await orq.approvePlan(pid, m.id)
  await idle()
  expect(tasksOf().map((t) => t.status)).toEqual(['done'])
}, 30_000)

it('un círculo en el plan no borra las demás dependencias', async () => {
  run = async (o) => (o.mode === 'plan' ? plan([T('a', 'codex', { dependsOn: ['b'] }), T('b', 'claude', { dependsOn: ['a'] }), T('c', 'codex', { dependsOn: ['b'] }), T('d', 'claude', { dependsOn: ['c'] })]) : ok('CUMPLE'))
  await send('haz las cuatro partes')
  await idle()
  const ts = tasksOf()
  const deps = Object.fromEntries(ts.map((t) => [t.title.slice(-1), t.dependsOn.map((d) => ts.find((x) => x.id === d)!.title.slice(-1))]))
  expect(deps).toEqual({ a: [], b: ['a'], c: ['b'], d: ['c'] })
}, 30_000)

it('si no se puede leer el material de «/aprende», el agente queda libre', async () => {
  run = async () => ok('Hola')
  await send('/aprende https://no-existe.invalid/doc.html').catch(() => undefined)
  await idle()
  expect(tasksOf().at(-1)?.status).toBe('failed')
  expect([...orq.busy.keys()]).toEqual([])
}, 30_000)

it('un reintento del móvil no se manda dos veces si entre medias se abrió otra conversación', async () => {
  let work = 0
  run = async (o) => {
    if (o.mode === 'plan') return plan([T('a', 'codex')])
    if (o.prompt.includes('Haz la parte')) work++
    return ok('CUMPLE')
  }
  env.slow.set(store.workRoot(pid), 300)
  const methods = new Map<string, unknown>([
    ['listProjects', () => store.listProjects()],
    ['loadProject', (id: string) => ({ ...store.snapshotProject(id), activeRunIds: orq.activeRunsFor(id) })],
    ['sendMessage', (i: never) => orq.sendMessage(i)],
    ['sentMessage', (p: string, c: string) => conv.sentMessage(p, c) ?? null],
    ['listTemplates', () => []]
  ])
  const backend = new PocketBackend(methods as never)
  const first = backend.send(pid, 'haz el informe', 'mismo-id')
  await wait(100)
  conv.newConversation(pid)
  const a = await first
  const b = await backend.send(pid, 'haz el informe', 'mismo-id')
  expect(b.requestId).toBe(a.requestId)
  await idle()
  expect(work).toBe(1)
}, 30_000)

it('al arrancar se borran las copias que sobran, no las que esperan integrarse', async () => {
  const dir = join(getConfig().workspaceRoot, 'aislado')
  mkdirSync(join(dir, 'sobra'), { recursive: true })
  mkdirSync(join(dir, 'espera'), { recursive: true })
  writeFileSync(join(dir, 'espera.guardar'), '')
  await orq.clearStaleCopies()
  expect(readdirSync(dir)).not.toContain('sobra')
  expect(readdirSync(dir)).toEqual(expect.arrayContaining(['espera', 'espera.guardar']))
})
