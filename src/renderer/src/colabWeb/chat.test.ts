// @vitest-environment jsdom
// El chat de la barra en la web habla con el portal con la sesión de Mi cuenta.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chatWeb } from './chat'

const json = (cuerpo: unknown, status = 200): Response => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('el chat de la barra en la web', () => {
  it('lee los mensajes del portal y devuelve null si falla o llega algo raro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: true, proyecto: 'p1', ocupado: true, mensajes: [{ id: 'm1' }] })))
    expect(await chatWeb.cargar()).toEqual({ proyecto: 'p1', ocupado: true, mensajes: [{ id: 'm1' }] })
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false }, 409)))
    expect(await chatWeb.cargar()).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: true })))
    expect(await chatWeb.cargar()).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('sin red'))))
    expect(await chatWeb.cargar()).toBeNull()
  })

  it('contesta preguntas, planes y permisos por sus rutas, con JSON y la sesión', async () => {
    const f = vi.fn(async () => json({ ok: true }))
    vi.stubGlobal('fetch', f)
    expect(await chatWeb.responder('p1', 'm4', [{ choice: 1 }])).toBe(true)
    expect(await chatWeb.plan('p1', 'm5', 'aprobar')).toBe(true)
    expect(await chatWeb.permiso('p1', 'i1', 'perm-once')).toBe(true)
    const llamadas = f.mock.calls as unknown as [string, RequestInit][]
    expect(llamadas.map(([u]) => u)).toEqual(['/api/pizarras-chat/responder', '/api/pizarras-chat/plan', '/api/pizarras-chat/pendiente'])
    expect(llamadas[0][1]).toMatchObject({ method: 'POST', credentials: 'same-origin' })
    expect(JSON.parse(String(llamadas[0][1].body))).toEqual({ proyecto: 'p1', mensaje: 'm4', respuestas: [{ choice: 1 }] })
    expect(JSON.parse(String(llamadas[2][1].body))).toEqual({ proyecto: 'p1', id: 'i1', accion: 'perm-once' })
  })

  it('un 409 o un fallo de red se dicen como false', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false }, 409)))
    expect(await chatWeb.responder('p1', 'm4', [{ skipped: true }])).toBe(false)
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('sin red'))))
    expect(await chatWeb.plan('p1', 'm5', 'rechazar')).toBe(false)
  })
})
