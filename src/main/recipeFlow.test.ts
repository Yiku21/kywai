// @vitest-environment node
// Recetas por pasos: una plantilla con líneas «---» se hace paso a paso. Entre pasos sale una tarjeta (seguir,
// repetir con cambios o parar); con «seguir sin preguntarme», va sola de un paso al siguiente.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, resetAgent, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { createTemplate, initTemplates } from './templates'
import { recipeDecision } from './recipes'
import { templateSteps } from '@shared/templates'

const prompts: string[] = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-recipe-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'hermes').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['hermes']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  initTemplates(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.mode === 'plan') prompts.push(o.prompt)
      if (o.prompt.includes('FALLA-ULTIMO') && !o.prompt.includes('arreglado')) return { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'falló' }
      return { ok: true, text: '{"reply":"Paso hecho.","tasks":[]}', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 300; i++) {
    await new Promise((r) => setTimeout(r, 10))
    if (activeRunsFor(projectId).length === 0) {
      await new Promise((r) => setTimeout(r, 30))
      if (activeRunsFor(projectId).length === 0) return
    }
  }
}

const messages = () => store.snapshotProject(projectId).messages

describe('pasos de una plantilla', () => {
  it('parte el texto por las líneas «---»', () => {
    expect(templateSteps('Planea {x}\n---\nHazlo\n  -----  \nRevísalo')).toEqual(['Planea {x}', 'Hazlo', 'Revísalo'])
    expect(templateSteps('Sin pasos -- aquí')).toEqual(['Sin pasos -- aquí'])
    expect(templateSteps(Array.from({ length: 14 }, (_, i) => `p${i}`).join('\n---\n'))).toHaveLength(10)
  })

  it('lee la tarjeta: seguir, repetir con lo escrito o parar', () => {
    expect(recipeDecision([{ choice: 0 }])).toEqual({ action: 'next' })
    expect(recipeDecision([{ choice: 1, text: ' más corto ' }])).toEqual({ action: 'repeat', feedback: 'más corto' })
    expect(recipeDecision([{ text: 'cambia el tono' }])).toEqual({ action: 'repeat', feedback: 'cambia el tono' })
    expect(recipeDecision([{ choice: 2 }])).toEqual({ action: 'stop' })
    expect(recipeDecision([{ skipped: true }])).toEqual({ action: 'stop' })
  })
})

describe('receta con visto bueno entre pasos', () => {
  it('manda el paso 1, pregunta, repite con cambios, sigue y termina', async () => {
    createTemplate({ name: 'Artículo', prompt: 'Haz un esquema del artículo\n---\nEscríbelo entero\n---\nRevísalo y corrígelo' })
    await sendMessage({ projectId, text: '/articulo', filePaths: [] })
    await settle()
    expect(prompts.at(-1)).toContain('Paso 1 de 3 de la receta «Artículo».')
    expect(prompts.at(-1)).toContain('Haz un esquema del artículo')
    expect(prompts.at(-1)).not.toContain('Escríbelo entero')
    let card = messages().filter((m) => m.recipe).at(-1)!
    expect(card.recipe?.index).toBe(0)
    expect(card.questions?.items[0].options.map((o) => o.label)).toEqual(['Seguir con el paso 2', 'Repetir el paso 1', 'Parar aquí'])

    // Repetir el paso 1 con cambios.
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: card.id, answers: [{ choice: 1, text: 'con 5 apartados' }] } })
    await settle()
    expect(prompts.at(-1)).toContain('Paso 1 de 3')
    expect(prompts.at(-1)).toContain('Lo que pidió el usuario al repetirlo: con 5 apartados')
    card = messages().filter((m) => m.recipe).at(-1)!
    expect(card.recipe?.index).toBe(0)

    // Seguir: paso 2, luego paso 3 y fin.
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: card.id, answers: [{ choice: 0 }] } })
    await settle()
    expect(prompts.at(-1)).toContain('Paso 2 de 3')
    expect(prompts.at(-1)).toContain('Escríbelo entero')
    expect(messages().filter((m) => m.author.type === 'user').at(-1)!.text).toMatch(/^Paso 2 de 3 de «Artículo»: Escríbelo entero/)
    card = messages().filter((m) => m.recipe).at(-1)!
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: card.id, answers: [{ choice: 0 }] } })
    await settle()
    expect(prompts.at(-1)).toContain('Paso 3 de 3')
    expect(prompts.at(-1)).toContain('Es el último paso.')
    expect(messages().at(-1)!.text).toBe('Receta «Artículo» terminada: 3 pasos hechos.')
  })

  it('parar deja la receta donde estaba', async () => {
    createTemplate({ name: 'Dos pasos', prompt: 'Uno\n---\nDos' })
    await sendMessage({ projectId, text: '/dos-pasos', filePaths: [] })
    await settle()
    const card = messages().filter((m) => m.recipe).at(-1)!
    const before = prompts.length
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: card.id, answers: [{ choice: 2 }] } })
    await settle()
    expect(prompts.length).toBe(before)
    expect(messages().at(-1)!.text).toBe('Receta «Dos pasos» parada después del paso 1 de 2.')
  })
})

describe('receta que sigue sola', () => {
  it('hace todos los pasos sin preguntar', async () => {
    createTemplate({ name: 'Sola', prompt: 'A\n---\nB\n---\nC', autoSteps: true })
    const cards = messages().filter((m) => m.recipe).length
    await sendMessage({ projectId, text: '/sola', filePaths: [] })
    await settle()
    await settle()
    expect(prompts.filter((p) => p.includes('de la receta «Sola»')).map((p) => [...p.matchAll(/Paso (\d) de 3 de la receta «Sola»\./g)].at(-1)?.[1])).toEqual(['1', '2', '3'])
    expect(messages().filter((m) => m.recipe).length).toBe(cards)
    expect(messages().at(-1)!.text).toBe('Receta «Sola» terminada: 3 pasos hechos.')
  })
})

describe('el último paso falla', () => {
  it('sale la tarjeta para repetirlo (aunque siga sola) y, repetido bien, termina', async () => {
    createTemplate({ name: 'Final', prompt: 'Uno\n---\nFALLA-ULTIMO', autoSteps: true })
    await sendMessage({ projectId, text: '/final', filePaths: [] })
    await settle()
    await settle()
    const card = messages().filter((m) => m.recipe).at(-1)!
    expect(card.recipe?.index).toBe(1)
    expect(card.text).toBe('El último paso de «Final» no salió bien. ¿Lo repito o la doy por terminada así?')
    expect(card.questions?.items[0].options.map((o) => o.label)).toEqual(['Darla por terminada así', 'Repetir el paso 2'])
    // El fallo de mentira deja a Hermes bloqueado un rato: se desbloquea como con «Reintentar».
    resetAgent('hermes')
    await sendMessage({ projectId, text: '', filePaths: [], answers: { messageId: card.id, answers: [{ choice: 1, text: 'arreglado' }] } })
    await settle()
    expect(messages().at(-1)!.text).toBe('Receta «Final» terminada: 2 pasos hechos.')
  })
})
