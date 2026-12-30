// @vitest-environment node
// Mejoras 3 y 4 del análisis del 25 dic 2026: con varios encargos en un mensaje, quien coordina planifica UNA vez y
// cada hilo empieza con sus tareas ya repartidas (antes cada hilo volvía a planificar). Y un hilo puede esperar a otros:
// «unir y probar» no empieza hasta que terminan «servidor» e «interfaz», y arranca con sus resultados delante.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { liveHilos } from '@shared/hilos'
import { tapEvents } from './events'
import { loadConfig } from './config'
import { conversationView, deleteConversation, listConversations, newConversation } from './conversations'
import { __setBackendsForChecks, activeRunsFor, doFueraHere, pushMessage, sendMessage } from './orchestrator'
import { hiloInfoOf } from './conversations'
import { forgetHiloFinished, openHilo, releaseHilos, resumeWaitingHilos, sendToHilo, sendToHiloAfter } from './hilos'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const plans: string[] = []
const events: string[] = []
const prompts = new Map<string, string>()
/** Chats cuya petición ya se cerró del todo: deja de estar «en marcha» antes, mientras quien coordina aún la cierra. */
const closed = new Set<string>()
tapEvents((e) => { if (e.kind === 'run.finished' && e.conversationId) closed.add(e.conversationId) })
let projectId = ''
let choque = false
let rama = false
let espera = false
let modo: '' | 'mismo' | 'otro' | 'repite' | 'mezcla' | 'abierto' | 'abiertoEspera' | 'duda' | 'espera' | 'sinchat' = ''
let portadaId = ''
let otroId = ''

const task = (key: string, title: string, agent: string) => ({ key, title, description: title, agent, difficulty: 'normal', deliverable: 'text' })

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-unplan-'))
  const cfg = loadConfig()
  cfg.orquestadorLee = false
  cfg.hilos = true
  cfg.planApproval = false
  cfg.planReview = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 } })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) {
        plans.push(o.prompt)
        // Otro tema pedido dentro de un hilo (PDF de Noa, 26 dic 2026): el mismo orquestador decide en esta respuesta.
        if (modo && o.prompt.includes('## Este chat es un hilo')) {
          const menu = { texto: 'rediseña las opciones del menú', hilo: '', title: 'Rediseñar el menú', brief: 'Las opciones del menú, como en Claude.', espera: false }
          if (o.prompt.includes('rediseña las opciones del menú')) {
            // Lo que tiene que quedarse (su encargo, traspasado, «Hacerlo aquí»): sin la regla de «fuera», todo aquí.
            if (o.prompt.includes('este mensaje se hace aquí entero')) return ok(JSON.stringify({ reply: 'Lo hago aquí.', tasks: modo === 'mezcla' || modo === 'sinchat' || modo === 'abiertoEspera' || modo === 'repite' ? [task('m2', 'Nuevo menú', 'claude')] : [] }))
            if (modo === 'otro' || modo === 'sinchat') return ok(JSON.stringify({ reply: 'El menú va en su propio hilo.', tasks: [], fuera: [menu] }))
            if (modo === 'mezcla') return ok(JSON.stringify({ reply: 'Corrijo el panel aquí. El menú va en su propio hilo.', tasks: [task('p1', 'Corregir el panel', 'codex')], fuera: [{ ...menu, texto: 'y rediseña las opciones del menú', tasks: [task('m1', 'Nuevo menú', 'claude')] }] }))
            if (modo === 'espera') return ok(JSON.stringify({ reply: 'Corrijo el panel aquí; el menú, después.', tasks: [task('p1', 'Corregir el panel', 'codex')], fuera: [{ ...menu, texto: 'y rediseña las opciones del menú', espera: true, tasks: [task('m1', 'Nuevo menú', 'claude')] }] }))
            if (modo === 'repite') return ok(JSON.stringify({ reply: 'El menú va en su propio hilo.', tasks: [], fuera: [{ ...menu, tasks: [task('m1', 'Nuevo menú', 'claude')] }] }))
            if (modo === 'abiertoEspera') return ok(JSON.stringify({ reply: 'Corrijo el panel aquí; el menú, a su hilo cuando acabe.', tasks: [task('p1', 'Corregir el panel', 'codex')], fuera: [{ ...menu, texto: 'y rediseña las opciones del menú', hilo: otroId, espera: true }] }))
            if (modo === 'abierto') return ok(JSON.stringify({ reply: 'El menú va a su hilo.', tasks: [], fuera: [{ ...menu, hilo: otroId }] }))
            if (modo === 'duda') return ok(JSON.stringify({ reply: 'Una duda antes.', tasks: [], fuera: [], questions: [{ question: '¿Lo hago en este hilo o en otro?', options: [{ label: 'Aquí', recommended: true }, { label: 'En otro hilo' }] }] }))
          }
          if (modo === 'mismo' && o.prompt.includes('arregla el título')) return ok(JSON.stringify({ reply: 'Lo arreglo aquí.', tasks: [task('t1', 'Arreglar el título', 'codex')] }))
          return ok(JSON.stringify({ reply: 'Visto.', tasks: [] }))
        }
        if (espera)
          return ok(
            JSON.stringify({
              reply: 'Dos hilos.',
              tasks: [],
              hilos: [
                { title: 'Preparar datos', brief: 'Prepara los datos', tasks: [task('d1', 'Preparar los datos', 'codex')] },
                { title: 'Hacer informe', brief: 'Haz el informe con los datos', after: [1], tasks: [task('r1', 'Escribir el informe', 'claude')] }
              ]
            })
          )
        if (rama) return ok(JSON.stringify({ reply: 'Codex la hace.', hiloTitle: 'Hacer la portada', tasks: [{ ...task('w1', 'Portada web', 'codex'), deliverable: 'file', files: ['portada.html'] }] }))
        if (choque)
          return ok(
            JSON.stringify({
              reply: 'Dos hilos.',
              tasks: [],
              hilos: [
                { title: 'Cambiar el cobro', brief: 'Cobro en euros', tasks: [{ ...task('a1', 'Cobro en euros', 'codex'), files: ['src/pagos.ts'] }] },
                { title: 'Cambiar los recibos', brief: 'Recibos con IVA', tasks: [{ ...task('b1', 'Recibos con IVA', 'claude'), files: ['src/'] }] }
              ]
            })
          )
        return ok(
          JSON.stringify({
            reply: 'Abro tres hilos.',
            tasks: [],
            hilos: [
              { title: 'Hacer el servidor', brief: 'La lógica del servidor de pagos', tasks: [task('s1', 'Lógica del servidor', 'codex')] },
              { title: 'Hacer la interfaz', brief: 'Las pantallas de pagos', tasks: [task('i1', 'Pantallas de pagos', 'claude')] },
              { title: 'Unir y probar', brief: 'Junta servidor e interfaz y prueba', after: [1, 2], tasks: [task('u1', 'Unir y probar pagos', 'gemini')] }
            ]
          })
        )
      }
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      const title = /Lógica del servidor|Pantallas de pagos|Unir y probar pagos|Cobro en euros|Recibos con IVA|Portada web|Preparar los datos|Escribir el informe|Corregir el panel|Nuevo menú|Arreglar el título/.exec(o.prompt)?.[0]
      if (!title || !o.prompt.includes('## Tu tarea:')) return ok('Listo.')
      events.push(`empieza ${title}`)
      if (title === 'Portada web') writeFileSync(join(o.cwd, 'portada.html'), '<h1>Hola</h1>\n')
      if (title === 'Nuevo menú') writeFileSync(join(o.cwd, 'menu.html'), '<nav>Menú</nav>\n')
      prompts.set(title, o.prompt)
      await new Promise((r) => setTimeout(r, title === 'Preparar los datos' ? 1200 : 150))
      // Con la máquina ocupada, el otro hilo puede tardar más de 150 ms en arrancar. Si fueran uno tras otro, no empezaría nunca.
      if (title === 'Lógica del servidor') await until(() => events.includes('empieza Pantallas de pagos')).catch(() => undefined)
      events.push(`acaba ${title}`)
      return ok(title === 'Lógica del servidor' ? 'API de pagos lista en /api/pagos.' : title === 'Pantallas de pagos' ? 'Pantalla de pago hecha.' : 'Todo unido y probado.')
    }
  })
  projectId = store.createProject('Pagos').id
})

const until = (f: () => boolean) => vi.waitFor(() => { if (!f()) throw new Error('aún no') }, { timeout: 15000, interval: 20 })

describe('varios hilos en un mensaje', () => {
  it('un solo plan, y el hilo que espera empieza al final con los resultados', async () => {
    await sendMessage({ projectId, text: 'Haz el servidor de pagos, sus pantallas y luego únelo y pruébalo', filePaths: [] })
    await until(() => events.includes('acaba Unir y probar pagos'))
    await until(() => activeRunsFor(projectId).length === 0)
    expect(plans).toHaveLength(1)
    const startC = events.indexOf('empieza Unir y probar pagos')
    expect(startC).toBeGreaterThan(events.indexOf('acaba Lógica del servidor'))
    expect(startC).toBeGreaterThan(events.indexOf('acaba Pantallas de pagos'))
    // A y B corren a la vez (cada uno en su hilo), sin esperarse.
    expect(events.indexOf('empieza Pantallas de pagos')).toBeLessThan(events.indexOf('acaba Lógica del servidor'))
    expect(prompts.get('Unir y probar pagos')).toContain('API de pagos lista en /api/pagos.')
    const hilos = listConversations(projectId).filter((c) => c.hilo)
    expect(hilos.map((c) => c.title).sort()).toEqual(['Hacer el servidor', 'Hacer la interfaz', 'Unir y probar'])
    expect(hilos.every((c) => !c.hilo!.waitsFor)).toBe(true)
    expect(liveHilos(hilos).find((c) => c.title === 'Hacer el servidor')!.hilo!.team?.[0]).toMatchObject({ agentId: 'codex', parts: ['Lógica del servidor'] })
  }, 30_000)
})

describe('aviso de choque', () => {
  it('dos hilos que declaran los mismos archivos no corren a la vez', async () => {
    choque = true
    events.length = 0
    projectId = store.createProject('Choque').id
    await sendMessage({ projectId, text: 'Cambia el cobro a euros y pon el IVA en los recibos', filePaths: [] })
    await until(() => events.includes('acaba Cobro en euros') && events.includes('acaba Recibos con IVA'))
    const [first, second] = events.filter((e) => e.startsWith('empieza')).map((e) => e.slice(8))
    expect(events.indexOf(`empieza ${second}`)).toBeGreaterThan(events.indexOf(`acaba ${first}`))
  }, 30_000)
})

describe('rama por hilo', () => {
  it('al terminar, los cambios del hilo quedan en su rama (con git creado si la carpeta no lo tenía)', async () => {
    rama = true
    choque = false
    events.length = 0
    projectId = store.createProject('Portada').id
    await sendMessage({ projectId, text: 'Hazme la portada de la web', filePaths: [] })
    const hilo = () => listConversations(projectId).find((c) => c.hilo)
    await until(() => !!hilo() && !!hiloInfoOf(projectId, hilo()!.id)?.branch)
    const branch = hiloInfoOf(projectId, hilo()!.id)!.branch!
    expect(branch).toMatch(/^kywai\/hilo-hacer-la-portada-/)
    const dir = store.workRoot(projectId)
    expect(execFileSync('git', ['show', `${branch}:portada.html`], { cwd: dir, encoding: 'utf8' })).toBe('<h1>Hola</h1>\n')
    // Solo lo del hilo: nunca los chats guardados ni los datos de kywai que viven en la misma carpeta.
    expect(execFileSync('git', ['ls-tree', '-r', '--name-only', branch], { cwd: dir, encoding: 'utf8' }).trim()).toBe('portada.html')
  }, 30_000)
})

describe('escribir a un hilo que espera', () => {
  it('empieza ya con su encargo y no vuelve a empezar cuando termina el otro', async () => {
    espera = true
    rama = false
    events.length = 0
    projectId = store.createProject('Informe').id
    await sendMessage({ projectId, text: 'Prepara los datos y luego haz el informe', filePaths: [] })
    const informe = () => listConversations(projectId).find((c) => c.title === 'Hacer informe')
    await until(() => !!informe() && events.includes('empieza Preparar los datos'))
    expect(hiloInfoOf(projectId, informe()!.id)?.waitsFor?.length).toBe(1)
    await sendToHilo(projectId, informe()!.id, { text: 'empieza ya, no esperes', filePaths: [] }, (input) => sendMessage(input))
    await until(() => events.includes('acaba Preparar los datos'))
    await until(() => activeRunsFor(projectId).length === 0)
    await new Promise((r) => setTimeout(r, 500))
    expect(events.filter((e) => e === 'empieza Escribir el informe')).toHaveLength(1)
    expect(events.indexOf('empieza Escribir el informe')).toBeLessThan(events.indexOf('acaba Preparar los datos'))
    expect(hiloInfoOf(projectId, informe()!.id)?.waitsFor).toBeUndefined()
  }, 30_000)
})

describe('otro tema dentro de un hilo', () => {
  const start = async (name: string): Promise<string> => {
    modo = ''
    rama = true
    espera = false
    events.length = 0
    projectId = store.createProject(name).id
    await sendMessage({ projectId, text: 'Hazme la portada de la web', filePaths: [] })
    await until(() => !!listConversations(projectId).find((c) => c.title === 'Hacer la portada') && events.includes('acaba Portada web'))
    await until(() => activeRunsFor(projectId).length === 0)
    portadaId = listConversations(projectId).find((c) => c.title === 'Hacer la portada')!.id
    await until(() => closed.has(portadaId))
    return hiloInfoOf(projectId, portadaId)!.parentId!
  }
  const toPortada = (text: string, filePaths: string[] = []) => sendToHilo(projectId, portadaId, { text, filePaths }, (input) => sendMessage(input))
  const menu = () => listConversations(projectId).filter((c) => c.title === 'Rediseñar el menú')
  const settle = async () => {
    await until(() => activeRunsFor(projectId).length === 0)
    await new Promise((r) => setTimeout(r, 300))
    await until(() => activeRunsFor(projectId).length === 0)
  }
  const notice = () => conversationView(projectId, portadaId).messages.find((m) => m.hilos?.some((h) => h.fuera))

  it('mismo tema: se queda en el hilo y no abre ninguno', async () => {
    await start('Mismo tema')
    modo = 'mismo'
    await toPortada('arregla el título de la portada')
    await until(() => events.includes('acaba Arreglar el título'))
    await settle()
    expect(listConversations(projectId).filter((c) => c.hilo)).toHaveLength(1)
    expect(notice()).toBeUndefined()
  }, 30_000)

  it('otro tema: nada aquí, y el hilo nuevo cuelga del chat principal con tus palabras, el aviso y «Salió de»', async () => {
    const parentId = await start('Otro tema')
    modo = 'otro'
    const plansBefore = plans.length
    await toPortada('rediseña las opciones del menú')
    await until(() => menu().length === 1)
    await settle()
    const id = menu()[0].id
    // Cuelga del chat principal (no del hilo) y recuerda de dónde salió.
    expect(hiloInfoOf(projectId, id)).toMatchObject({ parentId, fromHilo: { conversationId: portadaId } })
    // En el hilo de origen no se creó ninguna tarea; queda el aviso con el hilo al que fue.
    expect(events.filter((e) => e.startsWith('empieza'))).toEqual(['empieza Portada web'])
    expect(notice()?.hilos).toEqual([{ conversationId: id, fuera: true, text: 'rediseña las opciones del menú' }])
    // En el chat principal, la tarjeta del hilo nuevo con «Salió de».
    expect(conversationView(projectId, parentId).messages.some((m) => m.hilos?.some((h) => h.conversationId === id && h.from === portadaId))).toBe(true)
    // En el hilo nuevo, tus palabras tal cual y el enlace a su origen; y no se vuelve a traspasar (un solo hilo nuevo).
    const msgs = conversationView(projectId, id).messages
    expect(msgs.find((m) => m.author.type === 'user')?.text).toBe('rediseña las opciones del menú')
    expect(msgs.some((m) => m.hilos?.some((h) => h.conversationId === portadaId && h.origin))).toBe(true)
    expect(listConversations(projectId).filter((c) => c.hilo)).toHaveLength(2)
    // Una planificación para decidirlo en el hilo y otra del hilo nuevo (que no tenía tareas): ninguna en el chat principal.
    expect(plans.slice(plansBefore).filter((p) => p.includes('## Este chat es un hilo'))).toHaveLength(2)
    expect(plans.slice(plansBefore).every((p) => p.includes('## Este chat es un hilo'))).toBe(true)
  }, 30_000)

  it('mezcla: cada parte a su sitio, sin hacer nada dos veces y con el plan de una sola vez', async () => {
    await start('Mezcla')
    modo = 'mezcla'
    const plansBefore = plans.length
    await toPortada('corrige el panel y rediseña las opciones del menú')
    await until(() => events.includes('acaba Corregir el panel') && events.includes('acaba Nuevo menú'))
    await settle()
    expect(events.filter((e) => e === 'empieza Corregir el panel')).toHaveLength(1)
    expect(events.filter((e) => e === 'empieza Nuevo menú')).toHaveLength(1)
    // El hilo nuevo empezó con sus tareas ya repartidas: una sola planificación en total.
    expect(plans.length - plansBefore).toBe(1)
    expect(conversationView(projectId, menu()[0].id).messages.find((m) => m.author.type === 'user')?.text).toBe('y rediseña las opciones del menú')
  }, 30_000)

  it('«espera»: el hilo nuevo empieza cuando termina lo de este turno, no por cómo acabó el anterior', async () => {
    await start('Espera')
    modo = 'espera'
    await toPortada('corrige el panel y rediseña las opciones del menú')
    await until(() => events.includes('acaba Nuevo menú'))
    await settle()
    expect(events.indexOf('empieza Nuevo menú')).toBeGreaterThan(events.indexOf('acaba Corregir el panel'))
  }, 30_000)

  it('un tema de otro hilo abierto va a ese hilo, sin abrir uno nuevo', async () => {
    const parentId = await start('Hilo abierto')
    modo = 'abierto'
    otroId = (await openHilo({ projectId, title: 'Rediseñar el menú', brief: 'El menú de la app.', parentId, by: 'usuario' }, (input) => sendMessage(input))).conversationId
    await settle()
    await toPortada('rediseña las opciones del menú')
    await until(() => conversationView(projectId, otroId).messages.some((m) => m.author.type === 'user' && m.text === 'rediseña las opciones del menú'))
    await settle()
    expect(listConversations(projectId).filter((c) => c.hilo)).toHaveLength(2)
    expect(notice()?.hilos).toEqual([{ conversationId: otroId, fuera: true, text: 'rediseña las opciones del menú', sent: true }])
  }, 30_000)

  it('«espera» con un hilo ya abierto: le llega cuando acaba lo de aquí, con su resultado delante', async () => {
    const parentId = await start('Hilo abierto que espera')
    otroId = (await openHilo({ projectId, title: 'Rediseñar el menú', brief: 'El menú de la app.', parentId, by: 'usuario' }, (input) => sendMessage(input))).conversationId
    await settle()
    modo = 'abiertoEspera'
    events.length = 0
    await toPortada('corrige el panel y rediseña las opciones del menú')
    await until(() => events.includes('acaba Nuevo menú'))
    await settle()
    expect(events.indexOf('empieza Nuevo menú')).toBeGreaterThan(events.indexOf('acaba Corregir el panel'))
    expect(events.filter((e) => e === 'empieza Nuevo menú')).toHaveLength(1)
    const got = conversationView(projectId, otroId).messages.filter((m) => m.author.type === 'user').pop()?.text ?? ''
    expect(got.startsWith('y rediseña las opciones del menú')).toBe(true)
    expect(got).toContain('Hacer la portada')
    expect(hiloInfoOf(projectId, otroId)?.waitsFor ?? []).toEqual([])
    expect(listConversations(projectId).filter((c) => c.hilo)).toHaveLength(2)
  }, 30_000)

  it('tus palabras llevadas a otro hilo no cuentan como una petición repetida', async () => {
    await start('Sin plantilla')
    modo = 'repite'
    await toPortada('rediseña las opciones del menú')
    await until(() => events.includes('acaba Nuevo menú'))
    await settle()
    const id = menu()[0].id
    await doFueraHere({ projectId, conversationId: portadaId, messageId: notice()!.id, hilo: id, confirmed: true })
    await until(() => events.filter((e) => e === 'acaba Nuevo menú').length === 2)
    await settle()
    // La misma frase está tres veces (la tuya, la del hilo nuevo y la de «Hacerlo aquí»), pero tú la pediste una.
    const all = listConversations(projectId).flatMap((c) => conversationView(projectId, c.id).messages)
    expect(all.filter((m) => m.author.type === 'user' && m.text === 'rediseña las opciones del menú')).toHaveLength(3)
    expect(all.some((m) => m.templateProposal)).toBe(false)
    modo = ''
  }, 40_000)

  it('lo que espera en un hilo abierto llega una vez, y no se pierde: ni al escribirle, ni si aquello falla, ni al reiniciar', async () => {
    const parentId = await start('Espera guardada')
    otroId = (await openHilo({ projectId, title: 'Rediseñar el menú', brief: 'El menú de la app.', parentId, by: 'usuario' }, (input) => sendMessage(input))).conversationId
    await settle()
    // El fin de la portada se anota un poco después de acabar su trabajo: sin esperarlo, con la máquina cargada llegaba tras
    // olvidarlo aquí abajo y soltaba lo que tenía que esperar.
    await until(() => conversationView(projectId, parentId).messages.some((m) => m.hilos?.some((h) => h.conversationId === portadaId && h.done === 'ok')))
    const texts = () => conversationView(projectId, otroId).messages.map((m) => m.text)
    const mine = (t: string) => conversationView(projectId, otroId).messages.filter((m) => m.author.type === 'user' && m.text.startsWith(t))
    const send = (input: Parameters<typeof sendMessage>[0]) => sendMessage(input, { transferred: true })
    // La portada vuelve a trabajar: lo que le espere, espera a este turno.
    forgetHiloFinished(portadaId)
    // Guardado en el hilo (no en memoria), y el hilo no pasa a «espera»: sigue con lo suyo.
    await sendToHiloAfter(projectId, otroId, portadaId, { text: 'y rediseña las opciones del menú', filePaths: [] }, send)
    expect(hiloInfoOf(projectId, otroId)?.queued).toMatchObject([{ after: portadaId, text: 'y rediseña las opciones del menú' }])
    expect(hiloInfoOf(projectId, otroId)?.waitsFor ?? []).toEqual([])
    // Escribirle mientras tanto va por el camino de siempre y no se lleva lo que espera.
    await sendToHilo(projectId, otroId, { text: 'otra cosa', filePaths: [] }, (input) => sendMessage(input))
    await settle()
    expect(mine('y rediseña las opciones del menú')).toEqual([])
    expect(hiloInfoOf(projectId, otroId)?.queued).toHaveLength(1)
    // Si aquello falla, no se lanza: se enseña el texto en el hilo.
    await releaseHilos(projectId, portadaId, 'fallo', pushMessage, send)
    expect(hiloInfoOf(projectId, otroId)?.queued).toBeUndefined()
    expect(texts().some((t) => t.includes('No se hizo lo que llegó') && t.includes('«y rediseña las opciones del menú»'))).toBe(true)
    // Si termina bien, llega con su resultado delante, y una sola vez aunque acaben a la vez dos de los que esperaba.
    forgetHiloFinished(portadaId)
    forgetHiloFinished(parentId)
    await sendToHiloAfter(projectId, otroId, portadaId, { text: 'y cambia el color', filePaths: [] }, send)
    await sendToHiloAfter(projectId, otroId, parentId, { text: 'y cambia la letra', filePaths: [] }, send)
    await Promise.all([releaseHilos(projectId, portadaId, 'ok', pushMessage, send), releaseHilos(projectId, parentId, 'ok', pushMessage, send)])
    await settle()
    expect(mine('y cambia el color')).toHaveLength(1)
    expect(mine('y cambia la letra')).toHaveLength(1)
    expect(mine('y cambia el color')[0].text).toContain('Resultados de los hilos que tenía que esperar')
    expect(hiloInfoOf(projectId, otroId)?.queued).toBeUndefined()
    // Al reiniciar kywai: se enseña lo pendiente, sin marcar el hilo como «no empezó» ni volver a mandarle su encargo.
    forgetHiloFinished(portadaId)
    await sendToHiloAfter(projectId, otroId, portadaId, { text: 'y cambia los iconos', filePaths: [] }, send)
    await resumeWaitingHilos(projectId, pushMessage)
    expect(hiloInfoOf(projectId, otroId)?.queued).toBeUndefined()
    expect(hiloInfoOf(projectId, otroId)?.notStarted).toBeFalsy()
    expect(texts().some((t) => t.includes('Al cerrarse kywai') && t.includes('«y cambia los iconos»'))).toBe(true)
    // Si se borra el hilo al que esperaba, no se queda pendiente para siempre: se enseña.
    forgetHiloFinished(portadaId)
    await sendToHiloAfter(projectId, otroId, portadaId, { text: 'y quita el pie', filePaths: [] }, send)
    deleteConversation(projectId, portadaId)
    await releaseHilos(projectId, otroId + '-otro', 'ok', pushMessage, send)
    expect(hiloInfoOf(projectId, otroId)?.queued).toBeUndefined()
    expect(texts().some((t) => t.includes('No se hizo lo que llegó') && t.includes('«y quita el pie»'))).toBe(true)
  }, 40_000)

  it('duda: pregunta dónde y no mueve nada', async () => {
    await start('Duda')
    modo = 'duda'
    await toPortada('rediseña las opciones del menú')
    await until(() => conversationView(projectId, portadaId).messages.some((m) => m.questions?.items.some((q) => q.question.includes('en otro'))))
    await settle()
    expect(menu()).toHaveLength(0)
    expect(notice()).toBeUndefined()
  }, 30_000)

  it('tus capturas llegan al hilo de destino', async () => {
    await start('Capturas')
    modo = 'otro'
    const png = join(env.root, 'captura.md')
    writeFileSync(png, '# Captura del menú\n')
    await toPortada('rediseña las opciones del menú', [png])
    await until(() => menu().length === 1)
    await settle()
    const sent = conversationView(projectId, portadaId).messages.find((m) => m.author.type === 'user' && m.text === 'rediseña las opciones del menú')!
    const got = conversationView(projectId, menu()[0].id).messages.find((m) => m.author.type === 'user')!
    expect(sent.attachments?.length).toBe(1)
    expect(got.attachments?.map((a) => a.id)).toEqual(sent.attachments?.map((a) => a.id))
  }, 30_000)

  it('sin el chat principal, se hace en el hilo con un aviso y no se pierde nada', async () => {
    const parentId = await start('Sin chat')
    modo = 'mezcla'
    newConversation(projectId)
    deleteConversation(projectId, parentId)
    await toPortada('corrige el panel y rediseña las opciones del menú')
    await until(() => conversationView(projectId, portadaId).messages.some((m) => m.text.includes('ya no está')))
    await until(() => events.includes('acaba Corregir el panel') && events.includes('acaba Nuevo menú'))
    await settle()
    expect(menu()).toHaveLength(0)
    expect(conversationView(projectId, portadaId).messages.some((m) => m.author.type === 'user' && m.text === 'corrige el panel y rediseña las opciones del menú')).toBe(true)
  }, 30_000)

  it('sin el chat principal y sin tareas en lo que salía: se vuelve a planificar aquí y lo dice', async () => {
    const parentId = await start('Sin chat ni tareas')
    modo = 'sinchat'
    newConversation(projectId)
    deleteConversation(projectId, parentId)
    await toPortada('rediseña las opciones del menú')
    await until(() => events.includes('acaba Nuevo menú'))
    await settle()
    expect(menu()).toHaveLength(0)
    expect(conversationView(projectId, portadaId).messages.some((m) => m.author.type === 'agent' && m.text.includes('ya no está'))).toBe(true)
  }, 30_000)

  it('«Hacerlo aquí»: pregunta si el otro ya cambió archivos, lo resuelve y lo repite aquí sin duplicar', async () => {
    await start('Hacer aquí')
    modo = 'mezcla'
    await toPortada('corrige el panel y rediseña las opciones del menú')
    await until(() => events.includes('acaba Nuevo menú'))
    await settle()
    const id = menu()[0].id
    const n = notice()!
    // El hilo nuevo ya cambió archivos (menu.html): primero pregunta.
    expect(await doFueraHere({ projectId, conversationId: portadaId, messageId: n.id, hilo: id })).toEqual({ confirm: 1 })
    expect(hiloInfoOf(projectId, id)?.resolved).toBeFalsy()
    expect(await doFueraHere({ projectId, conversationId: portadaId, messageId: n.id, hilo: id, confirmed: true })).toEqual({ ok: true })
    await settle()
    expect(hiloInfoOf(projectId, id)?.resolved).toBe(true)
    expect(notice()?.hilos?.[0]).toMatchObject({ conversationId: id, stayed: true })
    // Solo la parte que salió se repite aquí, marcada para quedarse: no abre otro hilo ni rehace lo que ya se hizo.
    await until(() => events.filter((e) => e === 'acaba Nuevo menú').length === 2)
    await settle()
    expect(conversationView(projectId, portadaId).messages.filter((m) => m.author.type === 'user').map((m) => m.text).slice(-2)).toEqual(['corrige el panel y rediseña las opciones del menú', 'y rediseña las opciones del menú'])
    expect(events.filter((e) => e === 'empieza Corregir el panel')).toHaveLength(1)
    expect(menu()).toHaveLength(1)
    // Pulsarlo otra vez no hace nada.
    expect(await doFueraHere({ projectId, conversationId: portadaId, messageId: n.id, hilo: id })).toEqual({ ok: true })
    modo = ''
  }, 40_000)
})
