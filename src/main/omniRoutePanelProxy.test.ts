import { describe, expect, it } from 'vitest'
import { isPanelHost, panelHostWriteAllowed, panelResponseHeaders } from './omniRoutePanelProxy'

const UID = '11111111-1111-4111-8111-111111111111'
const PANEL = `panel-${UID}.nube.kywai.app`

describe('el panel de OmniRoute en su propia dirección', () => {
  it('reconoce solo panel-<uid>.<dominio>', () => {
    expect(isPanelHost(PANEL)).toBe(true)
    expect(isPanelHost(`${PANEL}:443`)).toBe(true)
    expect(isPanelHost(`${UID}.nube.kywai.app`)).toBe(false)
    expect(isPanelHost(`panel-${UID}`)).toBe(false)
    expect(isPanelHost('panel-abc.nube.kywai.app')).toBe(false)
    expect(isPanelHost(undefined)).toBe(false)
  })

  it('solo deja cambiar cosas desde la propia página del panel', () => {
    expect(panelHostWriteAllowed('GET', PANEL, undefined)).toBe(true)
    expect(panelHostWriteAllowed('POST', PANEL, `https://${PANEL}`)).toBe(true)
    expect(panelHostWriteAllowed('POST', PANEL, undefined)).toBe(false)
    expect(panelHostWriteAllowed('PUT', PANEL, `https://${UID}.nube.kywai.app`)).toBe(false)
    expect(panelHostWriteAllowed('DELETE', PANEL, 'https://malo.example')).toBe(false)
  })

  it('no deja meter el panel en un marco de otra página', () => {
    expect(panelResponseHeaders({ 'content-type': 'text/html' }, { host: '127.0.0.1', port: 20128 })['x-frame-options']).toBe('SAMEORIGIN')
  })
})
