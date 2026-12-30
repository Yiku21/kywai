// @vitest-environment node
// (15 dic 2026): al cerrar la fase 1, Claude ya le había preguntado por las cotizaciones y los usuarios con
// contraseña y ella ya había contestado, pero Hermes, al dar la respuesta final, le volvió a hacer las mismas dos
// preguntas. La respuesta final no veía las tarjetas de preguntas de las tareas. Ahora las ve, con lo que contestó.
import { mkdtempSync } from 'node:fs'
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

const isPlanPrompt = (p: string): boolean => p.includes('## Qué debes responder') && p.includes('"tasks": [{"key"')
const isFinalPrompt = (p: string): boolean => p.includes('El equipo ha terminado la petición del usuario')

const QUESTIONS = [
  { pregunta: '¿Una cotización aún no confirmada debe apartar paneles en esas fechas?', opciones: [{ titulo: 'No, solo avisar', recomendada: true }, { titulo: 'Sí, apartarlos' }] },
  { pregunta: '¿La app necesita usuarios con contraseña?', opciones: [{ titulo: 'No, sin login', recomendada: true }, { titulo: 'Sí, usuarios y contraseña' }] }
]
const CLAUDE_REPLY = `El documento de arquitectura está listo. Te dejo 2 preguntas para decidir antes de la fase 4.\n\n\`\`\`preguntas\n${JSON.stringify(QUESTIONS)}\n\`\`\``

const calls: Array<{ agent: string; prompt: string; mode: string }> = []
let releaseCodex: () => void = () => {}
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-asked-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'hermes' || a.id === 'claude' || a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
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
      const done = { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
      if (isPlanPrompt(o.prompt))
        return {
          ok: true,
          text: JSON.stringify({
            reply: 'Claude escribe la arquitectura y Codex programa la fase 1.',
            tasks: [
              { key: 't1', title: 'Documento de arquitectura', description: 'Escribe la arquitectura', agent: 'claude', difficulty: 'easy', deliverable: 'text' },
              { key: 't2', title: 'Fase 1: base de datos y cálculos', description: 'Programa la fase 1', agent: 'codex', difficulty: 'easy', deliverable: 'text' }
            ]
          }),
          usage: { input: 1, output: 1 }
        }
      if (o.mode === 'work' && o.agent.id === 'claude' && o.prompt.includes('Escribe la arquitectura')) return { ...done, text: CLAUDE_REPLY }
      // Codex tarda: mientras tanto, el usuario contesta la tarjeta de Claude.
      if (o.mode === 'work' && o.agent.id === 'codex') await new Promise<void>((r) => (releaseCodex = r))
      if (isFinalPrompt(o.prompt)) return { ...done, text: 'Fase 1 hecha.' }
      return done
    }
  })
  projectId = store.listProjects()[0].id
})

async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !cond(); i++) await new Promise((r) => setTimeout(r, 10))
}

describe('la respuesta final de quien coordina no repite preguntas ya hechas', () => {
  it('Hermes ve las preguntas de Claude con lo que contestó el usuario y la regla de no repetirlas', async () => {
    await sendMessage({ projectId, text: 'Planifica y haz la fase 1 del sistema de paneles', filePaths: [], effort: 'high' })
    const card = (): ReturnType<typeof store.snapshotProject>['messages'][number] | undefined =>
      store.snapshotProject(projectId).messages.find((m) => m.author.type === 'agent' && m.questions?.items.length === 2)
    await until(() => !!card() && calls.some((c) => c.agent === 'codex' && c.mode === 'work'))
    const m = card()!
    expect(m.questions!.items[0].question).toContain('cotización')
    // Contesta como Vera: «No, solo avisar» y «Sí, usuarios y contraseña».
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: m.id, answers: [{ choice: 0 }, { choice: 1 }] } })
    await until(() => calls.filter((c) => c.agent === 'claude').length >= 2)
    releaseCodex()
    await until(() => calls.some((c) => isFinalPrompt(c.prompt)) && activeRunsFor(projectId).length === 0)
    const final = calls.find((c) => isFinalPrompt(c.prompt))!
    expect(final.agent).toBe('hermes')
    expect(final.prompt).toContain('## Preguntas que ya se le hicieron al usuario en esta petición')
    expect(final.prompt).toContain('«¿Una cotización aún no confirmada debe apartar paneles en esas fechas?» → No, solo avisar')
    expect(final.prompt).toContain('«¿La app necesita usuarios con contraseña?» → Sí, usuarios y contraseña')
    expect(final.prompt).toContain('NO vuelvas a preguntar nada de esto')
  }, 30_000)
})
