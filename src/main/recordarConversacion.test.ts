// @vitest-environment node
// «Le pide una cosa, siguen hablando y al rato le pide otra relacionada y dice que no tiene información» (24 dic
// 2026). El trabajo se hace en hilos y al chat solo volvía una línea; los avisos y el recorte se comían lo demás.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { AppConfig, ChatMessage } from '@shared/types'
import { loadConfig } from './config'
import { inConversation, listConversations, patchHilo } from './conversations'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { resolveHilo } from './hilos'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

let cfg: AppConfig
let projectId = ''
let triage: (prompt: string) => string
let result = ''
/** Lo que contesta al planificar la vez `k`; vacío, el plan de siempre. */
let planReply: (k: number) => string = () => ''
let triages: string[] = []
let plans: string[] = []
let tasksRun: string[] = []

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-recordar-'))
  cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planReview = false
  cfg.planApproval = false
  cfg.hilos = true
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 }, sessionId: `sesion-${o.agent.id}` })
      if (o.prompt.includes('Antes de nada decides cómo atender')) {
        triages.push(o.prompt)
        return ok(triage(o.prompt))
      }
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) {
        plans.push(o.prompt)
        const own = planReply(plans.length)
        if (own) return ok(own)
        return ok(JSON.stringify({ reply: 'Claude lo hace.', hiloTitle: `Trabajo ${plans.length}`, tasks: [{ key: 't1', title: `Parte ${plans.length}`, description: 'Hazlo', agent: 'claude', difficulty: 'medium', deliverable: 'file' }] }))
      }
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      if (!o.prompt.includes('## Tu tarea:')) return ok('Listo.')
      tasksRun.push(o.prompt)
      writeFileSync(join(o.cwd, `salida-${tasksRun.length}.md`), 'x')
      return ok(result)
    }
  })
})

let n = 0
beforeEach(() => {
  projectId = store.createProject(`Recordar ${++n}`).id
  triages = []
  plans = []
  tasksRun = []
  triage = () => 'PLAN'
  planReply = () => ''
  result = `Busqué proveedores de velas para la tienda. ${'Comparé precios, plazos y opiniones de cada uno. '.repeat(8)}El elegido es Cerería Molina, a 4,35 € la unidad.`
})

const say = (text: string) => sendMessage({ projectId, text, filePaths: [] })
const idle = () => vi.waitFor(() => { if (activeRunsFor(projectId).length) throw new Error('aún no') }, { timeout: 8000, interval: 10 })
const hilo = () => listConversations(projectId).find((c) => c.hilo)!
const put = (m: Partial<ChatMessage> & { text: string }): void => {
  n++
  store.getProject(projectId).messages.push({ id: `puesto-${n}`, projectId, author: { type: 'user' }, createdAt: Date.now(), ...m })
}

describe('kywai recuerda lo que se habló', () => {
  it('lo que el equipo hizo en un hilo se sabe en el chat principal, al contestar y al planificar', async () => {
    await say('Busca un proveedor de velas para la tienda')
    await idle()
    expect(hilo()).toBeDefined()
    triage = () => 'PLAN'
    await say('Prepara el pedido a ese proveedor')
    await idle()
    expect(triages.at(-1)).toContain('Cerería Molina, a 4,35 €')
    expect(plans.at(-1)).toContain('Cerería Molina, a 4,35 €')
    // Y quien hace el trabajo nuevo, en su propio hilo, también lo tiene.
    expect(tasksRun).toHaveLength(2)
    expect(tasksRun[1]).toContain('Cerería Molina, a 4,35 €')
  })

  it('lo hablado dentro del hilo también, aunque ya esté resuelto', async () => {
    await say('Busca un proveedor de velas para la tienda')
    await idle()
    const id = hilo().id
    triage = () => 'De acuerdo, las pedimos con aroma a jazmín.'
    await inConversation(projectId, id, () => say('Las quiero con aroma a jazmín'))
    await idle()
    resolveHilo(projectId, id, true)
    await say('¿Qué aroma te dije?')
    await idle()
    expect(triages.at(-1)).toContain('Las quiero con aroma a jazmín')
  })

  // 29 dic 2026: el hilo ya había subido su rama y abierto el PR, y en el chat principal contestó que no.
  it('la rama y el PR de un hilo se saben en el chat principal, al contestar y al planificar', async () => {
    await say('Arregla el botón de hablar')
    await idle()
    const url = 'https://github.com/ejemplo/tienda/pull/75'
    patchHilo(projectId, hilo().id, (h) => ({ ...h, branch: 'kywai/hilo-arreglar-boton', prUrl: url }))
    await say('¿Lo pudiste subir a GitHub?')
    await idle()
    for (const p of [triages.at(-1), plans.at(-1)]) {
      expect(p).toContain('kywai/hilo-arreglar-boton')
      expect(p).toContain(url)
    }
  })

  it('«no tengo terminal ni GitHub» no llega al usuario: se planifica y lo hace un agente', async () => {
    triage = () => 'No he podido subir la rama: en esta sesión no tengo herramienta para ejecutar comandos de terminal (git) ni para usar GitHub.'
    await say('Sí, sube la rama con el pull request en borrador, pero no publiques la versión todavía.')
    await idle()
    expect(plans).toHaveLength(1)
    expect(tasksRun).toHaveLength(1)
    expect(store.getProject(projectId).messages.some((m) => m.text.includes('no tengo herramienta'))).toBe(false)
  })

  it('si al planificar insiste en que no tiene terminal, se le pide una vez que lo encargue', async () => {
    planReply = (k) => (k === 1 ? JSON.stringify({ reply: 'No tengo acceso a la terminal ni a GitHub en esta sesión.', tasks: [] }) : '')
    await say('Sube la rama con el pull request en borrador')
    await idle()
    expect(plans).toHaveLength(2)
    expect(plans[1]).toContain('los agentes del equipo sí')
    expect(tasksRun).toHaveLength(1)
  })

  it('lo que se dice en el chat principal después de abrir el hilo se sabe dentro de él', async () => {
    await say('Busca un proveedor de velas para la tienda')
    await idle()
    triage = () => 'Entendido.'
    await say('El presupuesto máximo son 900 euros')
    await idle()
    await inConversation(projectId, hilo().id, () => say('¿Cabe en lo que te dije?'))
    await idle()
    expect(triages.at(-1)).toContain('El presupuesto máximo son 900 euros')
  })

  it('los avisos de la app no echan fuera lo que se habló hace cuatro mensajes', async () => {
    triage = () => 'Vale.'
    const detail = `${'Es para la campaña de primavera, con calma y sin prisas. '.repeat(8)}El código es LAVANDA-27.`
    put({ text: detail })
    for (let i = 0; i < 14; i++) put({ text: `Aviso número ${i}`, author: { type: 'system' } })
    put({ text: 'Gracias' })
    await say('¿Cuál era el código?')
    await idle()
    expect(triages.at(-1)).toContain('LAVANDA-27')
  })

  it('una respuesta larga reciente llega entera, no solo su principio', async () => {
    triage = () => 'Vale.'
    put({ text: 'Dame diez ideas de nombre' })
    put({ text: `${'Una idea con su explicación detallada. '.repeat(70)}\n10. Luz de Abril`, author: { type: 'agent', agentId: 'claude' } })
    put({ text: 'Me gustan' })
    put({ text: '¡Genial!', author: { type: 'agent', agentId: 'claude' } })
    await say('Quédate con la décima')
    await idle()
    expect(triages.at(-1)).toContain('10. Luz de Abril')
  })

  it('un archivo mandado sin texto, y su nombre, siguen en la conversación', async () => {
    triage = () => 'Vale.'
    put({ text: '', attachments: [{ id: 'a1', name: 'tarifas-2027.pdf', relPath: 'adjuntos/tarifas-2027.pdf', mime: 'application/pdf', size: 10 }] })
    await say('¿Qué te mandé antes?')
    await idle()
    expect(triages.at(-1)).toContain('tarifas-2027.pdf')
  })

  it('la conversación por voz cuenta como hablada: no se pierde al alargarse el chat', async () => {
    triage = () => 'Vale.'
    put({ text: 'Conversación por voz\nTú: la entrega es en Toledo', author: { type: 'system' }, liveTranscript: { lines: [{ id: 'l1', who: 'user', text: 'la entrega es en Toledo' }] } as unknown as ChatMessage['liveTranscript'] })
    for (let i = 0; i < 14; i++) put({ text: `Sigue ${i}` })
    await say('¿Dónde era la entrega?')
    await idle()
    expect(triages.at(-1)).toContain('Toledo')
  })
})
