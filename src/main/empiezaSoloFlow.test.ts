// @vitest-environment node
// kywai empieza sin esperar el visto bueno, pero pregunta antes de lo que no se deshace (24 dic 2026).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, approvePlan, asksBeforeIrreversible, sendMessage } from './orchestrator'
import { STALL_NOTICE } from './agents/spawn'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { actInbox, initInbox, openInbox } from './inbox'

const RULE = 'Antes de borrar archivos o datos del usuario, pagar, publicar'
const plan = JSON.stringify({ reply: 'Me pongo con ello.', tasks: [{ key: 'a', title: 'Avisar a los clientes', description: 'Manda el correo a la lista', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }] })
let projectId = ''
let works: Array<{ prompt: string; access?: string; agent?: string }> = []
let answers: string[] = []
let hang: (o: Parameters<NonNullable<Parameters<typeof __setBackendsForChecks>[0]['run']>>[0]) => Promise<never> | null = () => null

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-solo-'))
  const cfg = loadConfig()
  cfg.hilos = false
  // Quien eligió acceso completo y no revisar cada plan (de fábrica, una cuenta nueva empieza limitada: config.test.ts).
  cfg.agentAccess = 'full'
  cfg.planApproval = false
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
      let text = plan
      if (o.mode === 'work') {
        works.push({ prompt: o.prompt, access: o.access, agent: o.agent.id })
        const stuck = hang(o)
        if (stuck) return stuck
        text = answers.shift() ?? 'Hecho.'
      } else if (o.prompt.includes('Antes de nada decides cómo atender')) text = 'PLAN'
      else if (o.prompt.includes('El equipo ha terminado la petición del usuario')) text = 'Todo listo y comprobado.'
      return { ok: true, text, usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  works = []
  answers = []
})

const card = () => openInbox().find((i) => i.kind === 'permission')
const idle = () => vi.waitFor(() => expect(activeRunsFor(projectId).length).toBe(0), { timeout: 30_000, interval: 20 })
const ask = () => sendMessage({ projectId, text: 'Avisa a mis clientes por correo de que cerramos el lunes, prepara el texto y mándalo a la lista', filePaths: [] })

describe('empieza solo', () => {
  it('sin visto bueno a los planes no espera; al ir a enviar pregunta, sin «Permitir siempre», y sigue si dices que sí', async () => {
    expect(getConfig().planApproval).toBe(false)
    answers = ['PERMISO: enviar el correo «Cerramos el lunes» a los 40 clientes de la lista.']
    await ask()
    await vi.waitFor(() => expect(card()).toBeTruthy(), { timeout: 20_000, interval: 20 })
    expect(works).toHaveLength(1)
    expect(works[0].access).toBe('full')
    expect(works[0].prompt).toContain(RULE)
    expect(card()!.actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once'])
    await actInbox(card()!.id, 'perm-once')
    await idle()
    expect(works[1].prompt).toContain('## Permiso concedido')
  }, 60_000)

  it('si dices que no, no se envía ni se le pasa a otro', async () => {
    answers = ['PERMISO: enviar el correo a los 40 clientes.', 'BLOQUEADA: el usuario no permitió enviarlo; el texto queda preparado.']
    await ask()
    await vi.waitFor(() => expect(card()).toBeTruthy(), { timeout: 20_000, interval: 20 })
    await actInbox(card()!.id, 'perm-deny')
    await vi.waitFor(() => expect(works.length).toBeGreaterThan(1), { timeout: 20_000, interval: 20 })
    expect(works[1].prompt).toContain('## Permiso denegado')
    await idle()
    expect(works).toHaveLength(2)
  }, 60_000)

  it('en una rutina no vuelve a preguntar; con el plan aprobado sí (el visto bueno al plan no es el sí a enviar)', async () => {
    expect(asksBeforeIrreversible({ routine: 'r1' } as never)).toBe(false)
    expect(asksBeforeIrreversible({} as never)).toBe(true)
    getConfig().planApproval = true
    try {
      await ask()
      await idle()
      expect(works).toHaveLength(0)
      const m = store.snapshotProject(projectId).messages.filter((x) => x.proposal?.status === 'pending').at(-1)!
      await approvePlan(projectId, m.id)
      await vi.waitFor(() => expect(works).toHaveLength(1), { timeout: 20_000, interval: 20 })
      expect(works[0].prompt).toContain(RULE)
      await idle()
    } finally {
      getConfig().planApproval = false
    }
  }, 60_000)

  it('en una rutina el encargo dice que su sí ya vale y no le manda preguntar', async () => {
    await sendMessage({ projectId, text: 'Manda el informe semanal a mis clientes', filePaths: [] }, { routine: { id: 'r1', name: 'Informe del lunes' } })
    await vi.waitFor(() => expect(works).toHaveLength(1), { timeout: 20_000, interval: 20 })
    expect(works[0].prompt).toContain('Esto lo lanza una rutina que el usuario aprobó al crearla')
    expect(works[0].prompt).not.toContain(RULE)
    await idle()
    expect(card()).toBeUndefined()
  }, 60_000)

  it('«No estoy»: no espera el visto bueno, no le deja preguntar y le manda dejar preparado lo que no se deshace', async () => {
    getConfig().planApproval = true
    getConfig().noEstoy = true
    try {
      await ask()
      await vi.waitFor(() => expect(works).toHaveLength(1), { timeout: 20_000, interval: 20 })
      expect(works[0].prompt).toContain('El usuario NO está y no va a contestar')
      expect(works[0].prompt).toContain('El usuario no está: no borres archivos ni datos suyos')
      expect(works[0].prompt).not.toContain(RULE)
      await idle()
      expect(card()).toBeUndefined()
    } finally {
      getConfig().planApproval = false
      getConfig().noEstoy = undefined
    }
  }, 60_000)

  it('«Pasarlo a otro agente» corta al que está callado y lo hace el otro, aunque lo nombraras tú', async () => {
    let first = true
    hang = (o) => {
      if (!first) return null
      first = false
      o.onActivity?.(STALL_NOTICE, 'text')
      return new Promise((r) => o.signal!.addEventListener('abort', () => r({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'aborted', errorMessage: '' } as never)))
    }
    try {
      await sendMessage({ projectId, text: 'Que Codex prepare el texto para avisar a mis clientes de que cerramos el lunes por fiesta local', filePaths: [] })
      const stalled = () => openInbox().find((i) => i.kind === 'stalled')
      await vi.waitFor(() => expect(stalled()).toBeTruthy(), { timeout: 20_000, interval: 20 })
      await actInbox(stalled()!.id, 'stall-switch')
      await idle()
      expect(works.map((w) => w.agent)).toEqual(['codex', 'claude'])
    } finally {
      hang = () => null
    }
  }, 60_000)
})
