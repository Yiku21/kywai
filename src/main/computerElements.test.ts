import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp/kywai-pruebas-no-existe', getVersion: () => '0.0.0' }, clipboard: {}, shell: {},  }))

import { AD_ACTIONS, AD_BINS, AD_INTEGRITY, adEnv, adEnvelope, adSupported } from './agentDesktop'
import { AD_SUMMARY, ELEMENTS_TOOL, collectElements, elementsLabel, errorText, isSecretField, refParts, rememberSnapshot, withDefaults } from './computerElements'

const SNAP = {
  snapshot_id: 'sabc123',
  tree: {
    role: 'dialog',
    name: 'Entrar',
    children: [
      { role: 'group', children: [{ role: 'textfield', name: 'Usuario', ref_id: '@sabc123:e1' }, { role: 'password', name: 'Contraseña', ref_id: '@sabc123:e2' }] },
      { role: 'button', name: 'OK', ref_id: '@sabc123:e3' }
    ]
  }
}

describe('Tu ordenador sin ratón (agent-desktop)', () => {
  it('se baja de una versión fija y comprobada, solo para Windows y Linux', () => {
    expect(AD_INTEGRITY).toMatch(/^sha512-[A-Za-z0-9+/]+=*$/)
    for (const k of ['win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64']) expect(AD_BINS[k].sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(adSupported('win32', 'x64')).toBe(true)
    expect(adSupported('linux', 'arm64')).toBe(true)
    expect(adSupported('darwin', 'arm64')).toBe(false)
  })

  it('no lleva ratón físico, portapapeles, cajas de arena ni sesiones', () => {
    for (const a of ['mouse_click', 'drag', 'hover', 'clipboard_get', 'clipboard_set', 'sandbox_exec', 'session_start', 'screenshot', 'close_app', 'batch']) expect(AD_ACTIONS).not.toContain(a)
    for (const a of AD_ACTIONS) expect(AD_SUMMARY[a as keyof typeof AD_SUMMARY]).toBeTruthy()
    expect(ELEMENTS_TOOL.name).toBe('ordenador_elementos')
  })

  it('al motor no le llegan claves y guarda su estado en la carpeta de kywai', () => {
    const env = adEnv({ PATH: '/usr/bin', OPENAI_API_KEY: 'x', KYWAI_ACCESS: 'z', AGENT_DESKTOP_SESSION: 'otra' }, '/datos/ad')
    expect(env.PATH).toBe('/usr/bin')
    expect(env.OPENAI_API_KEY).toBeUndefined()
    expect(env.KYWAI_ACCESS).toBeUndefined()
    expect(env.AGENT_DESKTOP_SESSION).toBeUndefined()
    expect(env.AGENT_DESKTOP_HOME).toBe('/datos/ad')
  })

  it('lee el sobre JSON del motor', () => {
    expect(adEnvelope({ content: [{ type: 'text', text: '{"ok":true,"command":"click","data":{"action":"click"}}' }] })).toEqual({ ok: true, command: 'click', data: { action: 'click' } })
    expect(adEnvelope({ isError: true, content: [{ type: 'text', text: 'roto' }] }).ok).toBe(false)
  })

  it('pone las instantáneas compactas y solo con lo que se puede usar', () => {
    expect(withDefaults('snapshot', { app: 'Notas' })).toEqual({ interactive_only: true, compact: true, app: 'Notas' })
    expect(withDefaults('snapshot', { app: 'Notas', interactive_only: false })).toMatchObject({ interactive_only: false })
    expect(withDefaults('click', { ref_id: '@s:e1' })).toEqual({ ref_id: '@s:e1' })
  })

  it('reconoce las refs y apunta los elementos con su camino', () => {
    expect(refParts('@sabc123:e8')).toEqual({ snapshot: 'sabc123', ref: '@sabc123:e8' })
    expect(refParts('e8')).toBeNull()
    const els = collectElements(SNAP.tree)
    expect(els.get('@sabc123:e3')).toEqual({ role: 'button', name: 'OK', path: ['Entrar'] })
  })

  it('cuenta la acción con el nombre del botón y tapa lo que se escribe en campos secretos', () => {
    rememberSnapshot(SNAP, { app: 'Login' })
    expect(elementsLabel('click', { ref_id: '@sabc123:e3' })).toBe('Pulsar «OK»')
    expect(elementsLabel('type', { ref_id: '@sabc123:e1', text: 'noa' })).toBe('Escribir «noa» en «Usuario»')
    expect(elementsLabel('type', { ref_id: '@sabc123:e2', text: 'hunter2' })).toBe('Escribir «••••••» en «Contraseña»')
    expect(isSecretField({ role: 'textfield', name: 'Código de verificación', path: [] })).toBe(true)
    expect(elementsLabel('snapshot', { app: 'Notas' })).toBe('Mirar las ventanas')
  })

  it('explica los errores con lo que hay que hacer', () => {
    const t = errorText({ ok: false, error: { code: 'STALE_REF', message: 'ref is stale', disposition: { delivery: 'not_delivered', retry: 'safe' } } })
    expect(t).toMatch(/snapshot otra vez/)
    expect(t).toMatch(/Repetirlo es seguro/)
    expect(errorText({ ok: false, error: { code: 'TIMEOUT', message: 'x', disposition: { delivery: 'delivered_unverified', retry: 'unsafe' } } })).toMatch(/comprueba antes de repetir/)
  })
})
