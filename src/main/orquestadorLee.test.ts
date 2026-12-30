// @vitest-environment node
// «El orquestador lee cada mensaje» (24 dic 2026): quien coordina, el que eligió el usuario, lee él cada mensaje y
// decide qué hacer. kywai no lo filtra antes por palabras: ni saludos fijos, ni encargo pequeño directo a otro agente,
// ni el Agente kywai contestando primero, ni reconocer «prueba los agentes» por cómo está escrito.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { coordinatorReads, loadConfig, mergeConfig } from './config'
import { KYWAI_AGENT } from '@shared/defaults'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { parsePlan } from './plan'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const TRIAGE = 'Responde solo «PLAN»'
const PLAN_ASK = '## Qué debes responder'
const PROBE = 'prueba de conexión de kywai'

const calls: { agent: string; prompt: string; mode: string }[] = []
let triage: (said: string) => string = () => 'PLAN'
let planReply = ''
let projectId = ''
let fromFactory: boolean | undefined

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-orquestador-lee-'))
  const cfg = loadConfig()
  fromFactory = cfg.orquestadorLee
  cfg.orquestadorLee = true
  cfg.hilos = false
  cfg.agents = [...cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined })), { ...KYWAI_AGENT }]
  cfg.plannerOrder = ['codex']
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
      const usage = { input: 1, output: 1 }
      if (o.prompt.includes(PROBE)) return { ok: true, text: 'OK', usage }
      if (o.mode === 'work') return { ok: true, text: 'Hecho.', usage }
      if (o.prompt.includes(TRIAGE)) return { ok: true, text: triage(o.prompt.split('## Mensaje del usuario').pop()?.trim() ?? ''), usage }
      if (o.prompt.includes(PLAN_ASK) && planReply) return { ok: true, text: planReply, usage }
      return { ok: true, text: '{"reply":"Vale.","tasks":[]}', usage }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  calls.length = 0
  triage = () => 'PLAN'
  planReply = ''
})

async function settle(): Promise<void> {
  await vi.waitFor(() => expect(calls.length).toBeGreaterThan(0), { timeout: 10_000, interval: 10 })
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

const lastAgentMessage = () => store.snapshotProject(projectId).messages.filter((m) => m.author.type === 'agent').at(-1)

describe('el orquestador lee cada mensaje', () => {
  it('es una regla del programa: viene encendido y ni el archivo de configuración lo apaga', () => {
    expect(fromFactory).toBeUndefined()
    expect(mergeConfig({ orquestadorLee: false }, tmpdir()).orquestadorLee).toBeUndefined()
    expect(coordinatorReads()).toBe(true)
  })

  it('un saludo lo lee y lo contesta quien coordina, no una frase fija de la app ni el Agente kywai', async () => {
    triage = () => '¡Buenas! Aquí estoy, ¿qué hacemos hoy?'
    await sendMessage({ projectId, text: 'hola', filePaths: [] })
    await settle()
    expect(calls.map((c) => c.agent)).toEqual(['codex'])
    expect(calls[0].prompt).toContain(TRIAGE)
    expect(lastAgentMessage()?.text).toBe('¡Buenas! Aquí estoy, ¿qué hacemos hoy?')
    expect(lastAgentMessage()?.author).toMatchObject({ agentId: 'codex' })
  })

  it('un encargo pequeño no va directo a otro agente: primero lo lee quien coordina y lo planifica él', async () => {
    planReply = JSON.stringify({ reply: 'Lo escribo yo.', tasks: [{ key: 't1', title: 'Correo de bienvenida', description: 'Escribe un correo corto de bienvenida para la tienda', agent: 'codex', own: true, difficulty: 'easy', deliverable: 'text' }] })
    await sendMessage({ projectId, text: 'escribe un correo corto de bienvenida para mi tienda', filePaths: [] })
    await settle()
    const planning = calls.filter((c) => c.mode === 'plan')
    expect(planning[0]).toMatchObject({ agent: 'codex' })
    expect(planning[0].prompt).toContain(TRIAGE)
    expect(planning.some((c) => c.prompt.includes(PLAN_ASK))).toBe(true)
    expect(calls.some((c) => c.agent === 'kywai')).toBe(false)
    // Quien coordina lee en su encargo que decide él si es «solo» o «sin revisión», diga como lo diga el usuario.
    expect(planning.find((c) => c.prompt.includes(PLAN_ASK))!.prompt).toContain('"solo" y "noReview"')
  })

  it('«¿mis agentes van bien?» no lo reconoce kywai por las palabras: quien coordina lanza «/probar» desde su plan', async () => {
    planReply = JSON.stringify({ reply: 'Pruebo a cada agente.', tasks: [], command: ['/probar'] })
    await sendMessage({ projectId, text: 'oye, ¿mis agentes van bien o alguno está caído?', filePaths: [] })
    await settle()
    for (let i = 0; i < 400 && !calls.some((c) => c.prompt.includes(PROBE)); i++) await new Promise((r) => setTimeout(r, 10))
    await settle()
    const first = calls.findIndex((c) => c.prompt.includes(PROBE))
    expect(first).toBeGreaterThan(0)
    // Antes de probar, quien coordina leyó el mensaje y lo planificó; su encargo le explica «/probar».
    expect(calls.slice(0, first).some((c) => c.prompt.includes(TRIAGE))).toBe(true)
    expect(calls.slice(0, first).find((c) => c.prompt.includes(PLAN_ASK))!.prompt).toContain('«/probar»')
  })

  it('la orden exacta «/probar» sigue siendo una acción de la app, sin gastar ningún modelo', async () => {
    await sendMessage({ projectId, text: '/probar', filePaths: [] })
    await settle()
    expect(calls.every((c) => c.prompt.includes(PROBE))).toBe(true)
  })
})

describe('lo sencillo no monta el plan del equipo (27 dic 2026)', () => {
  const plans = () => calls.filter((c) => c.prompt.includes(PLAN_ASK))

  it('«responde solo prueba ok»: una sola llamada corta, sin plan', async () => {
    triage = () => 'prueba ok'
    await sendMessage({ projectId, text: 'responde solo prueba ok', filePaths: [] })
    await settle()
    expect(calls).toHaveLength(1)
    // Lo que se paga en cada mensaje (eran 9 800 letras, sin contar la tabla de lo que se puede hacer aquí).
    expect(calls[0].prompt.length).toBeLessThan(8_000)
    expect(lastAgentMessage()?.text).toBe('prueba ok')
  })

  it('una sola pieza pequeña («DIRECTO») la hace un agente, sin plan ni revisión', async () => {
    triage = () => 'DIRECTO'
    await sendMessage({ projectId, text: 'crea un script que haga copia de la carpeta docs', filePaths: [] })
    await settle()
    expect(calls[0].prompt).toContain('Responde solo «DIRECTO»')
    expect(plans()).toEqual([])
    expect(calls.filter((c) => c.mode === 'work')).toHaveLength(1)
  })

  it('un encargo claro que cabe en un agente («UNO») va a él sin plan, con el título que le puso', async () => {
    triage = () => 'UNO: Arreglar el total del carrito'
    await sendMessage({ projectId, text: 'el total del carrito sale mal con dos descuentos, arréglalo', filePaths: [] })
    await settle()
    expect(calls.filter((c) => c.prompt.includes('"addTo"'))).toEqual([])
    const works = calls.filter((c) => c.mode === 'work')
    expect(works).toHaveLength(1)
    // Sin plan, pero lo comprueba otro agente, como siempre.
    expect(calls.some((c) => c.prompt.includes('VEREDICTO: CUMPLE'))).toBe(true)
    expect(works[0].prompt).toContain('Tu tarea: Arreglar el total del carrito')
  })

  it('con «Pedir plan» no se ofrece ir directo, y aunque lo diga se planifica', async () => {
    triage = () => 'DIRECTO'
    await sendMessage({ projectId, text: '/plan crea un script que haga copia de la carpeta docs', filePaths: [] })
    await settle()
    expect(calls[0].prompt).not.toContain('Responde solo «DIRECTO»')
    expect(plans().length).toBeGreaterThan(0)
  })
})

describe('lo que quien coordina lee en el mensaje va en su plan', () => {
  it('"solo" y "noReview" salen del plan, no de buscar palabras', () => {
    expect(parsePlan('{"reply":"x","tasks":[],"solo":true,"noReview":true}')).toMatchObject({ solo: true, noReview: true })
    const none = parsePlan('{"reply":"x","tasks":[]}')
    expect(none.solo).toBeUndefined()
    expect(none.noReview).toBeUndefined()
  })
})
