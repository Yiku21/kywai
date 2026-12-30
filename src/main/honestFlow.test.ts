// @vitest-environment node
// Estados honestos en el motor: el mensaje de quien coordina no da por hecho lo que acaba de empezar ni entrega lo que
// no lleva nada detrás. Si lo hace, sale con la marca «⏳», se le devuelve una vez, o lleva el aviso «⚠».
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]), Buffer.alloc(16)])

/** Lo que planifica quien coordina en cada intento (el último se repite). */
let plans: Record<string, unknown>[] = []
/** Lo que contesta la respuesta al momento (triaje); 'PLAN' la manda al plan. */
let quick = 'PLAN'
/** Lo que van contestando las consultas rápidas (MIRAR). */
let looks: string[] = []
/** Lo que se le encarga a quien trabaja de verdad. */
const worked: string[] = []
/** Lo que contesta el agente que hace cada tarea. */
let work = 'He revisado lo que pedías y está todo en orden.'
const planPrompts: string[] = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-honesto-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  // Estas pruebas miran el plan del coordinador: el encargo pequeño con un solo agente (soloEncargo.ts) va aparte.
  cfg.soloEncargo = false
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
      if (looks.length && o.prompt.includes('el texto del pie de la tienda') && !o.prompt.includes('MIRAR')) {
        worked.push(o.prompt)
        return { ok: true, text: looks.shift()!, usage: { input: 1, output: 1 } }
      }
      if (o.mode !== 'plan') return { ok: true, text: work, usage: { input: 1, output: 1 } }
      if (!o.prompt.includes('Responde ÚNICAMENTE con un objeto JSON')) return { ok: true, text: quick, usage: { input: 1, output: 1 } }
      const p = plans[Math.min(planPrompts.length, plans.length - 1)]
      planPrompts.push(o.prompt)
      return { ok: true, text: JSON.stringify(p), usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function ask(text: string, answers: typeof plans, fast = 'PLAN'): Promise<{ said: string; artifacts: number; last: string }> {
  planPrompts.length = 0
  plans = answers
  quick = fast
  const before = store.snapshotProject(projectId).messages.length
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  const mine = store
    .snapshotProject(projectId)
    .messages.slice(before)
    .filter((m) => m.author.type === 'agent' && m.author.agentId === 'claude')
  return { said: mine[0]?.text ?? '', artifacts: mine[0]?.artifactIds?.length ?? 0, last: mine.at(-1)?.text ?? '' }
}

const task = { key: 't1', title: 'Revisar el texto', description: 'Lee el texto y di si está bien', agent: 'codex', difficulty: 'medium', deliverable: 'text', acceptance: 'una respuesta' }

describe('estados honestos en el chat', () => {
  it('quien coordina dice «aquí tienes» y la tarea acaba de empezar: su mensaje lleva «⏳ Aún en marcha»', async () => {
    const out = await ask('prepara lo del logo para la portada', [{ reply: '¡Listo! Aquí tienes el vídeo del logo.', tasks: [task] }])
    expect(planPrompts).toHaveLength(1)
    expect(out.said).toContain('¡Listo! Aquí tienes el vídeo del logo.')
    expect(out.said).toContain('⏳ Aún en marcha: el equipo acaba de empezar (1 tarea)')
  })

  it('si dice que se pone con ello, el mensaje sale tal cual', async () => {
    const out = await ask('hazme un resumen del texto', [{ reply: 'Codex lo revisa y te cuento.', tasks: [task] }])
    expect(out.said).toBe('Codex lo revisa y te cuento.')
  })

  it('al momento dice «voy a lanzar un agente» y no lanza nada: se le devuelve y esta vez lo encarga', async () => {
    const out = await ask('mira si el texto de la portada está bien', [{ reply: 'Codex lo revisa.', tasks: [task] }], 'Ok, voy a lanzar un agente para eso.')
    expect(planPrompts).toHaveLength(1)
    expect(planPrompts[0]).toContain('Nadie está haciendo nada')
    expect(out.said).toBe('Codex lo revisa.')
    expect(store.snapshotProject(projectId).tasks.at(-1)?.title).toBe('Revisar el texto')
  })

  it('lo mismo con un plan sin tareas; si insiste, el mensaje dice que no hay nada en marcha', async () => {
    const fixed = await ask('revisa el texto de la portada', [{ reply: 'Voy a revisarlo ahora.', tasks: [] }, { reply: 'Codex lo revisa.', tasks: [task] }])
    expect(planPrompts).toHaveLength(2)
    expect(fixed.said).toBe('Codex lo revisa.')
    const stuck = await ask('revisa el texto del pie', [{ reply: 'Voy a revisarlo ahora.', tasks: [] }])
    expect(planPrompts).toHaveLength(2)
    expect(stuck.said).toContain('⚠ No hay ningún trabajo en marcha')
  })

  it('una consulta rápida que acaba diciendo que va a hacerlo pasa a tarea normal y se hace', async () => {
    worked.length = 0
    looks = ['He mirado el pie. Ahora voy a lanzar un agente para corregirlo.', 'Corregido: ya no hay faltas.']
    const out = await ask('mira el texto del pie de la tienda', [{ reply: 'x', tasks: [] }], 'MIRAR: el texto del pie de la tienda')
    expect(worked).toHaveLength(2)
    expect(out.last).toContain('Corregido')
    expect(store.snapshotProject(projectId).tasks.at(-1)?.quick).toBeFalsy()
  })

  it('una respuesta normal no se toca', async () => {
    const out = await ask('qué es un token', [{ reply: 'x', tasks: [] }], 'Te voy a explicar: es un trozo de texto.')
    expect(planPrompts).toHaveLength(0)
    expect(out.said).toBe('Te voy a explicar: es un trozo de texto.')
  })

  it('«aquí tienes la imagen» sin adjuntar ni encargar nada: se le devuelve y, al adjuntarla, sale con el archivo', async () => {
    mkdirSync(join(store.workRoot(projectId), 'artifacts'), { recursive: true })
    writeFileSync(join(store.workRoot(projectId), 'artifacts', 'perro.png'), PNG)
    const out = await ask('hazme otra versión del perro', [
      { reply: 'Aquí tienes otra versión de la imagen.', tasks: [] },
      { reply: 'Aquí la tienes.', tasks: [], files: ['artifacts/perro.png'] }
    ])
    expect(planPrompts).toHaveLength(2)
    expect(planPrompts[1]).toContain('## Comprobación de kywai sobre tu respuesta anterior')
    expect(planPrompts[1]).toContain('una imagen')
    expect(out.said).toBe('Aquí la tienes.')
    expect(out.artifacts).toBe(1)
  })

  it('si insiste, su mensaje sale con el aviso y no se le pregunta más', async () => {
    const out = await ask('hazme otra versión del gato', [{ reply: 'Aquí tienes otra versión de la imagen.', tasks: [] }])
    expect(planPrompts).toHaveLength(2)
    expect(out.said).toContain('⚠ En esta respuesta no hay nada adjunto ni ningún trabajo en marcha')
    expect(out.said).toContain('una imagen')
  })

  it('nombrar un archivo que existe es verdad: ni corrección ni aviso', async () => {
    const out = await ask('hazme saber dónde quedó el perro', [{ reply: 'La imagen está en `artifacts/perro.png`.', tasks: [] }])
    expect(planPrompts).toHaveLength(1)
    expect(out.said).toBe('La imagen está en `artifacts/perro.png`.')
  })

  it('el resumen final dice arriba cuántas tareas no salieron bien', async () => {
    work = 'Aquí tienes el vídeo con la animación.'
    const out = await ask('prepara las dos piezas de la campaña', [{ reply: 'Codex prepara las dos piezas.', tasks: [task, { ...task, key: 't2', title: 'Segunda pieza' }] }])
    work = 'He revisado lo que pedías y está todo en orden.'
    expect(out.last).toContain('⚠ 2 de 2 tareas no salieron bien del todo')
    expect(out.last).toContain('falta lo que dijo entregar')
  })

  it('la respuesta al momento que dice «aquí tienes» no sale: pasa al plan, que sí puede hacerlo y adjuntarlo', async () => {
    const out = await ask('¿y el del gato qué tal quedó?', [{ reply: 'Del gato no hay ninguna imagen todavía: dime cómo la quieres y la encargo.', tasks: [] }], 'Aquí tienes la imagen del gato.')
    expect(planPrompts).toHaveLength(1)
    expect(out.said).toBe('Del gato no hay ninguna imagen todavía: dime cómo la quieres y la encargo.')
  })

  it('ni la que nombra un archivo que no existe: pasa al plan con la corrección de kywai', async () => {
    const out = await ask('¿y el del loro dónde quedó?', [{ reply: 'Del loro no hay ninguna imagen todavía: dime cómo la quieres y la encargo.', tasks: [] }], 'La imagen del loro está en `artifacts/loro.png`.')
    expect(planPrompts).toHaveLength(1)
    expect(planPrompts[0]).toContain('## Comprobación de kywai sobre tu respuesta anterior')
    expect(planPrompts[0]).toContain('«artifacts/loro.png»: no existe en el proyecto')
    expect(out.said).toBe('Del loro no hay ninguna imagen todavía: dime cómo la quieres y la encargo.')
  })

  it('«no te he entendido, repítemelo» no sale en el chat: lo deduce quien coordina con la conversación', async () => {
    const no = 'No te he entendido. ¿Puedes repetírmelo en una frase corta?'
    const good = 'Entiendo que no quieres poner una clave de Claude: puedes entrar con tu suscripción.'
    const out = await ask('Si no quisiera ponerle una API de Cloud,', [{ reply: good, tasks: [] }], no)
    expect(planPrompts).toHaveLength(1)
    expect(planPrompts[0]).toContain('No pidas que lo repita')
    expect(out.said).toBe(good)
    expect(store.snapshotProject(projectId).messages.some((m) => m.text === no)).toBe(false)
  })

  it('pero sí sale si es justo lo que el usuario pidió traducir', async () => {
    const out = await ask("tradúceme esto: I didn't understand you", [{ reply: 'x', tasks: [] }], 'No te he entendido.')
    expect(planPrompts).toHaveLength(0)
    expect(out.said).toBe('No te he entendido.')
  })
})
