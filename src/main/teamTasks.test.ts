// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const project = vi.hoisted(() => ({
  state: {
    project: { id: 'p1', shared: { id: 'abcdefghijkl', soy: 'miembro', seq: 0, modo: 'todos', permiso: 'colaborar' } as Record<string, unknown> | undefined },
    tasks: [] as Array<Record<string, unknown>>
  }
}))
vi.mock('./projects', () => ({
  listProjects: () => [{ id: 'p1', shared: project.state.project.shared }],
  getProject: () => project.state,
  isValidProjectId: (id: unknown) => id === 'p1',
  scheduleSave: () => undefined
}))

const portal = { url: 'https://cuenta.test/api/compartidos', token: 't' }
const raw = (over: Record<string, unknown> = {}) => ({
  id: 'abcdefghij', titulo: 'Cobro con tarjeta', detalle: '', estado: 'por_hacer', creador: { codigo: 'C', clave: 'K', nombre: 'Vera' },
  asignado: null, agente: '', mia: false, reserva: 0, actualizado: 1, ...over
})

function setup(tareas: unknown[], reply: Record<string, unknown> = { ok: true, aviso: 'Tarea tomada.' }, status = 200) {
  const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = []
  const fetchMock = (async (url: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
    calls.push({ method: init.method ?? 'GET', url, body })
    if (init.method === 'POST') return new Response(JSON.stringify(reply), { status })
    return new Response(JSON.stringify({ tareas }))
  }) as unknown as typeof fetch
  return { calls, fetchMock }
}

beforeEach(() => {
  project.state.project.shared = { id: 'abcdefghijkl', soy: 'miembro', seq: 0, modo: 'todos', permiso: 'colaborar' }
  project.state.tasks = []
})

describe('createTeamTasks', () => {
  it('lee el tablero y descarta lo mal formado', async () => {
    const { createTeamTasks } = await import('./teamTasks')
    const { calls, fetchMock } = setup([raw(), { id: 'x' }, raw({ id: 'zzzzzzzzzz', estado: 'volando' }), 'basura'])
    const svc = createTeamTasks({ portal: () => portal, fetch: fetchMock, now: () => 5 })
    const board = await svc.get('p1')
    expect(calls[0].url).toBe('https://cuenta.test/api/compartidos/abcdefghijkl/tablero')
    expect(board.tareas.map((t) => t.titulo)).toEqual(['Cobro con tarjeta'])
    expect(svc.cached('p1').recibido).toBe(5)
  })

  it('crear limpia el título y no manda claves ni rutas de tu ordenador', async () => {
    const { createTeamTasks } = await import('./teamTasks')
    const { calls, fetchMock } = setup([raw()], { ok: true, aviso: 'Tarea creada.', id: 'abcdefghij' })
    const svc = createTeamTasks({ portal: () => portal, fetch: fetchMock })
    const r = await svc.act('p1', { accion: 'crear', titulo: '  Cobro   con tarjeta ', detalle: 'Usar Stripe' })
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ accion: 'crear', titulo: 'Cobro con tarjeta', detalle: 'Usar Stripe' })
    expect(r).toMatchObject({ ok: true, id: 'abcdefghij' })
    await expect(svc.act('p1', { accion: 'crear', titulo: 'Usar \u0073k-ant-abcdefghijklmnopqrstuvwxyz1234' })).rejects.toThrow('sin claves')
    await expect(svc.act('p1', { accion: 'crear', titulo: 'Bien', detalle: 'mira C:\\Users\\noa\\x.ts' })).rejects.toThrow('detalle')
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('tomar manda el ID y el agente; un ID raro ni sale', async () => {
    const { createTeamTasks } = await import('./teamTasks')
    const { calls, fetchMock } = setup([raw({ estado: 'en_marcha', mia: true, reserva: 600 })])
    const svc = createTeamTasks({ portal: () => portal, fetch: fetchMock })
    const r = await svc.act('p1', { accion: 'tomar', id: 'abcdefghij' })
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ accion: 'tomar', id: 'abcdefghij' })
    expect(r.board.tareas[0]).toMatchObject({ estado: 'en_marcha', mia: true })
    await expect(svc.act('p1', { accion: 'tomar', id: '../../x' })).rejects.toThrow('no es válida')
  })

  it('con «solo ver» o sin proyecto compartido no toca el portal', async () => {
    const { createTeamTasks } = await import('./teamTasks')
    const { calls, fetchMock } = setup([])
    const svc = createTeamTasks({ portal: () => portal, fetch: fetchMock })
    project.state.project.shared = { ...project.state.project.shared, permiso: 'ver' }
    await expect(svc.act('p1', { accion: 'tomar', id: 'abcdefghij' })).rejects.toThrow('solo ver')
    project.state.project.shared = undefined
    await expect(svc.get('p1')).rejects.toThrow('proyectos compartidos')
    expect(calls).toHaveLength(0)
  })

  it('un aviso de error del portal vuelve como ok=false con su texto', async () => {
    const { createTeamTasks } = await import('./teamTasks')
    const { fetchMock } = setup([raw({ estado: 'en_marcha', asignado: { codigo: 'C', clave: 'K', nombre: 'Marta' } })], { ok: false, aviso: 'Esa tarea ya la tiene otra persona.' }, 400)
    const svc = createTeamTasks({ portal: () => portal, fetch: fetchMock })
    expect(await svc.act('p1', { accion: 'tomar', id: 'abcdefghij' })).toMatchObject({ ok: false, aviso: 'Esa tarea ya la tiene otra persona.' })
  })

  it('renueva lo mío solo mientras un agente sigue en marcha', async () => {
    const { createTeamTasks } = await import('./teamTasks')
    const { calls, fetchMock } = setup([raw({ estado: 'en_marcha', mia: true, reserva: 300 })], { ok: true, aviso: 'Reserva renovada.' })
    const svc = createTeamTasks({ portal: () => portal, fetch: fetchMock })
    await svc.get('p1')
    expect(await svc.renewAll()).toBe(0) // nada en marcha: se deja caducar
    project.state.tasks = [{ id: 't1', status: 'running' }]
    expect(await svc.renewAll()).toBe(1)
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ accion: 'renovar', id: 'abcdefghij' }])
  })
})
