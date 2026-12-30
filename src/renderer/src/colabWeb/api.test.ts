// @vitest-environment jsdom
// La «api» de kywai Colab en la web: habla con el portal con la cookie de la sesión (sin Authorization) y usa los mismos
// módulos del motor que la app para validar lo que contesta.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'

const json = (cuerpo: unknown, status = 200): Response => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('api de kywai Colab en la web', () => {
  it('pide la lista a /api/pizarras con la cookie y sin cabecera Authorization', async () => {
    const fetchMock = vi.fn(async () => json({ pizarras: [], invitaciones: 0, topes: { pizarras: 3, amigos: 3, usados: 0 }, colab: 'https://colab.kywai.app', yo: 'u1' }))
    vi.stubGlobal('fetch', fetchMock)
    const estado = await api!.pizarrasState()
    expect(estado.available).toBe(true)
    expect(estado.yo).toBe('u1')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(window.location.origin + '/api/pizarras')
    expect(init.credentials).toBe('same-origin')
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
  })

  it('crear una pizarra manda el JSON y devuelve el id', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true, aviso: 'Pizarra creada.', id: 'abcdefghijkl' }))
    vi.stubGlobal('fetch', fetchMock)
    const r = await api!.pizarrasCreate('Plan', 'kanban')
    expect(r).toMatchObject({ ok: true, id: 'abcdefghijkl' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/api\/pizarras\/crear$/)
    expect(JSON.parse(String(init.body))).toEqual({ nombre: 'Plan', plantilla: 'kanban' })
  })

  it('la lista de amigos viene de /api/amigos (nombre propio y a quién invitar)', async () => {
    const fetchMock = vi.fn(async () => json({ yo: { codigo: 'ABCD-2345', clave: 'ABCD2345', nombre: 'Noa' }, amigos: [{ codigo: 'KYWA-3333', clave: 'KYWA3333', nombre: 'Amigo' }] }))
    vi.stubGlobal('fetch', fetchMock)
    const f = await api!.friendsState()
    expect(f.yo?.nombre).toBe('Noa')
    expect(f.amigos).toHaveLength(1)
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toMatch(/\/api\/amigos$/)
  })

  it('una sesión caducada (401) recarga la página para pedir el inicio de sesión', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)))
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, origin: 'http://localhost', reload }, configurable: true })
    await expect(api!.pizarrasState()).rejects.toThrow(/sesión caducó/)
    expect(reload).toHaveBeenCalled()
  })
})
