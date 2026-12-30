// @vitest-environment node
// «/plan», «/meta» y «/permisos» en el chat: el plan espera tu visto bueno aunque esté apagado en Ajustes, el objetivo
// llega al coordinador con sus criterios, y los permisos de un proyecto cambian solo en él.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig, getConfig } from './config'
import { __setBackendsForChecks, accessOf, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

let projectId = ''
const prompts: string[] = []
const plan = JSON.stringify({ reply: 'Lo hace Claude.', tasks: [{ key: 't1', title: 'Escribir la nota', description: 'Una nota corta', agent: 'claude', difficulty: 'medium', deliverable: 'text' }] })

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-modos-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.agentAccess = 'full'
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.mode === 'work') return { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
      if (o.prompt.includes('## Qué debes responder')) {
        prompts.push(o.prompt)
        return { ok: true, text: plan, usage: { input: 1, output: 1 } }
      }
      return { ok: true, text: '', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

const messages = () => store.snapshotProject(projectId).messages

describe('«/permisos»', () => {
  it('cambia los permisos solo de este proyecto y se puede volver al ajuste general', async () => {
    expect(getConfig().agentAccess).toBe('full')
    expect(accessOf(projectId)).toBe('full')
    await sendMessage({ projectId, text: '/permisos preguntar', filePaths: [] })
    expect(store.getProject(projectId).project.agentAccess).toBe('ask')
    expect(accessOf(projectId)).toBe('ask')
    expect(getConfig().agentAccess).toBe('full')
    expect(messages().at(-1)).toMatchObject({ author: { type: 'system' } })
    expect(messages().at(-1)!.text).toContain('Preguntarme antes')
    await sendMessage({ projectId, text: '/permisos', filePaths: [] })
    expect(messages().at(-1)!.text).toContain('solo aquí')
    await sendMessage({ projectId, text: '/permisos general', filePaths: [] })
    expect(store.getProject(projectId).project.agentAccess).toBeUndefined()
    expect(accessOf(projectId)).toBe('full')
  })

  it('subir a acceso completo explica qué implica y espera un «sí»', async () => {
    getConfig().agentAccess = 'ask'
    try {
      await sendMessage({ projectId, text: '/permisos completo', filePaths: [] })
      expect(store.getProject(projectId).project.agentAccess).toBeUndefined()
      expect(messages().at(-1)!.text).toContain('usar el ratón y el teclado')
      expect(messages().at(-1)!.text).toContain('/permisos completo sí')
      await sendMessage({ projectId, text: '/permisos completo sí', filePaths: [] })
      expect(store.getProject(projectId).project.agentAccess).toBe('full')
    } finally {
      getConfig().agentAccess = 'full'
      store.setProjectAccess(projectId, null)
    }
  })

  it('una palabra que no entiende no cambia nada y lo dice', async () => {
    await sendMessage({ projectId, text: '/permisos nunca', filePaths: [] })
    expect(store.getProject(projectId).project.agentAccess).toBeUndefined()
    expect(messages().at(-1)!.text).toContain('No entendí «nunca»')
  })

  it('un proyecto que ya no existe sigue el ajuste general', () => {
    expect(accessOf('no-existe')).toBe('full')
    expect(accessOf(undefined)).toBe('full')
  })
})

describe('«/meta»', () => {
  it('el coordinador recibe el objetivo con sus criterios de aceptación y la revisión', async () => {
    prompts.length = 0
    await sendMessage({ projectId, text: '/meta que la página cargue sin errores', filePaths: [] })
    await vi.waitFor(() => expect(prompts.length).toBeGreaterThan(0), { timeout: 10_000 })
    expect(prompts[0]).toContain('OBJETIVO FIJADO (modo meta): que la página cargue sin errores')
    expect(prompts[0]).toContain('criterios de aceptación')
    expect(prompts[0]).toContain('con revisión')
    expect(messages().filter((m) => m.author.type === 'user').at(-1)!.text).toBe('/meta que la página cargue sin errores')
    await settle()
  })

  it('sin objetivo avisa y no envía nada', async () => {
    await expect(sendMessage({ projectId, text: '/meta', filePaths: [] })).rejects.toThrow(/objetivo/)
  })
})

describe('«/plan»', () => {
  it('enseña el plan y espera tu visto bueno aunque «pedir mi visto bueno» esté apagado', async () => {
    expect(getConfig().planApproval).toBe(false)
    prompts.length = 0
    const before = store.snapshotProject(projectId).tasks.length
    await sendMessage({ projectId, text: '/plan escribir la nota de bienvenida', filePaths: [] })
    await vi.waitFor(() => expect(messages().some((m) => m.proposal?.status === 'pending')).toBe(true), { timeout: 10_000 })
    // El encargo llega sin la orden delante.
    expect(prompts[0]).toContain('escribir la nota de bienvenida')
    expect(prompts[0]).not.toContain('/plan escribir')
    expect(store.snapshotProject(projectId).tasks).toHaveLength(before)
  })

  it('sin encargo avisa y no envía nada', async () => {
    await expect(sendMessage({ projectId, text: '/plan', filePaths: [] })).rejects.toThrow(/planifico/)
  })
})
