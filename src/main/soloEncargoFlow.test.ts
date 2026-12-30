// @vitest-environment node
// Encargo pequeño en el motor (soloEncargo.ts): la tarea de la prueba contra Codex va directa a un agente, sin plan del
// coordinador ni revisión de otro agente, y su encargo lleva el idioma del usuario y la regla de imágenes de verdad.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const GRANO_NORTE =
  'Crea una página web de una sola pantalla para una cafetería ficticia llamada Grano Norte: portada con titular, menú con 6 productos y precios, formulario de reserva que valide el correo, y que se vea bien en el móvil. Después escribe 3 publicaciones para Instagram que la promocionen, cada una con su texto y la idea de imagen. Entrégame los archivos listos para abrir.'

// Una sola pieza: desde el 15 dic 2026 la web de Grano Norte (varias secciones + 3 publicaciones) se reparte (Noa).
const CARTEL = 'Crea un cartel para la cafetería Grano Norte con una foto de una taza de café humeante, para poner en la puerta del local.'

const calls: { mode: string; agent: string; prompt: string }[] = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-solo-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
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
      calls.push({ mode: o.mode ?? '', agent: o.agent.id, prompt: o.prompt })
      if (o.mode === 'plan') return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      // El agente entrega de verdad: la web y las publicaciones en artifacts/.
      const dir = join(o.cwd, 'artifacts')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'index.html'), '<!doctype html><html lang="es"><body><h1>Grano Norte</h1></body></html>')
      writeFileSync(join(dir, 'instagram.md'), '# Publicaciones\n\n1. Hola')
      return { ok: true, text: 'Hecha la web en artifacts/index.html y las publicaciones en artifacts/instagram.md.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function ask(text: string): Promise<void> {
  calls.length = 0
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('encargo pequeño con un solo agente', () => {
  it('una sola pieza pequeña va a un agente, sin plan ni revisión', async () => {
    await ask(CARTEL)
    // Ninguna llamada de plan (ni triaje, ni plan, ni revisión en modo lectura): solo el trabajo. Si fue en un hilo, quien
    // coordina además escribe el aviso de que terminó (una respuesta corta, no un plan).
    expect(calls.filter((c) => c.mode === 'plan' && !c.prompt.includes('Escribe tú el aviso para el usuario'))).toEqual([])
    const work = calls.filter((c) => c.mode !== 'plan')
    expect(work).toHaveLength(1)
    expect(work[0].prompt).toContain('Idioma de lo que entregas: español')
    expect(work[0].prompt).not.toContain('generar_imagen')
    const said = store.snapshotProject(projectId).messages.find((m) => m.author.type === 'agent' && /lo hace solo/.test(m.text))
    expect(said?.text).toContain('una sola pieza pequeña')
    expect(said?.text).not.toContain('a fondo')
  }, 40_000)

  it('la web de Grano Norte, con varias partes, va al plan aunque no diga «a fondo» (15 dic 2026)', async () => {
    await ask(GRANO_NORTE)
    expect(calls.some((c) => c.mode === 'plan')).toBe(true)
  }, 40_000)

  it('«a fondo» sigue con el plan del coordinador', async () => {
    await ask(`${CARTEL} Hazlo a fondo.`)
    expect(calls.some((c) => c.mode === 'plan')).toBe(true)
  }, 40_000)

  it('apagado en la configuración, todo va al plan como antes', async () => {
    getConfig().soloEncargo = false
    try {
      await ask(CARTEL)
      expect(calls.some((c) => c.mode === 'plan')).toBe(true)
    } finally {
      getConfig().soloEncargo = undefined
    }
  }, 40_000)
})
