// @vitest-environment node
// 29 dic 2026: pidió «dame un resumen rapido» mientras Hermes redactaba la respuesta final del trabajo, y salieron
// dos resúmenes seguidos, cada uno con su pregunta.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunAgentResult } from './agents/types'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { anunciarCierre, cierreDesde, justSaidLines, sinYaContestado } from './cierreEnCurso'
import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const usage = { input: 1, output: 1 }
const ok = (text: string): RunAgentResult => ({ ok: true, text, usage })
const FINAL = 'Las dos notas están hechas y guardadas en el proyecto.'
let projectId = ''
let quick = ''
let onFinal: () => Promise<void> = async () => {}
/** Ya se envió «dame un resumen rapido». */
let asking = false
const triages: string[] = []

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-cierre-'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  const t = (key: string, title: string) => ({ key, title, description: title, agent: 'codex', difficulty: 'medium', deliverable: 'text' })
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.mode !== 'plan') return ok('Escrita.')
      if (o.prompt.includes('Redacta la respuesta final para el usuario')) {
        await onFinal()
        return ok(FINAL)
      }
      if (o.prompt.includes('Antes de nada decides cómo atender')) {
        if (!asking) return ok('PLAN')
        triages.push(o.prompt)
        return ok(quick)
      }
      return ok(JSON.stringify({ reply: 'Codex se pone con ello.', tasks: [t('a', 'Nota uno'), t('b', 'Nota dos')] }))
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  triages.length = 0
  asking = false
})

/** Lo que dijo quien coordina desde que el usuario pidió el resumen a mitad del cierre. */
async function askWhileClosing(answer: string): Promise<string[]> {
  quick = answer
  let asked = 0
  onFinal = async () => {
    asking = true
    asked = store.snapshotProject(projectId).messages.length
    await sendMessage({ projectId, text: 'dame un resumen rapido', filePaths: [] })
    await new Promise((r) => setTimeout(r, 150))
    // Aún no ha contestado: espera a lo que se está escribiendo.
    expect(triages).toHaveLength(0)
  }
  await sendMessage({ projectId, text: 'escribe las dos notas', filePaths: [] })
  for (let i = 0; i < 1500 && (activeRunsFor(projectId).length > 0 || !asked); i++) await new Promise((r) => setTimeout(r, 10))
  return store.snapshotProject(projectId).messages.slice(asked).filter((m) => m.author.type === 'agent' && m.author.agentId === 'claude').map((m) => m.text)
}

describe('preguntar mientras se escribe la respuesta final', () => {
  it('si ya queda contestado, sale un solo mensaje', async () => {
    const said = await askWhileClosing('YA_CONTESTADO')
    expect(triages[0]).toContain(FINAL)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain(FINAL)
  }, 30_000)

  it('si pide algo más, se contesta, y la marca no se ve nunca', async () => {
    const said = await askWhileClosing('La nota dos es la más larga.\nYA_CONTESTADO')
    expect(said).toHaveLength(2)
    expect(said[1]).toBe('La nota dos es la más larga.')
  }, 30_000)

  it('no espera para siempre, ni cuenta un cierre de antes del mensaje o de otro chat', async () => {
    const c = anunciarCierre('c1')
    expect(await cierreDesde('c1', 1, 20)).toBe('')
    expect(await cierreDesde('c2', 1, 20)).toBe('')
    c.fin('hola')
    expect(await cierreDesde('c1', 1)).toBe('hola')
    expect(await cierreDesde('c1', Date.now() + 1000)).toBe('')
    anunciarCierre('c3').fin('')
    expect(await cierreDesde('c3', 1)).toBe('')
    expect(justSaidLines(undefined)).toEqual([])
    expect(sinYaContestado('«YA_CONTESTADO».')).toBe('')
  })
})
