// @vitest-environment node
// (15 dic 2026): lo simple lo hace quien coordina, él mismo, y si le falta algo pide ayuda por detrás. Antes
// «convierte este documento a PDF» movía a tres agentes (Codex lo hacía, Gemini lo revisaba y Hermes cerraba), «¿qué
// hora es en España?» contestaba «no puedo ver el reloj» y «hazlo tú solo» se lo llevaba otro agente.
import { conversationView, listConversations } from './conversations'
import type { ChatMessage, Task } from '@shared/types'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, nowLine, OWN_WORK_NOTE, sendMessage } from './orchestrator'
import { wantsSelf } from './plan'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const isPlan = (p: string): boolean => p.includes('## Qué debes responder') && p.includes('"tasks": [{"key"')
const calls: Array<{ agent: string; prompt: string; mode: string }> = []
let projectId = ''
let doc = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-own-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'hermes' || a.id === 'codex' || a.id === 'gemini').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['hermes']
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
      calls.push({ agent: o.agent.id, prompt: o.prompt, mode: o.mode })
      // Quien coordina lee primero el mensaje (triaje): aquí todo es trabajo, así que lo planifica.
      if (o.prompt.includes('Responde solo «PLAN»')) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      if (isPlan(o.prompt))
        return {
          ok: true,
          text: JSON.stringify({
            reply: 'Lo convierto yo.',
            tasks: [{ key: 't1', title: 'Convertir las notas a PDF', description: 'Convierte el adjunto a PDF en artifacts/notas.pdf', agent: 'hermes', own: true, difficulty: 'easy', deliverable: 'file' }]
          }),
          usage: { input: 1, output: 1 }
        }
      return { ok: true, text: 'Hecho: artifacts/notas.pdf', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
  doc = join(env.root, 'notas.md')
  writeFileSync(doc, '# Notas\n\n- Lanzamiento el 20 de enero\n')
})

async function settle(): Promise<void> {
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('quien coordina hace él mismo lo corto', () => {
  it('«convierte este documento a PDF»: lo hace Hermes, sin pasarlo a otro agente ni revisión', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'convierte este documento a PDF', filePaths: [doc] })
    await settle()
    const plan = calls.find((c) => isPlan(c.prompt))!
    expect(plan.agent).toBe('hermes')
    expect(plan.prompt).toContain('HAZLO TÚ')
    expect(plan.prompt).toContain('"agent": "hermes" (tú) y "own": true')
    expect(plan.prompt).toContain('Ahora es ')
    // La decisión de cerrar el hilo (una llamada corta de quien coordina, sin herramientas) no es trabajo de un agente.
    const work = calls.filter((c) => !isPlan(c.prompt) && !c.prompt.includes('tú decides cuándo un hilo está terminado'))
    expect(work.map((c) => c.agent)).toEqual(['hermes'])
    expect(work[0].mode).not.toBe('plan')
    expect(work[0].prompt).toContain('lo haces tú, que coordinas el equipo')
    const mine = everywhere(projectId).tasks.filter((t) => t.title === 'Convertir las notas a PDF')
    expect(mine).toHaveLength(1)
    expect(mine[0].own).toBe(true)
    expect(mine[0].agentId).toBe('hermes')
    // Contesta él con el resultado en su hilo: sin revisión de otro agente ni cierre aparte.
    const hilo = listConversations(projectId).find((c) => c.hilo)!
    expect(conversationView(projectId, hilo.id).messages.at(-1)?.text).toContain('Hecho: artifacts/notas.pdf')
  }, 30_000)

  it('«hazlo tú solo» no va por el atajo de un solo agente: llega al plan de quien coordina', async () => {
    calls.length = 0
    await sendMessage({ projectId, text: 'hazlo tú solo: crea un script que haga copia de seguridad de la carpeta docs', filePaths: [] })
    await settle()
    expect(calls.some((c) => isPlan(c.prompt))).toBe(true)
  }, 30_000)
})

describe('wantsSelf', () => {
  it('reconoce cuando le piden que lo haga él', () => {
    for (const t of ['hazlo tú solo: crea un script', 'encárgate tú de esto', 'tú mismo, conviértelo a PDF', 'do it yourself']) expect(wantsSelf(t), t).toBe(true)
    for (const t of ['hazlo con un solo agente', 'crea un script de copias', 'que lo haga Codex']) expect(wantsSelf(t), t).toBe(false)
  })
})

describe('nowLine', () => {
  it('da la fecha y la hora de ahora y pide calcular la de otro sitio', () => {
    const line = nowLine(projectId, Date.parse('2026-12-16T00:10:00Z'))
    expect(line).toContain('Ahora es ')
    expect(line).toContain('en UTC, 2026-12-16 00:10')
    expect(line).toContain('diferencia horaria')
  })
  it('la nota de trabajo propio dice cómo pedir ayuda por detrás', () => {
    expect(OWN_WORK_NOTE).toContain('consultar_agente')
    expect(OWN_WORK_NOTE).toContain('generar_imagen')
  })
})

/** Desde el 27 dic 2026 lo que hace quien coordina va a su hilo: tareas y mensajes de todas las conversaciones del proyecto. */
function everywhere(pid: string): { tasks: Task[]; messages: ChatMessage[] } {
  const views = listConversations(pid).map((c) => conversationView(pid, c.id))
  return { tasks: views.flatMap((v) => v.tasks), messages: views.flatMap((v) => v.messages) }
}
