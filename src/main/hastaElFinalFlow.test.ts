// @vitest-environment node
// Hasta cumplirlo (24 dic 2026): una tarea bloqueada prueba otro camino, un fallo se replanifica y, con todo hecho,
// quien coordina sigue si lo pedido aún no está conseguido. Siempre con tope.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, approvePlan, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox, openInbox } from './inbox'

const task = (title: string, agent = 'claude') => ({ key: title, title, description: `Haz ${title}`, agent, difficulty: 'medium', dependsOn: [], deliverable: 'text' })
const plan = (...tasks: ReturnType<typeof task>[]): string => JSON.stringify({ reply: 'Me pongo con ello.', tasks })
const isTriage = (p: string): boolean => p.includes('Antes de nada decides cómo atender')
const isFinal = (p: string): boolean => p.includes('El equipo ha terminado la petición del usuario')

let projectId = ''
let calls: Array<{ agent: string; mode: string; prompt: string }> = []
let work: (agent: string, prompt: string) => string = () => 'Hecho.'
let plans: (prompt: string) => string = () => ''
let final: () => string = () => 'Todo listo y comprobado, ya lo puedes usar.'
let judge: (prompt: string) => string = () => 'USUARIO'
const isJudge = (p: string): boolean => p.includes('Responde solo «USUARIO» o «EQUIPO»')

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-final-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude' || a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ agent: o.agent.id, mode: o.mode, prompt: o.prompt })
      const text = o.mode === 'work' ? work(o.agent.id, o.prompt) : isJudge(o.prompt) ? judge(o.prompt) : isTriage(o.prompt) ? 'PLAN' : isFinal(o.prompt) ? final() : plans(o.prompt)
      return { ok: true, text, usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  calls = []
  getConfig().agentAccess = 'full'
  getConfig().planApproval = false
  final = () => 'Todo listo y comprobado, ya lo puedes usar.'
})

const chatFrom = (n: number): string => store.snapshotProject(projectId).messages.slice(n).filter((m) => m.author.type !== 'user').map((m) => m.text).join('\n')
const blockedCards = () => openInbox().filter((i) => i.kind === 'blocked')
const works = (): typeof calls => calls.filter((c) => c.mode === 'work')
const idle = async (): Promise<void> => {
  await vi.waitFor(() => expect(calls.length).toBeGreaterThan(0), { timeout: 20_000, interval: 20 })
  await vi.waitFor(() => expect(activeRunsFor(projectId).length).toBe(0), { timeout: 30_000, interval: 20 })
}
async function ask(text: string): Promise<string> {
  const n = store.snapshotProject(projectId).messages.length
  await sendMessage({ projectId, text, filePaths: [] })
  await idle()
  return chatFrom(n)
}

describe('hasta cumplirlo', () => {
  it('«BLOQUEADA» por algo que puede resolver: prueba otro camino antes de rendirse y no te pregunta', async () => {
    plans = () => plan(task('Convertir el vídeo'))
    work = (_a, p) => (p.includes('Te diste por bloqueado') ? 'Convertido con otra herramienta.' : 'BLOQUEADA: no hay paquete para este sistema.')
    const chat = await ask('convierte este vídeo a mp4')
    expect(works().map((c) => c.agent)).toHaveLength(2)
    expect(works()[0].agent).toBe(works()[1].agent)
    expect(chat).toContain('Convertido con otra herramienta')
    expect(blockedCards()).toHaveLength(0)
  }, 60_000)

  it('si falta algo que solo tienes tú, no insiste con el mismo agente', async () => {
    plans = () => plan(task('Entrar en la API'))
    work = () => 'BLOQUEADA: me falta la clave de la API.'
    await ask('conecta con la API')
    expect(works().some((c) => c.prompt.includes('Te diste por bloqueado'))).toBe(false)
    expect(blockedCards()).toHaveLength(1)
  }, 60_000)

  it('si nadie puede, busca otro plan dos veces como mucho y entonces lo dice', async () => {
    const before = blockedCards().length
    plans = () => plan(task('Montar el servidor'))
    work = () => 'BLOQUEADA: la descarga da error 404.'
    await ask('monta el servidor')
    expect(calls.filter((c) => c.prompt.includes('## Lo que ya se intentó y falló') && c.mode !== 'work').length).toBeGreaterThanOrEqual(1)
    expect(works().length).toBeLessThanOrEqual(9)
    // Las tarjetas de los intentos anteriores se retiran: queda una sola.
    expect(blockedCards().length - before).toBe(1)
  }, 60_000)

  it('todo hecho pero sin conseguir: sigue con lo que falta y luego cierra', async () => {
    let n = 0
    final = () => (++n === 1 ? 'FALTA: solo hay un informe, falta instalarlo' : 'Instalado y funcionando, ya lo puedes abrir.')
    plans = (p) => (p.includes('## Lo que falta para cumplir') ? plan(task('Instalarlo')) : plan(task('Mirar opciones'), task('Comparar opciones')))
    work = () => 'Hecho.'
    const chat = await ask('quiero tener un gestor de notas en este equipo')
    expect(works()).toHaveLength(3)
    expect(chat).toContain('Instalado y funcionando')
    expect(chat).not.toContain('FALTA:')
  }, 60_000)

  it('con tope: si siempre falta algo, para y dice qué', async () => {
    final = () => 'FALTA: probarlo en el equipo'
    plans = () => plan(task('Paso A'), task('Paso B'))
    work = () => 'Hecho.'
    const chat = await ask('prepara el equipo entero')
    expect(works()).toHaveLength(6)
    expect(chat).toContain('Aún falta: probarlo en el equipo.')
  }, 60_000)

  it('con tu visto bueno dado, seguir hasta el final no vuelve a pedirlo', async () => {
    getConfig().planApproval = true
    let n = 0
    final = () => (++n === 1 ? 'FALTA: instalarlo' : 'Instalado y funcionando, ya lo puedes abrir.')
    plans = (p) => (p.includes('## Lo que falta para cumplir') ? plan(task('Instalar el lector')) : plan(task('Elegir lector'), task('Probar lector')))
    work = () => 'Hecho.'
    const at = store.snapshotProject(projectId).messages.length
    await sendMessage({ projectId, text: 'pon un lector de libros en este equipo', filePaths: [] })
    const mine = () => store.snapshotProject(projectId).messages.slice(at)
    await vi.waitFor(() => expect(mine().some((m) => m.proposal?.status === 'pending')).toBe(true), { timeout: 20_000, interval: 20 })
    expect(works()).toHaveLength(0)
    await approvePlan(projectId, mine().find((m) => m.proposal)!.id)
    await vi.waitFor(() => expect(chatFrom(at)).toContain('Instalado y funcionando'), { timeout: 30_000, interval: 20 })
    expect(mine().filter((m) => m.proposal)).toHaveLength(1)
    expect(works()).toHaveLength(3)
  }, 60_000)

  describe('con «El orquestador lee cada mensaje»: el bloqueo lo lee quien coordina, sin lista de palabras', () => {
    beforeAll(() => {
      getConfig().orquestadorLee = true
    })
    afterAll(() => {
      getConfig().orquestadorLee = false
    })

    it('dice «clave» pero quien coordina ve que el equipo puede: prueba otro camino', async () => {
      const before = blockedCards().length
      judge = () => 'EQUIPO'
      plans = () => plan(task('Leer el archivo'))
      work = (_a, p) => (p.includes('Te diste por bloqueado') ? 'Leído con otra herramienta.' : 'BLOQUEADA: el archivo tiene una clave de formato que no reconozco.')
      const chat = await ask('lee este archivo raro')
      expect(calls.some((c) => isJudge(c.prompt))).toBe(true)
      expect(works().some((c) => c.prompt.includes('Te diste por bloqueado'))).toBe(true)
      expect(chat).toContain('Leído con otra herramienta')
      expect(blockedCards().length - before).toBe(0)
    }, 60_000)

    it('no dice ninguna palabra de la lista pero quien coordina ve que es tuyo: te lo pregunta', async () => {
      const before = blockedCards().length
      judge = () => 'USUARIO'
      plans = () => plan(task('Publicar la ficha'))
      work = () => 'BLOQUEADA: necesito saber en qué tienda la quieres.'
      await ask('publica la ficha del producto')
      expect(works().some((c) => c.prompt.includes('Te diste por bloqueado'))).toBe(false)
      expect(blockedCards().length - before).toBe(1)
    }, 60_000)
  })
})
