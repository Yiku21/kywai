import { describe, expect, it } from 'vitest'
import type { ChatMessage, ConversationSummary, Task } from './types'
import { HILO_LIMITS, parseFuera, buildHiloText, cleanHiloBrief, cleanHiloTitle, hiloGroupOf, hiloNeedOf, hiloStateOf, hiloWaitIndexes, hilosByGroup, hiloSections, prNumber, liveHilos, parsePlanHilos, parseProposedHilos, parseToHilo, withHilos, type HiloState } from './hilos'

const task = (over: Partial<Task>): Task => ({ id: 't', projectId: 'p', runId: 'r1', title: 'T', description: '', agentId: 'claude', dependsOn: [], status: 'done', difficulty: 'medium', createdAt: 1, artifactIds: [], ...over })
const msg = (over: Partial<ChatMessage>): ChatMessage => ({ id: 'm', projectId: 'p', author: { type: 'user' }, text: 'x', createdAt: 1, ...over })
const conv = (id: string, over: Partial<ConversationSummary> = {}, hilo?: { parentId?: string; state?: HiloState; resolved?: boolean }): ConversationSummary => ({
  id,
  projectId: 'p',
  title: id,
  createdAt: 1,
  updatedAt: 1,
  messageCount: 1,
  ...(hilo ? { hilo: { goal: 'g', attachedMessageIds: [], createdAt: 1, by: 'coordinador', parentId: hilo.parentId, resolved: hilo.resolved, state: hilo.state ?? 'listo' } } : {}),
  ...over
})

describe('títulos y encargos', () => {
  it('el título queda en una línea, sin comillas ni punto final', () => {
    expect(cleanHiloTitle('  «Arreglar el botón de exportar».  ')).toBe('Arreglar el botón de exportar')
    expect(cleanHiloTitle('"Subir\nel precio"')).toBe('Subir el precio')
  })
  it('un título largo se corta en una palabra y no pasa del tope', () => {
    const t = cleanHiloTitle('Preparar la presentación completa del lanzamiento de la versión nueva para los inversores')
    expect(t.length).toBeLessThanOrEqual(HILO_LIMITS.title)
    expect(t.endsWith(' ')).toBe(false)
    expect('Preparar la presentación completa del lanzamiento de la versión nueva para los inversores').toContain(t)
  })
  it('el encargo se limpia y se corta al tope', () => {
    expect(cleanHiloBrief('  hola\r\n\r\n\r\n\r\nadiós  ')).toBe('hola\n\nadiós')
    expect(cleanHiloBrief('a'.repeat(5000)).length).toBeLessThanOrEqual(HILO_LIMITS.brief)
  })
})

describe('lo que pide el plan', () => {
  it('hilos: exige título y encargo, quita adjuntos repetidos y cuenta como mucho HILO_LIMITS.perMessage', () => {
    const out = parsePlanHilos([
      { title: 'Arreglar exportar.', brief: 'Que exporte a PDF', attach: ['abc12345', 'abc12345', ' def67890 ', 7], agent: 'claude' },
      { title: '', brief: 'sin título' },
      { title: 'Sin encargo' },
      'texto suelto',
      { title: 'B', brief: 'b' },
      { title: 'C', brief: 'c' },
      { title: 'D', brief: 'd' },
      { title: 'E', brief: 'e' },
      { title: 'F', brief: 'f' },
      { title: 'G', brief: 'g' }
    ])
    expect(HILO_LIMITS.perMessage).toBe(6)
    expect(out).toHaveLength(6)
    expect(out[0]).toEqual({ title: 'Arreglar exportar', brief: 'Que exporte a PDF', attach: ['abc12345', 'def67890'], agent: 'claude' })
    expect(out[1].attach).toEqual([])
  })
  it('un solo objeto también vale, y los adjuntos tienen tope', () => {
    const out = parsePlanHilos({ title: 'Uno', brief: 'x', attach: Array.from({ length: 20 }, (_, i) => `ref${i}abcd`) })
    expect(out).toHaveLength(1)
    expect(out[0].attach).toHaveLength(HILO_LIMITS.attach)
  })
  it('hilos con sus tareas ya repartidas y a qué otros esperan', () => {
    const [a, b, c] = parsePlanHilos([
      { title: 'Servidor', brief: 'x', tasks: [{ key: 's1' }] },
      { title: 'Interfaz', brief: 'y', tasks: [] },
      { title: 'Unir', brief: 'z', after: [1, 'Interfaz', 'Interfaz', 'Nadie'] }
    ])
    expect(a.tasks).toEqual([{ key: 's1' }])
    expect(b.tasks).toBeUndefined()
    expect(c.after).toEqual(['1', 'Interfaz', 'Nadie'])
    expect(hiloWaitIndexes([a, b, c])).toEqual([[], [], [0, 1]])
  })
  it('solo se espera a hilos que van antes: sin esperas en círculo', () => {
    expect(hiloWaitIndexes([{ title: 'A', after: ['2'] }, { title: 'B', after: ['1', '2'] }])).toEqual([[], [0]])
  })
  it('toHilo: ids sin repetir, de texto o de objeto', () => {
    expect(parseToHilo(['c-1', 'c-1', { hilo: 'c-2' }, { id: 'c-3' }, '', 5])).toEqual([{ hilo: 'c-1' }, { hilo: 'c-2' }, { hilo: 'c-3' }])
    expect(parseToHilo(undefined)).toEqual([])
  })
})

describe('estado de un hilo', () => {
  it('resuelto manda sobre todo', () => {
    expect(hiloStateOf({ resolved: true, tasks: [task({ status: 'running' })], messages: [] })).toBe('resuelto')
  })
  it('te necesita: tarea bloqueada, plan por aprobar, preguntas sin contestar o permiso pendiente', () => {
    expect(hiloStateOf({ tasks: [task({ status: 'failed', needsYou: true })], messages: [] })).toBe('te_necesita')
    expect(hiloStateOf({ tasks: [], messages: [msg({ proposal: { status: 'pending', tasks: [], request: 'x' } })] })).toBe('te_necesita')
    expect(hiloStateOf({ tasks: [], messages: [msg({ questions: { items: [] } })] })).toBe('te_necesita')
    expect(hiloStateOf({ tasks: [], messages: [msg({ questions: { items: [], answered: { at: 1, answers: [] } } })] })).toBe('listo')
    expect(hiloStateOf({ tasks: [], messages: [msg({ permission: { inboxId: 'i', state: 'pending' } })] })).toBe('te_necesita')
  })
  it('trabajando: tareas en marcha, en cola o el motor ocupado', () => {
    expect(hiloStateOf({ tasks: [task({ status: 'running' })], messages: [] })).toBe('trabajando')
    expect(hiloStateOf({ tasks: [task({ status: 'pending' })], messages: [] })).toBe('trabajando')
    expect(hiloStateOf({ busy: true, tasks: [], messages: [] })).toBe('trabajando')
  })
  it('falló si lo último que se pidió no salió; listo si terminó', () => {
    expect(hiloStateOf({ tasks: [task({ status: 'done', runId: 'a', createdAt: 1 }), task({ status: 'failed', runId: 'b', createdAt: 2 })], messages: [] })).toBe('fallo')
    expect(hiloStateOf({ tasks: [task({ status: 'failed', runId: 'a', createdAt: 1 }), task({ status: 'done', runId: 'b', createdAt: 2 })], messages: [] })).toBe('listo')
    expect(hiloStateOf({ tasks: [], messages: [msg({})] })).toBe('listo')
  })
})

describe('lista de la barra lateral', () => {
  const list = [
    conv('chat1'),
    conv('h-listo', {}, { parentId: 'chat1', state: 'listo' }),
    conv('h-espera', {}, { parentId: 'chat1', state: 'te_necesita' }),
    conv('h-resuelto', {}, { parentId: 'chat1', resolved: true }),
    conv('chat2'),
    conv('h-huerfano', {}, { parentId: 'borrado', state: 'trabajando' })
  ]
  it('cada hilo vivo cuelga de su chat, el que espera primero, y los resueltos no salen', () => {
    expect(withHilos(list).map((r) => `${r.depth}:${r.c.id}`)).toEqual(['0:chat1', '1:h-espera', '1:h-listo', '0:chat2', '0:h-huerfano'])
  })
  it('liveHilos deja fuera los resueltos', () => {
    expect(liveHilos(list).map((c) => c.id)).toEqual(['h-espera', 'h-huerfano', 'h-listo'])
  })
})

describe('primer mensaje del hilo', () => {
  it('lleva el encargo y los mensajes elegidos tal cual, cada uno cortado al tope', () => {
    const text = buildHiloText('Arregla X', [{ who: 'Tú', text: 'el botón no va' }, { who: 'Claude', text: 'y'.repeat(5000) }, { who: 'Tú', text: '   ' }], 'Mensajes:')
    expect(text.startsWith('Arregla X\n\nMensajes:\n— Tú: el botón no va\n— Claude: yyy')).toBe(true)
    expect(text.length).toBeLessThan(HILO_LIMITS.attachChars + 200)
    expect(buildHiloText('Solo encargo', [], 'Mensajes:')).toBe('Solo encargo')
  })
})

describe('panel de hilos (vistas 1 y 4, 26 dic 2026)', () => {
  it('dice qué espera cada hilo: la pregunta, el permiso, el plan, la clave o el bloqueo', () => {
    expect(hiloNeedOf([], [msg({ questions: { items: [{ question: '¿En qué   moneda cobra la tienda?', options: [] }] } })])).toEqual({ kind: 'pregunta', text: '¿En qué moneda cobra la tienda?' })
    expect(hiloNeedOf([], [msg({ text: 'Quiere borrar build/', permission: { inboxId: 'i', state: 'pending' } })])).toEqual({ kind: 'permiso', text: 'Quiere borrar build/' })
    expect(hiloNeedOf([], [msg({ proposal: { status: 'pending' } as ChatMessage['proposal'] })])).toEqual({ kind: 'plan' })
    expect(hiloNeedOf([task({ needsYou: true, status: 'blocked', title: 'Subir la web', blockedNote: { by: 'claude', text: 'Falta la clave del FTP' } })], [])).toEqual({ kind: 'bloqueo', text: 'Falta la clave del FTP' })
    expect(hiloNeedOf([task({})], [msg({})])).toBeUndefined()
    expect(hiloNeedOf([], [msg({ questions: { items: [{ question: 'x'.repeat(300), options: [] }] } })])!.text!.length).toBeLessThanOrEqual(140)
  })

  it('agrupa los hilos de un chat por cómo van, con los que esperan a otros aparte y solo los últimos resueltos', () => {
    const list = [
      conv('a', { updatedAt: 5 }, { parentId: 'main', state: 'listo' }),
      conv('b', {}, { parentId: 'main', state: 'te_necesita' }),
      conv('c', {}, { parentId: 'main', state: 'trabajando' }),
      { ...conv('d', {}, { parentId: 'main', state: 'trabajando' }), hilo: { ...conv('d', {}, { parentId: 'main', state: 'trabajando' }).hilo!, waitsFor: ['c'] } },
      conv('e', {}, { parentId: 'main', state: 'fallo' }),
      ...Array.from({ length: 7 }, (_, i) => conv(`r${i}`, { updatedAt: i }, { parentId: 'main', state: 'resuelto', resolved: true })),
      conv('otro', {}, { parentId: 'otro-chat', state: 'listo' }),
      conv('main')
    ]
    const g = hilosByGroup(list, 'main')
    expect(g.listo.map((c) => c.id)).toEqual(['a'])
    expect(g.te_necesita.map((c) => c.id)).toEqual(['b'])
    expect(g.trabajando.map((c) => c.id)).toEqual(['c'])
    expect(g.espera.map((c) => c.id)).toEqual(['d'])
    expect(g.fallo.map((c) => c.id)).toEqual(['e'])
    expect(g.resuelto.map((c) => c.id)).toEqual(['r6', 'r5', 'r4', 'r3', 'r2'])
    expect(hilosByGroup(list, undefined).listo).toEqual([])
    expect(hiloGroupOf({ state: 'te_necesita', waitsFor: ['x'] })).toBe('te_necesita')
    expect(hiloGroupOf({ state: 'listo', notStarted: true })).toBe('fallo')
    // Como en Claude Projects (27 dic 2026): tres secciones; lo que te espera arriba.
    const sec = hiloSections(list, 'main')
    expect(sec.map((x) => x.key)).toEqual(['te_espera', 'trabajando', 'sin_actividad'])
    expect(sec[0].items.map((x) => `${x.c.id}:${x.group}`)).toEqual(['b:te_necesita', 'a:listo'])
    expect(sec[1].items.map((x) => x.c.id)).toEqual(['c', 'd'])
    expect(sec[2].items.map((x) => x.c.id)).toEqual(['e', 'r6', 'r5', 'r4', 'r3', 'r2'])
    expect(hiloSections(list, undefined).every((x) => x.items.length === 0)).toBe(true)
  })

  it('el buscador filtra por título sin mayúsculas ni acentos, y el PR sale por su número', () => {
    const list = [conv('a', { title: 'Configurar acceso a AWS' }, { parentId: 'main', state: 'listo' }), conv('b', { title: 'Diseño de la tienda' }, { parentId: 'main', state: 'trabajando' })]
    const found = hiloSections(list, 'main', 'DISENO').flatMap((x) => x.items.map((i) => i.c.id))
    expect(found).toEqual(['b'])
    expect(prNumber('https://github.com/Yiku21/kywai/pull/1128')).toBe('#1128')
    expect(prNumber('https://github.com/Yiku21/kywai/compare/master...rama')).toBe('')
    expect(prNumber(undefined)).toBe('')
  })

  it('los hilos propuestos se limpian: con título y encargo, sin repetir ni lo que ya se abre, como mucho 3', () => {
    const out = parseProposedHilos(
      [
        { title: 'Añadir pruebas al cobro', brief: 'Pruebas' },
        { title: 'añadir pruebas al cobro.', brief: 'Otra vez' },
        { title: 'Hacer el servidor', brief: 'Ya va en hilos' },
        { title: 'Sin encargo' },
        { titulo: 'Traducir la pantalla', encargo: 'En inglés' },
        { title: 'Revisar la seguridad', brief: 'Datos de tarjeta' },
        { title: 'Uno de más', brief: 'Sobra' }
      ],
      ['Hacer el servidor']
    )
    expect(out.map((h) => h.title)).toEqual(['Añadir pruebas al cobro', 'Traducir la pantalla', 'Revisar la seguridad'])
    expect(parseProposedHilos(undefined)).toEqual([])
  })
})

describe('parseFuera', () => {
  it('lee lo que sale de un hilo: trozo literal, hilo de destino, tareas y si espera', () => {
    const out = parseFuera([
      { texto: 'rediseña las opciones del menú', hilo: '', title: 'Rediseñar el menú', brief: 'Las opciones del menú, como Claude.', tasks: [{ title: 'Nuevo menú', agent: 'claude' }], espera: false },
      { texto: 'y el logo', hilo: 'c-otro', title: 'Cambiar el logo', brief: 'El logo nuevo.', espera: true }
    ])
    expect(out).toEqual([
      { texto: 'rediseña las opciones del menú', hilo: '', title: 'Rediseñar el menú', brief: 'Las opciones del menú, como Claude.', tasks: [{ title: 'Nuevo menú', agent: 'claude' }], espera: false },
      { texto: 'y el logo', hilo: 'c-otro', title: 'Cambiar el logo', brief: 'El logo nuevo.', tasks: [], espera: true }
    ])
  })
  it('descarta lo que no tiene título o encargo, y nada si no hay nada', () => {
    expect(parseFuera(null)).toEqual([])
    expect(parseFuera([{ title: '', brief: 'y' }, 'x'])).toEqual([])
    expect(parseFuera({ title: 'Rediseñar el menú', brief: 'El menú.' })).toHaveLength(1)
  })
})

describe('isHiloNotice', () => {
  it('reconoce el aviso de un hilo lo diga el sistema o quien coordina, y nada más', async () => {
    const { isHiloNotice } = await import('./hilos')
    const hilos = [{ conversationId: 'h', done: 'ok' as const, note: 'Terminó.' }]
    expect(isHiloNotice({ author: { type: 'system' }, hilos })).toBe(true)
    expect(isHiloNotice({ author: { type: 'agent' }, coordinated: true, hilos })).toBe(true)
    // La respuesta de un agente que abre un hilo (tarjeta sin «done») no es un aviso.
    expect(isHiloNotice({ author: { type: 'agent' }, coordinated: true, hilos: [{ conversationId: 'h' }] })).toBe(false)
    expect(isHiloNotice({ author: { type: 'agent' }, hilos })).toBe(false)
    expect(isHiloNotice({ author: { type: 'user' } })).toBe(false)
  })
})
