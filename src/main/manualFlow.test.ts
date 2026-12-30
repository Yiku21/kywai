// @vitest-environment node
// «/manual» en el chat: empieza a grabar, cada mensaje del chat es un paso que hace un agente con el navegador de
// kywai (directo, con sus herramientas navegador_* y sin Hermes), y «/manual fin» entrega el documento.
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => env.root,
    getPath: () => env.root
  }
}))
// La ventana de kywai no existe en las pruebas: se hace como si estuviera abierta (salvo en la prueba que la cierra).
const win = vi.hoisted(() => ({ open: true }))
vi.mock('./browser', async (orig) => ({ ...(await orig<typeof import('./browser')>()), browserReady: () => win.open }))
// Sin Edge ni Chrome: la captura del final de cada paso solo sale donde hay uno, y la cuenta cambiaría de un equipo a otro.
vi.mock('playwright-core', () => ({ chromium: { launchPersistentContext: async () => { throw new Error('sin navegador') } } }))
// El PC del usuario con «Ratón y teclado»: apagado salvo en la prueba que lo enciende.
const pc = vi.hoisted(() => ({ on: false }))
// Sin navegador, como en el servidor de pruebas: en un equipo con Edge o Chrome saldría también el PDF.
vi.mock('./htmlShot', async (orig) => ({ ...(await orig<typeof import('./htmlShot')>()), htmlFileToPdf: async () => false }))
vi.mock('./computerControl', async (orig) => ({ ...(await orig<typeof import('./computerControl')>()), computerAvailable: () => pc.on }))
vi.mock('./quota', () => ({
  freshQuotaSnapshot: async () => ({}),
  latestQuotas: () => [],
  refreshQuotas: async () => [],
  recordUsage: () => {},
  setClaudeRateLimit: () => {}
}))

import { loadConfig } from './config'
import { currentConversationId } from './conversations'
import { activeManual, addStep, recordShot } from './manual'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { userInputTap } from './tapUsuario'

const calls: Array<{ prompt: string; agent: string }> = []
let quotaNext = false
let projectId = ''
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIGBgAJ/ID/ZZbeY4AAAAASUVORK5CYII=', 'base64')

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-manual-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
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
      calls.push({ prompt: o.prompt, agent: o.agent.id })
      if (quotaNext) {
        quotaNext = false
        return { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'quota', errorMessage: `${o.agent.name} alcanzó su límite de uso` }
      }
      return {
        ok: true,
        text: 'Pulsa «Ajustes», el engranaje de arriba a la derecha. Se abre el panel de ajustes.',
        usage: { input: 1, output: 1 }
      }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 300 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

const messages = () => store.snapshotProject(projectId).messages
const last = () => messages().at(-1)!
const session = () => activeManual(projectId, currentConversationId(projectId), store.workRoot(projectId))

describe('/manual en el chat', () => {
  it('«/manual» solo empieza a grabar y explica qué hacer', async () => {
    await sendMessage({ projectId, text: '/manual', filePaths: [] })
    expect(last().author.type).toBe('system')
    expect(last().text).toMatch(/^Grabando un manual nuevo/)
    expect(session()?.steps).toEqual([])
  })

  it('cada mensaje es un paso: va directo a un agente con el navegador de kywai', async () => {
    await sendMessage({ projectId, text: 'entra en Ajustes', filePaths: [] })
    const task = store.snapshotProject(projectId).tasks.at(-1)!
    expect(task.direct).toBe(true)
    expect(task.withBrowser).toBe(true)
    expect(['claude', 'codex']).toContain(task.agentId)
    await settle()
    expect(calls.at(-1)!.prompt).toContain('## Paso 1')
    expect(calls.at(-1)!.prompt).toContain('«entra en Ajustes»')
    expect(messages().some((m) => m.author.type === 'user' && m.text === 'entra en Ajustes')).toBe(true)
    expect(last().text).toMatch(/^Paso 1 guardado en el manual/)
    expect(session()?.steps[0].note).toBe('Pulsa «Ajustes», el engranaje de arriba a la derecha. Se abre el panel de ajustes.')
  })

  it('otras órdenes «/…» no son pasos', async () => {
    const before = session()!.steps.length
    await sendMessage({
      projectId,
      text: '/recuerda el cliente se llama Ana',
      filePaths: []
    })
    expect(session()!.steps.length).toBe(before)
  })

  it('sin capturas no termina; con ellas entrega el documento', async () => {
    await sendMessage({ projectId, text: '/manual fin', filePaths: [] })
    expect(last().text).toMatch(/aún no tiene capturas/)
    const s = session()!
    await recordShot(
      s,
      s.steps[0],
      {
        png: PNG,
        view: { w: 1280, h: 800 },
        box: { x: 1100, y: 20, w: 120, h: 36 },
        label: 'Ajustes',
        url: 'https://app.ejemplo.com/',
        title: 'Ejemplo'
      },
      { action: 'clic' }
    )
    await sendMessage({
      projectId,
      text: 'ya está, genera el manual con el título Entrar en Ajustes',
      filePaths: []
    })
    const done = last()
    expect(done.author.type).toBe('agent')
    expect(done.text).toMatch(/^Manual listo: «Entrar en Ajustes» \(1 paso, 1 captura con la marca/)
    const arts = store.snapshotProject(projectId).artifacts.filter((a) => done.artifactIds?.includes(a.id))
    expect(arts.map((a) => a.name)).toEqual(['entrar-en-ajustes.html', 'entrar-en-ajustes.md'])
    expect(done.text).toContain('Markdown')
    expect(existsSync(join(store.workRoot(projectId), arts[0].relPath))).toBe(true)
    expect(session()).toBeNull()
  })

  it('cancelar deja de grabar sin documento', async () => {
    await sendMessage({ projectId, text: '/manual', filePaths: [] })
    const s = session()!
    addStep(s, 'paso a mano')
    await sendMessage({ projectId, text: '/manual cancelar', filePaths: [] })
    expect(last().text).toMatch(/^Manual cancelado/)
    expect(session()).toBeNull()
    await sendMessage({ projectId, text: '/manual cancelar', filePaths: [] })
    expect(last().text).toBe('No hay ningún manual grabándose en este chat.')
  })

  it('se puede pedir con palabras y, si al agente se le acaba el límite, otro sigue con el mismo paso', async () => {
    const from = calls.length
    quotaNext = true
    await sendMessage({ projectId, text: 'guía paso a paso de cómo entrar en Ajustes', filePaths: [] })
    await settle()
    for (let i = 0; i < 300 && calls.length - from < 2; i++) await new Promise((r) => setTimeout(r, 10))
    await settle()
    const tried = calls.slice(from)
    expect(tried).toHaveLength(2)
    expect(tried[0].agent).not.toBe(tried[1].agent)
    expect(tried[1].prompt).toContain('## Paso 1')
    // Tu mensaje sale una sola vez: el relevo no lo repite.
    expect(messages().filter((m) => m.author.type === 'user' && m.text === 'guía paso a paso de cómo entrar en Ajustes')).toHaveLength(1)
    expect(messages().some((m) => /alcanzó su límite de uso\. Sigo con el paso 1 usando /.test(m.text))).toBe(true)
    expect(messages().some((m) => /Repítelo con otras palabras/.test(m.text))).toBe(false)
    expect(last().text).toMatch(/^Paso 1 guardado en el manual/)
    expect(session()!.steps.map((x) => x.n)).toEqual([1])
    expect(session()!.steps[0].failed).toBeUndefined()
    // Se acuerda de quién falló: el paso siguiente sigue con el relevo.
    await sendMessage({ projectId, text: 'pulsa Guardar', filePaths: [] })
    await settle()
    expect(calls.at(-1)!.agent).toBe(tried[1].agent)
  })

  it('sin la ventana de kywai ni el PC conectado lo dice antes, sin gastar un intento', async () => {
    const from = calls.length
    const steps = session()!.steps.length
    win.open = false
    try {
      await sendMessage({ projectId, text: 'pulsa Exportar', filePaths: [] })
    } finally {
      win.open = true
    }
    expect(calls.length).toBe(from)
    expect(session()!.steps.length).toBe(steps)
    expect(last().tone).toBe('error')
    expect(last().text).toMatch(/^Para grabar la guía, tus agentes necesitan el navegador de kywai o tu PC/)
  })

  it('sin la ventana de kywai pero con el PC conectado, el paso lo hace Claude manejando el PC', async () => {
    win.open = false
    pc.on = true
    try {
      await sendMessage({ projectId, text: 'abre Microsoft Teams', filePaths: [] })
      await settle()
    } finally {
      win.open = true
      pc.on = false
    }
    expect(calls.at(-1)!.agent).toBe('claude')
    expect(calls.at(-1)!.prompt).toContain('en SU PC')
    expect(calls.at(-1)!.prompt).toContain('«abre Microsoft Teams»')
    expect(session()!.mode).toBe('pc')
    expect(last().text).toMatch(/guardado en el manual/)
  })

  it('«/manual yo»: lo haces tú, ningún agente trabaja y lo que escribes en el chat explica el último paso', async () => {
    await sendMessage({ projectId, text: '/manual cancelar', filePaths: [] })
    const from = calls.length
    await sendMessage({ projectId, text: '/manual yo', filePaths: [] })
    const s = session()!
    expect(s.quien).toBe('yo')
    expect(userInputTap()).not.toBeNull()
    expect(last().text).toMatch(/^Grabando lo que haces en el navegador de kywai/)
    await sendMessage({ projectId, text: 'aquí todavía no hay nada', filePaths: [] })
    expect(last().text).toMatch(/^Aún no hay pasos/)
    const step = addStep(s, 'Haz clic en «Ajustes»')
    await recordShot(s, step, { png: PNG, view: { w: 1280, h: 800 }, url: 'https://app.ejemplo.com/', title: 'Ejemplo' }, { action: 'clic' })
    await sendMessage({ projectId, text: 'es el engranaje de arriba', filePaths: [] })
    expect(last().text).toBe('Añadido a la explicación del paso 1.')
    expect(session()!.steps[0].note).toContain('es el engranaje de arriba')
    expect(calls.length).toBe(from)
    await sendMessage({ projectId, text: '/manual cancelar', filePaths: [] })
    expect(userInputTap()).toBeNull()
    expect(session()).toBeNull()
  })
})
