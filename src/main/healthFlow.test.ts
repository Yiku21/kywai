// @vitest-environment node
// Registro de salud en el motor: cada tarea de un agente y cada entrega comprobada dejan su apunte, y `teamHealth` da
// el parte que lee «Salud» de Administrar cuentas en kywai cloud.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage, teamHealth } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { __resetHealthLogForChecks, healthEvents } from './healthLog'

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]), Buffer.alloc(16)])

/** Lo que contesta el agente en cada intento (el último se repite). `draw`: deja la imagen de verdad; `fail`: falla. */
let replies: { text?: string; draw?: string; fail?: string }[] = []
let calls = 0
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-salud-'))
  const cfg = loadConfig()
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
    transientDelays: [],
    run: async (o) => {
      if (o.mode === 'plan') return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      const r = replies[Math.min(calls, replies.length - 1)]
      calls++
      if (r.fail) return { ok: false, text: '', errorKind: 'failed', errorMessage: r.fail, usage: { input: 1, output: 1 } }
      if (r.draw) {
        mkdirSync(join(o.cwd, r.draw, '..'), { recursive: true })
        writeFileSync(join(o.cwd, r.draw), PNG)
      }
      return { ok: true, text: r.text ?? '', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
  store.upsertMessage({ id: 'msg-codex', projectId, author: { type: 'agent', agentId: 'codex' }, text: 'Hola.', createdAt: Date.now() })
})

beforeEach(() => {
  __resetHealthLogForChecks()
  calls = 0
})

/** Un mensaje directo a Codex (sin plan ni revisión de otro agente). */
async function direct(text: string, answers: typeof replies): Promise<void> {
  replies = answers
  await sendMessage({ projectId, text, filePaths: [], replyTo: 'msg-codex' })
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('registro de salud en el motor', () => {
  it('una tarea que sale bien queda como acierto del agente que la hizo', async () => {
    await direct('revisa el texto de la portada', [{ text: 'He revisado el texto y está todo en orden.' }])
    const tasks = healthEvents().filter((e) => e.fn === 'task')
    expect(tasks).toMatchObject([{ ok: true, how: 'Codex' }])
    expect(tasks[0].why).toBeUndefined()
    expect(healthEvents().some((e) => e.fn === 'delivery')).toBe(false)
  })

  it('una tarea que falla queda como fallo con el motivo que dio el programa', async () => {
    await direct('revisa el texto del pie', [{ fail: 'el programa se cerró sin responder' }])
    const failed = healthEvents().filter((e) => e.fn === 'task' && !e.ok)
    expect(failed.length).toBeGreaterThanOrEqual(1)
    expect(failed[0].how).toBe('Codex')
    expect(failed[0].why).toContain('el programa se cerró sin responder')
    // El título de la tarea lleva lo que escribió la persona: no va al registro.
    expect(failed[0].why).not.toContain('revisa el texto del pie')
  })

  it('una entrega prometida que no está tras pedírsela otra vez queda como fallo, sin el nombre del archivo', async () => {
    await direct('hazme otra versión del perro', [{ text: 'Aquí tienes otra versión de la imagen.' }])
    const d = healthEvents().filter((e) => e.fn === 'delivery')
    expect(d).toMatchObject([{ ok: false, how: 'Codex', why: 'imagen: no existe' }])
  })

  it('una entrega que sí está queda como acierto', async () => {
    await direct('dibuja un gato', [{ text: 'He guardado la imagen en `artifacts/gato.png`.', draw: 'artifacts/gato.png' }])
    expect(healthEvents().filter((e) => e.fn === 'delivery')).toMatchObject([{ ok: true, how: 'Codex' }])
  })

  it('teamHealth da el parte: las cuentas por función, las causas y lo que está en marcha', async () => {
    await direct('hazme otra versión del loro', [{ text: 'Aquí tienes otra versión de la imagen.' }])
    const r = teamHealth()
    expect(r.functions.find((f) => f.fn === 'delivery')).toEqual({ fn: 'delivery', ok: 0, failed: 1, okDay: 0, failedDay: 1 })
    expect(r.functions.find((f) => f.fn === 'task')?.ok).toBeGreaterThanOrEqual(1)
    expect(r.causes[0]).toMatchObject({ fn: 'delivery', why: 'imagen: no existe' })
    // Nada sigue trabajando: ni agentes ni programas de fondo.
    expect(r.running).toEqual([])
    expect(r.stuck).toBe(0)
    // Solo datos: en el parte no va nada de lo que escribió la persona.
    expect(JSON.stringify(r)).not.toContain('loro')
  })
})
