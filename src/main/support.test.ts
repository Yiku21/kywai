import { describe, expect, it } from 'vitest'
import { createSupport, supportPortal } from './support'

const PORTAL = { url: 'https://cuenta.test/api/soporte', token: 'u1.firma' }

function fake(responses: Record<string, { status?: number; body: unknown }>) {
  const calls: Array<{ url: string; method: string; auth: string; body?: unknown }> = []
  const fetch = (async (url: string, init: RequestInit) => {
    const path = url.replace(PORTAL.url, '')
    calls.push({ url: path, method: init.method ?? 'GET', auth: String((init.headers as Record<string, string>).Authorization), body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body })
    const r = responses[path.split('?')[0]] ?? { status: 404, body: {} }
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
  }) as unknown as typeof globalThis.fetch
  return { calls, support: createSupport({ portal: () => PORTAL, fetch }) }
}

const TICKET = { id: 7, estado: 'nuevo', creado: 1_780_000_000, tipo: 'error', gravedad: 'alta', resumen: 'No sale el micro', texto: 'No sale el micrófono', sesion: '', chat: true, chatNuevos: 1, version: '1.80.0', sistema: 'macOS' }

describe('soporte de kywai Cloud', () => {
  it('usa el portal de amigos del espacio y fuera de la nube no existe', async () => {
    expect(supportPortal({})).toBeNull()
    expect(supportPortal({ KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: 'u.f' })).toEqual({ url: 'https://cuenta.test/api/soporte', token: 'u.f' })
    const f = createSupport({ portal: () => null, fetch: (() => { throw new Error('no') }) as never })
    expect(await f.state()).toEqual({ admin: false, pendientes: 0, tickets: [] })
  })

  it('quien no es administrador no ve nada, y si el portal falla tampoco (se reintenta)', async () => {
    expect((await fake({ '': { body: { admin: false } } }).support.state()).admin).toBe(false)
    expect((await fake({ '': { status: 403, body: {} } }).support.state()).admin).toBe(false)
    expect((await fake({ '': { status: 502, body: {} } }).support.state()).admin).toBe(false)
  })

  it('el administrador ve los tickets limpios y el número que espera', async () => {
    const { support, calls } = fake({ '': { body: { admin: true, pendientes: 2, tickets: [TICKET, { id: 'x' }, { ...TICKET, id: 8, estado: 'raro' }] } } })
    const st = await support.state()
    expect(st).toMatchObject({ admin: true, pendientes: 2 })
    expect(st.tickets).toHaveLength(1)
    expect(st.tickets[0]).toMatchObject({ id: 7, chat: true, chatNuevos: 1 })
    expect(calls[0].auth).toBe('Bearer u1.firma')
    await support.state('resuelto')
    expect(calls[1].url).toBe('?estado=resuelto')
    await support.state('<script>')
    expect(calls[2].url).toBe('')
  })

  it('abre un ticket con su chat, responde y cambia el estado', async () => {
    const { support, calls } = fake({
      '/7': { body: { ticket: TICKET, hilo: [{ id: 1, soporte: true, texto: 'Hola', creado: 1 }, { id: 2, soporte: false, texto: 'Hola, uso AirPods', creado: 2 }, { id: 'x' }] } },
      '/7/responder': { body: { ok: true, aviso: 'Mensaje enviado.' } },
      '/7/estado': { body: { ok: true } }
    })
    const t = await support.thread(7)
    expect(t.ticket.id).toBe(7)
    expect(t.mensajes.map((m) => [m.soporte, m.texto])).toEqual([[true, 'Hola'], [false, 'Hola, uso AirPods']])
    expect((await support.reply(7, '  Gracias  ')).ok).toBe(true)
    expect(calls[1]).toMatchObject({ url: '/7/responder', method: 'POST', body: { texto: 'Gracias' } })
    expect((await support.setState(7, 'resuelto')).ok).toBe(true)
    expect(calls[2].body).toEqual({ estado: 'resuelto' })
  })

  it('rechaza lo que no es válido antes de llamar', async () => {
    const { support, calls } = fake({})
    await expect(support.thread('7; drop')).rejects.toThrow('Ese aviso no es válido')
    await expect(support.reply(7, '   ')).rejects.toThrow('Escribe algo antes de enviar.')
    await expect(support.reply(7, 'a'.repeat(2001))).rejects.toThrow('demasiado largo')
    await expect(support.setState(7, 'borrado')).rejects.toThrow('Estado no válido')
    expect(calls).toHaveLength(0)
  })
})
