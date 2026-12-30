// @vitest-environment node
// «quita a esta imagen el logo» y luego «dame el archivo en el chat»: la imagen que el agente edita sale en el chat
// aunque la deje junto al adjunto, y el coordinador puede adjuntar a su respuesta un archivo que ya existe.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const prompts: string[] = []
let plan = ''
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-deliver-'))
  const cfg = loadConfig()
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
      prompts.push(o.prompt)
      if (o.prompt.includes('"files": si el usuario pide ver')) return { ok: true, text: plan, usage: { input: 1, output: 1 } }
      // El agente del mensaje directo guarda la imagen editada junto al adjunto, como hizo Codex.
      const dir = join(store.getProject(projectId).project.dir, 'attachments')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'oficial-lirio-sin-logo.png'), 'png')
      return { ok: true, text: 'Quité el logo y guardé la imagen: oficial-lirio-sin-logo.png.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
  store.upsertMessage({ id: 'msg-codex', projectId, author: { type: 'agent', agentId: 'codex' }, text: 'Hola, ¿qué necesitas?', createdAt: Date.now() })
})

async function settle(): Promise<void> {
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('entregar archivos en el chat', () => {
  it('la imagen editada en un mensaje directo sale como tarjeta aunque quede en attachments/', async () => {
    await sendMessage({ projectId, text: 'quita a esta imagen el logo', filePaths: [], replyTo: 'msg-codex' })
    await settle()
    expect(prompts.at(-1)).toContain('guarda el resultado en artifacts/')
    const st = store.snapshotProject(projectId)
    const art = st.artifacts.find((a) => a.relPath === 'attachments/oficial-lirio-sin-logo.png')
    expect(art?.kind).toBe('image')
    expect(st.messages.some((m) => m.author.type === 'agent' && m.artifactIds?.includes(art!.id))).toBe(true)
  })

  it('el coordinador adjunta a su respuesta el archivo que ya existe ("files")', async () => {
    const dir = join(store.getProject(projectId).project.dir, 'artifacts')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'informe.pdf'), 'pdf')
    plan = JSON.stringify({ reply: 'Aquí la tienes.', tasks: [], files: ['oficial-lirio-sin-logo.png', './artifacts/informe.pdf', 'artifacts/no-existe.png', '../fuera.txt'] })
    await sendMessage({ projectId, text: 'dame el archivo en el chat', filePaths: [] })
    await settle()
    const st = store.snapshotProject(projectId)
    const reply = st.messages.filter((m) => m.author.type === 'agent' && m.text.startsWith('Aquí la tienes.')).at(-1)!
    const names = (reply.artifactIds ?? []).map((id) => st.artifacts.find((a) => a.id === id)?.relPath)
    expect(names).toEqual(['attachments/oficial-lirio-sin-logo.png', 'artifacts/informe.pdf'])
  })
})

describe('tareas sobre una imagen', () => {
  it('reconoce lo que trabaja sobre una imagen y no lo demás', async () => {
    const { IMAGE_TASK } = await import('./orchestrator')
    for (const s of ['Añadir logo de Lirio a la imagen', 'quita la marca de agua', 'pásala a PNG', 'recorta la foto']) expect(IMAGE_TASK.test(s)).toBe(true)
    for (const s of ['Arreglar el login', 'informe de ventas en PDF']) expect(IMAGE_TASK.test(s)).toBe(false)
  })

  it('el mensaje directo también lleva la regla de editar con Pillow', () => {
    expect(prompts.find((p) => p.includes('quita a esta imagen el logo'))).toContain('Python y Pillow')
  })
})
