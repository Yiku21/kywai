// @vitest-environment node
// 30 dic 2026: lo que se corrigió al revisar cómo trabajó el equipo en un proyecto de verdad, con el orquestador entero.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunAgentOptions, RunAgentResult } from './agents/types'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunIds, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox, openInbox, resolveInboxWhere } from './inbox'
import { answerPermission } from './permissions'
import { conversationMessages, newConversation } from './conversations'
import { carpetaParches, marcasDe, parchesDe, setGuardaBase } from './agents/guardaMain'
import { memoryOf } from './memory'
import { NOTA_TERMINAL } from './githubPorTerminal'

vi.setConfig({ testTimeout: 60_000 })
const ok = (text: string): RunAgentResult => ({ ok: true, text, usage: { input: 1, output: 1 }, sessionId: 's1' })
let projectId = ''
let title = ''
let plan: Record<string, unknown>[] | null = null
let final = 'Hecho.'
/** Lo que contesta quien coordina, en vez de un plan con una tarea. */
let respuesta: Record<string, unknown> | null = null
let triaje = 'PLAN'
const work: RunAgentOptions[] = []
const reviews: RunAgentOptions[] = []
let verdict = 'VEREDICTO: CUMPLE\nok'
let doWork: (o: RunAgentOptions, n: number) => RunAgentResult | Promise<RunAgentResult> = () => ok('Hecho.')

async function fakeRun(o: RunAgentOptions): Promise<RunAgentResult> {
  if (o.mode === 'plan') {
    if (o.prompt.includes('«VEREDICTO: CUMPLE»')) {
      reviews.push(o)
      return ok(verdict)
    }
    if (o.prompt.includes('Redacta la respuesta final para el usuario')) return ok(final)
    if (o.prompt.includes('No has visto la conversación')) return ok('SIN HUECOS')
    if (o.prompt.includes('Antes de nada decides cómo atender')) return ok(triaje)
    if (respuesta) return ok(JSON.stringify(respuesta))
    return ok(JSON.stringify({ reply: 'Va.', tasks: plan ?? [{ key: 't0', title, description: 'Hazlo entero.', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' }] }))
  }
  work.push(o)
  return doWork(o, work.length)
}
const probar = (o: RunAgentOptions): void => {
  o.onTrace?.({ type: 'tool', id: 'c1', tool: 'command', title: 'Ejecutando: npm test', body: 'npm test' })
  o.onTrace?.({ type: 'result', id: 'c1', ok: true, output: 'ok' })
}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-mejoras-'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude', 'gemini', 'codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  cfg.planReview = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  setGuardaBase(join(env.root, 'guarda'))
  __setBackendsForChecks({ presence: async () => null, run: fakeRun, transientDelays: [0, 0] })
  projectId = store.listProjects()[0].id
})

beforeEach(() => {
  triaje = 'PLAN'
  work.length = 0
  reviews.length = 0
  verdict = 'VEREDICTO: CUMPLE\nok'
  final = 'Hecho.'
  plan = null
  respuesta = null
})

const task = () => store.snapshotProject(projectId).tasks.find((t) => t.title === title)!
const mensajes = (runId: string) => store.snapshotProject(projectId).messages.filter((m) => m.runId === runId && m.author.type !== 'user')
const espera = async (listo: () => boolean): Promise<void> => {
  for (let i = 0; i < 4000 && !listo(); i++) await new Promise((r) => setTimeout(r, 10))
}
async function manda(name: string, text = `Encargo al equipo: ${name}. Hazlo con cuidado y cuéntame el resultado.`): Promise<string> {
  title = name
  return ((await sendMessage({ projectId, text, filePaths: [] })) as { runId: string }).runId
}
async function go(name: string, text?: string): Promise<string> {
  const runId = await manda(name, text)
  await espera(() => activeRunIds().length === 0)
  return runId
}

describe('revisar un PR', () => {
  it('sin pruebas vuelve una vez y, si insiste, no sale «listo para fusionar» en ningún sitio', async () => {
    doWork = () => ok('Revisado el PR 501. Está listo para fusionar.')
    final = 'El PR 501 está listo para fusionar.'
    const run = await go('Revisar el PR 501')
    expect(work).toHaveLength(2)
    expect(work[1].prompt).toContain('no consta que las pruebas se ejecutaran')
    expect(task().result).not.toContain('Está listo para fusionar')
    expect(task().result).toContain('⚠')
    const visto = mensajes(run).map((m) => m.text).join('\n')
    expect(visto).not.toMatch(/está listo para fusionar/)
    expect(reviews.length).toBeGreaterThan(0)
    expect(reviews[0].agent.id).not.toBe('codex')
    expect(reviews[0].prompt).toContain('NO consta')
  })

  it('con las pruebas pasadas sale tal cual', async () => {
    doWork = (o) => {
      probar(o)
      return ok('El PR 502 está listo para fusionar.')
    }
    await go('Revisar el PR 502')
    expect(work).toHaveLength(1)
    expect(task().result).toContain('está listo para fusionar')
    expect(reviews[0].prompt).toContain('se ejecutaron y pasaron')
  })

  it('una consulta rápida o una respuesta directa no lo dan por listo sin pruebas; con ellas, sí', async () => {
    const dicho = (run: string) => mensajes(run).map((m) => m.text).join('\n')
    const pregunta = async (n: number, como: 'mirar' | 'directa') => {
      newConversation(projectId)
      triaje = como === 'mirar' ? 'MIRAR' : 'PLAN'
      respuesta = como === 'directa' ? { reply: `Sí, el PR ${n} está listo para fusionar.`, tasks: [] } : null
      doWork = () => ok(`Sí. He mirado el diff y el PR ${n} está listo para fusionar.`)
      const run = await go('x', `¿Está listo para fusionar el PR ${n}?`)
      triaje = 'PLAN'
      respuesta = null
      return dicho(run)
    }
    for (const como of ['mirar', 'directa'] as const) {
      const t = await pregunta(521, como)
      expect(t).not.toMatch(/está listo para fusionar/)
      expect(t).toContain('⚠')
    }
    newConversation(projectId)
    doWork = (o) => {
      probar(o)
      return ok('El PR 522 está bien.')
    }
    await go('Revisar el PR 522')
    for (const como of ['mirar', 'directa'] as const) expect(await pregunta(522, como)).toMatch(/está listo para fusionar/)
    // Las pruebas las pasó GitHub y la consulta lo vio.
    newConversation(projectId)
    triaje = 'MIRAR'
    doWork = (o) => {
      o.onTrace?.({ type: 'tool', id: 'g1', tool: 'command', title: 'Ejecutando: gh pr checks 525', body: 'gh pr checks 525' })
      o.onTrace?.({ type: 'result', id: 'g1', ok: true, output: 'test\tpass\t1m2s\thttps://github.com/a/b/actions/runs/1' })
      return ok('El PR 525 está listo para fusionar: sus pruebas pasan en GitHub.')
    }
    expect(dicho(await go('x', '¿Está listo para fusionar el PR 525?'))).toMatch(/está listo para fusionar/)
  })

  it('una revisión encargada como rápida se hace entera', async () => {
    newConversation(projectId)
    doWork = () => ok('Tiene un fallo.')
    plan = [{ key: 'a', title: 'Revisar el PR 523', description: 'Mira el PR 523.', agent: 'codex', difficulty: 'easy', dependsOn: [], deliverable: 'text', quick: true }]
    await go('Revisar el PR 523')
    expect(task().quick).toBeFalsy()
    expect(reviews.length).toBeGreaterThan(0)
  })

  it('si el segundo revisor falla, la hace otro y nadie dice que lo pediste tú', async () => {
    newConversation(projectId)
    doWork = () => ok('Tiene dos fallos.')
    await go('Revisar el PR 524')
    const primero = work[0].agent.id
    doWork = (o) => (o.agent.id === primero ? ok('Tiene dos fallos.') : ({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'no va' } as RunAgentResult))
    const run = await go('Revisar el PR 524')
    expect(mensajes(run).map((m) => m.text).join('\n')).not.toMatch(/pediste que/)
    expect(store.snapshotProject(projectId).tasks.filter((t) => t.runId === run).some((t) => t.status === 'done')).toBe(true)
  })

  it('«Segunda revisión del PR» también cambia de agente', async () => {
    doWork = () => ok('Tiene dos fallos.')
    await go('Revisar el PR 507')
    const primero = work[0].agent.id
    work.length = 0
    await go('Segunda revisión del PR 507')
    expect(work[0].agent.id).not.toBe(primero)
  })

  it('otra revisión del mismo PR la hace otro agente', async () => {
    doWork = () => ok('Tiene dos fallos.')
    await go('Revisar el PR 503')
    expect(work[0].agent.id).toBe('codex')
    work.length = 0
    // También si la primera se hizo en otro chat.
    newConversation(projectId)
    await go('Revisar otra vez el PR 503')
    expect(work[0].agent.id).not.toBe('codex')
  })
})

describe('una tarea, un PR', () => {
  it('lo que el revisor ve en otro PR no devuelve la tarea y se propone aparte', async () => {
    doWork = (o) => {
      writeFileSync(join(o.cwd, 'arreglo.ts'), 'export const a = 1\n')
      o.onFile?.(join(o.cwd, 'arreglo.ts'))
      return ok('Arreglado.')
    }
    verdict = 'VEREDICTO: FALLOS\n- PR #605: falta validar el permiso'
    const run = await go('Arreglar el PR 604')
    expect(work).toHaveLength(1)
    expect(work[0].prompt).toContain('solo del PR #604')
    expect(task().verification?.status).toBe('passed')
    const p = mensajes(run).find((m) => m.proposal)?.proposal
    expect(p?.status).toBe('pending')
    expect(p?.tasks.map((t) => t.title)).toEqual(['Corregir lo visto en el PR #605'])
    // Un mensaje nuevo no la cambia ni la aprueba: es aparte.
    doWork = () => ok('Hecho.')
    await go('Cambiar el color del botón')
    expect(task().status).toBe('done')
    expect(mensajes(run).find((m) => m.proposal)?.proposal?.status).toBe('pending')
  })
})

describe('GitHub por terminal', () => {
  it('lo recuerda para el proyecto y se lo dice al agente', async () => {
    doWork = () => ok('Hecho.')
    await go('Mirar las ramas', 'Encargo al equipo: mirar las ramas del repositorio. Usa GitHub por terminal, no Composio.')
    expect(memoryOf(projectId).some((e) => e.text === NOTA_TERMINAL && e.status === 'confirmed')).toBe(true)
    work.length = 0
    await go('Mirar los issues')
    expect(work[0].prompt).toContain('GitHub por terminal')
  })
})

describe('subir solo con permiso', () => {
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', ...a], { cwd, encoding: 'utf8' }).trim()
  const cambia = (o: RunAgentOptions, n: number): RunAgentResult => {
    if (o.prompt.includes('Los cambios ya están hechos en la carpeta')) return ok('Subido.')
    if (!existsSync(join(o.cwd, '.git'))) {
      git(o.cwd, 'init', '-q')
      git(o.cwd, 'remote', 'add', 'origin', 'https://example.com/x.git')
    }
    writeFileSync(join(o.cwd, `cambio-${n}.ts`), `export const n = ${Date.now()}\n`)
    o.onFile?.(join(o.cwd, `cambio-${n}.ts`))
    git(o.cwd, 'add', `cambio-${n}.ts`)
    git(o.cwd, 'commit', '-q', '-m', 'cambio')
    return ok('El arreglo está hecho.')
  }
  const texto = (n: string) => `Encargo al equipo: ${n}. No subas nada sin mi permiso.`
  const contesta = (id: string, r: 'once' | 'deny'): void => {
    answerPermission(id, r)
    resolveInboxWhere((i) => i.id === id, 'Contestado')
  }
  const pendiente = () => parchesDe(projectId).find((p) => p.taskId === task()?.id)
  const boton = () => openInbox().find((i) => i.kind === 'permission' && i.taskId === task()?.id)

  it('sale el botón, los commits quedan parados y, con el sí, el agente vuelve a subirlos', async () => {
    doWork = cambia
    await manda('Arreglar el botón de cobro', texto('Arreglar el botón de cobro'))
    await espera(() => !!boton())
    expect(work[0].prompt).toContain('No subas nada todavía')
    expect(pendiente()?.estado).toBe('espera')
    expect(marcasDe(task().id).length).toBeGreaterThan(1)
    expect(existsSync(join(carpetaParches(), task().id))).toBe(true)
    contesta(boton()!.id, 'once')
    await espera(() => activeRunIds().length === 0)
    expect(work[work.length - 1].prompt).toContain('Permiso concedido')
    expect(task().status).toBe('done')
    expect(pendiente()).toBeUndefined()
    expect(existsSync(join(carpetaParches(), task().id))).toBe(false)
  })

  it('con el no, termina sin subir, las demás tareas lo saben y «súbelo» lo suelta', async () => {
    doWork = cambia
    await manda('Arreglar el menú', texto('Arreglar el menú'))
    await espera(() => !!boton())
    contesta(boton()!.id, 'deny')
    await espera(() => activeRunIds().length === 0)
    const primera = task()
    const suyo = () => parchesDe(projectId).find((p) => p.taskId === primera.id)
    expect(primera.status).toBe('done')
    expect(primera.result).toContain('No se ha subido nada')
    expect(primera.result).toContain('El arreglo está hecho')
    expect(suyo()?.estado).toBe('negado')
    work.length = 0
    doWork = () => ok('Hecho.')
    await go('Mirar los colores')
    expect(work[0].prompt).toContain('«Arreglar el menú» (el usuario dijo que no)')
    await go('Subir el menú', 'Súbelo a GitHub, encárgaselo al equipo')
    expect(suyo()).toBeUndefined()
  })

  it('el permiso para otra cosa no da permiso para subir', async () => {
    const cfg = getConfig()
    const antes = cfg.agentAccess
    cfg.agentAccess = 'ask'
    try {
      doWork = (o, n) => (n === 1 ? ok('PERMISO: instalar las dependencias') : cambia(o, n))
      await manda('Arreglar el pie', texto('Arreglar el pie'))
      await espera(() => !!boton())
      contesta(boton()!.id, 'once')
      await espera(() => work.length > 1 && !!boton())
      expect(work[1].prompt).toContain('Permiso concedido')
      expect(work[1].prompt).toContain('No subas nada todavía')
      expect(pendiente()?.estado).toBe('espera')
      contesta(boton()!.id, 'deny')
      await espera(() => activeRunIds().length === 0)
      expect(pendiente()?.estado).toBe('negado')
    } finally {
      cfg.agentAccess = antes
    }
  })

  it('lo hecho en una copia aparte también sale con su botón y queda protegido', async () => {
    let suelta = (): void => undefined
    const ocupada = new Promise<void>((r) => (suelta = r))
    doWork = async (o) => {
      if (o.prompt.includes('Tu tarea: Ocupar la carpeta')) {
        await ocupada
        return ok('Hecho.')
      }
      if (o.prompt.includes('Los cambios ya están hechos en la carpeta')) return ok('Subido.')
      writeFileSync(join(o.cwd, 'en-copia.ts'), 'export const copia = 1\n')
      o.onFile?.(join(o.cwd, 'en-copia.ts'))
      return ok('Arreglado en su copia.')
    }
    await manda('Ocupar la carpeta')
    await espera(() => work.length === 1)
    newConversation(projectId)
    await manda('Arreglar la cabecera', texto('Arreglar la cabecera'))
    const aviso = () => openInbox().find((i) => i.kind === 'permission')
    await espera(() => !!aviso())
    const copia = work.find((o) => o.prompt.includes('Tu tarea: Arreglar la cabecera'))!
    expect(copia.cwd).not.toBe(work[0].cwd)
    const p = parchesDe(projectId).find((x) => x.title === 'Arreglar la cabecera')!
    expect(marcasDe(p.taskId)).toContain(git(work[0].cwd, 'hash-object', 'en-copia.ts'))
    contesta(aviso()!.id, 'once')
    await espera(() => work.some((o) => o.prompt.includes('Los cambios ya están hechos en la carpeta')))
    const vuelve = work[work.length - 1]
    // La copia no lleva el repositorio: a subir se va a la carpeta del proyecto aunque esté ocupada.
    expect(vuelve.cwd).toBe(work[0].cwd)
    // La sesión era de la copia, que ya no existe: empieza de nuevo sabiendo lo que hizo.
    expect(vuelve.resume).toBeUndefined()
    expect(vuelve.prompt).toContain('Arreglado en su copia.')
    suelta()
    await espera(() => activeRunIds().length === 0)
  })

  it('un parche negado sigue parado aunque otra tarea siga con su archivo', async () => {
    let dir = ''
    doWork = (o) => {
      dir = o.cwd
      writeFileSync(join(o.cwd, 'mismo.ts'), 'negado\n')
      o.onFile?.(join(o.cwd, 'mismo.ts'))
      return ok('Hecho.')
    }
    await manda('Arreglar el rótulo', texto('Arreglar el rótulo'))
    await espera(() => !!boton())
    contesta(boton()!.id, 'deny')
    await espera(() => activeRunIds().length === 0)
    const id = task().id
    doWork = (o) => {
      writeFileSync(join(o.cwd, 'mismo.ts'), 'negado\n// comentario\n')
      o.onFile?.(join(o.cwd, 'mismo.ts'))
      return ok('Hecho.')
    }
    // En otro chat: en este, lo que pidió sigue valiendo y saldría su propio botón.
    newConversation(projectId)
    await go('Comentar el rótulo')
    expect(marcasDe(id)).toContain(git(dir, 'hash-object', 'mismo.ts'))
    await go('Subir todo menos eso', 'Encargo al equipo: sube los cambios, todos menos arreglar el rótulo')
    expect(parchesDe(projectId).some((p) => p.taskId === id)).toBe(true)
  })

  it('si el paso siguiente falla, lo hecho sigue protegido y sale su botón', async () => {
    let durante = 0
    doWork = (o, n) => {
      if (o.prompt.includes('Tu tarea: Arreglar el carrito')) return cambia(o, n + 100)
      durante = Math.max(durante, parchesDe(projectId).filter((p) => p.title === 'Arreglar el carrito').length)
      return { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'no arranca' } as RunAgentResult
    }
    const base = { description: 'Hazlo entero.', agent: 'codex', difficulty: 'medium' }
    plan = [
      { ...base, key: 'a', title: 'Arreglar el carrito', dependsOn: [], deliverable: 'file' },
      { ...base, key: 'b', title: 'Probar el carrito', dependsOn: ['a'], deliverable: 'text' }
    ]
    await manda('Arreglar el carrito', texto('Arreglar el carrito y probarlo'))
    await espera(() => activeRunIds().length === 0)
    expect(durante).toBeGreaterThan(0)
    await espera(() => !!boton())
    // Al fallar se vuelve a planificar: hay un parche por cada intento.
    for (const i of openInbox().filter((x) => x.kind === 'permission')) contesta(i.id, 'deny')
    await espera(() => parchesDe(projectId).every((p) => p.estado === 'negado'))
    expect(pendiente()?.estado).toBe('negado')
  })

  it('una rutina no se queda esperando: termina y deja el botón', async () => {
    doWork = (o, n) => cambia(o, n + 200)
    title = 'Arreglar el aviso'
    await sendMessage({ projectId, text: texto('Arreglar el aviso'), filePaths: [] }, { routine: { id: 'r1', name: 'Diaria' } } as never)
    await espera(() => activeRunIds().length === 0)
    expect(task().status).toBe('done')
    await espera(() => !!boton())
    expect(pendiente()?.estado).toBe('espera')
    // Con el sí, desde otro chat, el encargo de subirlo va al chat donde se pidió.
    const suyo = pendiente()!
    newConversation(projectId)
    doWork = () => ok('Subido.')
    work.length = 0
    contesta(openInbox().find((i) => i.kind === 'permission' && i.taskId === suyo.taskId)!.id, 'once')
    await espera(() => work.length > 0 && activeRunIds().length === 0)
    expect(parchesDe(projectId).some((p) => p.taskId === suyo.taskId)).toBe(false)
    expect(conversationMessages(projectId, suyo.chat).some((m) => m.author.type === 'user' && m.text.includes('Sube a GitHub los cambios de «Arreglar el aviso»'))).toBe(true)
  })

  it('«abre un PR y no hagas merge» no pide permiso para subir', async () => {
    doWork = (o, n) => cambia(o, n + 300)
    await go('Arreglar el cobro', 'Encargo al equipo: arreglar el cobro y abre un PR. No hagas merge.')
    expect(work[0].prompt).not.toContain('No subas nada todavía')
    expect(pendiente()).toBeUndefined()
  })

  it('en un chat nuevo sigue protegido y «súbelo» saca el botón en vez de adivinar', async () => {
    const id = parchesDe(projectId).find((p) => p.title === 'Arreglar el pie')!.taskId
    newConversation(projectId)
    doWork = () => ok('Hecho.')
    await go('Mirar los tipos de letra')
    expect(work[0].prompt).toContain('«Arreglar el pie» (el usuario dijo que no)')
    work.length = 0
    await go('Subir el precio', 'Sube el precio del plan Pro a 20 €, encárgaselo al equipo')
    expect(parchesDe(projectId).some((p) => p.taskId === id)).toBe(true)
    work.length = 0
    await manda('Subir lo pendiente', 'Súbelo a GitHub, encárgaselo al equipo')
    await espera(() => !!boton())
    expect(work).toHaveLength(0)
    // Un botón por cada parche que podría ser.
    await espera(() => {
      for (const i of openInbox().filter((x) => x.kind === 'permission')) contesta(i.id, 'once')
      return activeRunIds().length === 0
    })
    expect(work.filter((o) => o.prompt.includes('Tu tarea: Subir lo pendiente'))).toHaveLength(1)
    expect(parchesDe(projectId).some((p) => p.taskId === id)).toBe(false)
  })

  it('un cambio pedido con el botón abierto se hace y se vuelve a preguntar', async () => {
    newConversation(projectId)
    doWork = cambia
    await manda('Arreglar el pie de página', texto('Arreglar el pie de página'))
    await espera(() => !!boton())
    const [viejo, antes] = [boton()!.id, marcasDe(task().id)]
    respuesta = { reply: 'Se lo paso.', tasks: [], addTo: [{ task: String(task().seq), text: 'Pon el botón en verde.' }] }
    await sendMessage({ projectId, text: 'Antes de subirlo pon el botón en verde.', filePaths: [] })
    await espera(() => work.length === 2 && !!boton() && boton()!.id !== viejo)
    expect(work[1].prompt).toContain('Pon el botón en verde.')
    // Lo de antes y lo nuevo siguen parados.
    expect(marcasDe(task().id)).toEqual(expect.arrayContaining(antes))
    expect(marcasDe(task().id).length).toBeGreaterThan(antes.length)
    contesta(boton()!.id, 'deny')
    await espera(() => activeRunIds().length === 0)
    expect(pendiente()?.estado).toBe('negado')
  })

  it('«súbelo» con el botón abierto vale aunque quien coordina no cree ninguna tarea', async () => {
    newConversation(projectId)
    doWork = cambia
    await manda('Arreglar el buscador', texto('Arreglar el buscador'))
    await espera(() => !!boton())
    respuesta = { reply: 'Va.', tasks: [] }
    await sendMessage({ projectId, text: 'Súbelo', filePaths: [] })
    await espera(() => activeRunIds().length === 0)
    expect(work[work.length - 1].prompt).toContain('Permiso concedido')
    expect(pendiente()).toBeUndefined()
  })

  it('en un mensaje directo, el agente se entera del permiso', async () => {
    newConversation(projectId)
    doWork = (o, n) => (o.prompt.includes('Permiso concedido') ? ok('Subido.') : cambia(o, n))
    await sendMessage({ projectId, text: '@codex Arregla el logo. No subas nada sin mi permiso.', filePaths: [] })
    const suyo = () => openInbox().find((i) => i.kind === 'permission' && i.title.includes('GitHub') && activeRunIds().includes(i.runId ?? ''))
    await espera(() => !!suyo())
    contesta(suyo()!.id, 'once')
    await espera(() => activeRunIds().length === 0)
    expect(work).toHaveLength(2)
    expect(work[1].prompt).toContain('lo que dijera antes de no subirlos ya no cuenta')
  })

  it('el commit de una tarea que acabó un instante antes no cuenta como de la siguiente', async () => {
    newConversation(projectId)
    // Git fecha por segundos: con el commit en el futuro pasa siempre lo que en un equipo rápido pasa a veces.
    doWork = (o) => {
      writeFileSync(join(o.cwd, 'pie.ts'), `export const p = ${Date.now()}\n`)
      o.onFile?.(join(o.cwd, 'pie.ts'))
      git(o.cwd, 'add', 'pie.ts')
      execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', 'commit', '-q', '-m', 'pie'], { cwd: o.cwd, env: { ...process.env, GIT_COMMITTER_DATE: new Date(Date.now() + 120_000).toISOString() } })
      return ok('El pie está hecho.')
    }
    await go('Arreglar el pie')
    const pie = task()
    store.upsertTask({ ...pie, finishedAt: Date.now() + 120_000 })
    doWork = (o) => {
      writeFileSync(join(o.cwd, 'cabecera.ts'), `export const c = ${Date.now()}\n`)
      o.onFile?.(join(o.cwd, 'cabecera.ts'))
      return ok('La cabecera está hecha.')
    }
    await manda('Arreglar la cabecera', texto('Arreglar la cabecera'))
    await espera(() => !!boton())
    expect(pendiente()!.archivos!.map((f) => f.split('/').at(-1))).toEqual(['cabecera.ts'])
    contesta(boton()!.id, 'deny')
    await espera(() => activeRunIds().length === 0)
  })

  it('tras un no, «cámbialo y súbelo» sobre lo mismo vuelve a sacar el botón', async () => {
    newConversation(projectId)
    const mismo = (o: RunAgentOptions): RunAgentResult => {
      writeFileSync(join(o.cwd, 'color.ts'), `export const c = ${Date.now()}\n`)
      o.onFile?.(join(o.cwd, 'color.ts'))
      return ok('El arreglo está hecho.')
    }
    doWork = mismo
    await manda('Cambiar el color del menú', texto('Cambiar el color del menú'))
    await espera(() => !!boton())
    const primera = task().id
    contesta(boton()!.id, 'deny')
    await espera(() => activeRunIds().length === 0)
    const suyos = () => openInbox().filter((i) => i.kind === 'permission' && (i.taskId === primera || i.taskId === task().id))
    // Un solo botón, el de la versión nueva: con el no se quedan las dos y con el sí salen las dos.
    for (const r of ['deny', 'once'] as const) {
      await manda(`Poner el menú en verde ${r}`, 'Encargo al equipo: pon el menú en verde y súbelo.')
      await espera(() => !!boton())
      expect(suyos()).toHaveLength(1)
      contesta(boton()!.id, r)
      await espera(() => activeRunIds().length === 0)
      await new Promise((ok) => setTimeout(ok, 300))
      // Si queda alguno, que se vea cuál y con qué archivos.
      const queda = suyos().map((i) => ({ r, primera: i.taskId === primera, titulo: i.title, detalle: i.detail, parches: parchesDe(projectId).map((p) => [p.title, p.estado, p.archivos]) }))
      expect(queda).toEqual([])
      expect(parchesDe(projectId).some((p) => p.taskId === primera)).toBe(r === 'deny')
    }
  })

  it('haber permitido otra cosa «siempre en esta sesión» no permite subir, y un cambio pedido entonces se vuelve a preguntar', async () => {
    newConversation(projectId)
    const cfg = getConfig()
    const antes = cfg.agentAccess
    cfg.agentAccess = 'ask'
    try {
      doWork = (_o, n) => ok(n === 1 ? 'PERMISO: instalar las dependencias' : 'Hecho.')
      await manda('Instalar lo que falta')
      await espera(() => !!boton())
      answerPermission(boton()!.id, 'session')
      resolveInboxWhere((i) => i.id === boton()?.id, 'Contestado')
      await espera(() => activeRunIds().length === 0)
      work.length = 0
      doWork = (o, n) => {
        cambia(o, n + 400)
        return ok('PERMISO: hacer push de los cambios a GitHub')
      }
      await manda('Arreglar el filtro', texto('Arreglar el filtro'))
      await espera(() => !!boton())
      expect(boton()).toBeTruthy()
      const viejo = boton()!.id
      respuesta = { reply: 'Se lo paso.', tasks: [], addTo: [{ task: String(task().seq), text: 'Pon el filtro en azul.' }] }
      await sendMessage({ projectId, text: 'Antes de subirlo pon el filtro en azul.', filePaths: [] })
      await espera(() => work.length === 2 && !!boton() && boton()!.id !== viejo)
      expect(work[1].prompt).toContain('Pon el filtro en azul.')
      expect(work[1].prompt).not.toContain('Permiso denegado')
      doWork = () => ok('Hecho.')
      contesta(boton()!.id, 'deny')
      await espera(() => activeRunIds().length === 0)
      expect(pendiente()?.estado).toBe('negado')
    } finally {
      cfg.agentAccess = antes
    }
  })

  it('los botones sin contestar no ocupan el turno de otras tareas', async () => {
    const cfg = getConfig()
    const antes = cfg.maxParallel
    cfg.maxParallel = 1
    try {
      newConversation(projectId)
      doWork = (o, n) => (o.prompt.includes('No subas nada todavía') ? cambia(o, n + 500) : ok('Hecho.'))
      await manda('Arreglar el sello', texto('Arreglar el sello'))
      await espera(() => !!boton())
      const suyo = boton()!.id
      newConversation(projectId)
      work.length = 0
      await manda('Contar las páginas')
      await espera(() => task()?.status === 'done')
      expect(work).toHaveLength(1)
      contesta(suyo, 'deny')
      await espera(() => activeRunIds().length === 0)
    } finally {
      cfg.maxParallel = antes
    }
  })
})
