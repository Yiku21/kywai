// @vitest-environment node
// Sesión real de Noa (22 dic 2026). kywai preguntó con una tarjeta («Instagram y Facebook», «TikTok y YouTube»…), Noa
// contestó «1 y 4» escribiéndolo en el chat, y quien coordina no sabía qué eran: volvió a preguntar y se quedó solo con
// Instagram. Además casi todo fue a Claude, y los huecos que vieron los revisores se perdían al aprobar el plan.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { AppConfig, ChatMessage } from '@shared/types'
import { loadConfig } from './config'
import { conversationView, currentConversationId } from './conversations'
import { __setBackendsForChecks, activeRunsFor, approvePlan, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

let cfg: AppConfig
let projectId = ''
let plan: () => object = () => ({ reply: 'Vale.', tasks: [] })
let answer = 'Hecho.'
let plans: string[] = []
let works: { agent: string; prompt: string }[] = []

const NETS = {
  question: '¿En qué redes publicáis?',
  options: [{ label: 'Instagram y Facebook', recommended: true }, { label: 'Solo Instagram' }, { label: 'LinkedIn' }, { label: 'TikTok y YouTube' }]
}
const task = (extra: object = {}): object => ({ key: 't1', title: 'Escribir la guía', description: 'Escribe la guía', agent: 'claude', difficulty: 'medium', deliverable: 'text', ...extra })

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-entender-'))
  cfg = loadConfig()
  cfg.agents = cfg.agents
    .filter((a) => ['hermes', 'claude', 'codex'].includes(a.id))
    .map((a) => ({ ...a, enabled: true, lightModel: undefined, ...(a.id === 'hermes' ? {} : { strengths: ['documentos y guías'], avoid: [], role: '' }) }))
  cfg.plannerOrder = ['hermes']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.soloEncargo = false
  cfg.hilos = false
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 } })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) {
        plans.push(o.prompt)
        return ok(JSON.stringify(plan()))
      }
      if (o.prompt.includes('revisas un plan de trabajo')) return ok('- [grave] Nadie dice quién hace las imágenes.')
      if (o.mode === 'work') {
        works.push({ agent: o.agent.id, prompt: o.prompt })
        return ok(answer)
      }
      return ok('CUMPLE')
    }
  })
})

let n = 0
beforeEach(() => {
  projectId = store.createProject(`Entender ${++n}`).id
  cfg.planApproval = false
  cfg.planReview = false
  plans = []
  works = []
  answer = 'Hecho.'
})
const say = (text: string) => sendMessage({ projectId, text, filePaths: [] })
const idle = () => vi.waitFor(() => { if (activeRunsFor(projectId).length) throw new Error('aún no') }, { timeout: 8000, interval: 10 })
const chat = (): ChatMessage[] => conversationView(projectId, currentConversationId(projectId)).messages
const lastPlan = (): string => plans[plans.length - 1]

describe('kywai entiende lo que contestas', () => {
  it('«1 y 4» escrito en el chat contesta la tarjeta con el nombre de esas opciones', async () => {
    plan = () => ({ reply: 'Una duda.', tasks: [], questions: [NETS] })
    await say('Crea el plan de publicaciones de la empresa')
    await idle()
    plan = () => ({ reply: 'Vale.', tasks: [] })
    await say('1 y 4')
    await idle()
    expect(lastPlan().split('## Petición del usuario')[1]).toContain('Instagram y Facebook; TikTok y YouTube')
    expect(chat().find((m) => m.questions)!.questions!.answered).toBeTruthy()
  })

  it('si contesta otra cosa, quien coordina ve la tarjeta con sus opciones numeradas', async () => {
    plan = () => ({ reply: 'Una duda.', tasks: [], questions: [NETS] })
    await say('Crea el plan de publicaciones de la empresa')
    await idle()
    plan = () => ({ reply: 'Vale.', tasks: [] })
    await say('crea el plan con la primera y también la última')
    await idle()
    expect(lastPlan()).toContain('opción 4: TikTok y YouTube')
  })

  it('las preguntas de un plan que espera el visto bueno salen, y los huecos vistos llegan a quien hace la tarea', async () => {
    cfg.planApproval = true
    cfg.planReview = true
    plan = () => ({ reply: 'Claude la escribe.', tasks: [task({ difficulty: 'hard' })], questions: [NETS] })
    await say('Crea la guía de publicaciones de la empresa')
    await idle()
    const m = chat().find((x) => x.proposal)!
    expect(m.questions?.items[0].question).toBe(NETS.question)
    expect(m.proposal!.findings).toEqual(['Nadie dice quién hace las imágenes.'])
    await approvePlan(projectId, m.id)
    await idle()
    expect(works[0].prompt).toContain('Nadie dice quién hace las imágenes.')
  })

  it('contestar a un agente deja un título que dice qué sigue', async () => {
    plan = () => ({ reply: 'Va.', tasks: [task()] })
    answer = `Lista.\n\n\`\`\`preguntas\n${JSON.stringify([{ pregunta: '¿La actualizo?', opciones: [{ titulo: 'Sí', recomendada: true }, { titulo: 'No' }] }])}\n\`\`\``
    await say('Crea la guía de publicaciones de la empresa')
    await idle()
    answer = 'Hecho.'
    await say('1')
    await idle()
    expect(store.getProject(projectId).tasks.map((t) => t.title)).toEqual(['Escribir la guía', 'Con tus respuestas: Escribir la guía'])
  })
})

describe('kywai no se lo da todo al mismo', () => {
  /** Como si la primera tarea hubiera durado eso. */
  const lasted = (min: number): void => {
    const t = store.getProject(projectId).tasks[0]
    t.finishedAt = t.startedAt! + min * 60_000
  }

  it('cuando uno lleva más de media hora, lo nuevo va a otro que también vale, y lo dice', async () => {
    plan = () => ({ reply: 'Va.', tasks: [task({ title: `Guía de la parte ${plans.length}` })] })
    await say('Crea la guía de la parte número 1')
    await idle()
    lasted(12)
    await say('Crea la guía de la parte número 2')
    await idle()
    lasted(34)
    await say('Crea la guía de la parte número 3')
    await idle()
    expect(works.map((w) => w.agent)).toEqual(['claude', 'claude', 'codex'])
    expect(lastPlan()).toContain('Claude: 2 tareas, 34 min')
    expect(chat().some((m) => m.text.includes('Claude ya lleva 34 minutos de trabajo'))).toBe(true)
  })

  it('si continúa lo suyo, sigue con él', async () => {
    plan = () => ({ reply: 'Va.', tasks: [task({ continues: plans.length > 1 })] })
    await say('Crea la guía de la empresa')
    await idle()
    lasted(45)
    await say('Crea también su portada')
    await idle()
    expect(works.map((w) => w.agent)).toEqual(['claude', 'claude'])
  })
})
