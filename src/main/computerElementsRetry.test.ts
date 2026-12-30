import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp/kywai-pruebas-no-existe', getVersion: () => '0.0.0' } }))

const callAd = vi.fn()
vi.mock('./agentDesktop', async (orig) => ({ ...(await orig<typeof import('./agentDesktop')>()), callAd: (...a: unknown[]) => callAd(...a) }))

import { findSame, runElements } from './computerElements'

const tree = (id: string): Record<string, unknown> => ({
  ok: true,
  data: { snapshot_id: id, tree: { role: 'dialog', name: 'Guardar', children: [{ role: 'button', name: 'Cancelar', ref_id: `@${id}:e1` }, { role: 'button', name: 'Guardar', ref_id: `@${id}:e2` }] } }
})
const stale = { ok: false, error: { code: 'STALE_REF', message: 'stale', disposition: { delivery: 'not_delivered', retry: 'safe' } } }

describe('Si la pantalla cambia, kywai reintenta solo cuando es seguro (1.30.53)', () => {
  beforeEach(() => callAd.mockReset())

  it('vuelve a leer la ventana y pulsa el mismo botón con la ref nueva', async () => {
    callAd.mockResolvedValueOnce(tree('s1'))
    await runElements('snapshot', { app: 'Editor' })
    callAd.mockResolvedValueOnce(stale).mockResolvedValueOnce(tree('s2')).mockResolvedValueOnce({ ok: true, data: { action: 'click' } })
    const out = await runElements('click', { ref_id: '@s1:e2' })
    expect(out).toMatch(/el mismo «Guardar», ahora @s2:e2/)
    expect(callAd.mock.calls[2]).toEqual(['snapshot', { interactive_only: true, compact: true, app: 'Editor' }])
    expect(callAd.mock.calls[3]).toEqual(['click', { ref_id: '@s2:e2' }])
  })

  it('no repite si pudo llegar a hacerse', async () => {
    callAd.mockResolvedValueOnce(tree('s3'))
    await runElements('snapshot', { app: 'Editor' })
    callAd.mockResolvedValueOnce({ ok: false, error: { code: 'STALE_REF', message: 'stale', disposition: { delivery: 'delivered_unverified', retry: 'unsafe' } } })
    await expect(runElements('click', { ref_id: '@s3:e2' })).rejects.toThrow(/comprueba antes de repetir/)
    expect(callAd).toHaveBeenCalledTimes(2)
  })

  it('no adivina si el botón sale repetido o ya no está', () => {
    const els = new Map([
      ['@a:e1', { role: 'button', name: 'OK', path: ['A'] }],
      ['@a:e2', { role: 'button', name: 'OK', path: ['B'] }]
    ])
    expect(findSame({ role: 'button', name: 'OK', path: ['B'] }, els)).toBe('@a:e2')
    expect(findSame({ role: 'button', name: 'OK', path: ['C'] }, els)).toBeNull()
    expect(findSame({ role: 'button', name: 'Borrar', path: [] }, els)).toBeNull()
  })
})

import { actionText, renderSnapshot, BIG_LINES } from './computerElements'

describe('Ventanas grandes gastando menos tokens (1.30.54)', () => {
  beforeEach(() => callAd.mockReset())

  it('da la ventana en líneas cortas, sin los grupos vacíos', () => {
    const t = renderSnapshot({
      app: 'zenity',
      snapshot_id: 's9',
      ref_count: 2,
      window: { id: 'w1', title: 'Notas' },
      tree: { role: 'dialog', name: 'Notas', children: [{ role: 'group', children: [{ role: 'textfield', name: 'Nota', value: 'hola', ref_id: '@s9:e1', states: ['focused', 'haspopup'], available_actions: ['Click'] }] }, { role: 'button', name: 'OK', ref_id: '@s9:e2' }] }
    })
    expect(t).toBe(['Ventana «Notas» de zenity · snapshot s9 · 2 elementos · window_id w1', 'dialog «Notas»', '  [@s9:e1] textfield «Nota» = «hola» (focused)', '  [@s9:e2] button «OK»'].join('\n'))
    expect(t.length).toBeLessThan(JSON.stringify({ tree: {} }).length * 20)
  })

  it('resume el resultado de pulsar o escribir', () => {
    expect(actionText({ action: 'set-value', disposition: { delivery: 'delivered_verified' }, post_state: { value: 'hola' }, details: { auto_wait: {} } })).toBe('Hecho y comprobado. Ahora vale «hola».')
    expect(actionText({ action: 'click', disposition: { delivery: 'delivered_unverified' } })).toMatch(/sin comprobar/)
  })

  it('en una ventana enorme da primero el mapa de zonas', async () => {
    const many = Array.from({ length: BIG_LINES + 10 }, (_, i) => ({ role: 'button', name: `B${i}`, ref_id: `@sbig:e${i}` }))
    callAd
      .mockResolvedValueOnce({ ok: true, data: { app: 'Slack', snapshot_id: 'sbig', ref_count: many.length, tree: { role: 'window', name: 'Slack', children: many } } })
      .mockResolvedValueOnce({ ok: true, data: { app: 'Slack', snapshot_id: 'smap', ref_count: 2, tree: { role: 'window', name: 'Slack', children: [{ role: 'group', name: 'Canales', ref_id: '@smap:e1', children_count: 80 }, { role: 'group', name: 'Mensajes', ref_id: '@smap:e2', children_count: 90 }] } } })
    const out = await runElements('snapshot', { app: 'Slack' })
    expect(callAd.mock.calls[1]).toEqual(['snapshot', { interactive_only: true, compact: true, app: 'Slack', skeleton: true }])
    expect(out).toMatch(/^Ventana grande \(160 elementos\)/)
    expect(out).toMatch(/\[@smap:e1\] group «Canales» \(\+80 dentro\)/)
    expect(out.split('\n').length).toBeLessThan(10)
  })
})
