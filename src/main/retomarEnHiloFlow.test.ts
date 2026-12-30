// @vitest-environment node
// 29 dic 2026: «está revisando en cada petición que le hago todo el repositorio de nuevo». Con el trabajo en hilos, la
// sesión del agente se queda en su hilo: si nadie la retoma, cada petición empieza de cero y vuelve a leerlo todo.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
// El mapa de verdad instalaría Graphify: aquí solo importa lo que se le dice al agente.
vi.mock('./projectMap', async (real) => ({ ...(await real<typeof import('./projectMap')>()), autoMap: () => {}, buildMap: async () => true }))

import { loadConfig } from './config'
import { listConversations } from './conversations'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { startCoworkMcp, stopCoworkMcp } from './coworkMcp'
import { sendToHilo } from './hilos'
import * as store from './projects'
import { initAgentSessions } from './agentSessions'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

interface Seen { title: string; resume?: string; prompt: string }
let seen: Seen[] = []
let plan: (prompt: string) => unknown = () => ({ reply: 'Va.', tasks: [] })
let projectId = ''

const task = (title: string, extra = {}) => ({ key: 't1', title, description: title, agent: 'codex', difficulty: 'medium', deliverable: 'text', ...extra })
const until = (f: () => boolean) => vi.waitFor(() => { if (!f()) throw new Error('aún no') }, { timeout: 15000, interval: 20 })
const settled = (n: number) => until(() => seen.length >= n && activeRunsFor(projectId).length === 0)
const hilo = (title: string) => listConversations(projectId).find((c) => c.title === title)!

beforeAll(async () => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-retomar-'))
  const cfg = loadConfig()
  cfg.orquestadorLee = false
  cfg.hilos = true
  cfg.planApproval = false
  cfg.planReview = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  initAgentSessions(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  await startCoworkMcp(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string, sessionId?: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 }, ...(sessionId ? { sessionId } : {}) })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) return ok(JSON.stringify(plan(o.prompt)))
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      const title = /## Tu tarea: (.+)/.exec(o.prompt)?.[1]
      if (!title) return ok('Listo.')
      seen.push({ title, resume: o.resume, prompt: o.prompt })
      return ok('Hecho.', o.resume ?? `sesion-${title}`)
    }
  })
})
afterAll(() => stopCoworkMcp())
beforeEach(() => {
  seen = []
  projectId = store.createProject('Tienda').id
})

const primera = async (): Promise<void> => {
  plan = () => ({ reply: 'Va.', hiloTitle: 'Arreglar el pago', tasks: [task('Arreglar el pago')] })
  await sendMessage({ projectId, text: 'Arregla el botón de pagar de la tienda', filePaths: [] })
  await settled(1)
  expect(seen[0].resume).toBeUndefined()
}

describe('no volver a leer el repositorio en cada petición', () => {
  it('lo siguiente que pides en un hilo retoma la sesión de ese agente aunque quien coordina no lo marque', async () => {
    await primera()
    plan = () => ({ reply: 'Va.', tasks: [task('Cambiar el color')] })
    await sendToHilo(projectId, hilo('Arreglar el pago').id, { text: 'ahora ponlo en azul en todas las pantallas', filePaths: [] }, (i) => sendMessage(i))
    await settled(2)
    expect(seen[1].resume).toBe('sesion-Arreglar el pago')
    expect(seen[1].prompt).toContain('Retomas tu sesión anterior')
  }, 30_000)

  it('otro agente en el mismo hilo empieza de cero: esa sesión no es suya', async () => {
    await primera()
    plan = () => ({ reply: 'Va.', tasks: [task('Escribir los textos', { agent: 'claude' })] })
    await sendToHilo(projectId, hilo('Arreglar el pago').id, { text: 'que Claude escriba los textos del pago', filePaths: [] }, (i) => sendMessage(i))
    await settled(2)
    expect(seen[1].resume).toBeUndefined()
  }, 30_000)

  it('un hilo nuevo que amplía lo de otro («continues») retoma la sesión que se quedó en aquel hilo', async () => {
    await primera()
    plan = () => ({ reply: 'Va.', hiloTitle: 'Ampliar el pago', tasks: [task('Ampliar el pago', { continues: true })] })
    await sendMessage({ projectId, text: 'Amplía el pago con tarjeta regalo', filePaths: [] })
    await settled(2)
    expect(seen[1].resume).toBe('sesion-Arreglar el pago')
  }, 30_000)

  it('un hilo nuevo de otro tema empieza limpio: arrastrar la charla de otro gastaría más', async () => {
    await primera()
    plan = () => ({ reply: 'Va.', hiloTitle: 'Escribir el README', tasks: [task('Escribir el README')] })
    await sendMessage({ projectId, text: 'Escribe el README del proyecto', filePaths: [] })
    await settled(2)
    expect(seen[1].resume).toBeUndefined()
  }, 30_000)

  it('dos tareas de la misma petición no comparten sesión: solo se retoma lo de la petición anterior', async () => {
    await primera()
    plan = () => ({ reply: 'Va.', tasks: [task('Cambiar el color'), task('Escribir los textos', { key: 't2', agent: 'claude', dependsOn: ['t1'] }), task('Añadir los iconos', { key: 't3', dependsOn: ['t2'] })] })
    await sendToHilo(projectId, hilo('Arreglar el pago').id, { text: 'cambia el color, que Claude escriba los textos y que Codex añada los iconos', filePaths: [] }, (i) => sendMessage(i))
    await settled(4)
    expect(seen.map((x) => x.resume)).toEqual([undefined, 'sesion-Arreglar el pago', undefined, undefined])
  }, 30_000)

  it('quien coordina ve quién hizo cada hilo, para darle a él lo que lo amplía', async () => {
    await primera()
    // La lista de hilos se pone al día al guardarse, un momento después.
    await until(() => !!hilo('Arreglar el pago').hilo?.team)
    let prompt = ''
    plan = (p) => { prompt = p; return { reply: 'Hola.', tasks: [] } }
    await sendMessage({ projectId, text: 'Amplía el pago con tarjeta regalo', filePaths: [] })
    await until(() => !!prompt)
    expect(/- \S+ «Arreglar el pago».*/.exec(prompt)?.[0]).toContain('lo hizo Codex')
  }, 30_000)

  it('Codex consulta el mapa del proyecto con la herramienta de kywai, no con un programa de la terminal', async () => {
    const dir = join(store.workRoot(projectId), 'graphify-out')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'graph.json'), '{}')
    await primera()
    expect(seen[0].prompt).toContain('«consultar_mapa»')
    expect(seen[0].prompt).not.toContain('graphify query')
  }, 30_000)
})
