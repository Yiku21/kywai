// @vitest-environment node
// Ruta rápida: un mensaje corto de trabajo para un solo agente se salta el plan completo; si el enrutador duda, se planifica.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig, setFastRouter } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { FAST_ROUTE_MIN, fastRouteCandidate, fastRoutePrompt, parseFastRoute } from './fastRoute'

describe('ruta rápida (lo que no depende del motor)', () => {
  it('solo mira mensajes cortos de trabajo de un solo agente', () => {
    for (const ok of ['cambia el nombre de la variable x por total en utils.ts', 'explica qué hace la función parsePlan', 'corrige la ortografía de README.md']) expect(fastRouteCandidate(ok), ok).toBe(true)
    for (const no of [
      'hola',
      '/video un gato',
      '@Claude arregla esto',
      'hazlo',
      'otra versión por favor',
      'haz un vídeo del producto',
      'crea una imagen de un gato',
      'arregla el fallo y después sube los cambios',
      'revisa el código a fondo',
      'mira https://ejemplo.com y dime qué opinas',
      'recuerda que usamos pnpm',
      `corrige esto ${'x'.repeat(600)}`,
      'uno\ndos\ntres\ncuatro\ncinco\nseis'
    ])
      expect(fastRouteCandidate(no), no).toBe(false)
  })

  it('la respuesta del enrutador solo vale con agente conocido y confianza suficiente', () => {
    const ids = ['claude', 'codex']
    expect(parseFastRoute('{"agent":"claude","confidence":0.9,"deliver":"text","why":"explica código"}', ids)).toEqual({ agentId: 'claude', confidence: 0.9, deliver: 'text', why: 'explica código' })
    expect(parseFastRoute('```json\n{"agent":"codex","confidence":"0.8"}\n```', ids)).toMatchObject({ agentId: 'codex', deliver: 'file' })
    expect(parseFastRoute(`{"agent":"claude","confidence":${FAST_ROUTE_MIN - 0.01}}`, ids)).toBeNull()
    expect(parseFastRoute('{"agent":"PLAN","confidence":1}', ids)).toBeNull()
    expect(parseFastRoute('{"agent":"gemini","confidence":1}', ids)).toBeNull()
    expect(parseFastRoute('no sé', ids)).toBeNull()
    expect(parseFastRoute('{"agent":"claude","confidence":7}', ids)?.confidence).toBe(1)
  })

  it('el encargo lleva las fichas y pide JSON', () => {
    const p = fastRoutePrompt({ message: 'cambia x', language: 'español', agents: [{ id: 'claude', name: 'Claude', strengths: ['código'], avoid: ['vídeo'], free: false }] })
    expect(p).toContain('- claude · Claude · ocupado · se le da mejor: código · evitar: vídeo')
    expect(p).toContain('«cambia x»')
    expect(p).toContain('PLAN')
    expect(p).toContain('las cosas simples de texto')
    expect(p).toContain('no elijas a Claude por costumbre')
  })
})

const isPlanPrompt = (p: string): boolean => p.includes('## Qué debes responder') && p.includes('"tasks": [{"key"')

describe('ruta rápida en el chat', () => {
  const calls: { prompt: string; mode: string }[] = []
  let projectId = ''
  let router = ''

  beforeAll(() => {
    env.root = mkdtempSync(join(tmpdir(), 'aicw-ruta-'))
    const cfg = loadConfig()
    // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
    cfg.orquestadorLee = false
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
    __setBackendsForChecks({
      presence: async () => null,
      run: async (o) => {
        calls.push({ prompt: o.prompt, mode: o.mode })
        if (o.mode === 'work') return { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
        if (o.prompt.includes('enrutador rápido de kywai')) return { ok: true, text: router, usage: { input: 1, output: 1 } }
        if (isPlanPrompt(o.prompt)) return { ok: true, text: JSON.stringify({ reply: 'Lo hace Claude.', tasks: [{ key: 't1', title: 'Cambiar x', description: 'Cambia x', agent: 'claude', difficulty: 'easy', deliverable: 'text' }] }), usage: { input: 1, output: 1 } }
        return { ok: true, text: '', usage: { input: 1, output: 1 } }
      }
    })
    projectId = store.listProjects()[0].id
  })

  async function settle(): Promise<void> {
    for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  }
  // La llamada del plan del coordinador (las de verificación también son 'plan', pero no piden este JSON).
  const planCalls = (): number => calls.filter((c) => isPlanPrompt(c.prompt)).length
  const routerCalls = (): number => calls.filter((c) => c.prompt.includes('enrutador rápido de kywai')).length
  const last = (): ReturnType<typeof store.snapshotProject>['tasks'][number] | undefined => store.snapshotProject(projectId).tasks.at(-1)

  it('viene encendida; apagada en Ajustes, todo va al plan y no se llama al enrutador', async () => {
    calls.length = 0
    expect(getConfig().fastRouter).toBeUndefined()
    setFastRouter(false)
    await sendMessage({ projectId, text: 'cambia el nombre de la variable x por total en utils.ts', filePaths: [] })
    await settle()
    expect(routerCalls()).toBe(0)
    expect(planCalls()).toBe(1)
  })

  it('encendida y segura, la tarea nace sin pasar por el plan, para el agente elegido y con su pipeline normal', async () => {
    setFastRouter(true)
    expect(getConfig().fastRouter).toBeUndefined()
    calls.length = 0
    router = '{"agent":"claude","confidence":0.92,"deliver":"file","why":"es un cambio puntual"}'
    await sendMessage({ projectId, text: 'cambia el nombre de la variable y por suma en helpers.ts', filePaths: [] })
    await settle()
    expect(routerCalls()).toBe(1)
    expect(planCalls()).toBe(0)
    const t = last()!
    expect(t).toMatchObject({ agentId: 'claude', status: 'done', deliverable: 'file' })
    const chat = store.snapshotProject(projectId).messages
    expect(chat.some((m) => m.text.includes('ruta rápida, 92 % seguro'))).toBe(true)
  })

  it('si el enrutador duda o responde PLAN, se planifica como siempre', async () => {
    for (const answer of ['{"agent":"claude","confidence":0.4}', '{"agent":"PLAN","confidence":0.99}', 'no sé qué decir']) {
      calls.length = 0
      router = answer
      await sendMessage({ projectId, text: 'cambia el nombre de la variable z por resto en otro.ts', filePaths: [] })
      await settle()
      expect(routerCalls(), answer).toBe(1)
      expect(planCalls(), answer).toBe(1)
    }
  })

  it('un mensaje que no encaja ni llega al enrutador', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'haz un vídeo de presentación del producto', filePaths: [] })
    await settle()
    expect(routerCalls()).toBe(0)
  })
})
