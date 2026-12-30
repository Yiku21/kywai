// @vitest-environment node
// 29 dic 2026: «manda a los agentes, incluso a los que salen en hilos, a releer todo el proyecto». Con varios hilos a la
// vez el trabajo va en una copia aparte y ahí el agente empezaba de cero; y quien empieza de cero (otro agente, quien
// aconseja, quien revisa el plan) buscaba otra vez los archivos que otro acababa de encontrar.
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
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
import { initDondeMirar } from './dondeMirar'
import { initUsageLog } from './usageLog'
import { getTaskTrace, initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

interface Seen { title: string; agent: string; resume?: string; prompt: string; cwd: string }
let seen: Seen[] = []
let advice: string[] = []
let plan: () => unknown = () => ({ reply: 'Va.', tasks: [] })
let projectId = ''
/** Tareas que se quedan trabajando hasta que se sueltan (ocupan la carpeta del proyecto). */
let hold = new Map<string, Promise<void>>()

const task = (title: string, extra = {}) => ({ key: 't1', title, description: title, agent: 'codex', difficulty: 'medium', deliverable: 'text', ...extra })
const until = (f: () => boolean) => vi.waitFor(() => { if (!f()) throw new Error('aún no') }, { timeout: 15000, interval: 20 })
const settled = (n: number) => until(() => seen.length >= n && activeRunsFor(projectId).length === 0)
const hilo = (title: string) => listConversations(projectId).find((c) => c.title === title)!
const seguir = (title: string, text: string) => sendToHilo(projectId, hilo(title).id, { text, filePaths: [] }, (i) => sendMessage(i))

beforeAll(async () => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-releer-'))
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
  initDondeMirar(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  await startCoworkMcp(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string, sessionId?: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 }, ...(sessionId ? { sessionId } : {}) })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) return ok(JSON.stringify(plan()))
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      if (o.prompt.includes('consultor sénior')) {
        advice.push(o.prompt)
        o.onTrace?.({ type: 'tool', id: 'c1', tool: 'read', title: 'Leyendo', body: join(o.cwd, 'src/tarifas.ts') })
        return ok('Empieza por las tarifas.')
      }
      const title = /## Tu tarea: (.+)/.exec(o.prompt)?.[1]
      if (!title) return ok('Listo.')
      seen.push({ title, agent: o.agent.id, resume: o.resume, prompt: o.prompt, cwd: o.cwd })
      if (existsSync(join(o.cwd, 'src/pago.ts'))) o.onTrace?.({ type: 'tool', id: 'r1', tool: 'command', title: 'Ejecutando', body: "sed -n '1,80p' src/pago.ts && ls src" })
      await hold.get(title)
      return ok('Hecho.', o.resume ?? `sesion-${title}`)
    }
  })
})
afterAll(() => stopCoworkMcp())
beforeEach(() => {
  seen = []
  advice = []
  hold = new Map()
  projectId = store.createProject('Tienda').id
  const src = join(store.workRoot(projectId), 'src')
  mkdirSync(src, { recursive: true })
  for (const f of ['pago.ts', 'tarifas.ts', 'otro.ts']) writeFileSync(join(src, f), 'export const x = 1\n'.repeat(30))
  writeFileSync(join(store.workRoot(projectId), 'DESIGN.md'), 'Guía de diseño. '.repeat(60))
})

const primera = async (): Promise<void> => {
  plan = () => ({ reply: 'Va.', hiloTitle: 'Arreglar el pago', tasks: [task('Arreglar el pago')] })
  await sendMessage({ projectId, text: 'Arregla el botón de pagar de la tienda', filePaths: [] })
  await settled(1)
}

describe('no releer todo el proyecto', () => {
  it('con otro hilo usando la carpeta, el agente sigue su sesión en la copia aparte y también después', async () => {
    await primera()
    let soltar = (): void => {}
    hold.set('Escribir las ofertas', new Promise((r) => { soltar = r }))
    plan = () => ({ reply: 'Va.', hiloTitle: 'Escribir las ofertas', tasks: [task('Escribir las ofertas', { agent: 'claude' })] })
    await sendMessage({ projectId, text: 'Que Claude escriba las ofertas de enero', filePaths: [] })
    await until(() => seen.length === 2)
    plan = () => ({ reply: 'Va.', tasks: [task('Cambiar el color')] })
    await seguir('Arreglar el pago', 'ahora ponlo en azul en todas las pantallas')
    await until(() => seen.length === 3)
    expect(seen[2].cwd).toContain('aislado')
    expect(seen[2].resume).toBe('sesion-Arreglar el pago')
    expect(seen[2].prompt).toContain('usa rutas relativas a la actual')
    soltar()
    await settled(3)
    plan = () => ({ reply: 'Va.', tasks: [task('Cambiar la letra')] })
    await seguir('Arreglar el pago', 'y la letra más grande en el botón de pagar')
    await settled(4)
    expect(seen[3].cwd).not.toContain('aislado')
    expect(seen[3].resume).toBe('sesion-Arreglar el pago')
  }, 40_000)

  it('una sesión que nació en una copia aparte también se retoma', async () => {
    let soltar = (): void => {}
    hold.set('Escribir las ofertas', new Promise((r) => { soltar = r }))
    plan = () => ({ reply: 'Va.', hiloTitle: 'Escribir las ofertas', tasks: [task('Escribir las ofertas', { agent: 'claude' })] })
    await sendMessage({ projectId, text: 'Que Claude escriba las ofertas de enero', filePaths: [] })
    await until(() => seen.length === 1)
    plan = () => ({ reply: 'Va.', hiloTitle: 'Arreglar el pago', tasks: [task('Arreglar el pago')] })
    await sendMessage({ projectId, text: 'Arregla el botón de pagar de la tienda', filePaths: [] })
    await until(() => seen.length === 2)
    expect(seen[1].cwd).toContain('aislado')
    soltar()
    await settled(2)
    plan = () => ({ reply: 'Va.', tasks: [task('Cambiar el color')] })
    await seguir('Arreglar el pago', 'ahora ponlo en azul en todas las pantallas')
    await settled(3)
    expect(seen[2].resume).toBe('sesion-Arreglar el pago')
  }, 40_000)

  it('otro agente en el mismo hilo recibe los archivos que ya encontró el anterior', async () => {
    await primera()
    expect(seen[0].prompt).not.toContain('## Dónde mirar')
    expect(seen[0].prompt).toContain('No recorras ni leas el proyecto entero')
    plan = () => ({ reply: 'Va.', tasks: [task('Escribir los textos', { agent: 'claude' })] })
    await seguir('Arreglar el pago', 'que Claude escriba los textos de la pantalla')
    await settled(2)
    expect(seen[1].agent).toBe('claude')
    expect(seen[1].prompt).toContain('## Dónde mirar')
    expect(seen[1].prompt).toContain('«Arreglar el pago» (Codex): consultó `src/pago.ts`')
  }, 40_000)

  it('un hilo nuevo sobre lo mismo también los recibe; uno de otro tema, no', async () => {
    await primera()
    plan = () => ({ reply: 'Va.', hiloTitle: 'Revisar el botón', tasks: [task('Probar el pago con tarjeta', { agent: 'claude', description: 'Arreglar el pago cuando la tarjeta caduca' })] })
    await sendMessage({ projectId, text: 'El pago falla cuando la tarjeta caduca', filePaths: [] })
    await settled(2)
    expect(seen[1].prompt).toContain('`src/pago.ts`')
    plan = () => ({ reply: 'Va.', hiloTitle: 'Traducir la portada', tasks: [task('Traducir la portada al francés', { agent: 'claude' })] })
    await sendMessage({ projectId, text: 'Traduce la portada al francés', filePaths: [] })
    await settled(3)
    expect(seen[2].prompt).not.toContain('## Dónde mirar')
  }, 40_000)

  it('quien aconseja no recorre el proyecto, y lo que abre le llega a quien hace la tarea', async () => {
    plan = () => ({ reply: 'Va.', hiloTitle: 'Rehacer los precios', tasks: [task('Rehacer los precios', { difficulty: 'hard' })] })
    await sendMessage({ projectId, text: 'Rehaz el cálculo de los precios por país', filePaths: [] })
    await settled(1)
    expect(advice).toHaveLength(1)
    expect(advice[0]).toContain('No recorras el proyecto entero')
    expect(seen[0].prompt).toContain('(Claude): consultó `src/tarifas.ts`')
  }, 40_000)

  it('en una copia aparte, los archivos del proyecto que nadie tocó no salen como suyos', async () => {
    let soltar = (): void => {}
    let soltarPago = (): void => {}
    hold.set('Escribir las ofertas', new Promise((r) => { soltar = r }))
    hold.set('Arreglar el pago', new Promise((r) => { soltarPago = r }))
    plan = () => ({ reply: 'Va.', hiloTitle: 'Escribir las ofertas', tasks: [task('Escribir las ofertas', { agent: 'claude' })] })
    await sendMessage({ projectId, text: 'Que Claude escriba las ofertas de enero', filePaths: [] })
    await until(() => seen.length === 1)
    await new Promise((r) => setTimeout(r, 1100))
    plan = () => ({ reply: 'Va.', hiloTitle: 'Arreglar el pago', tasks: [task('Arreglar el pago')] })
    await sendMessage({ projectId, text: 'Arregla el botón de pagar de la tienda', filePaths: [] })
    await until(() => seen.length === 2)
    expect(seen[1].cwd).toContain('aislado')
    const id = basename(seen[1].cwd)
    writeFileSync(join(seen[1].cwd, 'NUEVO.md'), 'Informe del pago. '.repeat(60))
    const shown = (): string => JSON.stringify(getTaskTrace(id).filter((e) => e.kind === 'files'))
    await vi.waitFor(() => expect(shown()).toContain('NUEVO.md'), { timeout: 30_000, interval: 200 })
    expect(shown()).not.toContain('DESIGN.md')
    soltar()
    soltarPago()
    await settled(2)
  }, 60_000)
})
