// @vitest-environment node
// Las acciones que pide quien coordina se comprueban antes de contestar: lo que no vale se le devuelve una vez y, si
// insiste, no se hace y el mensaje lo dice (planActions.ts).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __resetHealthLogForChecks, healthReport, initHealthLog } from './healthLog'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

/** Lo que contesta quien coordina, por orden; la última respuesta se repite si se le vuelve a preguntar. */
let replies: string[] = []
/** Los encargos que recibió quien coordina por el último mensaje. */
let asked: string[] = []
let projectId = ''
let workspace = ''

/** Así empieza el encargo del plan completo (el del triaje y el de «pásalo al formato» son otros). */
const PLAN = 'Ahora SOLO tienes que planificar'

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-acciones-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  // Estas pruebas miran el plan del coordinador: el encargo pequeño con un solo agente (soloEncargo.ts) va aparte.
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  workspace = cfg.workspaceRoot
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      // Quien coordina lee primero el mensaje (triaje) y, como todo aquí es trabajo, lo planifica.
      if (o.prompt.includes('Responde solo «PLAN»')) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      if (!o.prompt.includes(PLAN)) return { ok: true, text: 'no es un guion', usage: { input: 1, output: 1 } }
      asked.push(o.prompt)
      return { ok: true, text: replies.length > 1 ? replies.shift()! : replies[0], usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  asked = []
  __resetHealthLogForChecks()
  // El registro se guarda en disco al rato: en un equipo lento la prueba anterior ya lo había escrito y se sumaba.
  rmSync(join(workspace, 'health-log.json'), { force: true })
  initHealthLog(workspace)
})

const messages = (): string[] => store.snapshotProject(projectId).messages.filter((m) => m.author.type === 'agent').map((m) => m.text)
const launched = (): string[] => store.snapshotProject(projectId).messages.filter((m) => m.launchedBy).map((m) => m.text)
const planHealth = (): { ok: number; failed: number } => {
  const f = healthReport().functions.find((x) => x.fn === 'plan')
  return { ok: f?.ok ?? 0, failed: f?.failed ?? 0 }
}

/**
 * Manda el mensaje y espera a que haya salido el texto esperado y la conversación deje de trabajar. Los mensajes
 * llevan una palabra de «hacer» (routeMessage) para ir al plan completo y no a la respuesta al momento.
 */
async function pedir(text: string, sale: string): Promise<string> {
  await sendMessage({ projectId, text, filePaths: [] })
  await vi.waitFor(() => expect(messages().some((m) => m.includes(sale))).toBe(true), { timeout: 15_000 })
  await vi.waitFor(() => expect(activeRunsFor(projectId).length).toBe(0), { timeout: 15_000 })
  return messages().filter((m) => m.includes(sale)).at(-1)!
}

describe('las acciones de quien coordina, comprobadas antes de contestar', () => {
  it('una orden sin tema se le devuelve con el motivo; si la corrige, sale y no hay ningún aviso', async () => {
    const antes = launched().length
    replies = [
      JSON.stringify({ reply: 'Ya está en marcha la presentación.', tasks: [], command: ['/presentacion'] }),
      JSON.stringify({ reply: 'Ya está en marcha la presentación del equipo.', tasks: [], command: ['/presentacion 6 diapositivas los agentes que trabajan en equipo'] })
    ]
    const dijo = await pedir('hazme la presentación esa', 'la presentación del equipo')
    expect(asked).toHaveLength(2)
    expect(asked[0]).not.toContain('## Comprobación de kywai sobre tu respuesta anterior')
    expect(asked[1]).toContain('## Comprobación de kywai sobre tu respuesta anterior')
    expect(asked[1]).toContain('"command": a «/presentacion» le falta el tema o un documento adjunto para poder lanzarla')
    expect(dijo).not.toContain('⚠')
    expect(launched()).toHaveLength(antes + 1)
    expect(messages().some((m) => m.includes('Ya está en marcha la presentación.'))).toBe(false)
    expect(planHealth()).toEqual({ ok: 1, failed: 0 })
  }, 40_000)

  it('si insiste, la orden no se lanza, no cuenta como «en marcha» y el mensaje dice qué no se hizo', async () => {
    const antes = launched().length
    replies = [JSON.stringify({ reply: 'Listo, ya está la presentación en marcha.', tasks: [], command: ['/presentacion'] })]
    const dijo = await pedir('hazme otra presentación', 'ya está la presentación en marcha')
    expect(asked).toHaveLength(2)
    expect(dijo).toContain('⚠ Esto de mi respuesta no se ha hecho (kywai lo comprobó):')
    expect(dijo).toContain('- La orden «/presentacion»: le faltaba algo para poder lanzarla.')
    expect(dijo).not.toContain('⏳')
    expect(launched()).toHaveLength(antes)
    expect(planHealth()).toEqual({ ok: 0, failed: 1 })
    const causas = JSON.stringify(healthReport().causes)
    expect(causas).toContain('orden incompleta')
    expect(causas).not.toContain('otra presentación')
  }, 40_000)

  it('añadir a una tarea que no existe, conectar a quien no está y adjuntar lo que no hay: cada cosa con su aviso', async () => {
    replies = [
      JSON.stringify({
        reply: 'Se lo paso a quien lleva la tarea, te ayudo a conectar a Pepito y te adjunto el informe.',
        tasks: [],
        addTo: [{ task: '#99', text: 'que sea en azul' }],
        connect: ['pepito'],
        files: ['informes/no-existe.pdf']
      })
    ]
    const dijo = await pedir('cambia el color a azul', 'Se lo paso a quien lleva la tarea')
    expect(asked[1]).toContain('"addTo": no hay ninguna tarea #99 en este proyecto')
    expect(asked[1]).toContain('"connect": no hay ningún agente «pepito» en el equipo')
    expect(asked[1]).toContain('"files": «informes/no-existe.pdf» no existe en el proyecto')
    expect(dijo).toContain('- Añadirlo a la tarea #99: esa tarea no existe en este proyecto.')
    expect(dijo).toContain('- Conectar «pepito»: no hay ningún agente con ese nombre en tu equipo.')
    expect(dijo).toContain('- Adjuntar «informes/no-existe.pdf»: no existe en el proyecto.')
    expect(dijo).not.toContain('⏳')
    expect(store.snapshotProject(projectId).messages.at(-1)?.connectGuide).toBeUndefined()
  }, 40_000)

  it('lo que sí vale se hace a la primera, sin volver a preguntar y sin avisos', async () => {
    const dir = join(store.workRoot(projectId), 'artifacts', 'informes')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'ventas.md'), '# Ventas\n\nTodo bien.')
    replies = [JSON.stringify({ reply: 'Aquí tienes el informe de ventas.', tasks: [], files: ['artifacts/informes/ventas.md'] })]
    const dijo = await pedir('enséñame el informe de ventas', 'Aquí tienes el informe de ventas')
    expect(asked).toHaveLength(1)
    expect(dijo).not.toContain('⚠')
    const ultimo = store.snapshotProject(projectId).messages.filter((m) => m.text.includes('Aquí tienes el informe de ventas')).at(-1)
    expect(ultimo?.artifactIds?.length).toBe(1)
    expect(planHealth()).toEqual({ ok: 1, failed: 0 })
  }, 40_000)

  it('una respuesta sin acciones no apunta nada en el registro de salud', async () => {
    replies = [JSON.stringify({ reply: 'De nada, aquí sigo.', tasks: [] })]
    await pedir('quita lo de antes', 'De nada, aquí sigo')
    expect(asked).toHaveLength(1)
    expect(planHealth()).toEqual({ ok: 0, failed: 0 })
  }, 40_000)
})

describe('lo que se caía al limpiar el plan: una pregunta sin opciones', () => {
  const tarjeta = (sale: string): number =>
    store
      .snapshotProject(projectId)
      .messages.filter((m) => m.author.type === 'agent' && m.text.includes(sale))
      .at(-1)?.questions?.items.length ?? 0

  it('se le devuelve con el motivo; si le pone opciones, sale la tarjeta y no hay ningún aviso', () => {
    replies = [
      JSON.stringify({ reply: 'Antes de montarlo dime por dónde tiro (uno).', tasks: [], questions: [{ question: '¿Para qué red lo preparo?', options: ['Instagram'] }] }),
      JSON.stringify({ reply: 'Antes de montarlo dime por dónde tiro (dos).', tasks: [], questions: [{ question: '¿Para qué red lo preparo?', options: ['Instagram', 'TikTok'] }] })
    ]
    return pedir('crea un calendario de publicaciones', 'dime por dónde tiro (dos)').then((dijo) => {
      expect(asked).toHaveLength(2)
      expect(asked[1]).toContain('"questions": la pregunta «¿Para qué red lo preparo?» no puede salir como tarjeta')
      expect(dijo).not.toContain('⚠')
      expect(tarjeta('dime por dónde tiro (dos)')).toBe(1)
      expect(planHealth()).toEqual({ ok: 1, failed: 0 })
    })
  }, 40_000)

  it('si insiste, el mensaje dice que esa pregunta no ha salido y queda apuntado solo con su clase', async () => {
    replies = [JSON.stringify({ reply: 'Elige abajo cómo seguimos.', tasks: [], questions: [{ question: '¿Sigo con el plan de Ana?', options: ['Sí'] }], addTo: [{ task: '999' }] })]
    const dijo = await pedir('crea el calendario de la semana', 'Elige abajo cómo seguimos.')
    expect(asked).toHaveLength(2)
    expect(dijo).toContain('⚠ Esto de mi respuesta no se ha hecho (kywai lo comprobó):')
    expect(dijo).toContain('- La pregunta «¿Sigo con el plan de Ana?»: no llevaba opciones para elegir, así que no sale su tarjeta. Contéstala con tus palabras.')
    expect(dijo).toContain('- Añadir algo a una tarea: no decía a cuál o qué añadir.')
    expect(tarjeta('Elige abajo cómo seguimos.')).toBe(0)
    expect(planHealth()).toEqual({ ok: 0, failed: 1 })
    const causas = JSON.stringify(healthReport().causes)
    expect(causas).toContain('pregunta sin opciones; adición a medias')
    expect(causas).not.toContain('Ana')
  }, 40_000)
})

describe('rutas fijas: quien coordina lanza él la orden de kywai', () => {
  const todos = () => store.snapshotProject(projectId).messages
  const lanzadas = (): string[] => todos().filter((m) => m.launchedBy).map((m) => m.text)

  it('pides un juego con tus palabras y sale sin escribir la orden: su mensaje, la orden con su nombre y el agente trabajando', async () => {
    const antes = store.snapshotProject(projectId).tasks.length
    replies = [JSON.stringify({ reply: 'Listo, aquí tienes el juego de naves.', tasks: [], command: ['/juego naves espaciales que esquivan asteroides'] })]
    const dijo = await pedir('hazme un juego de naves espaciales que esquivan asteroides', 'aquí tienes el juego de naves')
    expect(asked).toHaveLength(1)
    // Lo daba por hecho y acaba de empezar: lleva la marca, y ningún aviso.
    expect(dijo).toContain('⏳ Aún en marcha: acabo de lanzarlo y el resultado sale aquí cuando esté.')
    expect(dijo).not.toContain('⚠')
    const ms = todos()
    const orden = ms.find((m) => m.launchedBy && m.text === '/juego naves espaciales que esquivan asteroides')
    expect(orden?.author.type).toBe('user')
    expect(orden?.launchedBy).toEqual({ agentId: 'codex', name: 'Codex' })
    expect(orden?.direct?.agentId).toBe('codex')
    // Primero su mensaje y después la orden, que es una petición aparte con su tarea.
    expect(ms.findIndex((m) => m.text.includes('aquí tienes el juego de naves'))).toBeLessThan(ms.indexOf(orden!))
    expect(orden?.runId).not.toBe(ms.find((m) => m.text.includes('aquí tienes el juego de naves'))?.runId)
    const nuevas = store.snapshotProject(projectId).tasks.slice(antes)
    expect(nuevas).toHaveLength(1)
    expect(nuevas[0].description).toContain('naves espaciales que esquivan asteroides')
    // Lo que tú escribiste no lleva esa marca.
    expect(ms.find((m) => m.text === 'hazme un juego de naves espaciales que esquivan asteroides')?.launchedBy).toBeUndefined()
    expect(planHealth()).toEqual({ ok: 1, failed: 0 })
  }, 40_000)

  it('una presentación con su tema también sale sola', async () => {
    replies = [JSON.stringify({ reply: 'Te preparo la presentación del plan de ventas y te aviso.', tasks: [], command: ['/presentacion 8 diapositivas plan de ventas 2027'] })]
    const dijo = await pedir('crea una presentación del plan de ventas', 'Te preparo la presentación del plan de ventas')
    expect(dijo).not.toContain('⏳')
    expect(lanzadas()).toContain('/presentacion 8 diapositivas plan de ventas 2027')
    expect(asked).toHaveLength(1)
  }, 40_000)

  it('la que no puede lanzar se le devuelve y, si insiste, no se lanza y el mensaje lo dice', async () => {
    const antes = lanzadas().length
    replies = [JSON.stringify({ reply: 'Ya están en marcha el juego, el personaje y la vigilancia.', tasks: [], command: ['/juego', '/sprite 64px', '/vigilar mi tienda ya'] })]
    const dijo = await pedir('hazme un juego, un personaje y vigila mi tienda', 'Ya están en marcha el juego')
    expect(asked).toHaveLength(2)
    expect(asked[1]).toContain('"command": a «/juego» le falta de qué va el juego, o un boceto adjunto para poder lanzarla')
    expect(asked[1]).toContain('"command": a «/sprite 64px» le falta qué personaje, o una imagen o un modelo 3D adjunto para poder lanzarla')
    expect(asked[1]).toContain('"command": «/vigilar mi tienda ya» es una orden que solo lanza el usuario')
    expect(dijo).toContain('- La orden «/juego»: le faltaba algo para poder lanzarla.')
    expect(dijo).toContain('- La orden «/sprite 64px»: le faltaba algo para poder lanzarla.')
    expect(dijo).toContain('- La orden «/vigilar mi tienda ya»: tienes que lanzarla tú; escríbela en el chat.')
    expect(dijo).not.toContain('⏳')
    expect(lanzadas()).toHaveLength(antes)
    expect(planHealth()).toEqual({ ok: 0, failed: 1 })
    expect(JSON.stringify(healthReport().causes)).toContain('orden incompleta; orden que solo lanza el usuario')
  }, 40_000)

  it('el encargo del plan le explica la acción y su formato cuando viene a cuento', async () => {
    replies = [JSON.stringify({ reply: 'Vale.', tasks: [] })]
    await pedir('cambia el título de la presentación', 'Vale.')
    expect(asked[0]).toContain('"command": ["otra orden de kywai que lanzas tú ya')
    expect(asked[0]).toContain('- "command": si el usuario pide con sus palabras algo que hace una de las órdenes de kywai que lanzas tú')
    expect(asked[0]).toContain('«/presentacion [rápida] [N diapositivas] [vertical] <tema>»: un PowerPoint editable')
    // En lo ya hablado, la orden que lanzó él no pasa por algo que escribiste tú.
    expect(asked[0]).toContain('Codex (orden de kywai que lanzó él): /presentacion 8 diapositivas plan de ventas 2027')
    expect(asked[0]).not.toContain('Usuario: /presentacion 8 diapositivas')
  }, 40_000)
})

describe('más rutas fijas: diseño y sprite', () => {
  const lanzadas = (): string[] => store.snapshotProject(projectId).messages.filter((m) => m.launchedBy).map((m) => m.text)

  it('pides un diseño con tus palabras y sale solo, con lo que pediste', async () => {
    const antes = store.snapshotProject(projectId).tasks.length
    replies = [JSON.stringify({ reply: 'Te diseño la landing de tu cafetería y te aviso.', tasks: [], command: ['/diseno móvil landing de mi cafetería con la carta'] })]
    await pedir('hazme el diseño de una landing para mi cafetería', 'Te diseño la landing de tu cafetería')
    expect(asked).toHaveLength(1)
    // El encargo le explicaba esa orden porque se hablaba de ella.
    expect(asked[0]).toContain('«/diseno [móvil] <qué quiere>»')
    expect(asked[0]).toContain('pon esa orden en "command" y kywai la lanza; si es para programarlo en su proyecto, haz un plan normal')
    expect(lanzadas()).toContain('/diseno móvil landing de mi cafetería con la carta')
    const nuevas = store.snapshotProject(projectId).tasks.slice(antes)
    expect(nuevas).toHaveLength(1)
    expect(nuevas[0].description).toContain('landing de mi cafetería con la carta')
    expect(planHealth()).toEqual({ ok: 1, failed: 0 })
  }, 40_000)

  it('un sprite sin decir qué personaje ni adjuntar nada no vale; con su descripción, sale', async () => {
    replies = [
      JSON.stringify({ reply: 'Hago tu personaje.', tasks: [], command: ['/sprite 64px 8 direcciones'] }),
      JSON.stringify({ reply: 'Hago tu caballero en pixel art.', tasks: [], command: ['/sprite 64px 8 direcciones caballero con capa roja'] })
    ]
    const dijo = await pedir('crea el sprite de un caballero con capa roja para mi juego', 'Hago tu caballero en pixel art.')
    expect(asked).toHaveLength(2)
    expect(asked[1]).toContain('"command": a «/sprite 64px 8 direcciones» le falta qué personaje, o una imagen o un modelo 3D adjunto para poder lanzarla')
    expect(dijo).not.toContain('⚠')
    expect(lanzadas()).toContain('/sprite 64px 8 direcciones caballero con capa roja')
    expect(planHealth()).toEqual({ ok: 1, failed: 0 })
  }, 40_000)
})
