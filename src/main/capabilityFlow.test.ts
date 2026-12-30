// @vitest-environment node
// «¿Se puede aquí?» en el motor: «/puedo» enseña la tabla sin llamar a ningún modelo, y quien coordina la recibe en su
// encargo (en el triaje y en el plan) antes de aceptar nada.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { CapFacts } from '@shared/capabilities'
import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

/** Lo que «ha comprobado» kywai del equipo; null: aún no se sabe. */
let facts: CapFacts | null = null
/** Cuánto esperó el motor a la comprobación en cada petición. */
const waits: (number | undefined)[] = []
const triagePrompts: string[] = []
const planPrompts: string[] = []
let calls = 0
let projectId = ''

const cloud: CapFacts = { cloud: true, access: 'full', voice: 'kokoro', computer: false, local: 'none' }

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-puedo-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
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
    caps: async (_ctx, waitMs) => {
      waits.push(waitMs)
      return facts
    },
    run: async (o) => {
      calls++
      if (o.mode !== 'plan') return { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
      if (!o.prompt.includes('Responde ÚNICAMENTE con un objeto JSON')) {
        triagePrompts.push(o.prompt)
        return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      }
      planPrompts.push(o.prompt)
      return { ok: true, text: JSON.stringify({ reply: 'Desde la nube no puedo manejar tu PC: ¿lo hago en el navegador de kywai?', tasks: [] }), usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function ask(text: string): Promise<string> {
  calls = 0
  waits.length = 0
  triagePrompts.length = 0
  planPrompts.length = 0
  const before = store.snapshotProject(projectId).messages.length
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  const mine = store
    .snapshotProject(projectId)
    .messages.slice(before)
    .filter((m) => m.author.type === 'agent')
  return mine[0]?.text ?? ''
}

describe('«¿se puede aquí?» en el motor', () => {
  it('«/puedo» enseña la tabla tal cual, sin gastar ningún modelo, y espera a la comprobación', async () => {
    facts = cloud
    const said = await ask('/puedo')
    expect(calls).toBe(0)
    expect(waits).toEqual([15_000])
    expect(said).toContain('**Qué se puede hacer aquí ahora**')
    expect(said).toContain('✅ **Voz y lectura en voz alta**: Sí, con Kokoro.')
    expect(said).toContain('⛔ **Manejar las apps y la pantalla del equipo**: Aquí no')
    expect(said).not.toContain('⏳')
  })

  it('la pregunta directa hace lo mismo', async () => {
    facts = cloud
    const said = await ask('¿Qué se puede hacer aquí?')
    expect(calls).toBe(0)
    expect(said).toContain('**Qué se puede hacer aquí ahora**')
  })

  it('si aún no se ha podido comprobar, lo dice en vez de inventar la tabla', async () => {
    facts = null
    const said = await ask('/puedo')
    expect(calls).toBe(0)
    expect(said).toBe('Ahora mismo no he podido comprobar qué se puede hacer en este equipo. Prueba otra vez en un momento.')
  })

  it('quien coordina recibe la tabla en el triaje y en el plan, antes de aceptar el encargo', async () => {
    facts = cloud
    const said = await ask('¿me abres Excel en mi PC y me ordenas la tabla de la campaña?')
    expect(waits).toEqual([undefined])
    expect(triagePrompts.length + planPrompts.length).toBeGreaterThan(0)
    expect(planPrompts).toHaveLength(1)
    for (const p of [...triagePrompts, ...planPrompts]) {
      expect(p).toContain('## Qué se puede hacer AQUÍ y AHORA')
      expect(p).toContain('- Manejar las apps y la pantalla del equipo: NO,')
      expect(p).toContain('Nunca aceptes ni prometas lo que aquí pone que no se puede')
    }
    expect(said).toBe('Desde la nube no puedo manejar tu PC: ¿lo hago en el navegador de kywai?')
  })

  it('sin comprobación, el encargo va sin tabla: ni un «sí» ni un «no» inventado', async () => {
    facts = null
    await ask('¿me preparas un resumen de la campaña?')
    expect(planPrompts).toHaveLength(1)
    expect(planPrompts[0]).not.toContain('## Qué se puede hacer AQUÍ y AHORA')
  })
})
