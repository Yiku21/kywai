// @vitest-environment node
// Conectar con AWS en kywai cloud: la petición y el código llegan a un agente que puede instalar y ejecutar, no a la
// consulta rápida (que solo mira) ni a una respuesta de quien coordina (24 dic 2026, espacio de Vera).
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const PETICION = 'necesito tener conexion con mi cuenta de AWS a traves de aws login'
const calls: { mode: string; prompt: string }[] = []
let projectId = ''
let responde = 'Hecho.'

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'kywai-conectar-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  // Aquí se mira la tarea en el mismo chat: con hilos abiertos, lo que llega después va al plan de quien coordina.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = true
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ mode: o.mode ?? '', prompt: o.prompt })
      return { ok: true, text: o.mode === 'plan' ? responde : 'Entra en el enlace y pégame el código.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0]!.id
})

beforeEach(() => {
  responde = 'MIRAR'
  vi.stubEnv('KYWAI_CLOUD', '1')
  vi.stubEnv('HOME', env.root)
  vi.stubEnv('USERPROFILE', env.root) // Windows: homedir() mira aquí, no en HOME.
})
afterEach(() => vi.unstubAllEnvs())

async function ask(text: string, extra: { effort?: 'high' } = {}): Promise<void> {
  calls.length = 0
  await sendMessage({ projectId, text, filePaths: [], ...extra })
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

it('la petición de Vera va a un agente que puede instalar, con la receta de AWS', async () => {
  await ask(PETICION)
  expect(calls).toHaveLength(1)
  expect(calls[0]!.mode).not.toBe('plan')
  expect(calls[0]!.prompt).toContain('kywai-aws.py entrar')
  expect(calls[0]!.prompt).not.toContain('no instales nada')
}, 40_000)

const CODIGO = btoa('state=3f0c1a52-7d1e-4b8a-9c55-0a1b2c3d4e5f&code=eyJraWQiOiJhYmMxMjMifQ.AbC123')
async function conSesionAMedias(f: () => Promise<void>): Promise<void> {
  mkdirSync(join(env.root, '.cache', 'aws-login'), { recursive: true })
  writeFileSync(join(env.root, '.cache', 'aws-login', 'codigo'), '')
  try {
    await f()
  } finally {
    rmSync(join(env.root, '.cache'), { recursive: true, force: true })
  }
}
function loEjecuta(): void {
  expect(calls).toHaveLength(1)
  expect(calls[0]!.mode).not.toBe('plan')
  expect(calls[0]!.prompt).toContain('kywai-aws.py codigo')
}

it('el código que pega después también, sin que nadie lo conteste antes', async () => {
  await conSesionAMedias(async () => {
    await ask(CODIGO)
    loEjecuta()
  })
}, 40_000)

it('con «Máximo», el código no va al plan', async () => {
  await conSesionAMedias(async () => {
    await ask(CODIGO, { effort: 'high' })
    loEjecuta()
  })
}, 40_000)

it('con un plan esperando el visto bueno, el código no son cambios a ese plan', async () => {
  const plan = { id: 'plan-1', projectId, runId: 'r-plan', author: { type: 'agent' as const, agentId: 'claude' }, text: 'Plan', createdAt: Date.now(), proposal: { status: 'pending' as const, request: 'Haz una web', tasks: [] } }
  store.upsertMessage(plan as unknown as Parameters<typeof store.upsertMessage>[0])
  await conSesionAMedias(async () => {
    await ask(CODIGO)
    loEjecuta()
  })
  const m = store.snapshotProject(projectId).messages.find((x) => x.id === 'plan-1')
  expect(m?.proposal?.status).toBe('pending')
  store.upsertMessage({ ...m!, proposal: { ...m!.proposal!, status: 'rejected' } })
}, 40_000)

it('si ejecuta otro que no coordina, tampoco espera el visto bueno', async () => {
  const cfg = getConfig()
  const claude = cfg.agents.find((a) => a.id === 'claude')!
  const antes = claude.provider
  claude.provider = 'ollama'
  try {
    await ask(PETICION)
    expect(calls.filter((c) => c.mode !== 'plan' && c.prompt.includes('kywai-aws.py entrar'))).toHaveLength(1)
    expect(calls.filter((c) => c.mode === 'plan')).toEqual([])
  } finally {
    claude.provider = antes
  }
}, 40_000)

it('un trabajo que nombra AWS sigue yendo al plan, también con la sesión a medias', async () => {
  await conSesionAMedias(async () => {
    for (const m of ['Crea una app en Next.js que se conecte a AWS S3 y suba archivos, con pruebas', 'entra en mi cuenta de AWS y apaga las instancias', 'conecta la app con AWS S3', 'conecta mi web con AWS', 'haz una web con login en AWS', 'Revisa el archivo src/components/Header2.tsx y corrige el menú']) {
      const deAws = (): number => store.snapshotProject(projectId).tasks.filter((t) => t.title === 'Conectar con AWS').length
      const antes = deAws()
      await ask(m)
      expect(calls[0]!.mode, m).toBe('plan')
      expect(deAws(), m).toBe(antes)
    }
  })
}, 60_000)

it('otra consulta rápida en la nube sabe que lo de hacer cosas lo pasa al equipo', async () => {
  await ask('mira si tengo conexion con mi cuenta de Vercel')
  expect(calls.some((c) => c.prompt.includes('Responde solo «ACTUAR:» y qué hay que hacer'))).toBe(true)
}, 40_000)

it('en un PC no cambia nada', async () => {
  vi.stubEnv('KYWAI_CLOUD', '')
  await ask(PETICION)
  expect(calls[0]!.mode).toBe('plan')
}, 40_000)

it('con el orquestador leyendo, entiende él la petición y quien la hace recibe la receta de AWS', async () => {
  let plan = ''
  responde = ''
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ mode: o.mode ?? '', prompt: o.prompt })
      const usage = { input: 1, output: 1 }
      if (o.mode !== 'plan') return { ok: true, text: 'Entra en el enlace y pégame el código.', usage }
      if (o.prompt.includes('Responde solo «PLAN»')) return { ok: true, text: 'PLAN', usage }
      plan = o.prompt
      return { ok: true, text: JSON.stringify({ reply: 'Lo conecto yo.', tasks: [{ key: 't1', title: 'Conectar con AWS', description: 'Inicia sesión en AWS con aws login y comprueba la conexión', agent: 'claude', own: true, difficulty: 'medium', deliverable: 'text' }] }), usage }
    }
  })
  getConfig().orquestadorLee = true
  try {
    await ask(PETICION)
    // Primero lo lee quien coordina (triaje), luego lo planifica: ninguna regla por palabras lo manda a otro sitio.
    expect(calls[0]!.prompt).toContain('Responde solo «PLAN»')
    expect(plan).not.toBe('')
    const work = calls.filter((c) => c.mode !== 'plan')
    expect(work).toHaveLength(1)
    expect(work[0]!.prompt).toContain('kywai-aws.py entrar')
    expect(work[0]!.prompt).not.toContain('no instales nada')
  } finally {
    getConfig().orquestadorLee = false
    __setBackendsForChecks({
      presence: async () => null,
      run: async (o) => {
        calls.push({ mode: o.mode ?? '', prompt: o.prompt })
        return { ok: true, text: o.mode === 'plan' ? responde : 'Entra en el enlace y pégame el código.', usage: { input: 1, output: 1 } }
      }
    })
  }
}, 40_000)
