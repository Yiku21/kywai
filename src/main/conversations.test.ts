// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ChatMessage, Task } from '@shared/types'
import * as store from './projects'
import { exportSessions, initAgentSessions, rememberSession } from './agentSessions'
import {
  conversationView,
  ensureOpenConversation,
  currentChat,
  inConversation,
  conversationOfRun,
  findMessage,
  flushBackground,
  lastRunSession,
  rememberRunSession,
  runChat,
  deleteConversation,
  forkConversation,
  listConversations,
  moveConversation,
  newConversation,
  openConversation,
  pinnedConversations,
  recentConversations,
  renameConversation,
  allConversations,
  parseQuery,
  search,
  searchHistory,
  setConversationPinned,
  setPinned,
  snippetOf,
  titleFrom,
  cleanAutoTitle,
  setAutoTitle,
  wantsAutoTitle,
  createHiloConversation,
  hiloInfoOf,
  setHiloResolved,
  listHilos,
  currentConversationId
} from './conversations'

let dir = ''
let n = 0

function msg(projectId: string, text: string, user = true, at = Date.now() + n): ChatMessage {
  n++
  return { id: `m${n}`, projectId, author: user ? { type: 'user' } : { type: 'agent', agentId: 'claude' }, text, createdAt: at }
}

function task(projectId: string, title: string, status: Task['status'] = 'done'): Task {
  n++
  return { id: `t${n}`, projectId, runId: 'r', title, description: '', agentId: 'claude', dependsOn: [], status, difficulty: 'normal', createdAt: Date.now(), artifactIds: [], result: `Resultado de ${title}` } as unknown as Task
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'conv-'))
  store.initProjects(dir)
  initAgentSessions(dir)
})

afterEach(() => {
  store.flushAll()
  rmSync(dir, { recursive: true, force: true })
})

describe('título', () => {
  it('sale del primer mensaje tuyo, cortado en una palabra', () => {
    expect(titleFrom([msg('p', 'Hola', false), msg('p', 'Haz un **juego** de cartas')])).toBe('Haz un juego de cartas')
    const long = titleFrom([msg('p', 'Quiero una barra lateral como la de Claude con los chats, el buscador, los proyectos fijados y los ajustes')])
    expect(long.endsWith('…')).toBe(true)
    expect(long.length).toBeLessThanOrEqual(61)
  })

  it('sin mensajes tuyos, la fecha', () => {
    expect(titleFrom([], new Date(2026, 10, 7).getTime())).toMatch(/^Conversación del 7/)
  })
})

describe('conversaciones de un proyecto', () => {
  it('nueva: guarda la abierta con sus tareas terminadas y deja el chat vacío; las tareas a medias se quedan', () => {
    const p = store.createProject('Prueba')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Primera conversación'), msg(p.id, 'Hecho', false))
    st.tasks.push(task(p.id, 'Terminada'), task(p.id, 'En pausa', 'blocked'))
    newConversation(p.id)
    expect(st.messages).toEqual([])
    expect(st.tasks.map((t) => t.title)).toEqual(['En pausa'])
    const list = listConversations(p.id)
    expect(list).toHaveLength(2)
    expect(list[0].current).toBe(true)
    expect(list[0].messageCount).toBe(0)
    expect(list[1]).toMatchObject({ title: 'Primera conversación', messageCount: 2 })
  })

  it('nueva sobre un chat vacío no guarda nada', () => {
    const p = store.createProject('Vacío')
    const a = newConversation(p.id)
    expect(newConversation(p.id)).toBe(a)
    expect(listConversations(p.id)).toHaveLength(1)
  })

  it('retomar: intercambia la abierta con la guardada, con mensajes, tareas y sesiones de los agentes', () => {
    const p = store.createProject('Retomar')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Conversación A'))
    st.tasks.push(task(p.id, 'Tarea A'))
    rememberSession(p.id, 'claude', { sessionId: 'sesion-a', provider: 'claude', cwd: '/x', taskTitle: 'Tarea A', at: Date.now() })
    const idA = listConversations(p.id)[0].id
    newConversation(p.id)
    expect(exportSessions(p.id)).toEqual({})
    st.messages.push(msg(p.id, 'Conversación B'))
    openConversation(p.id, idA)
    expect(st.messages.map((m) => m.text)).toEqual(['Conversación A'])
    expect(st.tasks.map((t) => t.title)).toEqual(['Tarea A'])
    expect(st.conversation?.id).toBe(idA)
    expect(exportSessions(p.id).claude?.sessionId).toBe('sesion-a')
    const list = listConversations(p.id)
    expect(list.find((c) => c.current)?.title).toBe('Conversación A')
    expect(list.filter((c) => !c.current).map((c) => c.title)).toEqual(['Conversación B'])
  })

  it('abrir un chat guardado no cuenta como actividad: el proyecto no sube en la barra lateral', () => {
    const p = store.createProject('Quieto')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Conversación A'))
    const idA = listConversations(p.id)[0].id
    newConversation(p.id)
    st.messages.push(msg(p.id, 'Conversación B'))
    st.project.updatedAt = 1000
    openConversation(p.id, idA)
    expect(st.conversation?.id).toBe(idA)
    expect(st.project.updatedAt).toBe(1000)
  })

  it('un proyecto nuevo tiene su conversación al abrirlo, sin contar como actividad', () => {
    const p = store.createProject('Nuevo')
    const st = store.getProject(p.id)
    listConversations(p.id)
    st.conversation = undefined
    st.project.updatedAt = 1000
    ensureOpenConversation(p.id)
    expect(store.getProject(p.id).conversation?.id).toBeTruthy()
    expect(st.project.updatedAt).toBe(1000)
  })

  it('se guarda en disco y sobrevive a recargar el proyecto', () => {
    const p = store.createProject('Disco')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Para guardar'))
    newConversation(p.id)
    store.flushAll()
    const raw = JSON.parse(readFileSync(join(st.project.dir, 'project.json'), 'utf8')) as { conversations: { title: string }[] }
    expect(raw.conversations.map((c) => c.title)).toEqual(['Para guardar'])
  })

  it('renombrar y borrar (queda apuntada en conversaciones/borradas hasta que borrarChat.ts se lleva lo suyo); la abierta no se puede borrar', () => {
    const p = store.createProject('Nombres')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Vieja'))
    newConversation(p.id)
    const old = listConversations(p.id).find((c) => !c.current)!
    renameConversation(p.id, old.id, '  Nombre   nuevo ')
    expect(listConversations(p.id).find((c) => c.id === old.id)?.title).toBe('Nombre nuevo')
    expect(() => deleteConversation(p.id, st.conversation!.id)).toThrow(/abierta/)
    deleteConversation(p.id, old.id)
    expect(listConversations(p.id)).toHaveLength(1)
    expect(existsSync(join(st.project.dir, 'conversaciones', 'borradas', `${old.id}.purga.json`))).toBe(true)
  })

  it('fijar: la abierta y las guardadas; se conserva al cambiar de conversación', () => {
    const p = store.createProject('Fijar')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Para fijar'))
    const id = listConversations(p.id)[0].id
    setConversationPinned(p.id, id, true)
    expect(pinnedConversations().map((c) => c.id)).toEqual([id])
    newConversation(p.id)
    expect(listConversations(p.id).find((c) => c.id === id)?.pinned).toBe(true)
    openConversation(p.id, id)
    expect(st.conversation?.pinned).toBe(true)
    newConversation(p.id)
    setConversationPinned(p.id, id, false)
    expect(pinnedConversations()).toEqual([])
  })

  it('bifurcar: copia aparte con mensajes y tareas, sin sesiones de los agentes; la original no cambia', () => {
    const p = store.createProject('Bifurcar')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Camino A'))
    st.tasks.push(task(p.id, 'Hecha'))
    rememberSession(p.id, 'claude', { sessionId: 'sesion-a', provider: 'claude', cwd: '/x', taskTitle: 'Hecha', at: Date.now() })
    const orig = st.conversation?.id ?? listConversations(p.id)[0].id
    const copy = forkConversation(p.id, orig)
    expect(copy).not.toBe(orig)
    expect(st.conversation?.id).toBe(orig)
    const listed = listConversations(p.id).find((c) => c.id === copy)!
    expect(listed.title).toBe('Camino A (bifurcada)')
    openConversation(p.id, copy)
    expect(st.messages.map((m) => m.text)).toEqual(['Camino A'])
    expect(st.tasks.map((t) => t.title)).toEqual(['Hecha'])
    expect(exportSessions(p.id)).toEqual({})
    expect(() => forkConversation(p.id, newConversation(p.id))).toThrow(/vacía/)
  })

  it('bifurcar desde un mensaje: hasta ese mensaje, o hasta justo antes para editarlo', () => {
    const p = store.createProject('Bifurcar desde aquí')
    const st = store.getProject(p.id)
    const a = msg(p.id, 'Uno')
    const b = msg(p.id, 'Dos')
    const c = msg(p.id, 'Tres')
    st.messages.push(a, b, c)
    const orig = st.conversation?.id ?? listConversations(p.id)[0].id
    const hasta = forkConversation(p.id, orig, { messageId: b.id })
    const antes = forkConversation(p.id, orig, { messageId: b.id, before: true })
    expect(st.messages.map((m) => m.text)).toEqual(['Uno', 'Dos', 'Tres'])
    openConversation(p.id, hasta)
    expect(st.messages.map((m) => m.text)).toEqual(['Uno', 'Dos'])
    openConversation(p.id, antes)
    expect(st.messages.map((m) => m.text)).toEqual(['Uno'])
    expect(() => forkConversation(p.id, orig, { messageId: 'no-esta' })).toThrow(/ya no está/)
  })

  it('editar un mensaje tuyo en el mismo chat guarda lo de antes como versión, y las flechas cambian entre ellas', () => {
    const p = store.createProject('Editar en el sitio')
    const st = store.getProject(p.id)
    const a = { ...msg(p.id, 'Primera'), runId: 'r1' }
    const b = { ...msg(p.id, 'Hecho', false), runId: 'r1' }
    const c = { ...msg(p.id, 'Azul'), runId: 'r2' }
    const d = { ...msg(p.id, 'Hecho en azul', false), runId: 'r2' }
    st.messages.push(a, b, c, d)
    st.tasks.push({ ...task(p.id, 'T1'), runId: 'r1' }, { ...task(p.id, 'T2'), runId: 'r2' })
    expect(() => store.rewindChat(p.id, c.id, ['r2'])).toThrow(/sigue en marcha/)
    expect(() => store.rewindChat(p.id, b.id, [])).toThrow(/tus mensajes/)
    expect(() => store.rewindChat(p.id, 'no-esta', [])).toThrow(/ya no está/)

    const edit = store.rewindChat(p.id, c.id, [])
    expect(st.messages.map((m) => m.text)).toEqual(['Primera', 'Hecho'])
    expect(st.tasks.map((t) => t.title)).toEqual(['T1'])
    expect(edit.versions.current).toBe(1)
    expect(edit.versions.others.map((o) => [o.at, o.messages.map((m) => m.text), o.tasks.map((t) => t.title)])).toEqual([[0, ['Azul', 'Hecho en azul'], ['T2']]])

    // El mensaje nuevo (versión 2 de 2) y su respuesta.
    const e = { ...msg(p.id, 'Verde'), runId: 'r3' }
    st.messages.push(e, { ...msg(p.id, 'Hecho en verde', false), runId: 'r3' })
    st.tasks.push({ ...task(p.id, 'T3'), runId: 'r3' })
    expect(store.attachVersions(p.id, 'r3', edit.versions)?.id).toBe(e.id)

    // ‹ : vuelve la versión 1 con sus tareas; la 2 queda guardada.
    store.switchMessageVersion(p.id, e.id, 0, [])
    expect(st.messages.map((m) => m.text)).toEqual(['Primera', 'Hecho', 'Azul', 'Hecho en azul'])
    expect(st.tasks.map((t) => t.title).sort()).toEqual(['T1', 'T2'])
    expect(st.messages[2].versions).toMatchObject({ current: 0, others: [{ at: 1 }] })
    expect(() => store.switchMessageVersion(p.id, c.id, 1, ['r2'])).toThrow(/sigue en marcha/)
    store.switchMessageVersion(p.id, c.id, 1, [])
    expect(st.messages.map((m) => m.text)).toEqual(['Primera', 'Hecho', 'Verde', 'Hecho en verde'])

    // Editar otra vez: tercera versión, las anteriores siguen.
    const again = store.rewindChat(p.id, e.id, [])
    expect(again.versions.current).toBe(2)
    expect(again.versions.others.map((o) => o.at)).toEqual([0, 1])
    // Si el envío falla, todo vuelve a estar como antes.
    again.undo()
    expect(st.messages.map((m) => m.text)).toEqual(['Primera', 'Hecho', 'Verde', 'Hecho en verde'])
    expect(st.messages[2].versions?.current).toBe(1)
    expect(listConversations(p.id)).toHaveLength(1)
  })

  it('mover a otro proyecto: sale del origen (que queda con una nueva si era la abierta) y llega al destino sin sesiones', () => {
    const a = store.createProject('Origen')
    const b = store.createProject('Destino')
    const st = store.getProject(a.id)
    st.messages.push(msg(a.id, 'Me mudo'))
    rememberSession(a.id, 'claude', { sessionId: 'sesion-a', provider: 'claude', cwd: '/x', taskTitle: 't', at: Date.now() })
    const id = listConversations(a.id)[0].id
    const moved = moveConversation(a.id, id, b.id)
    expect(st.messages).toEqual([])
    expect(st.conversation?.id).not.toBe(id)
    expect(exportSessions(a.id)).toEqual({})
    expect(listConversations(a.id).some((c) => c.id === id)).toBe(false)
    expect(existsSync(join(st.project.dir, 'conversaciones', `${id}.json`))).toBe(false)
    expect(listConversations(b.id).find((c) => c.id === moved)?.title).toBe('Me mudo')
    openConversation(b.id, moved)
    expect(store.getProject(b.id).messages.map((m) => m.text)).toEqual(['Me mudo'])
    expect(exportSessions(b.id)).toEqual({})
  })

  it('las copias antiguas de «Limpiar el chat» (historial/) aparecen como conversaciones', () => {
    const p = store.createProject('Antiguo')
    const st = store.getProject(p.id)
    mkdirSync(join(st.project.dir, 'historial'), { recursive: true })
    writeFileSync(
      join(st.project.dir, 'historial', 'chat-2026-10-01_10-00.json'),
      JSON.stringify({ project: 'Antiguo', savedAt: 1, messages: [msg(p.id, 'Del historial', true, 1000)], tasks: [] })
    )
    writeFileSync(join(st.project.dir, 'historial', 'chat-vacio.json'), JSON.stringify({ messages: [] }))
    const list = listConversations(p.id)
    expect(list.map((c) => c.title)).toContain('Del historial')
    expect(list).toHaveLength(2)
    // Una sola vez: no se duplican al volver a listar.
    expect(listConversations(p.id)).toHaveLength(2)
  })

  it('recientes: de todos los proyectos, solo con mensajes, de la más reciente a la más antigua', () => {
    const a = store.createProject('A')
    const b = store.createProject('B')
    store.getProject(a.id).messages.push(msg(a.id, 'en A', true, 1000))
    store.getProject(b.id).messages.push(msg(b.id, 'en B', true, 2000))
    expect(recentConversations().map((c) => c.title)).toEqual(['en B', 'en A'])
  })

  it('fijar un proyecto', () => {
    const p = store.createProject('Fijo')
    setPinned(p.id, true)
    expect(store.listProjects().find((x) => x.id === p.id)?.pinned).toBe(true)
    setPinned(p.id, false)
    expect(store.getProject(p.id).project.pinned).toBeUndefined()
  })
})

describe('buscador', () => {
  it('encuentra en conversaciones guardadas, tareas y memoria, sin distinguir tildes ni mayúsculas', () => {
    const p = store.createProject('Busca')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Revisa la verificación del plan'))
    st.tasks.push(task(p.id, 'Arreglar la VERIFICACION'))
    newConversation(p.id)
    st.memory = [{ id: 'm1', kind: 'decision', text: 'Toda verificación pide evidencia', status: 'confirmed', by: 'user', byName: 'Tú', createdAt: 1, updatedAt: 1 } as never]
    const hits = search('verificacion')
    expect(hits.map((h) => h.kind).sort()).toEqual(['conversation', 'memory', 'task'])
    expect(hits.find((h) => h.kind === 'conversation')?.conversationId).toBeTruthy()
    expect(search('v')).toEqual([])
    expect(search('verificacion', 'otro-proyecto')).toEqual([])
  })

  it('el trozo de texto rodea lo encontrado', () => {
    const s = snippetOf(`${'a '.repeat(100)}aquí está la palabra clave ${'b '.repeat(100)}`, 'clave', 60)
    expect(s.startsWith('…')).toBe(true)
    expect(s).toContain('clave')
  })

  it('separa palabras y deja juntas las frases entre comillas', () => {
    expect(parseQuery('Barra  LATERAL')).toEqual(['barra', 'lateral'])
    expect(parseQuery('«modo oscuro» botón')).toEqual(['modo oscuro', 'boton'])
    expect(parseQuery('"Plan B" y 3')).toEqual(['plan b', '3'])
    expect(parseQuery('a')).toEqual([])
  })

  it('con varias palabras, todas en el mismo mensaje y en cualquier orden; con comillas, tal cual', () => {
    const p = store.createProject('Palabras')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Pon el modo oscuro en la barra'), msg(p.id, 'El modo de la barra es claro', false))
    expect(searchHistory('barra oscuro').hits).toHaveLength(1)
    expect(searchHistory('barra oscuro').hits[0].matchCount).toBe(1)
    expect(searchHistory('barra modo').hits[0].matchCount).toBe(2)
    expect(searchHistory('"modo oscuro"').hits[0].matchCount).toBe(1)
    expect(searchHistory('"oscuro modo"').hits).toEqual([])
  })

  it('cuenta las coincidencias y dice a qué mensaje ir', () => {
    const p = store.createProject('Saltos')
    const st = store.getProject(p.id)
    const a = msg(p.id, 'primera mención de la palabra cohete')
    const b = msg(p.id, 'otra cosa')
    const c = msg(p.id, 'segunda mención: cohete', false)
    st.messages.push(a, b, c)
    const hit = searchHistory('cohete').hits.find((h) => h.kind === 'conversation')!
    expect(hit.matchCount).toBe(2)
    expect(hit.messageId).toBe(a.id)
    expect(hit.matches?.map((m) => m.messageId)).toEqual([a.id, c.id])
    expect(hit.matches?.[1].by).toBe('claude')
  })

  it('filtra por fecha y por quién lo escribió', () => {
    const p = store.createProject('Filtros')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'gato viejo', true, 1000), msg(p.id, 'gato del agente', false, 5000))
    st.tasks.push(task(p.id, 'Dibujar un gato'))
    expect(searchHistory('gato', { since: 4000 }).hits.find((h) => h.kind === 'conversation')?.matchCount).toBe(1)
    const mine = searchHistory('gato', { author: 'user' })
    expect(mine.hits.map((h) => h.kind)).toEqual(['conversation'])
    expect(mine.hits[0].matches?.[0].by).toBe('user')
    expect(searchHistory('gato', { author: 'claude' }).hits.map((h) => h.kind).sort()).toEqual(['conversation', 'task'])
    expect(searchHistory('gato', { author: 'agents' }).hits.find((h) => h.kind === 'conversation')?.matchCount).toBe(1)
    expect(searchHistory('gato', { author: 'codex' }).hits).toEqual([])
  })

  it('da el total aunque corte en el límite (para «Ver más»)', () => {
    for (let i = 0; i < 5; i++) {
      const p = store.createProject(`P${i}`)
      store.getProject(p.id).messages.push(msg(p.id, 'tema común'))
    }
    const r = searchHistory('comun', { limit: 2 })
    expect(r.hits).toHaveLength(2)
    expect(r.total).toBe(5)
    expect(search('comun')).toHaveLength(5)
  })

  it('ve los cambios de una conversación guardada aunque ya la hubiera leído', () => {
    const p = store.createProject('Cambia')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'texto original'))
    newConversation(p.id)
    const cid = st.conversations![0].id
    expect(searchHistory('original').total).toBe(1)
    renameConversation(p.id, cid, 'Ahora se llama girasol')
    expect(searchHistory('girasol').total).toBe(1)
  })

  it('historial: todas las conversaciones con mensajes, sin el tope de las recientes', () => {
    const p = store.createProject('Muchas')
    const st = store.getProject(p.id)
    for (let i = 0; i < 55; i++) {
      st.messages.push(msg(p.id, `mensaje ${i}`))
      newConversation(p.id)
    }
    expect(allConversations()).toHaveLength(55)
    expect(recentConversations(100)).toHaveLength(50)
  })
})

describe('título automático (lo da el coordinador)', () => {
  const run = (projectId: string, runId: string, text: string, user = false): ChatMessage => ({ ...msg(projectId, text, user), runId })

  it('se limpia: una línea, sin comillas ni punto final, y corto', () => {
    expect(cleanAutoTitle('  «Arreglar la exportación en Safari».  ')).toBe('Arreglar la exportación en Safari')
    expect(cleanAutoTitle('"**Plan** de redes"\n')).toBe('Plan de redes')
    expect(cleanAutoTitle(42)).toBe('')
    const long = cleanAutoTitle('Una frase larguísima que no cabe de ninguna manera en la barra lateral de kywai ni en Órbita')
    expect(long.endsWith('…')).toBe(true)
    expect(long.length).toBeLessThanOrEqual(61)
  })

  it('lo pone una vez en la conversación de la petición y se ve en la lista', () => {
    const p = store.createProject('Títulos')
    store.upsertMessage(run(p.id, 'run-t', 'oye mira, lo de ayer del botón de exportar en safari no hace nada', true))
    expect(wantsAutoTitle(p.id, 'run-t')).toBe(true)
    expect(setAutoTitle(p.id, 'run-t', 'Arreglar exportación en Safari')).toBe(true)
    expect(listConversations(p.id)[0].title).toBe('Arreglar exportación en Safari')
    // Ya tiene título: no se cambia en la siguiente petición.
    expect(wantsAutoTitle(p.id, 'run-t')).toBe(false)
    expect(setAutoTitle(p.id, 'run-t', 'Otra cosa')).toBe(false)
    // Y se conserva al guardarla y retomarla.
    const id = listConversations(p.id)[0].id
    newConversation(p.id)
    expect(listConversations(p.id).find((c) => c.id === id)?.title).toBe('Arreglar exportación en Safari')
    openConversation(p.id, id)
    expect(store.getProject(p.id).conversation?.titleBy).toBe('ai')
  })

  it('nunca pisa un nombre que pusiste tú', () => {
    const p = store.createProject('A mano')
    store.upsertMessage(run(p.id, 'run-m', 'Haz un juego de cartas', true))
    const id = conversationOfRun(p.id, 'run-m')
    renameConversation(p.id, id, 'Mi juego')
    expect(wantsAutoTitle(p.id, 'run-m')).toBe(false)
    expect(setAutoTitle(p.id, 'run-m', 'Juego de cartas')).toBe(false)
    expect(listConversations(p.id)[0].title).toBe('Mi juego')
  })

  it('en chats de antes: cambia el título sacado del primer mensaje, pero respeta uno renombrado', () => {
    const p = store.createProject('Antiguos')
    const st = store.getProject(p.id)
    store.upsertMessage(run(p.id, 'run-v', 'quería preguntarte una cosa sobre la factura de la luz', true))
    const viejo = conversationOfRun(p.id, 'run-v')
    newConversation(p.id)
    // Guardada con el título de siempre (el comienzo del mensaje): sigue abierta a un título mejor.
    expect(listConversations(p.id).find((c) => c.id === viejo)?.title).toBe('quería preguntarte una cosa sobre la factura de la luz')
    expect(wantsAutoTitle(p.id, 'run-v')).toBe(true)
    expect(setAutoTitle(p.id, 'run-v', 'Dudas sobre la factura de la luz')).toBe(true)
    flushBackground()
    expect(listConversations(p.id).find((c) => c.id === viejo)?.title).toBe('Dudas sobre la factura de la luz')
    // Un título de antes que no sale del primer mensaje (renombrado antes de existir titleBy) se respeta.
    store.upsertMessage(run(p.id, 'run-r', 'Haz una web', true))
    st.conversation!.title = 'Web de la panadería'
    expect(wantsAutoTitle(p.id, 'run-r')).toBe(false)
  })

  it('un título vacío (el mensaje era un saludo) no cambia nada y se vuelve a pedir', () => {
    const p = store.createProject('Saludo')
    store.upsertMessage(run(p.id, 'run-h', 'hola', true))
    expect(setAutoTitle(p.id, 'run-h', '')).toBe(false)
    expect(wantsAutoTitle(p.id, 'run-h')).toBe(true)
  })
})

describe('en paralelo: el equipo sigue en una conversación mientras miras otra', () => {
  const run = (projectId: string, runId: string, text: string, user = false): ChatMessage => ({ ...msg(projectId, text, user), runId })
  const runTask = (projectId: string, runId: string, title: string, status: Task['status']): Task => ({ ...task(projectId, title, status), runId })

  it('lo que llega de su petición va a su conversación, no a la abierta', () => {
    const p = store.createProject('Paralelo')
    const st = store.getProject(p.id)
    expect(store.upsertMessage(run(p.id, 'run-a', 'Haz el vídeo', true))).toBe(true)
    const idA = conversationOfRun(p.id, 'run-a')
    expect(st.conversation?.id).toBe(idA)
    store.upsertTask(runTask(p.id, 'run-a', 'Montar el vídeo', 'running'))
    rememberSession(p.id, 'claude', { sessionId: 'sesion-a', provider: 'claude', cwd: '/x', taskTitle: 't', at: Date.now() })

    const idB = newConversation(p.id)
    expect(idB).not.toBe(idA)
    // Sigue llegando trabajo de la petición de A mientras miras B.
    expect(store.upsertMessage(run(p.id, 'run-a', 'Vídeo listo'))).toBe(false)
    store.upsertTask(runTask(p.id, 'run-a', 'Otra cosa', 'done'))
    expect(st.messages).toEqual([])
    expect(st.tasks.map((t) => t.title)).toEqual(['Montar el vídeo'])
    expect(runChat(p.id, 'run-a').messages.map((m) => m.text)).toEqual(['Haz el vídeo', 'Vídeo listo'])
    expect(findMessage(p.id, runChat(p.id, 'run-a').messages[1].id)?.text).toBe('Vídeo listo')

    // Y en B puedes lanzar otra petición, que va a B.
    expect(store.upsertMessage(run(p.id, 'run-b', 'Ahora otra cosa', true))).toBe(true)
    expect(conversationOfRun(p.id, 'run-b')).toBe(idB)
    expect(st.messages.map((m) => m.text)).toEqual(['Ahora otra cosa'])

    // Las sesiones de los CLI van con su conversación.
    expect(exportSessions(p.id)).toEqual({})
    rememberRunSession(p.id, 'run-a', 'claude', { sessionId: 'sesion-a2', provider: 'claude', cwd: '/x', taskTitle: 't', at: Date.now() })
    expect(lastRunSession(p.id, 'run-a', 'claude', { provider: 'claude', cwd: '/x' })?.sessionId).toBe('sesion-a2')
    expect(lastRunSession(p.id, 'run-b', 'claude', { provider: 'claude', cwd: '/x' })).toBeUndefined()

    // Al volver a A está todo, y lo de B sigue en B.
    openConversation(p.id, idA)
    expect(st.messages.map((m) => m.text)).toEqual(['Haz el vídeo', 'Vídeo listo'])
    expect(st.tasks.map((t) => t.title).sort()).toEqual(['Montar el vídeo', 'Otra cosa'])
    expect(exportSessions(p.id).claude?.sessionId).toBe('sesion-a2')
    expect(store.upsertMessage(run(p.id, 'run-a', 'Ya en el chat'))).toBe(true)
    expect(store.upsertMessage(run(p.id, 'run-b', 'Respuesta de B'))).toBe(false)
    openConversation(p.id, idB)
    expect(st.messages.map((m) => m.text)).toEqual(['Ahora otra cosa', 'Respuesta de B'])
  })

  it('se guarda en su archivo y la lista lo cuenta; al reabrir tras cerrar la app, lo que quedó a medias sale interrumpido', () => {
    const p = store.createProject('Archivo')
    const st = store.getProject(p.id)
    store.upsertMessage(run(p.id, 'run-c', 'Empieza', true))
    const idA = conversationOfRun(p.id, 'run-c')
    newConversation(p.id)
    store.upsertMessage(run(p.id, 'run-c', 'Avance'))
    store.upsertTask(runTask(p.id, 'run-c', 'A medias', 'running'))
    flushBackground()
    const raw = JSON.parse(readFileSync(join(st.project.dir, 'conversaciones', `${idA}.json`), 'utf8')) as { messages: ChatMessage[]; tasks: Task[] }
    expect(raw.messages.map((m) => m.text)).toEqual(['Empieza', 'Avance'])
    expect(raw.tasks[0].status).toBe('running')
    expect(listConversations(p.id).find((c) => c.id === idA)?.messageCount).toBe(2)
  })
})

describe('chat de al lado o en otra ventana: escribir en una conversación sin abrirla', () => {
  const run = (projectId: string, runId: string, text: string, user = false): ChatMessage => ({ ...msg(projectId, text, user), runId })

  it('lo que nace mientras escribes en ella va a esa conversación; la abierta no cambia', async () => {
    const p = store.createProject('Al lado')
    const st = store.getProject(p.id)
    store.upsertMessage(run(p.id, 'lado-a', 'Vídeo del cristal', true))
    const idA = conversationOfRun(p.id, 'lado-a')
    const idB = newConversation(p.id)
    store.upsertMessage(run(p.id, 'lado-b', 'Imagen de los robots', true))

    // Verla sin abrirla.
    const view = conversationView(p.id, idA)
    expect(view.open).toBe(false)
    expect(view.messages.map((m) => m.text)).toEqual(['Vídeo del cristal'])
    expect(conversationView(p.id, idB).open).toBe(true)

    // Escribir en A desde el chat de al lado: la petición nueva (y su aviso sin petición) van a A.
    await inConversation(p.id, idA, async () => {
      expect(currentChat(p.id).messages.map((m) => m.text)).toEqual(['Vídeo del cristal'])
      expect(store.upsertMessage(run(p.id, 'lado-a2', 'Hazme la portada', true))).toBe(false)
      expect(store.upsertMessage(msg(p.id, 'Aviso sin petición', false))).toBe(false)
    })
    expect(conversationOfRun(p.id, 'lado-a2')).toBe(idA)
    expect(st.conversation?.id).toBe(idB)
    expect(st.messages.map((m) => m.text)).toEqual(['Imagen de los robots'])
    expect(conversationView(p.id, idA).messages.map((m) => m.text)).toEqual(['Vídeo del cristal', 'Hazme la portada', 'Aviso sin petición'])

    // Terminado ese envío, lo que llegue de la petición sigue en A; lo nuevo sin conversación va a la abierta.
    expect(store.upsertMessage(run(p.id, 'lado-a2', 'Portada lista'))).toBe(false)
    expect(store.upsertMessage(run(p.id, 'lado-b2', 'Otra en B', true))).toBe(true)
    expect(conversationOfRun(p.id, 'lado-b2')).toBe(idB)

    // Si escribes en la abierta, como siempre.
    await inConversation(p.id, idB, async () => {
      expect(store.upsertMessage(run(p.id, 'lado-b3', 'Sigo en B', true))).toBe(true)
    })
    expect(st.messages.map((m) => m.text)).toEqual(['Imagen de los robots', 'Otra en B', 'Sigo en B'])

    // Al abrir A en el chat principal está todo.
    openConversation(p.id, idA)
    expect(st.messages.map((m) => m.text)).toEqual(['Vídeo del cristal', 'Hazme la portada', 'Aviso sin petición', 'Portada lista'])
  })

  it('dos envíos a la vez (al lado y en el principal) no se mezclan', async () => {
    const p = store.createProject('A la vez')
    const st = store.getProject(p.id)
    store.upsertMessage(run(p.id, 'lado-1', 'Primera', true))
    const idA = conversationOfRun(p.id, 'lado-1')
    const idB = newConversation(p.id)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const side = inConversation(p.id, idA, async () => {
      await gate
      store.upsertMessage(run(p.id, 'lado-side', 'Desde el lado', true))
    })
    // Mientras el de al lado espera, el principal escribe en la abierta.
    expect(store.upsertMessage(run(p.id, 'lado-main', 'Desde el principal', true))).toBe(true)
    release()
    await side
    expect(conversationOfRun(p.id, 'lado-main')).toBe(idB)
    expect(conversationOfRun(p.id, 'lado-side')).toBe(idA)
    expect(st.messages.map((m) => m.text)).toEqual(['Desde el principal'])
  })

  it('una conversación que ya no existe no se puede ver ni escribir en ella', async () => {
    const p = store.createProject('Borrada')
    expect(() => conversationView(p.id, 'c-no-existe')).toThrow()
    await expect(inConversation(p.id, 'c-no-existe', async () => undefined)).rejects.toThrow()
  })

  it('editar un mensaje tuyo en el chat de al lado lo hace en su conversación', async () => {
    const p = store.createProject('Editar al lado')
    const st = store.getProject(p.id)
    store.upsertMessage(run(p.id, 'lado-e', 'Texto viejo', true))
    const idA = conversationOfRun(p.id, 'lado-e')
    newConversation(p.id)
    store.upsertMessage(run(p.id, 'lado-f', 'En la abierta', true))
    const first = conversationView(p.id, idA).messages[0]
    await inConversation(p.id, idA, async () => {
      store.rewindChat(p.id, first.id, [])
    })
    expect(conversationView(p.id, idA).messages).toEqual([])
    expect(st.messages.map((m) => m.text)).toEqual(['En la abierta'])
  })
})

describe('hilos: conversaciones hijas del chat principal', () => {
  it('se crea sin abrirla, cuelga de su chat y no cambia la conversación abierta', () => {
    const p = store.createProject('Hilos')
    store.upsertMessage({ ...msg(p.id, 'Hola', true), runId: 'h-a' })
    const main = currentConversationId(p.id)
    const id = createHiloConversation(p.id, { title: 'Arreglar la portada', goal: 'Que la portada se vea bien', attachedMessageIds: ['m1'], parentId: main, by: 'coordinador' })
    expect(currentConversationId(p.id)).toBe(main)
    const info = hiloInfoOf(p.id, id)!
    expect(info).toMatchObject({ parentId: main, goal: 'Que la portada se vea bien', attachedMessageIds: ['m1'], by: 'coordinador' })
    expect(hiloInfoOf(p.id, main)).toBeUndefined()
    const s = listConversations(p.id).find((c) => c.id === id)!
    expect(s.title).toBe('Arreglar la portada')
    expect(s.hilo?.parentId).toBe(main)
    expect(listConversations(p.id).find((c) => c.id === main)?.hilo).toBeUndefined()
    expect(listHilos(p.id).map((c) => c.id)).toEqual([id])
  })

  it('resolver y reabrir se guardan; un hilo resuelto sale con ese estado', () => {
    const p = store.createProject('Resolver hilo')
    const id = createHiloConversation(p.id, { title: 'Hacer algo', goal: 'Hazlo', attachedMessageIds: [], by: 'usuario' })
    setHiloResolved(p.id, id, true)
    expect(hiloInfoOf(p.id, id)?.resolved).toBe(true)
    expect(listConversations(p.id).find((c) => c.id === id)?.hilo?.state).toBe('resuelto')
    setHiloResolved(p.id, id, false)
    expect(hiloInfoOf(p.id, id)?.resolved).toBeFalsy()
  })

  it('al abrirlo y volver al chat principal conserva que es un hilo', () => {
    const p = store.createProject('Abrir hilo')
    store.upsertMessage({ ...msg(p.id, 'Principal', true), runId: 'o-a' })
    const main = currentConversationId(p.id)
    const id = createHiloConversation(p.id, { title: 'Hilo uno', goal: 'Encargo', attachedMessageIds: [], parentId: main, agentId: 'claude', agentPinned: true, by: 'usuario' })
    openConversation(p.id, id)
    expect(currentConversationId(p.id)).toBe(id)
    expect(conversationView(p.id, id).conversation?.hilo?.agentId).toBe('claude')
    openConversation(p.id, main)
    expect(currentConversationId(p.id)).toBe(main)
    expect(hiloInfoOf(p.id, id)).toMatchObject({ parentId: main, agentId: 'claude', agentPinned: true })
    expect(listConversations(p.id).find((c) => c.id === main)?.hilo).toBeUndefined()
  })
})
