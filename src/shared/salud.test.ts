import { expect, it } from 'vitest'
import { filasDeSalud, type DatosDeSalud } from './salud'

const H = 3_600_000
const now = 100 * H
const vacio: DatosDeSalud = { agents: [], cuentas: [], carpetas: [], conexiones: [], mcp: [], dispositivos: [] }

it('avisa de lo que lleva más de una hora sin sincronizar, no de un móvil apagado', () => {
  const cuenta = (id: string, hace: number | null, error: string | null = null) => ({ id, nombre: id, color: '', calendarios: [], sincronizada: hace == null ? null : now - hace, error })
  const carpeta = (id: string, hace: number, extra = {}) => ({ id, name: id, localDir: '', remoteDir: '', enabled: true, exclude: [], phase: 'idle', files: 1, notices: [], lastSyncAt: now - hace, ...extra })
  const filas = filasDeSalud({
    ...vacio,
    cuentas: [cuenta('al día', H / 2), cuenta('vieja', 2 * H), cuenta('rota', H / 2, 'Sesión caducada'), cuenta('nueva', null)],
    carpetas: [carpeta('web', 2 * H), carpeta('parada', 5 * H, { enabled: false })],
    dispositivos: [{ id: 'm', name: 'Móvil', lastSeenAt: now - 9 * H }, { id: 'x', name: 'Revocado', lastSeenAt: now, revokedAt: now }]
  } as unknown as DatosDeSalud, now)
  expect(filas.map((f) => [f.nombre, f.estado])).toEqual([['al día', 'ok'], ['vieja', 'warn'], ['rota', 'error'], ['nueva', 'ok'], ['web', 'warn'], ['parada', 'off'], ['Móvil', 'off']])
  expect(filas.filter((f) => f.atrasada).map((f) => f.nombre)).toEqual(['vieja', 'web'])
})

it('un agente sin conexión sale con su motivo y una conexión caída con su error', () => {
  const filas = filasDeSalud({
    ...vacio,
    agents: [{ agent: { id: 'codex', name: 'Codex' }, runtime: { activity: 'offline', reason: 'Sin cuota' } }, { agent: { id: 'claude', name: 'Claude' }, runtime: { activity: 'idle' } }],
    conexiones: [{ id: 'slack', nombre: 'Slack', running: false, error: 'token caducado' }],
    mcp: [{ id: 'gh', title: 'GitHub' }]
  } as unknown as DatosDeSalud, now)
  expect(filas.map((f) => [f.nombre, f.estado, f.detalle])).toEqual([['Codex', 'error', 'Sin cuota'], ['Claude', 'ok', undefined], ['Slack', 'error', 'token caducado'], ['GitHub', 'off', undefined]])
})
