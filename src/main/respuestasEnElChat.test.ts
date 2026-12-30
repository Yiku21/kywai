// @vitest-environment node
// Contestar escribiendo en el chat (25 dic 2026): la clave pegada va a su cuadro y no se queda en el historial, quien
// coordina ve qué pregunta cada hilo, y la tarjeta contestada por escrito se cierra.
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { ChatMessage } from '@shared/types'
import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { listConversations, newConversation } from './conversations'
import { hiloWaitsFor, openHilo } from './hilos'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox, openInbox } from './inbox'
import { __clearSecretAsksForChecks, setSecretStore } from './pedirSecreto'
import { setSecretEnvProvider } from './agents/secretScope'

const CLAVE = `sk-${'proj-'}Ab3dEf6hIj9kLm2nOp5q`
type Call = { mode: string; prompt: string; secrets?: Record<string, string> }
let calls: Call[] = []
let secretos: Record<string, string> = {}
let guarda: () => void = () => {}
let projectId = ''
let coordina: (prompt: string) => object | string = () => 'Vale.'
let trabaja: (c: Call) => string = () => 'Hecho.'

const cuadros = () => openInbox().filter((i) => i.kind === 'secret')
const mensajes = (): ChatMessage[] => store.snapshotProject(projectId).messages
const planes = (): Call[] => calls.filter((c) => c.mode === 'plan')
const hasta = async (ok: () => boolean): Promise<void> => {
  for (let i = 0; i < 600 && !ok(); i++) await new Promise((r) => setTimeout(r, 10))
  expect(ok()).toBe(true)
}
const quieto = (): Promise<void> => hasta(() => activeRunsFor(projectId).length === 0)
const pide = (text: string, extra: object = {}) => sendMessage({ projectId, text, filePaths: [], ...extra })
const tarea = (title: string) => ({ key: 'a', title, description: title, agent: 'codex', difficulty: 'medium', deliverable: 'text' })
/** Los archivos de kywai donde aparece este texto. */
function dondeSale(valor: string, dir = env.root): string[] {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n)
    return statSync(f).isDirectory() ? dondeSale(valor, f) : readFileSync(f, 'utf8').includes(valor) ? [f] : []
  })
}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'kywai-respuestas-'))
  vi.stubEnv('HOME', env.root)
  vi.stubEnv('USERPROFILE', env.root) // Windows: homedir() mira aquí, no en HOME.
  vi.stubEnv('KYWAI_CLOUD', '1')
  const cfg = loadConfig()
  cfg.orquestadorLee = true
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  setSecretEnvProvider(() => ({ ...secretos }))
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const c = { mode: o.mode ?? '', prompt: o.prompt, secrets: o.secrets }
      calls.push(c)
      const usage = { input: 1, output: 1 }
      if (c.mode !== 'plan') return { ok: true, text: trabaja(c), usage, sessionId: 's1' }
      const plan = coordina(o.prompt)
      return { ok: true, text: typeof plan === 'string' ? plan : o.prompt.includes('Responde solo «PLAN»') ? 'PLAN' : JSON.stringify(plan), usage, sessionId: 's1' }
    }
  })
  projectId = store.listProjects()[0]!.id
})
beforeEach(() => {
  calls = []
  secretos = {}
  guarda = () => {}
  trabaja = () => 'Hecho.'
  getConfig().hilos = false
  newConversation(projectId)
  setSecretStore({
    has: (_p, n) => n in secretos,
    save: (_p, i) => (guarda(), void (secretos[i.name] = i.value)),
    remove: (_p, n) => void delete secretos[n]
  })
})
afterAll(() => vi.unstubAllEnvs())

it('la clave pegada en el chat principal se guarda, se tapa, cierra el cuadro del hilo y el agente sigue', async () => {
  getConfig().hilos = true
  coordina = () => ({ reply: 'Voy.', tasks: [tarea('Leer contactos')] })
  trabaja = (c) => (c.secrets?.GHL_PIT ? 'Tienes 12.' : 'SECRETO: GHL_PIT — leer los contactos')
  await pide('lee mis contactos')
  await hasta(() => cuadros().length === 1 && mensajes().some((m) => m.secretAsk?.state === 'pending'))
  // Como en Claude: el cuadro del chat principal no repite la tarjeta del hilo.
  expect(mensajes().filter((m) => m.secretAsk).every((m) => !m.hilos?.length)).toBe(true)
  const antes = planes().length
  const { runId } = await pide(`aquí tienes: ${CLAVE}`, { clientMessageId: 'm1' })
  expect(secretos).toEqual({ GHL_PIT: CLAVE })
  await quieto()
  expect(cuadros()).toHaveLength(0)
  expect(mensajes().find((m) => m.secretAsk)!.secretAsk!.state).toBe('saved')
  expect(mensajes().find((m) => m.runId === runId && m.author.type === 'user')!.text).toBe('aquí tienes: [guardada como GHL_PIT]')
  expect(calls.filter((c) => c.mode !== 'plan' && c.secrets?.GHL_PIT === CLAVE).length).toBeGreaterThan(0)
  // Ni quien coordina ni ningún archivo la ven.
  expect(calls.some((c) => c.prompt.includes(CLAVE))).toBe(false)
  expect(planes().slice(antes).some((c) => c.prompt.includes('aquí tienes'))).toBe(false)
  store.flushAll()
  expect(dondeSale(CLAVE)).toEqual([])
  // Un reintento del mismo envío no la vuelve a mandar.
  expect(await pide(`aquí tienes: ${CLAVE}`, { clientMessageId: 'm1' })).toEqual({ runId })
}, 40_000)

it('si pide además otra cosa, sigue su camino sin la clave; y tras reiniciar kywai también se recoge', async () => {
  coordina = () => 'SECRETO: OPENAI_API_KEY — usar la API'
  await pide('usa la API de OpenAI')
  await hasta(() => cuadros().length === 1)
  __clearSecretAsksForChecks(true)
  coordina = () => 'Claro, te lo cuento.'
  calls = []
  await pide(`la clave es ${CLAVE}, y además dime qué modelos nuevos hay hoy`)
  await hasta(() => calls.length > 0)
  expect(secretos).toEqual({ OPENAI_API_KEY: CLAVE })
  expect(cuadros()).toHaveLength(0)
  expect(calls[0]!.prompt).toContain('la clave es [guardada como OPENAI_API_KEY], y además dime qué modelos nuevos hay hoy')
  for (const r of activeRunsFor(projectId)) (await import('./orchestrator')).cancelRun(r)
  await quieto()
}, 40_000)

it('con dos cuadros y sin decir cuál no adivina; con su nombre, sí. Si no se puede guardar, lo dice y no la enseña', async () => {
  const runs: string[] = []
  for (const n of ['DB_PASSWORD', 'GHL_PIT']) {
    coordina = () => `SECRETO: ${n} — conectar`
    runs.push((await pide(`conecta con ${n === 'GHL_PIT' ? 'GHL' : 'mi base'}`)).runId)
    await hasta(() => cuadros().some((c) => c.key?.endsWith(n)))
  }
  calls = []
  await pide(CLAVE)
  expect(secretos).toEqual({})
  expect(mensajes().at(-1)!.text).toContain('No sé qué clave va en cada cuadro')
  // El encargo que va con ella no se pierde aunque no se guarde.
  coordina = () => 'Voy con el logo.'
  await pide(`la clave de openai es ${CLAVE}, y además hazme un logo azul para la web`)
  await hasta(() => calls.some((c) => c.prompt.includes('hazme un logo azul')))
  expect(secretos).toEqual({})
  guarda = () => { throw new Error('valor no válido') }
  await pide('DB_PASSWORD=Perro2024!')
  expect(mensajes().at(-1)!.text).toContain('valor no válido')
  expect(mensajes().at(-2)!.text).toBe('DB_PASSWORD=[clave tapada]')
  expect(cuadros()).toHaveLength(2)
  guarda = () => {}
  await pide('DB_PASSWORD=Perro2024!')
  expect(secretos).toEqual({ DB_PASSWORD: 'Perro2024!' })
  await pide(CLAVE)
  expect(secretos).toEqual({ DB_PASSWORD: 'Perro2024!', GHL_PIT: CLAVE })
  await quieto()
  expect(mensajes().some((m) => m.text.includes(CLAVE) || m.text.includes('Perro2024'))).toBe(false)
  expect(planes().some((c) => c.prompt.includes(CLAVE) || c.prompt.includes('Perro2024'))).toBe(false)
}, 40_000)

it('con dos hilos esperando, quien coordina ve la pregunta de cada uno y manda la respuesta al suyo', async () => {
  getConfig().hilos = true
  const pregunta = (question: string, a: string, b: string) => ({ reply: 'Una duda.', tasks: [], questions: [{ question, options: [{ label: a }, { label: b }] }] })
  const principal = store.getProject(projectId).conversation!.id
  const abre = async (title: string, plan: object): Promise<string> => {
    coordina = () => plan
    const r = await openHilo({ projectId, title, brief: title, parentId: principal, by: 'usuario' }, (i) => sendMessage(i))
    await quieto()
    // El resumen de un hilo que no miras se guarda un momento después.
    await hasta(() => listConversations(projectId).find((c) => c.id === r.conversationId)!.hilo!.state === 'te_necesita')
    return r.conversationId
  }
  const logo = await abre('Hacer el logo', pregunta('¿De qué color lo quieres?', 'Azul', 'Rojo'))
  const web = await abre('Publicar la web', pregunta('¿En qué dominio la publico?', 'miweb.com', 'miweb.es'))
  expect(hiloWaitsFor(projectId, logo)).toBe('le pregunta «¿De qué color lo quieres?» (opciones: Azul / Rojo)')
  calls = []
  let enHilo = false
  coordina = (p) => (p.includes('## Hilos de este chat') && !enHilo ? ((enHilo = true), { reply: 'Se lo paso.', tasks: [], toHilo: [logo] }) : p.includes('Responde solo «PLAN»') ? 'PLAN' : { reply: 'Perfecto, azul.', tasks: [], answersCard: true })
  await pide('el azul')
  await quieto()
  const plan = planes().find((c) => c.prompt.includes('## Hilos de este chat'))!.prompt
  expect(plan).toContain(`${logo} «Hacer el logo» (espera al usuario: le pregunta «¿De qué color lo quieres?»`)
  expect(plan).toContain(`${web} «Publicar la web» (espera al usuario: le pregunta «¿En qué dominio la publico?»`)
  // La del logo queda contestada; la otra sigue esperando.
  await hasta(() => hiloWaitsFor(projectId, logo) === '')
  expect(hiloWaitsFor(projectId, web)).toContain('dominio')
  expect(listConversations(projectId).find((c) => c.id === web)!.hilo!.state).toBe('te_necesita')
}, 40_000)

it('la tarjeta se cierra si contestas escribiendo, y sigue abierta si solo preguntas algo sobre ella', async () => {
  coordina = () => ({ reply: 'Una duda.', tasks: [], questions: [{ question: '¿Qué base uso?', options: [{ label: 'Postgres' }, { label: 'SQLite' }] }] })
  await pide('haz la app')
  await quieto()
  const tarjeta = () => mensajes().find((m) => m.questions)!.questions!
  coordina = () => ({ reply: 'SQLite va en un archivo.', tasks: [] })
  await pide('¿cuál es la diferencia?')
  await quieto()
  expect(tarjeta().answered).toBeUndefined()

  newConversation(projectId)
  coordina = () => ({ reply: 'Una duda.', tasks: [], questions: [{ question: '¿Qué base uso?', options: [{ label: 'Postgres' }, { label: 'SQLite' }] }] })
  await pide('haz la app')
  await quieto()
  coordina = () => ({ reply: 'Voy con esa.', tasks: [tarea('Montar la base')], answersCard: true })
  await pide('la que sea más fácil de mover')
  await quieto()
  expect(calls.some((c) => c.prompt.includes('"answersCard"'))).toBe(true)
  expect(tarjeta().answered?.answers).toEqual([{ text: 'la que sea más fácil de mover' }])
  const id = mensajes().find((m) => m.questions)!.id
  expect(openInbox().some((i) => i.messageId === id)).toBe(false)
}, 40_000)

it('una clave escrita en la tarjeta no se queda en la respuesta, y «Responder» con una pregunta no la cierra', async () => {
  const run = await pideClave('OPENAI_API_KEY')
  coordina = () => ({ reply: 'Una duda.', tasks: [], questions: [{ question: '¿Qué base uso?', options: [{ label: 'Postgres' }, { label: 'SQLite' }] }] })
  await pide('haz la app')
  await hasta(() => mensajes().some((m) => m.questions))
  const tarjeta = () => mensajes().find((m) => m.questions)!
  await pide('miempresa2024')
  expect(secretos).toEqual({})
  await pide('¿qué es SQLite?', { replyTo: tarjeta().id })
  expect(tarjeta().questions!.answered).toBeUndefined()
  await pide('', { answers: { messageId: tarjeta().id, answers: [{ text: `Postgres, y la clave es ${CLAVE}` }] } })
  expect(secretos).toEqual({ OPENAI_API_KEY: CLAVE })
  expect(tarjeta().questions!.answered!.answers).toEqual([{ text: 'Postgres, y la clave es [guardada como OPENAI_API_KEY]' }])
  const { cancelRun } = await import('./orchestrator')
  for (const r of [run, ...activeRunsFor(projectId)]) cancelRun(r)
  await quieto()
  store.flushAll()
  expect(dondeSale(CLAVE)).toEqual([])
  expect(calls.some((c) => c.prompt.includes(CLAVE))).toBe(false)
}, 40_000)

/** Deja abierto el cuadro de esta clave. */
async function pideClave(name: string): Promise<string> {
  coordina = () => `SECRETO: ${name} — conectar`
  const { runId } = await pide(`conecta ${name}`)
  await hasta(() => cuadros().some((c) => c.key?.endsWith(name)))
  return runId
}
