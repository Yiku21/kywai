// @vitest-environment node
// El Agente kywai (el modelo propio de kywai, en kywai Cloud) trabaja más: contesta él las preguntas sencillas ⚡ antes
// que quien coordina, pone los títulos de los chats de antes y se lleva lo corto de texto de un plan. Si no puede (no
// responde, sin créditos, el encargo no cabe en su contexto), todo sigue como antes con quien coordina.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { KYWAI_AGENT } from '@shared/defaults'
import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { newConversation } from './conversations'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

type Reply = { ok: boolean; text: string; errorKind?: 'failed'; errorMessage?: string }
const calls: { agent: string; prompt: string; mode: string; quick: boolean }[] = []
let projectId = ''
/** Lo que contesta el Agente kywai a la pregunta de triaje. */
let own: () => Reply = () => ({ ok: true, text: 'París es la capital de Francia.' })
let planReply = ''

const TRIAGE = 'Antes de nada decides cómo atender'

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-kywai-first-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = [...cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined })), { ...KYWAI_AGENT }]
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
      calls.push({ agent: o.agent.id, prompt: o.prompt, mode: o.mode, quick: !!o.quick })
      const usage = { input: 1, output: 1 }
      if (o.mode === 'work') return { ok: true, text: 'Resumen: se acordó lanzar en enero.', usage }
      if (o.prompt.includes('Resume esta conversación')) return { ok: true, text: 'Resumen: El usuario pregunta capitales de Europa y quiere las respuestas en una línea.', usage }
      if (o.prompt.includes(TRIAGE)) return o.agent.id === 'kywai' ? { ...own(), usage } : { ok: true, text: 'Lo contesta quien coordina.', usage }
      if (o.prompt.includes('## Qué debes responder') && planReply) return { ok: true, text: planReply, usage }
      return { ok: true, text: 'PLAN', usage }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

const lastAgentMessage = () => store.snapshotProject(projectId).messages.filter((m) => m.author.type === 'agent').at(-1)

describe('respuesta rápida con el Agente kywai', () => {
  it('lo sencillo lo contesta él, en una sola llamada sin herramientas, y firma él', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: '¿cuál es la capital de Francia?', filePaths: [] })
    await settle()
    const triage = calls.filter((c) => c.prompt.includes(TRIAGE))
    expect(triage).toHaveLength(1)
    expect(triage[0].agent).toBe('kywai')
    expect(triage[0].quick).toBe(true)
    const m = lastAgentMessage()
    expect(m?.text).toContain('París')
    expect(m?.author).toMatchObject({ type: 'agent', agentId: 'kywai' })
  })

  it('si no responde, contesta quien coordina, como siempre', async () => {
    calls.length = 0
    own = () => ({ ok: false, text: '', errorKind: 'failed', errorMessage: 'sin créditos' })
    try {
      await sendMessage({ projectId, text: '¿cuál es la capital de Italia?', filePaths: [] })
      await settle()
      expect(calls.filter((c) => c.prompt.includes(TRIAGE)).map((c) => c.agent)).toEqual(['kywai', 'codex'])
      const m = lastAgentMessage()
      expect(m?.text).toContain('Lo contesta quien coordina.')
      expect(m?.author).toMatchObject({ type: 'agent', agentId: 'codex' })
    } finally {
      own = () => ({ ok: true, text: 'París es la capital de Francia.' })
    }
  })

  it('si dice PLAN se le hace caso y planifica quien coordina, sin preguntarle otra vez lo mismo', async () => {
    calls.length = 0
    own = () => ({ ok: true, text: 'PLAN' })
    planReply = JSON.stringify({
      reply: 'Lo resume Claude.',
      tasks: [{ key: 't1', title: 'Resumir las notas de la reunión', description: 'Resume en cinco líneas las notas que pegó el usuario.', agent: 'claude', difficulty: 'easy', deliverable: 'text' }]
    })
    try {
      await sendMessage({ projectId, text: 'Tengo estas notas de la reunión de ayer y necesito que queden en cinco líneas: se acordó lanzar en enero.', filePaths: [] })
      await settle()
      expect(calls.filter((c) => c.prompt.includes(TRIAGE)).map((c) => c.agent)).toEqual(['kywai'])
      const plans = calls.filter((c) => c.prompt.includes('## Qué debes responder'))
      expect(plans.map((c) => c.agent)).toEqual(['codex'])
      // Lo corto de texto que el coordinador dio a Claude lo hace el Agente kywai, y el chat lo dice.
      const st = store.snapshotProject(projectId)
      const task = st.tasks.find((t) => t.title === 'Resumir las notas de la reunión')
      expect(task?.agentId).toBe('kywai')
      expect(calls.filter((c) => c.mode === 'work').map((c) => c.agent)).toContain('kywai')
      expect(st.messages.some((m) => m.text.includes('la hace Agente kywai: es rápido para lo corto y no gasta la cuota de Claude'))).toBe(true)
    } finally {
      own = () => ({ ok: true, text: 'París es la capital de Francia.' })
      planReply = ''
    }
  })

  it('lo que el usuario pide a un agente por su nombre no se mueve', async () => {
    calls.length = 0
    // En una conversación nueva: tras el trabajo coordinado de la prueba anterior, el seguimiento lo contestaría quien coordinó.
    newConversation(projectId)
    own = () => ({ ok: true, text: 'PLAN' })
    planReply = JSON.stringify({
      reply: 'Lo resume Claude.',
      tasks: [{ key: 't1', title: 'Resumir el acta con Claude', description: 'Resume en cinco líneas el acta que pegó el usuario.', agent: 'claude', difficulty: 'easy', deliverable: 'text' }]
    })
    try {
      await sendMessage({ projectId, text: 'Que Claude me resuma esta acta en cinco líneas: se aprobó el presupuesto.', filePaths: [] })
      await settle()
      const task = store.snapshotProject(projectId).tasks.find((t) => t.title === 'Resumir el acta con Claude')
      expect(task?.agentId).toBe('claude')
    } finally {
      own = () => ({ ok: true, text: 'París es la capital de Francia.' })
      planReply = ''
    }
  })
})

describe('chats largos', () => {
  it('al hacerse larga la conversación, el Agente kywai resume lo de antes y ese resumen va en los encargos siguientes', async () => {
    for (let i = 0; i < 12; i++) {
      await sendMessage({ projectId, text: `¿cuál es la capital del país número ${i}?`, filePaths: [] })
      await settle()
    }
    for (let i = 0; i < 100 && !calls.some((c) => c.prompt.includes('Resume esta conversación')); i++) await new Promise((r) => setTimeout(r, 10))
    const asked = calls.filter((c) => c.prompt.includes('Resume esta conversación'))
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.every((c) => c.agent === 'kywai' && c.quick)).toBe(true)
    await new Promise((r) => setTimeout(r, 50))
    calls.length = 0
    await sendMessage({ projectId, text: '¿y la de Portugal?', filePaths: [] })
    await settle()
    const triage = calls.find((c) => c.prompt.includes(TRIAGE))!
    expect(triage.prompt).toContain('(Lo de antes, resumido:)')
    expect(triage.prompt).toContain('El usuario pregunta capitales de Europa y quiere las respuestas en una línea.')
  })

  it('las respuestas a las preguntas de quien coordina vuelven a él, sin respuesta al momento del Agente kywai (15 dic)', async () => {
    const doc = join(env.root, 'Sistema-de-Inventario.md')
    writeFileSync(doc, '# Inventario de paneles LED\n\nCalculadora de pantallas por alto y ancho.')
    planReply = JSON.stringify({ reply: 'He leído el documento: dos preguntas antes del plan.', tasks: [], questions: [{ question: '¿Qué stack prefieres?', multiple: false, options: [{ label: 'FastAPI + React', recommended: true }, { label: 'Django' }] }] })
    await sendMessage({ projectId, text: 'te paso el plan del proyecto que quiero hacer para el inventario de paneles led', filePaths: [doc] })
    await settle()
    const card = store.snapshotProject(projectId).messages.filter((m) => m.questions?.items.length).at(-1)!
    expect(card.author).toMatchObject({ type: 'agent', agentId: 'codex' })
    calls.length = 0
    planReply = JSON.stringify({ reply: 'Con eso preparo el plan de la fase 1.', tasks: [] })
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: card.id, answers: [{ choice: 0, text: 'FastAPI + React' }] } })
    await settle()
    expect(calls.some((c) => c.prompt.includes(TRIAGE))).toBe(false)
    const plan = calls.find((c) => c.prompt.includes('## Qué debes responder'))!
    expect(plan.agent).toBe('codex')
    // Sigue teniendo delante el documento del que se habló.
    expect(plan.prompt).toContain('Calculadora de pantallas por alto y ancho')
    expect(lastAgentMessage()?.author).toMatchObject({ type: 'agent', agentId: 'codex' })
  })
})
