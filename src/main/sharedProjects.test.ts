// @vitest-environment node
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { conflictName, safeSharedPath, sharedPortal, shareableMessage } from './sharedProjects'
import type { ChatMessage } from '@shared/types'

const BASE = 'https://cuenta.test/api/compartidos'

/** Un buzón como el de kywai Cloud, en memoria: lo justo para que dos espacios se sincronicen. */
function fakePortal() {
  const people: Record<string, { codigo: string; clave: string; nombre: string }> = {
    ana: { codigo: 'AAAA-BBBB', clave: 'AAAABBBB', nombre: 'Ana' },
    marta: { codigo: 'CCCC-DDDD', clave: 'CCCCDDDD', nombre: 'Marta' }
  }
  const projects: Record<string, { id: string; dueno: string; nombre: string; modo: string; miembros: Record<string, { permiso: string; estado: string }> }> = {}
  const events: Array<{ seq: number; proyecto: string; autor: string; ref: string; tipo: string; datos: unknown }> = []
  const blobs = new Map<string, Buffer>()
  /** Cuántas descargas o envíos de cambios fallan (un 503 pasajero). */
  const fail = { downloads: 0, events: 0 }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const fetchFor = (uid: string) =>
    (async (url: string, init: RequestInit = {}) => {
      const path = url.replace(BASE, '')
      const method = init.method ?? 'GET'
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
      const [, pid, what, extra] = path.split('?')[0].split('/')
      const role = (p: (typeof projects)[string]) => (p.dueno === uid ? { soy: 'dueno', permiso: 'colaborar', estado: 'dentro' } : p.miembros[uid] ? { soy: 'miembro', ...p.miembros[uid] } : null)
      if (path === '' && method === 'GET') {
        const list = Object.values(projects).flatMap((p) => {
          const r = role(p)
          return r ? [{ id: p.id, nombre: p.nombre, modo: p.modo, ...r, dueno: people[p.dueno], miembros: [], ultimo: 0 }] : []
        })
        return json({ proyectos: list, invitaciones: 0, topes: { proyectos: 1, amigos: 2, usados: 0 } })
      }
      if (pid === 'crear') {
        const id = 'p' + String(Object.keys(projects).length).padStart(11, '0')
        projects[id] = { id, dueno: uid, nombre: body.nombre, modo: 'aprobacion', miembros: {} }
        return json({ ok: true, aviso: 'Proyecto compartido.', id })
      }
      const p = projects[pid]
      if (!p) return json({ ok: false, aviso: 'Ese proyecto ya no está compartido.' }, 404)
      if (what === 'invitar') {
        const who = Object.keys(people).find((k) => people[k].clave === body.codigo)!
        p.miembros[who] = { permiso: body.permiso, estado: 'invitado' }
        return json({ ok: true, aviso: 'Invitación enviada.' })
      }
      if (what === 'aceptar') {
        p.miembros[uid].estado = 'dentro'
        return json({ ok: true, aviso: 'Listo.' })
      }
      if (what === 'ajustes') {
        p.modo = body.modo ?? p.modo
        return json({ ok: true, aviso: 'Guardado.' })
      }
      const r = role(p)
      if (!r || r.estado !== 'dentro') return json({}, 404)
      if (what === 'eventos' && method === 'POST' && fail.events > 0) {
        fail.events--
        return json({}, 409)
      }
      if (what === 'eventos' && method === 'POST') {
        // Como el portal: el nombre del proyecto y las decisiones solo las manda el dueño.
        if (r.soy !== 'dueno' && body.eventos.some((e: { tipo: string }) => e.tipo === 'decision' || e.tipo === 'proyecto')) return json({}, 403)
        for (const e of body.eventos) {
          if (!events.some((x) => x.proyecto === pid && x.ref === e.ref)) events.push({ seq: events.length + 1, proyecto: pid, autor: uid, ...e })
        }
        return json({ ok: true })
      }
      if (what === 'eventos') {
        const desde = Number(new URL(url).searchParams.get('desde') ?? 0)
        const list = events.filter((e) => e.proyecto === pid && e.seq > desde).map((e) => ({ ...e, creado: 1, autor: people[e.autor], mio: e.autor === uid }))
        return json({ eventos: list, ultimo: events.length, mas: false })
      }
      if (what === 'archivos' && method === 'PUT') {
        blobs.set(extra, Buffer.from(body as Uint8Array))
        return json({ ok: true })
      }
      if (what === 'archivos' && fail.downloads > 0) {
        fail.downloads--
        return json({}, 503)
      }
      if (what === 'archivos') return blobs.has(extra) ? new Response(blobs.get(extra)!) : json({}, 404)
      return json({}, 404)
    }) as unknown as typeof globalThis.fetch
  return { fetchFor, projects, events, fail }
}

/** Un espacio de kywai con su propia carpeta de proyectos (módulos separados, como dos contenedores). */
async function space(uid: string, portal: ReturnType<typeof fakePortal>, opts: { chats?: boolean } = {}) {
  vi.resetModules()
  const store = await import('./projects')
  const mod = await import('./sharedProjects')
  const inbox = await import('./inbox')
  const conv = await import('./conversations')
  const root = mkdtempSync(join(tmpdir(), `kywai-${uid}-`))
  store.initProjects(root)
  const launched: Array<{ projectId: string; text: string; conversationId?: string }> = []
  const shared = mod.createSharedProjects({
    portal: () => ({ url: BASE, token: uid }),
    agentName: () => 'Hermes',
    fetch: portal.fetchFor(uid),
    launch: (projectId, text, conversationId) => launched.push({ projectId, text, ...(conversationId ? { conversationId } : {}) }),
    ...(opts.chats ? { chats: conv.sharedChats } : {})
  })
  return { store, shared, inbox, launched, conv }
}

const user = (projectId: string, id: string, text: string): ChatMessage => ({ id, projectId, author: { type: 'user' }, text, createdAt: 1 })

describe('proyectos compartidos', () => {
  it('solo existe dentro de la nube', () => {
    expect(sharedPortal({})).toBeNull()
    expect(sharedPortal({ KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: 'u.f' })).toEqual({ url: BASE, token: 'u.f' })
  })

  it('no acepta rutas que salgan del proyecto ni archivos internos', () => {
    for (const bad of ['../x', 'a/../b', '/etc/passwd', '.ssh/id', 'project.json', 'compartido.json', 'a\\b', '', 'conversaciones/x.json']) {
      expect(safeSharedPath(bad)).toBeNull()
    }
    expect(safeSharedPath('artifacts/diseño.png')).toBe('artifacts/diseño.png')
  })

  it('un archivo cambiado a la vez se guarda al lado con el nombre de quien lo mandó', () => {
    const taken = new Set(['artifacts/a (copia de Marta).png'])
    expect(conflictName('artifacts/a.png', 'Marta', (r) => taken.has(r))).toBe('artifacts/a (copia de Marta 2).png')
  })

  it('solo viaja lo terminado y lo que no llegó de fuera', () => {
    const m = user('p', '1', 'hola')
    expect(shareableMessage(m)).toBe(true)
    expect(shareableMessage({ ...m, streaming: true })).toBe(false)
    expect(shareableMessage({ ...m, sharedFrom: { nombre: 'Marta', clave: 'CCCCDDDD' } })).toBe(false)
    expect(shareableMessage({ ...m, author: { type: 'system' } })).toBe(false)
  })

  it('si el proyecto pasa a ser tuyo (quien lo compartió borró su cuenta), tu copia lo sabe', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Tienda')
    await ana.shared.share(p.id, ['CCCC-DDDD'], 'colaborar', 'todos')
    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    await marta.shared.syncAll()
    expect(marta.store.getProject(projectId!).project.shared).toMatchObject({ soy: 'miembro' })
    const remote = Object.values(portal.projects)[0]
    remote.dueno = 'marta'
    remote.miembros = {}
    await marta.shared.syncAll()
    expect(marta.store.getProject(projectId!).project.shared).toMatchObject({ soy: 'dueno', permiso: 'colaborar' })
    expect(marta.store.getProject(projectId!).project.shared?.cerrado).toBeFalsy()
  })

  it('compartir, aceptar y sincronizar chat y archivos en los dos sentidos', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Tienda de camisetas')
    ana.store.upsertMessage(user(p.id, 'm1', 'Haz 3 diseños'))
    ana.store.upsertMessage({ id: 'm2', projectId: p.id, author: { type: 'agent', agentId: 'hermes' }, text: 'Listos', createdAt: 2 })
    mkdirSync(join(p.dir, 'artifacts'), { recursive: true })
    writeFileSync(join(p.dir, 'artifacts', 'camiseta.png'), 'PNG-1')
    ana.store.upsertArtifact({ id: 'a1', projectId: p.id, name: 'camiseta.png', relPath: 'artifacts/camiseta.png', kind: 'image', size: 5, createdAt: 2 })

    const r = await ana.shared.share(p.id, ['CCCC-DDDD'], 'colaborar', 'todos')
    expect(r.ok).toBe(true)
    await ana.shared.syncAll()
    expect(ana.store.getProject(p.id).project.shared).toMatchObject({ soy: 'dueno', modo: 'todos' })

    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    await marta.shared.syncAll()
    const copy = marta.store.getProject(projectId!)
    expect(copy.project.name).toBe('Tienda de camisetas')
    expect(copy.project.shared).toMatchObject({ soy: 'miembro', modo: 'todos', permiso: 'colaborar' })
    expect(copy.messages.map((m) => [m.text, m.sharedFrom?.nombre, m.sharedFrom?.agente])).toEqual([
      ['Haz 3 diseños', 'Ana', undefined],
      ['Listos', 'Ana', 'Hermes']
    ])
    expect(readFileSync(join(copy.project.dir, 'artifacts', 'camiseta.png'), 'utf8')).toBe('PNG-1')
    expect(copy.artifacts.map((a) => a.relPath)).toContain('artifacts/camiseta.png')

    // Marta contesta y Ana lo recibe; lo que llegó de Ana no vuelve a viajar.
    marta.store.upsertMessage(user(projectId!, 'k1', '¡Me encanta el 2!'))
    await marta.shared.syncAll()
    await ana.shared.syncAll()
    const back = ana.store.getProject(p.id).messages
    expect(back.map((m) => m.text)).toEqual(['Haz 3 diseños', 'Listos', '¡Me encanta el 2!'])
    expect(back[2].sharedFrom?.nombre).toBe('Marta')
    expect(portal.events.filter((e) => e.tipo === 'mensaje')).toHaveLength(3)
    // Ana mejora el diseño: Marta no lo había tocado, así que se sustituye sin copias.
    writeFileSync(join(p.dir, 'artifacts', 'camiseta.png'), 'PNG-2')
    await ana.shared.syncAll()
    await marta.shared.syncAll()
    expect(readFileSync(join(copy.project.dir, 'artifacts', 'camiseta.png'), 'utf8')).toBe('PNG-2')
    expect(marta.store.getProject(projectId!).artifacts.filter((a) => a.relPath.includes('copia'))).toEqual([])
  })

  it('un fallo pasajero no deja un archivo sin llegar', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Logo')
    mkdirSync(join(p.dir, 'artifacts'), { recursive: true })
    writeFileSync(join(p.dir, 'artifacts', 'logo.svg'), 'v1')
    ana.store.upsertArtifact({ id: 'a1', projectId: p.id, name: 'logo.svg', relPath: 'artifacts/logo.svg', kind: 'image', size: 2, createdAt: 1 })
    await ana.shared.share(p.id, ['CCCCDDDD'], 'colaborar', 'todos')
    await ana.shared.syncAll()
    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    const dir = marta.store.getProject(projectId!).project.dir
    // Al subir: el buzón no apunta el cambio, así que en la vuelta siguiente se vuelve a mandar.
    writeFileSync(join(p.dir, 'artifacts', 'logo.svg'), 'v2')
    portal.fail.events = 1
    await ana.shared.syncAll()
    await ana.shared.syncAll()
    // Al bajar: falla una vez y no se da por visto; la vuelta siguiente lo trae.
    portal.fail.downloads = 1
    await marta.shared.syncAll()
    await marta.shared.syncAll()
    expect(readFileSync(join(dir, 'artifacts', 'logo.svg'), 'utf8')).toBe('v2')
  })

  it('las peticiones que esperan al dueño valen desde cualquier chat, sin duplicarse ni perder adjuntos', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Web')
    await ana.shared.share(p.id, ['CCCCDDDD'], 'colaborar', 'aprobacion')
    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    const a = marta.shared.holdForApproval(projectId!, 'Hazlo azul', { clientMessageId: 'c1' })
    expect(marta.shared.holdForApproval(projectId!, 'Hazlo azul', { clientMessageId: 'c1' })?.id).toBe(a?.id)
    expect(marta.store.getProject(projectId!).messages.filter((m) => m.sharedAsk)).toHaveLength(1)
    expect(() => marta.shared.holdForApproval(projectId!, 'Con esta foto', { files: true })).toThrow(/sin adjuntos/)
  })

  it('si los dos cambian el mismo archivo, no se pisa', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Logo')
    mkdirSync(join(p.dir, 'artifacts'), { recursive: true })
    writeFileSync(join(p.dir, 'artifacts', 'logo.svg'), 'v1')
    ana.store.upsertArtifact({ id: 'a1', projectId: p.id, name: 'logo.svg', relPath: 'artifacts/logo.svg', kind: 'image', size: 2, createdAt: 1 })
    await ana.shared.share(p.id, ['CCCCDDDD'], 'colaborar', 'todos')
    await ana.shared.syncAll()
    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    await marta.shared.syncAll()
    const copy = marta.store.getProject(projectId!)
    // Los dos lo cambian antes de sincronizar.
    writeFileSync(join(p.dir, 'artifacts', 'logo.svg'), 'v2-ana')
    writeFileSync(join(copy.project.dir, 'artifacts', 'logo.svg'), 'v2-marta!')
    await ana.shared.syncAll()
    await marta.shared.syncAll()
    expect(readFileSync(join(copy.project.dir, 'artifacts', 'logo.svg'), 'utf8')).toBe('v2-marta!')
    expect(readFileSync(join(copy.project.dir, 'artifacts', 'logo (copia de Ana).svg'), 'utf8')).toBe('v2-ana')
    const hash = createHash('sha256').update('v2-marta!').digest('hex')
    expect(portal.events.some((e) => (e.datos as { huella?: string }).huella === hash)).toBe(true)
  })

  it('en «Con mi aprobación» lo que escribe un invitado no lanza nada, y quien solo ve no escribe', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Web')
    await ana.shared.share(p.id, ['CCCCDDDD'], 'colaborar', 'aprobacion')
    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    expect(ana.shared.holdForApproval(p.id, 'hola')).toBeNull() // El dueño lanza normal.
    const held = marta.shared.holdForApproval(projectId!, 'Pruébalo en negro')
    expect(held?.text).toBe('Pruébalo en negro')
    const st = marta.store.getProject(projectId!)
    marta.store.getProject(projectId!).project.shared = { ...st.project.shared!, permiso: 'ver' }
    expect(() => marta.shared.holdForApproval(projectId!, 'x')).toThrow(/solo puedes ver/)
  })

  it('el dueño lanza o no lo que pide un invitado, desde «Te necesita», y la otra copia se entera', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Web')
    await ana.shared.share(p.id, ['CCCCDDDD'], 'colaborar', 'aprobacion')
    const marta = await space('marta', portal)
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    marta.shared.holdForApproval(projectId!, 'Haz el logo en negro')
    marta.shared.holdForApproval(projectId!, 'Y una versión en rojo')
    await marta.shared.syncAll()
    await ana.shared.syncAll()
    const asks = ana.store.getProject(p.id).messages.filter((m) => m.sharedFrom)
    expect(asks.map((m) => m.sharedAsk)).toEqual(['pending', 'pending'])
    const items = ana.inbox.openInbox().filter((i) => i.kind === 'shared-request')
    expect(items).toHaveLength(2)
    expect(items.every((i) => i.title.includes('Marta') && i.actions.some((a) => a.id === 'shared-approve'))).toBe(true)
    // Una vuelta más no repite los avisos.
    await ana.shared.syncAll()
    expect(ana.inbox.openInbox().filter((i) => i.kind === 'shared-request')).toHaveLength(2)

    // Lanzar desde la bandeja: corre en el espacio del dueño, y Hermes sabe quién lo pidió.
    const black = items.find((i) => i.detail === 'Haz el logo en negro')!
    await ana.inbox.actInbox(black.id, 'shared-approve')
    expect(ana.launched).toEqual([{ projectId: p.id, text: 'Marta pide (y lo apruebo): Haz el logo en negro' }])
    // No lanzar desde el chat.
    const red = asks.find((m) => m.text === 'Y una versión en rojo')!
    await ana.shared.decide(p.id, red.id, 'rejected')
    expect(ana.launched).toHaveLength(1)
    expect(ana.inbox.openInbox().filter((i) => i.kind === 'shared-request')).toHaveLength(0)
    expect(await ana.shared.decide(p.id, red.id, 'approved')).toMatch(/descartado/)

    // Marta ve cómo quedó cada una, y no puede decidir por el dueño.
    await marta.shared.syncAll()
    const mine = marta.store.getProject(projectId!).messages.filter((m) => !m.sharedFrom && m.sharedAsk)
    expect(Object.fromEntries(mine.map((m) => [m.text, m.sharedAsk]))).toEqual({ 'Haz el logo en negro': 'approved', 'Y una versión en rojo': 'rejected' })
    await expect(marta.shared.decide(projectId!, mine[0].id, 'approved')).rejects.toThrow(/no válidos/)
  })

  it('cada chat del proyecto llega como chat propio, con su título, y las respuestas vuelven a ese chat', async () => {
    const portal = fakePortal()
    const noa = await space('ana', portal, { chats: true })
    const p = noa.store.createProject('Kywai Test')
    noa.store.upsertMessage(user(p.id, 'a1', 'Analizar repositorio privado'))
    await noa.shared.share(p.id, ['CCCC-DDDD'], 'colaborar', 'todos')
    await noa.shared.syncAll()

    const eli = await space('marta', portal, { chats: true })
    const { projectId } = await eli.shared.accept(Object.keys(portal.projects)[0])
    await eli.shared.syncAll()
    const first = eli.conv.listConversations(projectId!).filter((c) => c.messageCount)
    expect(first.map((c) => c.title)).toEqual(['Analizar repositorio privado'])

    // Noa abre un chat nuevo y escribe: a Vera le sale como otro chat, no dentro del que ya tenía.
    const nuevo = noa.conv.newConversation(p.id)
    noa.store.upsertMessage(user(p.id, 'b1', 'hola que tal'))
    noa.store.upsertMessage({ id: 'b2', projectId: p.id, author: { type: 'agent', agentId: 'claude' }, text: '¡Hola! ¿En qué te ayudo?', createdAt: 3 })
    noa.conv.setConversationAutoTitle(p.id, nuevo, 'Saludo de prueba')
    await noa.shared.syncAll()
    await eli.shared.syncAll()
    const chats = eli.conv.listConversations(projectId!).filter((c) => c.messageCount)
    expect(chats.map((c) => c.title).sort()).toEqual(['Analizar repositorio privado', 'Saludo de prueba'])
    const saludo = chats.find((c) => c.title === 'Saludo de prueba')!
    expect(eli.conv.conversationMessages(projectId!, saludo.id).map((m) => m.text)).toEqual(['hola que tal', '¡Hola! ¿En qué te ayudo?'])
    const viejo = chats.find((c) => c.title === 'Analizar repositorio privado')!
    expect(eli.conv.conversationMessages(projectId!, viejo.id).map((m) => m.text)).toEqual(['Analizar repositorio privado'])

    // Vera contesta en ese chat (abierto en su app): a Noa le vuelve al chat «Saludo de prueba», no a otro.
    eli.conv.openConversation(projectId!, saludo.id)
    eli.store.upsertMessage(user(projectId!, 'c1', 'Todo bien, ¿y tú?'))
    await eli.shared.syncAll()
    noa.conv.openConversation(p.id, noa.conv.listConversations(p.id).find((c) => c.id !== nuevo)!.id)
    await noa.shared.syncAll()
    expect(noa.conv.conversationMessages(p.id, nuevo).map((m) => m.text)).toEqual(['hola que tal', '¡Hola! ¿En qué te ayudo?', 'Todo bien, ¿y tú?'])
    expect(noa.conv.listConversations(p.id).filter((c) => c.messageCount)).toHaveLength(2)
    // Nada se manda dos veces ni vuelve a quien lo escribió.
    expect(portal.events.filter((e) => e.tipo === 'mensaje')).toHaveLength(4)
    await noa.shared.syncAll()
    await eli.shared.syncAll()
    expect(portal.events.filter((e) => e.tipo === 'mensaje')).toHaveLength(4)
    expect(eli.conv.conversationMessages(projectId!, saludo.id)).toHaveLength(3)
  })

  it('un mensaje de una versión de antes (sin chat) sigue llegando al chat abierto', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal)
    const p = ana.store.createProject('Viejo')
    ana.store.upsertMessage(user(p.id, 'v1', 'desde la versión de antes'))
    await ana.shared.share(p.id, ['CCCC-DDDD'], 'colaborar', 'todos')
    await ana.shared.syncAll()
    expect(portal.events.find((e) => e.tipo === 'mensaje')!.datos).not.toHaveProperty('chat')
    const marta = await space('marta', portal, { chats: true })
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    await marta.shared.syncAll()
    expect(marta.store.getProject(projectId!).messages.map((m) => m.text)).toEqual(['desde la versión de antes'])
  })

  it('con chats: la petición de un invitado llega a su propio chat y se lanza en ese chat', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal, { chats: true })
    const p = ana.store.createProject('Web')
    ana.store.upsertMessage(user(p.id, 'o1', 'Chat de Ana'))
    await ana.shared.share(p.id, ['CCCCDDDD'], 'colaborar', 'aprobacion')
    await ana.shared.syncAll()
    const marta = await space('marta', portal, { chats: true })
    const { projectId } = await marta.shared.accept(Object.keys(portal.projects)[0])
    await marta.shared.syncAll()
    // Marta abre un chat nuevo y pide algo allí.
    const suyo = marta.conv.newConversation(projectId!)
    marta.shared.holdForApproval(projectId!, 'Haz el logo en negro')
    await marta.shared.syncAll()
    await ana.shared.syncAll()
    // A Ana le llega en un chat aparte (el suyo sigue abierto y sin la petición).
    expect(ana.store.getProject(p.id).messages.map((m) => m.text)).toEqual(['Chat de Ana'])
    const otro = ana.conv.listConversations(p.id).find((c) => !c.current)!
    expect(ana.conv.conversationMessages(p.id, otro.id).map((m) => [m.text, m.sharedAsk])).toEqual([['Haz el logo en negro', 'pending']])
    const item = ana.inbox.openInbox().find((i) => i.kind === 'shared-request')!
    await ana.inbox.actInbox(item.id, 'shared-approve')
    expect(ana.launched).toEqual([{ projectId: p.id, text: 'Marta pide (y lo apruebo): Haz el logo en negro', conversationId: otro.id }])
    expect(ana.conv.conversationMessages(p.id, otro.id)[0].sharedAsk).toBe('approved')
    // Marta lo ve aprobado en su chat.
    await marta.shared.syncAll()
    expect(marta.conv.conversationMessages(projectId!, suyo).map((m) => [m.text, m.sharedAsk])).toEqual([['Haz el logo en negro', 'approved']])
  })

  it('al pasar de una versión de antes, los chats cerrados no se mandan de golpe; lo nuevo sí', async () => {
    const portal = fakePortal()
    const ana = await space('ana', portal, { chats: true })
    const p = ana.store.createProject('Antes')
    ana.store.upsertMessage(user(p.id, 'x1', 'chat viejo, de antes de compartir'))
    const viejo = ana.conv.newConversation(p.id)
    ana.store.upsertMessage(user(p.id, 'x2', 'chat abierto'))
    await ana.shared.share(p.id, ['CCCC-DDDD'], 'colaborar', 'todos')
    // Como lo dejaba una versión de antes: solo con lo mandado (sin «vistos»).
    writeFileSync(join(p.dir, 'compartido.json'), JSON.stringify({ enviados: [], archivos: {} }))
    await ana.shared.syncAll()
    expect(portal.events.filter((e) => e.tipo === 'mensaje').map((e) => (e.datos as { texto: string }).texto)).toEqual(['chat abierto'])
    // Lo que se escribe después en un chat cerrado sí viaja.
    const cerrado = ana.conv.listConversations(p.id).find((c) => c.id !== viejo)!
    ana.conv.openConversation(p.id, cerrado.id)
    ana.store.upsertMessage(user(p.id, 'x3', 'sigo en el chat viejo'))
    await ana.shared.syncAll()
    expect(portal.events.filter((e) => e.tipo === 'mensaje').map((e) => (e.datos as { texto: string }).texto)).toEqual(['chat abierto', 'sigo en el chat viejo'])
  })
})
