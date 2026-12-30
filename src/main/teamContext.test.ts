// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const project = vi.hoisted(() => ({
  dir: '',
  state: {
    project: { id: 'p1', shared: { id: 'abcdefghijkl', soy: 'miembro', seq: 0, modo: 'todos', permiso: 'colaborar' } as Record<string, unknown> | undefined },
    tasks: [] as Array<Record<string, unknown>>
  }
}))
vi.mock('./projects', () => ({
  getProject: () => project.state,
  isValidProjectId: (id: unknown) => id === 'p1',
  scheduleSave: () => undefined,
  resolveProjectFile: (_id: string, rel: string) => (rel === 'src/pagos.ts' ? join(project.dir, 'pagos.ts') : null)
}))

const portal = { url: 'https://cuenta.test/api/compartidos', token: 't' }
const H1 = 'a'.repeat(64)
const raw = (over: Record<string, unknown> = {}) => ({
  id: 'abcdefghij', tipo: 'decision', titulo: 'Cobros con Stripe', texto: 'Usamos Checkout', ruta: '', huella: '', estado: 'fijada',
  caducada: false, autor: { codigo: 'C', clave: 'K', nombre: 'Noa' }, mia: false, actualizado: 1, ...over
})

function setup(notas: unknown[], reply: Record<string, unknown> = { ok: true, aviso: 'Nota fijada para el equipo.', id: 'abcdefghij' }, status = 200) {
  const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = []
  const fetchMock = (async (url: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
    calls.push({ method: init.method ?? 'GET', url, body })
    if (init.method === 'POST') return new Response(JSON.stringify(reply), { status })
    return new Response(JSON.stringify({ notas, pendientes: 2 }))
  }) as unknown as typeof fetch
  return { calls, fetchMock }
}

beforeEach(() => {
  project.dir = mkdtempSync(join(tmpdir(), 'kywai-ctx-'))
  writeFileSync(join(project.dir, 'pagos.ts'), 'export const x = 1\n')
  project.state.project.shared = { id: 'abcdefghijkl', soy: 'miembro', seq: 0, modo: 'todos', permiso: 'colaborar' }
})

describe('cleanTeamBlock', () => {
  it('guarda los saltos de línea y rechaza claves, .env y rutas de tu ordenador', async () => {
    const { cleanTeamBlock } = await import('./teamContext')
    expect(cleanTeamBlock('Uno  \r\n\r\n\r\n\r\nDos', 100)).toBe('Uno\n\nDos')
    expect(cleanTeamBlock('', 100)).toBe('')
    expect(cleanTeamBlock('la clave es \u0073k-ant-abcdefghijklmnopqrstuvwxyz1234', 100)).toBeNull()
    expect(cleanTeamBlock('copia el .env de Marta', 100)).toBeNull()
    expect(cleanTeamBlock('está en C:\\Users\\noa\\x.ts', 100)).toBeNull()
    expect(cleanTeamBlock('mira /home/noa/x', 100)).toBeNull()
    expect(cleanTeamBlock('usa src/env.ts y environment', 100)).toBe('usa src/env.ts y environment')
  })
})

describe('createTeamContext', () => {
  it('lee el contexto, descarta lo mal formado y respeta el interruptor de los agentes', async () => {
    const { createTeamContext } = await import('./teamContext')
    const { calls, fetchMock } = setup([raw(), { id: 'x' }, raw({ id: 'zzzzzzzzzz', tipo: 'otro' }), 'basura'])
    const svc = createTeamContext({ portal: () => portal, fetch: fetchMock, now: () => 5 })
    const ctx = await svc.get('p1')
    expect(calls[0].url).toBe('https://cuenta.test/api/compartidos/abcdefghijkl/contexto')
    expect(ctx).toMatchObject({ pendientes: 2, agentes: true, recibido: 5 })
    expect(ctx.notas.map((n) => n.titulo)).toEqual(['Cobros con Stripe'])
    expect(await svc.forAgents('p1')).not.toBeNull()
    svc.setAgents('p1', false)
    expect(project.state.project.shared!.contextoAgentes).toBe(false)
    expect(await svc.forAgents('p1')).toBeNull()
  })

  it('marca como caducada la nota cuyo archivo cambió en esta copia', async () => {
    const { createTeamContext } = await import('./teamContext')
    const { calls, fetchMock } = setup([raw({ ruta: 'src/pagos.ts', huella: H1 }), raw({ id: 'bbbbbbbbbb', ruta: 'src/pagos.ts', huella: 'b'.repeat(64) })], { ok: true })
    const svc = createTeamContext({ portal: () => portal, fetch: fetchMock, hash: async () => 'b'.repeat(64) })
    const ctx = await svc.get('p1')
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ accion: 'caducar', id: 'abcdefghij' }])
    expect(ctx.notas.map((n) => n.caducada)).toEqual([true, false])
    // Con «solo ver» no se avisa al portal.
    project.state.project.shared!.permiso = 'ver'
    const second = setup([raw({ ruta: 'src/pagos.ts', huella: H1 })])
    await createTeamContext({ portal: () => portal, fetch: second.fetchMock, hash: async () => 'b'.repeat(64) }).get('p1')
    expect(second.calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('crear manda la huella del archivo y nunca claves ni rutas de tu ordenador', async () => {
    const { createTeamContext } = await import('./teamContext')
    const { calls, fetchMock } = setup([raw()])
    const svc = createTeamContext({ portal: () => portal, fetch: fetchMock, hash: async () => H1 })
    const r = await svc.act('p1', { accion: 'crear', tipo: 'decision', titulo: '  Pagos ', texto: 'No tocar\n\nel redondeo', ruta: 'src/pagos.ts' })
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ accion: 'crear', tipo: 'decision', titulo: 'Pagos', texto: 'No tocar\n\nel redondeo', ruta: 'src/pagos.ts', huella: H1 })
    expect(r).toMatchObject({ ok: true, id: 'abcdefghij' })
    await expect(svc.act('p1', { accion: 'crear', tipo: 'decision', titulo: 'Ok', texto: 'token \u0073k-ant-abcdefghijklmnopqrstuvwxyz1234' })).rejects.toThrow('clave')
    await expect(svc.act('p1', { accion: 'crear', tipo: 'archivo', titulo: 'Ok', ruta: '../fuera.ts' })).rejects.toThrow('ruta no vale')
    await expect(svc.act('p1', { accion: 'crear', tipo: 'archivo', titulo: 'Ok', ruta: 'src/no-esta.ts' })).rejects.toThrow('no está en el proyecto')
    await expect(svc.act('p1', { accion: 'crear', tipo: 'archivo', titulo: 'Ok' })).rejects.toThrow('necesita su ruta')
    await expect(svc.act('p1', { accion: 'crear', tipo: 'resumen', titulo: 'Ok' })).rejects.toThrow('Escribe el texto')
    await expect(svc.act('p1', { accion: 'caducar', id: 'abcdefghij' })).rejects.toThrow('Acción no válida')
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('confirmar manda la huella nueva; «solo ver» no escribe', async () => {
    const { createTeamContext } = await import('./teamContext')
    const { calls, fetchMock } = setup([raw({ ruta: 'src/pagos.ts', huella: H1, caducada: true })], { ok: true, aviso: 'Nota confirmada: vuelve a valer.' })
    const svc = createTeamContext({ portal: () => portal, fetch: fetchMock, hash: async () => 'c'.repeat(64) })
    await svc.get('p1')
    await svc.act('p1', { accion: 'confirmar', id: 'abcdefghij' })
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ accion: 'confirmar', id: 'abcdefghij', huella: 'c'.repeat(64) })
    project.state.project.shared!.permiso = 'ver'
    await expect(svc.act('p1', { accion: 'borrar', id: 'abcdefghij' })).rejects.toThrow('solo ver')
  })
})
