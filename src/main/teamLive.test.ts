// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { cleanTeamPath, cleanTeamText } from './teamLive'

describe('cleanTeamText', () => {
  it('deja pasar una acción normal', () => {
    expect(cleanTeamText('  Editando   src/pagos.ts ', 120)).toBe('Editando src/pagos.ts')
  })
  it('recorta al largo pedido', () => {
    expect(cleanTeamText('x'.repeat(300), 120)).toHaveLength(120)
  })
  it('no manda claves ni tokens', () => {
    expect(cleanTeamText('Usando \u0073k-ant-abcdefghijklmnopqrstuvwxyz1234', 120)).toBe('')
    expect(cleanTeamText('password: hunter2hunter2', 120)).toBe('')
    expect(cleanTeamText('Bearer abcdefghijklmnopqrstuvwxyz0123', 120)).toBe('')
  })
  it('no manda rutas absolutas ni de carpetas personales', () => {
    expect(cleanTeamText('Leyendo C:\\Users\\noa\\app\\pagos.ts', 120)).toBe('')
    expect(cleanTeamText('Leyendo /home/noa/app/pagos.ts', 120)).toBe('')
    expect(cleanTeamText('Leyendo ~/secreto.txt', 120)).toBe('')
    expect(cleanTeamText('Leyendo src/home/pagos.ts', 120)).toBe('Leyendo src/home/pagos.ts')
  })
})

describe('cleanTeamPath', () => {
  it('acepta una ruta dentro del proyecto, también con barras de Windows', () => {
    expect(cleanTeamPath('src/pagos.ts')).toBe('src/pagos.ts')
    expect(cleanTeamPath('src\\pagos.ts')).toBe('src/pagos.ts')
  })
  it('rechaza lo de fuera, lo oculto y las claves', () => {
    for (const bad of ['/etc/passwd', 'C:/Users/noa/x.ts', '../fuera.txt', '.env', 'src/.env.local', '~/x', '']) expect(cleanTeamPath(bad), bad).toBe('')
  })
})

// ── Una vuelta contra un portal de mentira ──
const project = vi.hoisted(() => ({
  state: {
    project: { id: 'p1', shared: { id: 'abcdefghijkl', soy: 'miembro', seq: 0, modo: 'todos', permiso: 'colaborar' } as Record<string, unknown> },
    tasks: [] as Array<Record<string, unknown>>
  }
}))
vi.mock('./projects', () => ({
  listProjects: () => [{ id: 'p1', shared: project.state.project.shared }],
  getProject: () => project.state,
  isValidProjectId: (id: unknown) => id === 'p1',
  scheduleSave: () => undefined
}))
vi.mock('./teamBoard', () => ({ boardNotes: () => [{ n: 1, taskId: 't1', text: 'Cambio la ruta a /v2/pagos' }] }))

describe('createTeamLive', () => {
  const portal = { url: 'https://cuenta.test/api/compartidos', token: 't' }
  const setup = (reply: { activa: boolean }) => {
    const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = []
    const fetchMock = (async (url: string, init: RequestInit = {}) => {
      const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
      calls.push({ method: init.method ?? 'GET', url, body })
      if (init.method === 'PUT') return new Response(JSON.stringify({ ok: true, activa: reply.activa }))
      return new Response(
        JSON.stringify(
          reply.activa
            ? { activa: true, agentes: [{ agente: 'claude', nombre: 'Claude', estado: 'trabajando', accion: 'Editando x.ts', archivo: 'x.ts', tarea: 'T', aviso: '', persona: { codigo: 'C', clave: 'K', nombre: 'Vera' }, mio: false, hace: 3 }, { agente: 'raro', estado: 'volando' }] }
            : { activa: false, agentes: [] }
        )
      )
    }) as unknown as typeof fetch
    return { calls, fetchMock }
  }
  const running = (over: Record<string, unknown> = {}) => ({ id: 't1', status: 'running', agentId: 'claude', title: 'Cobro', lastActivity: 'Editando src/pagos.ts', lastActivityAt: 1000, lastFile: 'src/pagos.ts', ...over })

  it('manda lo mío, recoge lo de los demás y descarta lo mal formado', async () => {
    const { createTeamLive } = await import('./teamLive')
    const { calls, fetchMock } = setup({ activa: true })
    project.state.tasks = [running()]
    const live = createTeamLive({ portal: () => portal, agentName: () => 'Claude', fetch: fetchMock, now: () => 2000 })
    await live.syncAll()
    const put = calls.find((c) => c.method === 'PUT')!
    expect(put.url).toBe('https://cuenta.test/api/compartidos/abcdefghijkl/actividad')
    expect(put.body).toMatchObject({ discreto: false, agentes: [{ agente: 'claude', estado: 'trabajando', archivo: 'src/pagos.ts', aviso: 'Cambio la ruta a /v2/pagos' }] })
    const got = live.get('p1')
    expect(got.activa).toBe(true)
    expect(got.agentes).toHaveLength(1)
    expect(live.others('p1')[0].persona.nombre).toBe('Vera')
  })

  it('con la actividad apagada no pregunta cada vuelta', async () => {
    const { createTeamLive } = await import('./teamLive')
    const { calls, fetchMock } = setup({ activa: false })
    project.state.tasks = [running()]
    let t = 2000
    const live = createTeamLive({ portal: () => portal, agentName: () => 'Claude', fetch: fetchMock, now: () => t })
    await live.syncAll()
    const first = calls.length
    expect(live.get('p1').activa).toBe(false)
    t += 4000
    await live.syncAll()
    expect(calls.length).toBe(first)
  })

  it('solo «ver» no manda nada y el modo discreto no manda el detalle', async () => {
    const { createTeamLive } = await import('./teamLive')
    const a = setup({ activa: true })
    project.state.project.shared = { ...project.state.project.shared, permiso: 'ver' }
    await createTeamLive({ portal: () => portal, agentName: () => 'Claude', fetch: a.fetchMock, now: () => 2000 }).syncAll()
    expect(a.calls.some((c) => c.method === 'PUT')).toBe(false)
    const b = setup({ activa: true })
    project.state.project.shared = { ...project.state.project.shared, permiso: 'colaborar', discreto: true }
    await createTeamLive({ portal: () => portal, agentName: () => 'Claude', fetch: b.fetchMock, now: () => 2000 }).syncAll()
    expect(b.calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ discreto: true, agentes: [{ estado: 'trabajando', accion: '', archivo: '', tarea: '', aviso: '' }] })
  })
})
