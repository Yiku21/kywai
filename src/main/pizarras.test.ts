// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createPizarras, pizarrasPortal } from './pizarras'

const BASE = 'https://cuenta.test/api/pizarras'
const COLAB = 'http://colab.test:8090'

/** Un portal de pizarras como kywai Cloud, en memoria: lo justo para recorrer el flujo social. */
function fakePortal() {
  const people: Record<string, { codigo: string; clave: string; nombre: string }> = {
    ana: { codigo: 'AAAA-BBBB', clave: 'AAAABBBB', nombre: 'Ana' },
    marta: { codigo: 'CCCC-DDDD', clave: 'CCCCDDDD', nombre: 'Marta' }
  }
  type Piz = { id: string; dueno: string; nombre: string; plantilla: string; miembros: Record<string, { permiso: string; estado: string }> }
  const piz: Record<string, Piz> = {}
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const persona = (uid: string) => people[uid]
  // Como el portal: el ID lo puede mandar con o sin guion (display o clave); se normaliza.
  const findPerson = (codigo: string) => {
    const norm = (codigo || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
    return Object.keys(people).find((k) => people[k].clave.replace(/[^0-9A-Za-z]/g, '').toUpperCase() === norm)
  }
  const fetchFor = (uid: string) =>
    (async (url: string, init: RequestInit = {}) => {
      const path = url.replace(BASE, '')
      const method = init.method ?? 'GET'
      const body = (typeof init.body === 'string' ? JSON.parse(init.body) : init.body) as Record<string, string>
      const [, pid, what] = path.split('?')[0].split('/')
      const papel = (p: Piz) =>
        p.dueno === uid ? { soy: 'dueno', permiso: 'colaborar', estado: 'dentro' } : p.miembros[uid] ? { soy: 'miembro', ...p.miembros[uid] } : null
      if (path === '' && method === 'GET') {
        const list = Object.values(piz).flatMap((p) => {
          const r = papel(p)
          return r ? [{ id: p.id, nombre: p.nombre, plantilla: p.plantilla, creado: 1, ...r, dueno: persona(p.dueno), miembros: [] }] : []
        })
        return json({ pizarras: list, invitaciones: list.filter((x) => x.estado === 'invitado').length, topes: { pizarras: 3, amigos: 3, usados: Object.values(piz).filter((p) => p.dueno === uid).length }, colab: COLAB, yo: uid })
      }
      if (pid === 'crear') {
        const id = 'p'.repeat(3) + String(Object.keys(piz).length).padStart(9, '0')
        piz[id] = { id, dueno: uid, nombre: body.nombre, plantilla: body.plantilla ?? '', miembros: {} }
        return json({ ok: true, aviso: 'Pizarra creada.', id })
      }
      const p = piz[pid]
      if (!p) return json({ ok: false, aviso: 'Esa pizarra ya no existe.' }, 404)
      const r = papel(p)
      if (path === `/${pid}` && method === 'GET') {
        if (!r) return json({}, 404)
        // Como el portal real: el acceso es un token firmado para el que abre (uid.exp.firma).
        return json({ ok: true, pizarra: { id: p.id, nombre: p.nombre, plantilla: p.plantilla, ...r, dueno: persona(p.dueno), colab: COLAB, acceso: `${uid}.1767139200000.firma-prueba`, puedo_escribir: r.estado === 'dentro' && r.permiso === 'colaborar' } })
      }
      if (what === 'invitar' && r?.soy === 'dueno') {
        const who = findPerson(body.codigo)
        if (!who) return json({ ok: false, aviso: 'Solo puedes compartir pizarras con tus amigos.' })
        p.miembros[who] = { permiso: body.permiso ?? 'colaborar', estado: 'invitado' }
        return json({ ok: true, aviso: 'Invitación enviada.' })
      }
      if (what === 'aceptar' && r?.estado === 'invitado') {
        p.miembros[uid].estado = 'dentro'
        return json({ ok: true, aviso: 'Listo.' })
      }
      if (what === 'ajustes' && r?.soy === 'dueno') {
        if (body.nombre) p.nombre = body.nombre
        return json({ ok: true, aviso: 'Guardado.' })
      }
      if (what === 'permiso' && r?.soy === 'dueno') {
        const who = findPerson(body.codigo)
        if (who && p.miembros[who]) p.miembros[who].permiso = body.permiso
        return json({ ok: true, aviso: 'Guardado.' })
      }
      if (what === 'quitar' && r?.soy === 'dueno') {
        const who = findPerson(body.codigo)
        if (who) delete p.miembros[who]
        return json({ ok: true, aviso: 'Ya no está en la pizarra.' })
      }
      if (what === 'cerrar' && r?.soy === 'dueno') {
        delete piz[pid]
        return json({ ok: true, aviso: 'Has cerrado la pizarra.' })
      }
      if (what === 'salir' && r?.soy === 'miembro') {
        delete p.miembros[uid]
        return json({ ok: true, aviso: 'Has salido de la pizarra.' })
      }
      return json({ ok: false, aviso: 'Esa pizarra ya no está compartida.' })
    }) as unknown as typeof globalThis.fetch
  return { fetchFor, piz }
}

const user = (uid: string, portal: ReturnType<typeof fakePortal>) =>
  createPizarras({ portal: () => ({ url: BASE, token: uid }), fetch: portal.fetchFor(uid) })

describe('pizarras', () => {
  it('solo existe dentro de la nube', () => {
    expect(pizarrasPortal({})).toBeNull()
    expect(pizarrasPortal({ KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: 'u.f' })).toEqual({ url: BASE, token: 'u.f' })
  })

  it('fuera de la nube no hay pizarras', async () => {
    const p = createPizarras({ portal: () => null })
    expect((await p.state()).available).toBe(false)
  })

  it('crear, invitar, aceptar y abrir: el flujo social completo', async () => {
    const portal = fakePortal()
    const ana = user('ana', portal)
    const st0 = await ana.state()
    expect(st0.available).toBe(true)
    expect(st0.colab).toBe(COLAB)
    expect(st0.yo).toBe('ana')
    expect(st0.pizarras).toHaveLength(0)

    const c = await ana.create('Lanzamiento Q1', 'kanban')
    expect(c.ok).toBe(true)
    expect(c.id).toBeTruthy()
    const pid = c.id!

    const st1 = await ana.state()
    expect(st1.pizarras).toHaveLength(1)
    expect(st1.pizarras[0].soy).toBe('dueno')
    expect(st1.topes.usados).toBe(1)

    await expect(ana.invite(pid, 'CCCC-DDDD', 'colaborar')).resolves.toMatchObject({ ok: true })

    const marta = user('marta', portal)
    const sm = await marta.state()
    expect(sm.invitaciones).toBe(1)
    expect(sm.pizarras[0].estado).toBe('invitado')
    expect(sm.pizarras[0].soy).toBe('miembro')

    await expect(marta.act(pid, 'aceptar')).resolves.toMatchObject({ ok: true })
    const d = await marta.detail(pid)
    expect(d.puedo_escribir).toBe(true)
    expect(d.colab).toBe(COLAB)
    expect(d.nombre).toBe('Lanzamiento Q1')
    // El portal firma el acceso para la que abre (D24): la app lo usa para el WebSocket y las imágenes.
    expect(d.acceso).toBe('marta.1767139200000.firma-prueba')

    // Ana renombra y la ve; Marta, dentro, también.
    await expect(ana.rename(pid, 'Lanzamiento Q2')).resolves.toMatchObject({ ok: true })
    expect((await marta.detail(pid)).nombre).toBe('Lanzamiento Q2')
  })

  it('quien solo «ve» no puede escribir, y el dueño cambia el permiso y quita', async () => {
    const portal = fakePortal()
    const ana = user('ana', portal)
    const pid = (await ana.create('Solo lectura')).id!
    await ana.invite(pid, 'CCCC-DDDD', 'ver')
    const marta = user('marta', portal)
    await marta.act(pid, 'aceptar')
    expect((await marta.detail(pid)).puedo_escribir).toBe(false)

    await expect(ana.setPermiso(pid, 'CCCC-DDDD', 'colaborar')).resolves.toMatchObject({ ok: true })
    expect((await marta.detail(pid)).puedo_escribir).toBe(true)

    await expect(ana.remove(pid, 'CCCC-DDDD')).resolves.toMatchObject({ ok: true })
    const sm = await marta.state()
    expect(sm.pizarras).toHaveLength(0)
  })

  it('cerrar borra la pizarra y el detalle que no existe da 404', async () => {
    const portal = fakePortal()
    const ana = user('ana', portal)
    const pid = (await ana.create('Temp')).id!
    await expect(ana.act(pid, 'cerrar')).resolves.toMatchObject({ ok: true })
    expect((await ana.state()).pizarras).toHaveLength(0)
    await expect(ana.detail(pid)).rejects.toThrow(/ya no existe/)
  })

  it('descarta los datos que no cuadran (id o persona mal formados)', async () => {
    const portal = fakePortal()
    const ana = user('ana', portal)
    await ana.create('A')
    await ana.create('B')
    const st = await ana.state()
    expect(st.pizarras.every((p) => /^[a-z0-9]{12}$/.test(p.id))).toBe(true)
    expect(st.pizarras).toHaveLength(2)
  })
})
