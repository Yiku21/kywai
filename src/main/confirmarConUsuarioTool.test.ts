// La herramienta confirmar_con_usuario de punta a punta (coworkMcp.callTool): rutinas, «No estoy» y la espera con tope.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const cfg: { noEstoy?: boolean; permisosFijos?: string[] } = {}
const added: { id: string; actions: { id: string }[] }[] = []
const resolved: string[] = []

vi.mock('./sistema', () => ({ app: { getAppPath: () => '/tmp', getPath: () => '/tmp' } }))
vi.mock('./config', async (orig) => ({ ...(await orig<object>()), getConfig: () => cfg, addFixedPermission: () => {}, allowComputerAlways: () => {} }))
vi.mock('./inbox', async (orig) => ({
  ...(await orig<object>()),
  addInbox: (input: { actions: { id: string }[] }) => {
    const item = { id: `i${added.length + 1}`, actions: input.actions }
    added.push(item)
    return item
  },
  onInboxAction: () => {},
  resolveInboxWhere: (pred: (i: { id: string }) => boolean) => {
    for (const a of added) if (pred({ ...a, kind: 'permission', taskId: 't' } as never)) resolved.push(a.id)
    return 0
  }
}))
vi.mock('./autoPermisos', async (orig) => ({ ...(await orig<object>()), logPermission: () => {} }))
vi.mock('./taskTrace', async (orig) => ({ ...(await orig<object>()), traceNote: () => {} }))

import { callTool, MCP_SCRIPT } from './coworkMcp'
import { __clearPermissionsForChecks, answerPermission } from './permissions'
import { CONFIRM_WAIT_MS } from './confirmarConUsuario'

const ctx = { projectId: 'p', runId: 'r', taskId: 't', taskTitle: 'Informe del lunes', agentId: 'claude', agentName: 'Claude' }
const ask = (extra: object = {}): Promise<unknown> => callTool({ ...ctx, ...extra }, 'confirmar_con_usuario', { tipo: 'enviar', que: 'Enviar el informe a 40 clientes' })

describe('confirmar_con_usuario (herramienta)', () => {
  beforeEach(() => {
    delete cfg.noEstoy
    added.length = 0
    resolved.length = 0
    __clearPermissionsForChecks()
  })
  afterEach(() => vi.useRealTimers())

  it('pregunta con la tarjeta y el agente lee la respuesta', async () => {
    const p = ask()
    await vi.waitFor(() => expect(added).toHaveLength(1))
    answerPermission(added[0].id, 'once')
    expect(await p).toMatch(/^SÍ/)
  })

  it('en una rutina no pregunta: el sí se dio al crearla', async () => {
    const text = String(await ask({ routine: true }))
    expect(text).toMatch(/^Esto lo lanza una rutina/)
    // Solo lo que pide la rutina: lo que se sale (otro gasto, otros destinatarios) no se hace sin su sí.
    expect(text).toContain('NO, si se sale de ella')
    expect(added).toHaveLength(0)
  })

  it('con «No estoy» no pregunta y le dice que lo deje preparado', async () => {
    cfg.noEstoy = true
    expect(await ask()).toMatch(/^NO: el usuario no está/)
    expect(added).toHaveLength(0)
  })

  it('en el turno de noche tampoco pregunta ni da el sí: lo deja preparado', async () => {
    expect(await ask({ away: true })).toMatch(/^NO: el usuario no está/)
    expect(added).toHaveLength(0)
  })

  it('el puente MCP de Claude no la corta al minuto (espera la tarjeta)', () => {
    const rule = MCP_SCRIPT.match(/\/\^\((pedir_permiso[^/]*)\)\$\//)
    expect(rule).not.toBeNull()
    const re = new RegExp(`^(${rule![1].replace(/\\\\/g, '\\')})$`)
    expect(re.test('confirmar_con_usuario')).toBe(true)
    expect(re.test('te_necesito_aqui')).toBe(true)
    expect(re.test('pedir_secreto')).toBe(true)
    expect(re.test('leer_memoria')).toBe(false)
  })

  it('al dejar de esperar quita solo su tarjeta, no otra del mismo tipo', async () => {
    vi.useFakeTimers()
    const first = ask()
    await vi.waitFor(() => expect(added).toHaveLength(1))
    await vi.advanceTimersByTimeAsync(CONFIRM_WAIT_MS / 2)
    const second = ask()
    await vi.waitFor(() => expect(added).toHaveLength(2))
    await vi.advanceTimersByTimeAsync(CONFIRM_WAIT_MS / 2 + 10)
    expect(await first).toMatch(/^SIN RESPUESTA/)
    expect(resolved).not.toContain(added[1].id)
    answerPermission(added[1].id, 'once')
    expect(await second).toMatch(/^SÍ/)
  })

  it('antes de que el cliente corte la herramienta, deja de esperar: no lo hace y lo deja preparado', async () => {
    vi.useFakeTimers()
    const p = ask()
    await vi.waitFor(() => expect(added).toHaveLength(1))
    await vi.advanceTimersByTimeAsync(CONFIRM_WAIT_MS + 10)
    expect(await p).toMatch(/^SIN RESPUESTA/)
    expect(resolved).toContain(added[0].id)
    expect(() => answerPermission(added[0].id, 'once')).toThrow()
  })
})
