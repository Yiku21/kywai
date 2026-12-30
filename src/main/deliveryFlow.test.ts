// @vitest-environment node
// Comprobador de entregas en el motor: quien dice «aquí tienes la imagen» sin dejar ninguna vuelve a intentarlo una vez
// y, si sigue sin estar, el resultado sale con el aviso (no con un «hecho» a secas). Vale para mensajes directos (que
// no pasan por la revisión de otro agente) y para las tareas del plan.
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

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]), Buffer.alloc(16)])

const prompts: string[] = []
/** Lo que contesta el agente en cada intento (el último se repite). `draw`: deja la imagen de verdad en ese intento. */
let replies: { text: string; draw?: string }[] = []
let plan = ''
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-entrega-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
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
      if (o.mode === 'plan') return { ok: true, text: plan, usage: { input: 1, output: 1 } }
      const r = replies[Math.min(prompts.length, replies.length - 1)]
      prompts.push(o.prompt)
      if (r.draw) {
        mkdirSync(join(o.cwd, r.draw, '..'), { recursive: true })
        writeFileSync(join(o.cwd, r.draw), PNG)
      }
      return { ok: true, text: r.text, usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
  store.upsertMessage({ id: 'msg-codex', projectId, author: { type: 'agent', agentId: 'codex' }, text: 'Hola.', createdAt: Date.now() })
})

async function settle(): Promise<void> {
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

async function direct(text: string, answers: typeof replies): Promise<{ result: string; chat: string }> {
  prompts.length = 0
  replies = answers
  await sendMessage({ projectId, text, filePaths: [], replyTo: 'msg-codex' })
  await settle()
  const snap = store.snapshotProject(projectId)
  const t = snap.tasks.at(-1)!
  expect(t.status).toBe('done')
  return { result: t.result ?? '', chat: snap.messages.at(-1)?.text ?? '' }
}

describe('comprobador de entregas en el motor', () => {
  it('dijo «aquí tienes la imagen» sin dibujarla: se le pide otra vez y, al hacerla, se entrega sin aviso', async () => {
    const out = await direct('hazme otra versión del perro', [{ text: 'Aquí tienes otra versión de la imagen.' }, { text: 'Aquí tienes la imagen: artifacts/perro-2.png', draw: 'artifacts/perro-2.png' }])
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('kywai ha mirado el disco')
    expect(prompts[1]).toContain('una imagen')
    expect(out.result).not.toContain('⚠')
    expect(out.chat).not.toContain('⚠')
  })

  it('si en el segundo intento dice claro que no pudo, vale: es una respuesta sincera', async () => {
    const out = await direct('hazme otra versión del perro', [{ text: 'Aquí tienes otra versión de la imagen.' }, { text: 'No pude dibujarla: no tengo ninguna herramienta de imágenes en este equipo.' }])
    expect(prompts).toHaveLength(2)
    expect(out.result).toContain('No pude dibujarla')
    expect(out.result).not.toContain('⚠')
  })

  it('si sigue diciendo que la entregó y no está, el resultado sale con el aviso y no se repite más', async () => {
    const out = await direct('hazme otra versión del perro', [{ text: 'Aquí tienes otra versión de la imagen.' }])
    expect(prompts).toHaveLength(2)
    expect(out.result).toContain('⚠')
    expect(out.result).toContain('una imagen')
    expect(out.chat).toContain('⚠')
  })

  it('con el archivo de verdad a la primera, no hay segundo intento', async () => {
    const out = await direct('dibuja un gato', [{ text: 'He guardado la imagen en `artifacts/gato.png`.', draw: 'artifacts/gato.png' }])
    expect(prompts).toHaveLength(1)
    expect(out.result).not.toContain('⚠')
  })

  it('un archivo vacío con nombre de vídeo no cuenta como entregado', async () => {
    prompts.length = 0
    replies = [{ text: 'El vídeo está listo: artifacts/demo.mp4' }, { text: 'No he podido montar el vídeo: falta ffmpeg.' }]
    mkdirSync(join(store.workRoot(projectId), 'artifacts'), { recursive: true })
    writeFileSync(join(store.workRoot(projectId), 'artifacts', 'demo.mp4'), '')
    await sendMessage({ projectId, text: 'monta el vídeo de la demo', filePaths: [], replyTo: 'msg-codex' })
    await settle()
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('está vacío')
  })

  it('también en las tareas del plan, y el resumen final no la da por hecha', async () => {
    prompts.length = 0
    replies = [{ text: 'Listo, aquí tienes el vídeo con la animación.' }]
    plan = JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Animación del logo', description: 'Haz un vídeo corto con el logo animado', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'hay un MP4' }] })
    await sendMessage({ projectId, text: 'necesito una animación del logo en vídeo', filePaths: [] })
    await settle()
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('## Comprobación de la entrega')
    const t = store.snapshotProject(projectId).tasks.at(-1)!
    expect(t.status).toBe('done')
    expect(t.result).toContain('⚠')
    expect(t.result).toContain('un vídeo')
  })
})
