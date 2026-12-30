// @vitest-environment node
// 14 dic 2026: Codex revisaba y no podía leer los archivos (su caja de arena, bwrap, no arrancaba en kywai Cloud). kywai
// lo tomó como «sigue viendo fallos», pidió dos correcciones y pasó la tarea a otro. Un fallo de la herramienta del
// revisor no es un fallo del autor: lo revisa otro y, si nadie puede, queda «sin verificar» con el motivo.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { RunAgentOptions, RunAgentResult } from './agents/types'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, reviewBlockedReason, sendMessage, verificationLine } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox, listInbox } from './inbox'

vi.setConfig({ testTimeout: 60_000 })
const BWRAP = 'bwrap: No permissions to create a new namespace'
let projectId = ''
let title = ''
const work: string[] = []
const reviews: string[] = []
let review: (n: number, o: RunAgentOptions) => RunAgentResult = () => ({ ok: true, text: 'VEREDICTO: CUMPLE\nok', usage: { input: 1, output: 1 } })

const plan = (): RunAgentResult => ({
  ok: true,
  text: '```json\n' + JSON.stringify({ reply: 'Ok', tasks: [{ key: 'a', title, description: 'Escribe artifacts/desglose.md', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' }] }) + '\n```',
  usage: { input: 5, output: 5 }
})

async function fakeRun(o: RunAgentOptions): Promise<RunAgentResult> {
  if (o.mode === 'plan') {
    if (o.prompt.includes('«VEREDICTO: CUMPLE»')) {
      reviews.push(o.agent.id)
      return review(reviews.length, o)
    }
    if (o.prompt.includes('Redacta la respuesta final para el usuario')) return { ok: true, text: 'Listo.', usage: { input: 1, output: 1 } }
    if (o.prompt.includes('No has visto la conversación')) return { ok: true, text: 'SIN HUECOS', usage: { input: 1, output: 1 } }
    if (o.prompt.includes('Antes de nada decides cómo atender')) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
    return plan()
  }
  work.push(o.agent.id)
  writeFileSync(join(o.cwd, 'desglose.md'), '# Desglose\n')
  o.onFile?.(join(o.cwd, 'desglose.md'))
  return { ok: true, text: 'Hecho: desglose.md', usage: { input: 1, output: 1 } }
}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-revisor-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude', 'gemini', 'codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({ presence: async () => null, run: fakeRun, transientDelays: [0, 0] })
  projectId = store.listProjects()[0].id
})

const task = () => store.snapshotProject(projectId).tasks.find((t) => t.title === title)
async function go(text: string): Promise<void> {
  work.length = 0
  reviews.length = 0
  await sendMessage({ projectId, text, filePaths: [] })
  await vi.waitFor(() => expect(task()?.status).toBe('done'), { timeout: 30_000, interval: 50 })
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('el revisor no pudo revisar por su herramienta', () => {
  it('reconoce el motivo: la caja de arena, «NO PUDE REVISAR» o un FALLOS que dice que no pudo leer', () => {
    expect(reviewBlockedReason({ ok: true, text: 'VEREDICTO: CUMPLE', toolBlocked: BWRAP })).toBe(BWRAP)
    expect(reviewBlockedReason({ ok: true, text: `VEREDICTO: NO PUDE REVISAR\n${BWRAP}` })).toContain('bwrap')
    expect(reviewBlockedReason({ ok: true, text: 'VEREDICTO: FALLOS\n- No pude verificar artifacts/desglose-proyecto.md: error de permisos de bwrap. No he comprobado ningún defecto.' })).toBeTruthy()
    // Un fallo de verdad sigue siendo un fallo.
    expect(reviewBlockedReason({ ok: true, text: 'VEREDICTO: FALLOS\n- artifacts/desglose.md: falta la tabla de inventario' })).toBeUndefined()
  })

  it('si el primero no puede leer, revisa otro: sin correcciones ni relevo', async () => {
    title = 'Desglosar el inventario'
    review = (n) => (n === 1 ? { ok: true, text: 'VEREDICTO: FALLOS\n- No pude verificar artifacts/desglose.md: los intentos de lectura fallaron por un error de permisos de bwrap. No he comprobado ningún defecto.', usage: { input: 1, output: 1 } } : { ok: true, text: 'VEREDICTO: CUMPLE\nok', usage: { input: 1, output: 1 } })
    await go('Desglosa el documento del inventario')
    expect(work).toEqual(['codex'])
    expect(reviews).toHaveLength(2)
    expect(reviews[0]).not.toBe(reviews[1])
    expect(task()?.verification).toMatchObject({ status: 'passed', fixes: 0 })
    expect(task()?.verification?.relayedTo).toBeUndefined()
  })

  it('si ningún revisor puede leer, queda «sin verificar» con el motivo, no «requiere intervención»', async () => {
    title = 'Desglosar el almacén'
    review = () => ({ ok: true, text: 'VEREDICTO: CUMPLE\n(no llegó a leer)', usage: { input: 1, output: 1 }, toolBlocked: BWRAP })
    await go('Desglosa el documento del almacén')
    expect(work).toEqual(['codex'])
    const v = task()!.verification!
    expect(v).toMatchObject({ status: 'unverified', reviewerBlocked: true, fixes: 0 })
    expect(v.needsAttention).toBeUndefined()
    expect(verificationLine(v)).toMatch(/Sin verificar.*fallo de la herramienta.*bwrap/s)
    expect(listInbox().some((i) => i.taskId === task()!.id && i.kind === 'verify-failed')).toBe(false)
  })
})
