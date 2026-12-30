// @vitest-environment node
// (14 dic 2026): con Hermes de coordinador, un proyecto adjunto acababa en una tarea para Claude «que lea el
// documento» y era Claude quien preguntaba. Ahora quien coordina tiene el documento delante y pregunta él; si algo no
// lo puede leer, otro agente se lo lee por detrás, sin tarea en el chat.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

// Leer un PDF baja pdfminer con uv: con la red del equipo de pruebas lenta, tardaba más que la espera y la prueba fallaba
// sin tener que ver con lo que mira. Aquí el lector falla al momento, que es justo el caso (un PDF que kywai no puede leer).
vi.mock('./longJob', async (original) => ({ ...(await original<typeof import('./longJob')>()), runJobTold: async () => ({ code: 1, out: 'PDF sin texto' }) }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const calls: Array<{ agent: string; prompt: string }> = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-coord-read-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'hermes' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['hermes', 'claude']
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
      calls.push({ agent: o.agent.id, prompt: o.prompt })
      if (o.prompt.includes('POR DETRÁS')) return { ok: true, text: 'El PDF describe un sistema de inventario con almacenes, alertas de stock y roles.\n\nDudas abiertas: tecnología.', usage: { input: 1, output: 1 } }
      return { ok: true, text: '{"reply":"Antes de planificar, dos preguntas.","tasks":[]}', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

// Espera a que Hermes reciba su encargo y a que acabe todo. No basta con mirar si hay algo en marcha: mientras kywai
// lee los adjuntos (el PDF tarda más con la máquina cargada, como en el Mac mini) aún no hay nada en marcha y la prueba
// seguía sin que Hermes hubiera recibido nada.
async function settle(): Promise<void> {
  await vi.waitFor(() => expect(calls.some((c) => c.agent === 'hermes')).toBe(true), { timeout: 20_000, interval: 20 })
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('quien coordina lee él mismo lo que adjuntas', () => {
  it('Hermes recibe el texto del documento y la regla de preguntar él, sin ayudante', async () => {
    const doc = join(env.root, 'Sistema-de-Inventario.md')
    writeFileSync(doc, '# Sistema de inventario\n\nMódulos: productos, almacenes, movimientos y alertas de stock mínimo.')
    calls.length = 0
    await sendMessage({ projectId, text: 'Este es el proyecto que quiero realizar', filePaths: [doc] })
    await settle()
    const plan = calls.find((c) => c.agent === 'hermes')!
    expect(plan.prompt).toContain('alertas de stock mínimo')
    expect(plan.prompt).toContain('kywai ya los leyó para ti')
    expect(plan.prompt).toContain('NUNCA crees una tarea solo para leer')
    expect(calls.some((c) => c.prompt.includes('POR DETRÁS'))).toBe(false)
  }, 30_000)

  it('Hermes planifica con sus archivos y su terminal: lo que kywai no pudo sacar lo abre él, sin ayudante ni tareas', async () => {
    const pdf = join(env.root, 'escaneo.pdf')
    writeFileSync(pdf, Buffer.from('%PDF-1.4\n%%EOF\n'))
    calls.length = 0
    await sendMessage({ projectId, text: 'Este es el proyecto que quiero realizar', filePaths: [pdf] })
    await settle()
    const plan = calls.find((c) => c.agent === 'hermes')!
    expect(plan.prompt).toContain('No se pudo sacar el texto de «escaneo.pdf»')
    expect(plan.prompt).toContain('Tú sí puedes leer los archivos del proyecto y los adjuntos')
    expect(calls.some((c) => c.prompt.includes('POR DETRÁS'))).toBe(false)
    expect(store.snapshotProject(projectId).tasks.length).toBe(0)
  }, 30_000)
})
