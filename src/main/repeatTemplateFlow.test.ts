// @vitest-environment node
// «Es la 3.ª vez que me pides esto»: al acabar el mismo encargo por tercera vez, kywai propone guardarlo como
// plantilla fija directa al agente que lo hizo, y con «Guardar como plantilla» queda encima del chat.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, decideRoutineProposal, decideTemplateProposal, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { initTemplates, listTemplates } from './templates'

let projectId = ''
const plan = JSON.stringify({ reply: 'Lo hace Claude.', tasks: [{ key: 't1', title: 'Informe de ventas', description: 'Haz el informe', agent: 'claude', difficulty: 'medium', deliverable: 'text' }] })

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-repeat-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  initTemplates(join(env.root, 'tpl'))
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.mode === 'work') return { ok: true, text: 'Informe hecho.', usage: { input: 1, output: 1 } }
      if (o.prompt.includes('## Qué debes responder')) return { ok: true, text: plan, usage: { input: 1, output: 1 } }
      return { ok: true, text: '', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

const proposals = () => store.snapshotProject(projectId).messages.filter((m) => m.templateProposal)

describe('encargo repetido → plantilla fija', () => {
  it('a la tercera propone la plantilla directa a Claude, y se guarda con un toque', async () => {
    const asks = [
      'Prepara el informe semanal de ventas de la tienda con los productos que más se venden',
      'hazme el informe semanal de ventas de la tienda y los productos que mas venden',
      'Prepárame otra vez el informe semanal de ventas de la tienda con los productos más vendidos'
    ]
    for (const [i, text] of asks.entries()) {
      await sendMessage({ projectId, text, filePaths: [] })
      await settle()
      expect(proposals()).toHaveLength(i === 2 ? 1 : 0)
    }
    const m = proposals()[0]
    expect(m.templateProposal).toMatchObject({ status: 'pending', count: 3, agentId: 'claude', prompt: asks[2] })
    expect(m.text).toContain('3.ª vez')
    const saved = decideTemplateProposal(projectId, m.id, 'create')
    expect(saved.templateProposal?.status).toBe('created')
    const tpl = listTemplates().find((x) => x.id === saved.templateProposal?.templateId)
    expect(tpl).toMatchObject({ agentId: 'claude', projectId, prompt: asks[2] })
    expect(() => decideTemplateProposal(projectId, m.id, 'create')).toThrow()

    // La cuarta vez ya no lo vuelve a proponer (hay plantilla).
    await sendMessage({ projectId, text: asks[0], filePaths: [] })
    await settle()
    expect(proposals()).toHaveLength(1)
  })

  it('si llega con un ritmo, propone la rutina en vez de la plantilla, y no insiste', async () => {
    const ask = 'Revisa las dependencias del servidor y resume qué paquetes conviene actualizar'
    const rutinas = () => store.snapshotProject(projectId).messages.filter((m) => m.routineProposal)
    const antes = proposals().length
    const day = 86_400_000
    const mandar = async (atras: number): Promise<void> => {
      const before = new Set(store.snapshotProject(projectId).messages.map((m) => m.id))
      await sendMessage({ projectId, text: ask, filePaths: [] })
      await settle()
      // Como si lo hubieras pedido ese día: se cambia la fecha del mensaje ya guardado.
      const mine = store.getProject(projectId).messages.find((m) => !before.has(m.id) && m.author.type === 'user')
      if (mine && atras) mine.createdAt -= atras * day
    }
    // Una zona que nunca coincide con la del equipo donde corren las pruebas: la tarjeta dice también tu hora.
    store.getProject(projectId).calendarioZona = new Date().getTimezoneOffset() === -345 ? 'UTC' : 'Asia/Kathmandu'
    await mandar(14)
    await mandar(7)
    expect(rutinas()).toHaveLength(0)
    await mandar(0)
    expect(rutinas()).toHaveLength(1)
    expect(proposals()).toHaveLength(antes)
    const m = rutinas()[0]
    expect(m.routineProposal).toMatchObject({ status: 'pending', request: ask, trigger: { type: 'weekly', days: [new Date().getDay()] } })
    expect(m.text).toContain('3.ª vez')
    expect(m.text).toMatch(/\(las \d\d:\d\d en tu hora\)/)
    // Nada queda programado hasta que lo pulsas.
    expect(store.getProject(projectId).routines ?? []).toHaveLength(0)
    decideRoutineProposal(projectId, m.id, 'dismiss')
    await mandar(0)
    expect(rutinas()).toHaveLength(1)
    expect(proposals()).toHaveLength(antes)
  })
})
