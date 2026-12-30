import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp/kywai-pruebas-no-existe', getVersion: () => '0.0.0' } }))

const callAd = vi.fn()
const runAdHeaded = vi.fn()
vi.mock('./agentDesktop', async (orig) => ({ ...(await orig<typeof import('./agentDesktop')>()), callAd: (...a: unknown[]) => callAd(...a), runAdHeaded: (...a: unknown[]) => runAdHeaded(...a) }))

import { adNotifySupported } from './agentDesktop'
import { NOTIFY_TOOL, notifyLabel, renderNotifications, runNotifications } from './computerNotifications'

describe('Avisos del sistema (1.30.55)', () => {
  beforeEach(() => {
    callAd.mockReset()
    runAdHeaded.mockReset()
  })

  it('va en Mac, Windows y Linux', () => {
    expect(NOTIFY_TOOL.name).toBe('ordenador_avisos')
    for (const [p, a] of [['darwin', 'arm64'], ['win32', 'x64'], ['linux', 'x64']]) expect(adNotifySupported(p, a)).toBe(true)
  })

  it('da la lista en líneas cortas', () => {
    const t = renderNotifications({ notifications: [{ index: 1, app_name: 'Slack', title: 'Ana', body: '¿Vienes a la reunión?', actions: ['Responder', 'Marcar como leído'] }] })
    expect(t).toBe('1. Slack · «Ana» · ¿Vienes a la reunión? · botones: Responder, Marcar como leído')
    expect(renderNotifications({ notifications: [] })).toBe('No hay avisos.')
  })

  it('no toca un aviso sin decir cuál es', async () => {
    await expect(runNotifications('dismiss_notification', { index: 1 })).rejects.toThrow(/expected_app o expected_title/)
    await expect(runNotifications('notification_action', { index: 1, expected_app: 'Slack' })).rejects.toThrow(/nombre del botón/)
    expect(callAd).not.toHaveBeenCalled()
  })

  it('si el sistema no deja abrir el panel por dentro, lo hace como una persona', async () => {
    callAd.mockResolvedValueOnce({ ok: false, error: { code: 'POLICY_DENIED', message: 'needs --headed' } })
    runAdHeaded.mockResolvedValueOnce({ ok: true, data: { action: 'notification-action' } })
    expect(await runNotifications('notification_action', { index: 2, action: 'Abrir', expected_app: 'Correo', expected_title: 'Factura' })).toBe('Pulsado «Abrir».')
    expect(runAdHeaded).toHaveBeenCalledWith(['notification-action', '2', 'Abrir', '--expected-app', 'Correo', '--expected-title', 'Factura'])
  })

  it('cuenta la acción con el título del aviso', () => {
    expect(notifyLabel('dismiss_notification', { index: 3, expected_title: 'Factura' })).toBe('Descartar el aviso «Factura»')
    expect(notifyLabel('notification_action', { index: 3, action: 'Responder', expected_app: 'Slack' })).toBe('Pulsar «Responder» en el aviso «Slack»')
  })
})
