// @vitest-environment node
// Entre agentes, la ficha corta; al usuario, texto normal (24 dic 2026). El recorrido entero con agentes de mentira.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { tapEvents } from './events'
import { memoryOf } from './memory'
import { __setBackendsForChecks, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const FICHA = 'HECHO: formato averiguado\nDATOS: importes en céntimos; 1 USD = 0,90 EUR\nPROBADO: 60 líneas leídas'
const task = (key: string, o: object): object => ({ key, title: `Tarea ${key}`, description: `OBJETIVO: ${key}`, agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text', ...o })

let projectId = ''
let calls: Array<{ mode: string; prompt: string }> = []
let planned: object[] = []
const open = new Set<string>()
const chat = new Map<string, string>()

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-ficha-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  tapEvents((e) => {
    // Un encargo grande abre su propio hilo: cuentan todas las peticiones y los mensajes de todas las conversaciones.
    if (e.kind === 'run.started') open.add(e.runId)
    if (e.kind === 'run.finished') open.delete(e.runId)
    if ((e.kind === 'message.upsert' || e.kind === 'conversation.message') && e.message.author.type !== 'user') chat.set(e.message.id, e.message.text)
  })
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ mode: o.mode, prompt: o.prompt })
      let text = 'PLAN'
      if (o.mode === 'work') {
        text = FICHA
        if (o.prompt.includes('## Tu tarea: Tarea b')) {
          mkdirSync(join(o.cwd, 'artifacts'), { recursive: true })
          writeFileSync(join(o.cwd, 'artifacts', 'informe.mjs'), 'console.log(1)\n')
          text = 'HECHO: informe creado\nARCHIVOS: artifacts/informe.mjs'
        }
      } else if (o.prompt.includes('Redacta la respuesta final')) text = 'Ya tienes el informe en artifacts/informe.mjs.'
      else if (!o.prompt.includes('Antes de nada decides cómo atender')) text = JSON.stringify({ reply: 'Nos ponemos con ello.', tasks: planned })
      return { ok: true, text, usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  calls = []
  chat.clear()
})

async function ask(text: string): Promise<string[]> {
  await sendMessage({ projectId, text, filePaths: [] })
  await vi.waitFor(() => expect([open.size, calls.some((c) => c.mode === 'work')]).toEqual([0, true]), { timeout: 30_000, interval: 20 })
  return [...chat.values()]
}
const work = (): string[] => calls.filter((c) => c.mode === 'work').map((c) => c.prompt)

describe('la ficha entre agentes', () => {
  it('quien trabaja para otro agente contesta con la ficha, el siguiente la recibe entera y el usuario lee texto normal', async () => {
    planned = [task('a', {}), task('b', { dependsOn: ['a'], deliverable: 'file' })]
    const chat = await ask('Investiga el formato del registro y haz con eso un programa que saque el informe')
    const [first, second] = work()
    expect(first).toContain('Hazla como ficha')
    expect(first).not.toContain('Tu respuesta final sale en el chat')
    expect(second).toContain(FICHA)
    expect(chat.join('\n')).not.toMatch(/^(HECHO|DATOS|PROBADO|ARCHIVOS):/m)
    expect(chat.join('\n')).toContain('importes en céntimos')
    expect(chat.at(-1)).toContain('Ya tienes el informe')
    expect(JSON.stringify(memoryOf(projectId))).toContain('Hecho en «Tarea a»: formato averiguado')
  }, 45_000)

  it('un texto para el usuario se queda como siempre: una sola tarea, o varias respuestas que nadie más usa', async () => {
    planned = [task('c', {})]
    await ask('Escríbeme un resumen largo del proyecto con todo lo que hay y para qué sirve cada cosa')
    planned = [task('d', {}), task('e', {})]
    await ask('Compárame dos formas de guardar los datos y además dime qué falta por documentar del proyecto')
    expect(work().length).toBeGreaterThanOrEqual(3)
    for (const p of work()) {
      expect(p).toContain('Tu respuesta final sale en el chat')
      expect(p).not.toContain('Hazla como ficha')
    }
  }, 60_000)
})
