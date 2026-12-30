// @vitest-environment node
// Lo que salió al probar kywai con 13 escenarios (26 dic 2026): entregas largas que llegaban cortadas al siguiente
// agente y al chat, archivos de otros chats en «archivos cambiados», un anuncio con agentes que luego no trabajaban y
// dos respuestas finales seguidas. El recorrido entero con agentes de mentira y datos desechables.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { ChatMessage, Task } from '@shared/types'
import { loadConfig } from './config'
import { tapEvents } from './events'
import { __setBackendsForChecks, getTaskChanges, sendMessage, undoTask } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const task = (key: string, o: object = {}): object => ({ key, title: `Tarea ${key}`, description: `OBJETIVO: ${key}`, agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text', ...o })
/** Un texto largo con la primera, la de en medio y la última línea reconocibles. */
const long = (name: string, chars: number): string => {
  const lines = [`${name}: PRINCIPIO`]
  for (let i = 0; lines.join('\n').length < chars; i++) lines.push(`- ${name} caso E${String(i).padStart(3, '0')}: Content-Type application/json`)
  return [...lines, `${name}: FINAL`].join('\n')
}

let projectId = ''
let calls: Array<{ mode: string; prompt: string; agent: string }> = []
let plans: object[] = []
let results: Record<string, string> = {}
let closing = 'El 25 % va con retraso y hay dos acciones.'
let onWork: (cwd: string) => void = () => {}
const open = new Set<string>()
const chat = new Map<string, ChatMessage>()
const tasks = new Map<string, Task>()

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-enteras-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => ['claude', 'codex', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: a.id !== 'gemini', lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  tapEvents((e) => {
    if (e.kind === 'run.started') open.add(e.runId)
    if (e.kind === 'run.finished') open.delete(e.runId)
    if (e.kind === 'task.upsert') tasks.set(e.task.id, e.task)
    if ((e.kind === 'message.upsert' || e.kind === 'conversation.message') && e.message.author.type !== 'user') chat.set(e.message.id, e.message)
  })
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ mode: o.mode, prompt: o.prompt, agent: o.agent.id })
      let text = 'PLAN'
      if (o.mode === 'work') {
        onWork(o.cwd)
        text = results[/## Tu tarea: Tarea (\w+)/.exec(o.prompt)?.[1] ?? ''] ?? 'Hecho.'
      } else if (o.prompt.includes('Redacta la respuesta final')) text = closing
      else if (o.prompt.includes('compruebas el resultado con ojos nuevos')) text = 'VEREDICTO: CUMPLE'
      else if (!o.prompt.includes('Antes de nada decides cómo atender')) text = JSON.stringify(plans.shift() ?? { reply: 'Nada más.', tasks: [] })
      return { ok: true, text, usage: { input: 1, output: 1 } }
    }
  })
})

let n = 0
beforeEach(() => {
  projectId = store.createProject(`Desechable ${++n}`).id
  calls = []
  plans = []
  results = {}
  closing = 'El 25 % va con retraso y hay dos acciones.'
  onWork = () => {}
  chat.clear()
  tasks.clear()
})

async function ask(text: string): Promise<ChatMessage[]> {
  await sendMessage({ projectId, text, filePaths: [] })
  await vi.waitFor(() => expect([open.size, calls.some((c) => c.mode === 'work')]).toEqual([0, true]), { timeout: 30_000, interval: 20 })
  return [...chat.values()]
}
const said = (): string => [...chat.values()].map((m) => m.text).join('\n=====\n')
const work = (key: string): string => calls.find((c) => c.mode === 'work' && c.prompt.includes(`## Tu tarea: Tarea ${key}`))?.prompt ?? ''

describe('entregas largas', () => {
  it('el siguiente agente, quien cierra y el chat reciben cada entrega entera', async () => {
    results = { a: long('REQUISITOS', 15_000), b: long('PRUEBAS', 15_000), c: long('DISEÑO', 15_000) }
    closing = long('CIERRE', 9_000)
    plans = [{ reply: 'Nos ponemos.', tasks: [task('a'), task('b', { agent: 'codex' }), task('c', { dependsOn: ['a', 'b'] })] }]
    await ask('Diseña por agentes una app de inventario local con requisitos, pruebas e integración final')
    expect(work('c')).toContain(results.a)
    expect(work('c')).toContain(results.b)
    const close = calls.find((c) => c.prompt.includes('Redacta la respuesta final'))!.prompt
    for (const r of Object.values(results)) {
      expect(close).toContain(r)
      expect(said()).toContain(r)
      expect([...tasks.values()].some((t) => t.result === r)).toBe(true)
    }
    expect(said()).toContain(closing)
  }, 45_000)

  it('si no cabe, conserva principio y final y dice cuánto falta', async () => {
    results = { a: long('ENORME', 190_000), c: 'Hecho.' }
    plans = [{ reply: 'Nos ponemos.', tasks: [task('a'), task('c', { dependsOn: ['a'] })] }]
    await ask('Haz un inventario enorme de casos y después intégralo en un solo documento')
    const p = work('c')
    expect(p.length).toBeLessThan(190_000)
    expect(p).toContain('ENORME: PRINCIPIO')
    expect(p).toContain('ENORME: FINAL')
    expect(p).toMatch(/kywai recortó aquí \d+ de \d+ caracteres/)
    expect(said()).toContain(results.a)
  }, 45_000)
})

describe('archivos cambiados', () => {
  it('una tarea solo de texto no se lleva las conversaciones guardadas, ni las suyas ni las de otro chat', async () => {
    const dir = store.projectDir(projectId)
    mkdirSync(join(dir, 'conversaciones'), { recursive: true })
    const other = join(dir, 'conversaciones', 'c-ajena.json')
    writeFileSync(other, '{"title":"antes"}')
    onWork = () => writeFileSync(other, '{"title":"Diseñar app de inventario local"}')
    results = { a: 'El 25 %.', b: 'Dos acciones.' }
    plans = [{ reply: 'Vamos.', tasks: [task('a'), task('b', { agent: 'codex' })] }]
    await ask('De 80 pedidos ficticios, 20 van con retraso: calcula el porcentaje y propón dos acciones, sin archivos')
    expect([...tasks.values()].map((t) => t.changes)).toEqual([undefined, undefined])
  }, 45_000)

  it('deshacer una tarea con archivos de verdad no toca las conversaciones', async () => {
    const dir = store.projectDir(projectId)
    mkdirSync(join(dir, 'conversaciones'), { recursive: true })
    const other = join(dir, 'conversaciones', 'c-ajena.json')
    writeFileSync(other, '{"v":1}')
    onWork = (cwd) => {
      writeFileSync(other, '{"v":2}')
      mkdirSync(join(cwd, 'artifacts'), { recursive: true })
      writeFileSync(join(cwd, 'artifacts', 'nota.md'), 'hola\n')
    }
    plans = [{ reply: 'Vamos.', tasks: [task('a', { deliverable: 'file' })] }]
    await ask('Escribe una nota desechable en un archivo del proyecto')
    const t = [...tasks.values()].find((x) => x.changes)!
    expect((await getTaskChanges(projectId, t.id)).files.map((f) => f.path)).toEqual(['artifacts/nota.md'])
    await undoTask(projectId, t.id)
    expect(existsSync(join(dir, 'artifacts', 'nota.md'))).toBe(false)
    expect(readFileSync(other, 'utf8')).toBe('{"v":2}')
  }, 45_000)
})

describe('el anuncio y el plan efectivo', () => {
  it('si kywai cambia de agente, el anuncio no deja a quien no va a trabajar', async () => {
    plans = [{ reply: 'Supuse que es una app de un solo usuario. Gemini hace los requisitos y Codex las pruebas, en paralelo.', tasks: [task('a', { agent: 'gemini' }), task('b', { agent: 'codex' }), task('c', { agent: 'claude', dependsOn: ['a', 'b'] })] }]
    await ask('Diseña por agentes una app de inventario local con requisitos, pruebas e integración final')
    const announced = [...chat.values()].filter((m) => m.text.includes('Supuse que es una app'))
    expect(announced.length).toBeGreaterThan(0)
    for (const m of announced) {
      expect(m.text).not.toContain('Gemini hace los requisitos')
      expect(m.text).toMatch(/«Tarea c».*espera a «Tarea a» y «Tarea b»/)
      for (const t of tasks.values()) expect(m.text).toContain(`${t.agentId.startsWith('codex') ? 'Codex' : 'Claude'}: «${t.title}»`)
    }
  }, 45_000)

  it('no promete en paralelo lo que espera a otra tarea', async () => {
    plans = [{ reply: 'Claude escribe el contrato y Codex las pruebas en paralelo.', tasks: [task('a'), task('b', { agent: 'codex', dependsOn: ['a'] })] }]
    await ask('Diseña una API ficticia de tareas con su contrato y sus pruebas, repartida entre agentes')
    expect(said()).not.toContain('las pruebas en paralelo')
    expect(said()).toMatch(/Codex: «Tarea b».*espera a «Tarea a»/)
  }, 45_000)

  it('un anuncio que coincide con el plan se queda como lo escribió', async () => {
    const reply = 'Claude hace los requisitos y Codex las pruebas, en paralelo.'
    plans = [{ reply, tasks: [task('a'), task('b', { agent: 'codex' })] }]
    await ask('Diseña requisitos y pruebas de una app desechable, repartido entre dos agentes')
    expect([...chat.values()].some((m) => m.text === reply)).toBe(true)
    expect(said()).not.toContain('Así queda el reparto')
  }, 45_000)
})

describe('una sola respuesta final', () => {
  it('con la respuesta final, el informe de cada tarea queda plegado; al preguntar por él, una frase y el enlace', async () => {
    results = { a: long('INFORME', 3_000), b: 'Dos acciones.' }
    plans = [{ reply: 'Lo miran dos agentes.', tasks: [task('a'), task('b', { agent: 'codex' })] }]
    await ask('De 80 pedidos ficticios, 20 van con retraso: calcula el porcentaje y propón dos acciones')
    const reports = [...chat.values()].filter((m) => m.work?.status === 'done')
    expect(reports.map((m) => m.work!.folded)).toEqual([true, true])
    // Plegado, no perdido: el informe entero sigue en su mensaje.
    expect(reports.some((m) => m.text.includes(results.a))).toBe(true)
    const final = [...chat.values()].find((m) => m.text.includes(closing) && !m.work && !m.hilos)!

    calls = calls.filter((c) => c.mode === 'work')
    plans = [{ reply: 'Que el 25 % va con retraso.\nVER_RESULTADO: Tarea a', tasks: [] }]
    await ask('¿qué dijo el equipo del porcentaje?')
    const answer = [...chat.values()].find((m) => m.text.startsWith('Que el 25 % va con retraso.'))!
    expect(answer.text).toBe('Que el 25 % va con retraso.')
    expect(answer.about).toMatchObject({ messageId: final.id, title: 'Tarea a' })
    expect(said()).not.toContain('VER_RESULTADO')
    expect(calls.some((c) => c.prompt.includes('[resultado de «Tarea a»]'))).toBe(true)
  }, 45_000)

  it('sin respuesta final escrita, los informes siguen a la vista', async () => {
    closing = ''
    results = { a: 'El 25 %.', b: 'Dos acciones.' }
    plans = [{ reply: 'Lo miran dos agentes.', tasks: [task('a'), task('b', { agent: 'codex' })] }]
    await ask('De 80 pedidos ficticios, 20 van con retraso: calcula el porcentaje y propón dos acciones')
    expect([...chat.values()].filter((m) => m.work?.status === 'done').map((m) => m.work!.folded)).toEqual([undefined, undefined])
  }, 45_000)

  it('si en la segunda ronda no hace falta nada más, su respuesta es el cierre y no llega otra', async () => {
    results = { a: 'El 25 %.', b: 'Dos acciones.' }
    plans = [
      { reply: 'Lo miran dos agentes.', after: 'Con los dos resultados, decidir si falta algo.', tasks: [task('a'), task('b', { agent: 'codex' })] },
      { reply: 'Va con retraso el 25 % y propongo dos acciones.', tasks: [] }
    ]
    await ask('De 80 pedidos ficticios, 20 van con retraso: calcula el porcentaje y propón dos acciones')
    expect(calls.filter((c) => c.prompt.includes('## Primera ronda: ya está hecha')).length).toBe(1)
    expect(calls.some((c) => c.prompt.includes('Redacta la respuesta final'))).toBe(false)
    expect([...chat.values()].filter((m) => m.work?.status === 'done').map((m) => m.work!.folded)).toEqual([true, true])
    // La respuesta final sale una vez; en el chat principal, quien coordina además avisa con sus palabras de que el hilo
    // terminó (un mensaje suyo con el enlace al hilo, que no es otra respuesta final).
    expect([...chat.values()].filter((m) => m.author.type === 'agent' && !m.hilos?.some((h) => h.done) && m.text.includes('Va con retraso el 25 %')).length).toBe(1)
    expect(said()).not.toContain('Resumen del trabajo')
  }, 45_000)
})
