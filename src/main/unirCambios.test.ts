// @vitest-environment node
// «Hazme una web» y al momento «que sea azul» (22 dic 2026): el cambio va con el trabajo que ya se pidió, también si
// aún se está preparando su plan, si el plan espera el visto bueno, si se está revisando o si vive en un hilo. Lo que es
// otra cosa abre su propio hilo.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { AppConfig } from '@shared/types'
import { liveHilos, withHilos } from '@shared/hilos'
import { loadConfig } from './config'
import { conversationView, currentConversationId, listConversations } from './conversations'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { resolveHilo } from './hilos'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

interface Gate {
  open: () => void
  wait: Promise<void>
}
const gate = (): Gate => {
  let open = (): void => {}
  const wait = new Promise<void>((r) => (open = r))
  return { open, wait }
}

let cfg: AppConfig
let projectId = ''
/** Lo que contesta quien coordina a cada encargo de plan: mira el encargo y puede tardar. */
let plan: (prompt: string) => Promise<string> | string
let verify: (prompt: string) => Promise<string> | string
/** Lo que hace el agente en su primera pasada (retomado, contesta enseguida). */
let work: () => Promise<void>
let plans: string[] = []
let tasksRun: { agent: string; prompt: string; resume?: string }[] = []
let verifies: string[] = []

const request = (prompt: string): string => prompt.split('## Petición del usuario\n')[1]?.split('\n')[0] ?? ''
const web = (extra: object = {}): string =>
  JSON.stringify({ reply: 'Claude la hace.', tasks: [{ key: 't1', title: 'Hacer la página web', description: 'Una web', agent: 'claude', difficulty: 'medium', deliverable: 'file' }], ...extra })
/** Quien coordina ve la tarea de la web en marcha y le suma el cambio; si no la ve, crea otra (lo que pasaba). */
const addOrDuplicate = (prompt: string): string => {
  const seq = /- #(\d+) «Hacer la página web»/.exec(prompt)?.[1]
  return seq ? JSON.stringify({ reply: 'Se lo digo a Claude.', tasks: [], addTo: [{ task: seq, text: 'que sea azul' }] }) : web()
}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-unir-'))
  cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 }, sessionId: `sesion-${o.agent.id}` })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) {
        plans.push(o.prompt)
        return ok(await plan(o.prompt))
      }
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) {
        verifies.push(o.prompt)
        return ok(await verify(o.prompt))
      }
      if (!o.prompt.includes('## Tu tarea:')) return ok('Listo.')
      tasksRun.push({ agent: o.agent.id, prompt: o.prompt, resume: o.resume })
      if (!o.resume) {
        await Promise.race([work(), new Promise<void>((r) => o.signal.addEventListener('abort', () => r()))])
        if (o.signal.aborted) return { ok: false, text: '', usage: { input: 1, output: 1 }, errorKind: 'cancelled', errorMessage: 'Cancelada', sessionId: 'sesion-claude' }
      }
      writeFileSync(join(o.cwd, 'index.html'), `<p>${tasksRun.length}</p>`)
      return ok('Hecha la web en index.html.')
    }
  })
})

let n = 0
beforeEach(() => {
  projectId = store.createProject(`Prueba ${++n}`).id
  cfg.planApproval = false
  cfg.soloEncargo = false
  cfg.hilos = false
  plans = []
  tasksRun = []
  verifies = []
  work = async () => {}
  plan = () => web()
  verify = () => 'CUMPLE'
})

const say = (text: string) => sendMessage({ projectId, text, filePaths: [] })
const until = (f: () => boolean) => vi.waitFor(() => { if (!f()) throw new Error('aún no') }, { timeout: 8000, interval: 10 })
const idle = () => until(() => activeRunsFor(projectId).length === 0)
/** El cambio ya se sumó (o cortó al agente, o lo pilló antes de empezar): ahora el agente puede acabar. */
const joined = async (working: Gate) => {
  await until(() => plans.length >= 2 && activeRunsFor(projectId).length === 1)
  working.open()
}
const chatTasks = (cid = currentConversationId(projectId)) => conversationView(projectId, cid).tasks

describe('un cambio va con el trabajo ya pedido', () => {
  it('escrito mientras se prepara el plan: espera a ver la tarea y se suma a ella, sin crear otra', async () => {
    const first = gate()
    const working = gate()
    work = () => working.wait
    plan = async (p) => {
      if (request(p).startsWith('hazme')) return first.wait.then(() => web())
      return addOrDuplicate(p)
    }
    await say('hazme una página web')
    await until(() => plans.length === 1)
    await say('y que sea de color azul')
    await new Promise((r) => setTimeout(r, 300))
    expect(plans).toHaveLength(1)
    first.open()
    await joined(working)
    await idle()
    expect(chatTasks().map((t) => [t.title, t.status])).toEqual([['Hacer la página web', 'done']])
    expect(tasksRun.at(-1)!.prompt).toContain('que sea azul')
    // Quien revisa y la tarea guardada ya llevan el cambio.
    expect(verifies.at(-1)).toContain('que sea azul')
    expect(chatTasks()[0].description).toContain('que sea azul')
    // Sabe de qué petición sale cada trabajo.
    expect(plans[1]).toContain('pidió: «hazme una página web»')
  })

  it('un encargo pequeño que iría directo a un agente también espera', async () => {
    cfg.soloEncargo = true
    const first = gate()
    const working = gate()
    work = () => working.wait
    plan = async (p) => (request(p).startsWith('hazme') ? first.wait.then(() => web()) : addOrDuplicate(p))
    await say('hazme una página web con menú, horarios y contacto')
    await until(() => plans.length === 1)
    await say('haz que el fondo sea de color azul claro')
    first.open()
    await joined(working)
    await idle()
    expect(chatTasks()).toHaveLength(1)
  })

  it('si el plan que se preparaba espera el visto bueno, son cambios a ese plan', async () => {
    cfg.planApproval = true
    const first = gate()
    plan = async (p) => (plans.length === 1 ? first.wait.then(() => web()) : web({ reply: 'La web, en azul.' }))
    await say('hazme una página web')
    await until(() => plans.length === 1)
    await say('y que sea de color azul')
    first.open()
    await idle()
    const props = conversationView(projectId, currentConversationId(projectId)).messages.flatMap((m) => (m.proposal ? [m.proposal] : []))
    expect(props.map((p) => p.status)).toEqual(['revised', 'pending'])
    expect(props[1].request).toContain('hazme una página web')
    expect(props[1].request).toContain('y que sea de color azul')
  })

  it('escrito mientras otro agente la revisa: no se pierde', async () => {
    const reviewing = gate()
    verify = () => (verifies.length === 1 ? reviewing.wait.then(() => 'CUMPLE') : 'CUMPLE')
    plan = (p) => (request(p).startsWith('hazme') ? web() : addOrDuplicate(p))
    await say('hazme una página web')
    await until(() => verifies.length === 1)
    await say('y que sea de color azul')
    await until(() => plans.length === 2)
    await until(() => activeRunsFor(projectId).length === 1)
    reviewing.open()
    await idle()
    expect(tasksRun).toHaveLength(2)
    expect(tasksRun[1].prompt).toContain('que sea azul')
    expect(chatTasks().map((t) => t.status)).toEqual(['done'])
  })

  it('si quien coordina lo planea como continuación del mismo agente, se suma igual', async () => {
    const working = gate()
    work = () => working.wait
    plan = (p) =>
      request(p).startsWith('hazme')
        ? web()
        : JSON.stringify({ reply: 'La cambia Claude.', tasks: [{ key: 't1', title: 'Cambiar el color', description: 'que sea azul', agent: 'claude', difficulty: 'medium', deliverable: 'file', continues: true }] })
    await say('hazme una página web')
    await until(() => tasksRun.length === 1)
    await say('y que sea de color azul')
    await idle()
    expect(chatTasks()).toHaveLength(1)
    expect(tasksRun.at(-1)!.prompt).toContain('que sea azul')
  })
})

describe('cada trabajo en su hilo, sin pedirlo', () => {
  const hilos = () => listConversations(projectId).filter((c) => c.hilo)
  const open = (title: string) => JSON.stringify({ reply: `Abro el hilo «${title}».`, tasks: [], hilos: [{ title, brief: `${title}: encargo` }] })

  it('el cambio llega al hilo que lleva la web y lo distinto abre otro', async () => {
    cfg.hilos = true
    const main = currentConversationId(projectId)
    const working = gate()
    work = () => working.wait
    plan = (p) => {
      const said = request(p)
      if (said === 'hazme una página web') return open('Hacer la página web')
      if (said === 'prepárame también un informe de ventas') return open('Preparar el informe de ventas')
      if (said.startsWith('Preparar el informe')) return JSON.stringify({ reply: 'Hecho el informe.', tasks: [] })
      if (said.startsWith('Hacer la página web')) return web()
      // El mismo mensaje, en el chat principal y ya dentro del hilo.
      if (p.includes('## Hilos de este chat')) return JSON.stringify({ reply: 'Va al hilo de la web.', tasks: [], toHilo: [hilos().find((h) => h.title.includes('web'))!.id] })
      return addOrDuplicate(p)
    }
    await say('hazme una página web')
    await until(() => tasksRun.length === 1)
    await say('prepárame también un informe de ventas')
    await until(() => hilos().length === 2)
    await say('y que sea de color azul')
    await idle()

    expect(hilos()).toHaveLength(2)
    const webHilo = hilos().find((h) => h.title.includes('web'))!
    expect(chatTasks(webHilo.id).map((t) => [t.title, t.status])).toEqual([['Hacer la página web', 'done']])
    expect(tasksRun.at(-1)!.prompt).toContain('que sea azul')
    expect(chatTasks(main)).toHaveLength(0)
    // Al chat principal vuelve un solo aviso de que la web terminó, y no antes de tiempo.
    await until(() => conversationView(projectId, main).messages.some((m) => m.hilos?.some((h) => h.done && h.conversationId === webHilo.id)))
    const done = conversationView(projectId, main).messages.filter((m) => m.hilos?.some((h) => h.done && h.conversationId === webHilo.id))
    expect(done.map((m) => m.hilos![0].done)).toEqual(['ok'])
  })

  it('un plan que espera el visto bueno dentro de un hilo avisa en el chat principal', async () => {
    cfg.hilos = true
    cfg.planApproval = true
    const main = currentConversationId(projectId)
    plan = (p) => (request(p) === 'hazme una página web' ? open('Hacer la página web') : web())
    await say('hazme una página web')
    await until(() => conversationView(projectId, main).messages.some((m) => m.hilos?.[0]?.done === 'espera'))
    await idle()
  })

  // 22 dic 2026: «no me ha creado ni un hilo […] donde se hace el trabajo son en los hilos apartes».
  const mainMessages = (cid: string) => conversationView(projectId, cid).messages

  it('aunque quien coordina no abra ninguno, el trabajo va a su hilo con el mismo plan, sin planificarlo otra vez', async () => {
    cfg.hilos = true
    const main = currentConversationId(projectId)
    plan = () => web({ hiloTitle: 'Montar la web de la panadería' })
    await say('hazme una página web')
    await until(() => mainMessages(main).some((m) => m.hilos?.[0]?.done === 'ok'))
    await idle()
    expect(hilos().map((h) => h.title)).toEqual(['Montar la web de la panadería'])
    expect(plans).toHaveLength(1)
    expect(tasksRun).toHaveLength(1)
    expect(chatTasks(main)).toHaveLength(0)
    expect(chatTasks(hilos()[0].id).map((t) => [t.title, t.status])).toEqual([['Hacer la página web', 'done']])
    expect(mainMessages(hilos()[0].id)[0].text).toBe('hazme una página web')
  })

  it('un encargo pequeño de un solo agente también, y quien lo hace sabe lo hablado antes', async () => {
    cfg.hilos = true
    cfg.soloEncargo = true
    const main = currentConversationId(projectId)
    plan = () => JSON.stringify({ reply: 'La marca es Trigo Dorado.', tasks: [] })
    await say('¿cómo se llamaba la marca de la que hablamos ayer?')
    await idle()
    await say('escribe un texto de bienvenida corto para la marca')
    await until(() => hilos().length === 1)
    await idle()
    expect(chatTasks(main)).toHaveLength(0)
    expect(tasksRun).toHaveLength(1)
    expect(tasksRun[0].prompt).toContain('La marca es Trigo Dorado.')
  })

  it('una pregunta se contesta en el chat principal, sin hilo', async () => {
    cfg.hilos = true
    const main = currentConversationId(projectId)
    plan = () => JSON.stringify({ reply: 'Sí, se puede.', tasks: [] })
    await say('¿se puede cambiar luego el dominio de la web?')
    await idle()
    expect(hilos()).toHaveLength(0)
    expect(mainMessages(main).at(-1)!.text).toContain('Sí, se puede.')
  })

  it('con los hilos apagados, el trabajo sigue en el chat', async () => {
    await say('hazme una página web')
    await idle()
    expect(hilos()).toHaveLength(0)
    expect(chatTasks()).toHaveLength(1)
  })

  it('«sí» bajo el aviso del hilo aprueba su plan; resolverlo lo quita de la lista', async () => {
    cfg.hilos = true
    cfg.planApproval = true
    const main = currentConversationId(projectId)
    plan = () => web()
    await say('hazme una página web')
    await until(() => mainMessages(main).at(-1)?.hilos?.[0]?.done === 'espera')
    expect(tasksRun).toHaveLength(0)
    await say('sí')
    await until(() => mainMessages(main).some((m) => m.hilos?.[0]?.done === 'ok'))
    await idle()
    expect(plans).toHaveLength(1)
    const [h] = hilos()
    expect(chatTasks(h.id).map((t) => t.status)).toEqual(['done'])
    resolveHilo(projectId, h.id, true)
    expect(liveHilos(listConversations(projectId))).toEqual([])
    expect(withHilos(listConversations(projectId)).some((x) => x.c.id === h.id)).toBe(false)
  })

  it('una tarea que otras esperan no se queda en el modelo local', async () => {
    const free = cfg.agents
    cfg.agents = [...free, { ...free[0], id: 'local', name: 'Local', provider: 'lmstudio', strengths: ['web'], plannerOnly: false } as (typeof free)[0]]
    const strong = cfg.agents.find((a) => a.id === 'claude')!
    const had = strong.strengths
    strong.strengths = ['web']
    plan = () =>
      JSON.stringify({
        reply: 'Va.',
        tasks: [
          { key: 'a', title: 'Definir los datos de la web', description: 'Los datos', agent: 'local', difficulty: 'medium', deliverable: 'text' },
          { key: 'b', title: 'Programar la web', description: 'Usa los datos', agent: 'codex', difficulty: 'medium', deliverable: 'file', dependsOn: ['a'] }
        ]
      })
    try {
      await say('hazme una página web')
      await idle()
      expect(tasksRun[0].agent).toBe('claude')
    } finally {
      cfg.agents = free
      strong.strengths = had
    }
  })
})
