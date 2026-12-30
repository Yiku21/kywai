import { describe, it, expect, vi } from 'vitest'
import { invokeButton } from './manosWindows'
import { callAd } from './agentDesktop'
import { nativeControls, controlsOf, selectControl, anchorOf, controlIntent, fieldIntent, sameWindow, type View } from './manosAccesibles'

vi.mock('./pantallaEncima', () => ({ screenCursor: vi.fn() }))
vi.mock('./manosWindows', () => ({ invokeButton: vi.fn(), startButtonWorker: vi.fn(), prepareButtons: vi.fn(async () => {}) }))
vi.mock('./powershellCaliente', () => ({ psRun: async () => '' }))
vi.mock('./agentDesktop', () => ({
  adNotifySupported: () => true,
  callAd: vi.fn(async (action: string) => {
    if (action === 'list_windows') return { ok: true, data: [{ id: 'w-7', pid: 7, title: 'Prueba', app_name: 'app', is_focused: true }] }
    if (action === 'snapshot') return { ok: true, data: { tree } }
    return { ok: true }
  })
}))
const item = (role: string, name: string) => ({ role, name, ref_id: '@s:e1', bounds: { x: 0, y: 0, width: 200, height: 30 } })
const tree = {
  role: 'window',
  children: [
    { ...item('tab', 'Correo'), states: ['selected'], children: [item('button', 'Close')] },
    { ...item('tab', 'Calendario'), children: [item('button', 'Close')] },
    { role: 'table', children: ['Informe', 'Plan de viaje', 'Agenda'].map((n) => item('row', n)) },
    { ...item('textfield', 'Secreto'), is_password: true },
    { ...item('securetextfield', 'Clave') },
    { ...item('textfield', 'Asunto'), value: 'no debe salir', states: ['focused'] },
    { ...item('combobox', 'País'), children: [item('listitem', 'España')] },
    { ...item('checkbox', 'Recordarme'), states: ['checked'] },
    { ...item('button', 'Oculto'), states: ['offscreen'] },
    { ...item('button', 'Desactivado'), states: ['disabled'] },
    { ...item('button', 'Contraseña'), states: ['protected'] }
  ]
}
const v: View = { token: 'prueba', app: 'navegador', controls: controlsOf(tree) }
describe('Manos libres por accesibilidad', () => {
  it('recupera órdenes cortas de voz solo contra un control identificable', () => {
    const names = ['Ayuda', 'Ayuda técnica', 'Plan de viaje', 'Vista previa', 'Buscar', 'Configuración', 'Soporte', 'Descargas', 'Inicio']
    const panel: View = { ...v, controls: controlsOf({ children: names.map((n) => item('button', n)) }) }
    const cases = [
      ['Pursa el botón de ayuda.', 'Ayuda'], ['Selección a plan de viaje.', 'Plan de viaje'],
      ['¡Athclica en Bista Previa!', 'Vista previa'], ['Puesa buscar.', 'Buscar'],
      ['Pulsa en el botón Buscar', 'Buscar'], ['Toca el botón con figuración', 'Configuración'],
      ['Pulsa el enlace de soporte', 'Soporte'], ['Pulsa la opción Descargas', 'Descargas'],
      ['Pulsa el botón de inicio', 'Inicio'], ['Has clic en Vista previa', 'Vista previa'],
      ['Pulsa al botón de inicio', 'Inicio'], ['Usa el botón Buscar', 'Buscar']
    ]
    for (const [speech, target] of cases) {
      const q = controlIntent(speech)
      expect(q && selectControl(panel, q)?.name, speech).toBe(target)
    }
    for (const speech of ['No pulses Buscar', 'Es una Vista previa', 'No quiero que selecciones Fotos', 'Pues a buscar', 'Usa mis fotos']) {
      expect(controlIntent(speech)).toBeNull()
    }
    expect(controlIntent('Escribe Pursa el botón de Ayuda en asunto')).toMatchObject({ kind: 'fill', value: 'Pursa el botón de Ayuda' })
  })
  it('no completa por prefijo una orden dudosa, respeta duplicados y prefiere nombres literales', () => {
    const pick = (speech: string, ...names: string[]) =>
      selectControl({ ...v, controls: controlsOf({ children: names.map(n => item('button', n)) }) }, controlIntent(speech)!)?.name
    expect(pick('Puesa buscar', 'Buscar y reemplazar')).toBeUndefined()
    expect(pick('Pursa ayuda', 'Ayuda', 'Ayuda')).toBeUndefined()
    expect(pick('Pulsa Bista previa', 'Bista previa', 'Vista previa')).toBe('Bista previa')
    expect(pick('Pulsa Bista previa', 'Vista previa', 'Vista previa')).toBeUndefined()
    expect(pick('Pulsa Plan de viaje', 'Plan de viaje antiguo', 'Plan de viaje nuevo')).toBeUndefined()
    expect(pick('Pulsa botón de inicio', 'De inicio', 'Inicio')).toBe('De inicio')
  })
  it('mantiene los botones de una página de solo lectura sin exponer sus campos protegidos', () => {
    const controls = controlsOf({ role: 'window', children: [
      item('button', 'Atrás'),
      { role: 'document', states: ['readonly'], children: [
        item('button', 'Vista previa'),
        { ...item('edit', 'Código'), states: ['readonly'] },
        { role: 'group', states: ['protected'], children: [item('button', 'Secreto')] }
      ] }
    ] })
    expect(controls.map(x => x.name)).toEqual(['Atrás', 'Vista previa'])
  })

  it('excluye valores, campos privados y controles no disponibles', () => {
    expect(v.controls.map((c) => c.name)).toEqual(['Correo', 'Close', 'Calendario', 'Close', 'Informe', 'Plan de viaje', 'Agenda', 'Asunto', 'País', 'Recordarme'])
    expect(JSON.stringify(v.controls)).not.toContain('no debe salir')
  })
  it('entiende escribir, elegir y marcar sin perder mayúsculas ni acentos', () => {
    expect(fieldIntent('Escribe Nos vemos en Bogotá en el campo de asunto')).toEqual({ kind: 'fill', field: 'asunto', value: 'Nos vemos en Bogotá', how: 'type' })
    expect(fieldIntent('Elige España en el desplegable país.')).toEqual({ kind: 'fill', field: 'pais', value: 'España', how: 'choose' })
    expect(fieldIntent('Rellena asunto con «Hola, Ana»')).toEqual({ kind: 'fill', field: 'asunto', value: 'Hola, Ana', how: 'auto' })
    expect(fieldIntent('Escribe hola')).toEqual({ kind: 'fill', field: '', value: 'hola', how: 'type' })
    expect(fieldIntent('Desmarca la casilla recordarme')).toEqual({ kind: 'check', field: 'recordarme', on: false })
    expect(fieldIntent('Pulsa Plan de viaje')).toBeNull()
  })
  it('cada orden va a su tipo de control y nunca a una contraseña', () => {
    expect(selectControl(v, controlIntent('Escribe hola en asunto')!)?.name).toBe('Asunto')
    expect(selectControl(v, controlIntent('Escribe hola')!)?.name).toBe('Asunto')
    expect(selectControl(v, controlIntent('Elige España en país')!)?.name).toBe('País')
    expect(selectControl(v, controlIntent('Escribe España en país')!)).toBeUndefined()
    expect(selectControl(v, controlIntent('Pon España en país')!)?.name).toBe('País')
    expect(selectControl(v, controlIntent('Escribe 1234 en clave')!)).toBeUndefined()
    expect(selectControl(v, controlIntent('Escribe 1234 en secreto')!)).toBeUndefined()
    const tick = selectControl(v, controlIntent('Desmarca recordarme')!)
    expect(tick?.checked).toBe(true)
  })
  it('la X pertenece a la pestaña pedida', () => {
    expect(selectControl(v, controlIntent('Pulsa la X de la pestaña')!)?.parent).toBe('Correo')
    expect(selectControl(v, controlIntent('Pulsa la equis de la pestaña Calendario')!)?.parent).toBe('Calendario')
    expect(selectControl(v, controlIntent('Pulsa Close')!)).toBeUndefined()
  })
  it('el de abajo es el siguiente de la misma lista, nunca el último', () => {
    const first = selectControl(v, controlIntent('Abre el primer mensaje')!)!
    const prev = anchorOf(v, first)
    const q = controlIntent('No, el de abajo')!
    expect(selectControl(v, q, prev)?.name).toBe('Plan de viaje')
    expect(selectControl({ ...v, controls: v.controls.filter((c) => c.name !== 'Agenda') }, q, prev)).toBeUndefined()
    expect(selectControl({ ...v, app: 'otro' }, q, prev)).toBeUndefined()
    expect(selectControl(v, q)).toBeUndefined()
  })
  it('abstención si cambia el destino', () => {
    const win = { id: '1', pid: 1, title: 'A', app_name: 'A', is_focused: true, minimized: false }
    expect(sameWindow(win, win)).toBe(true)
    for (const patch of [{ pid: 2 }, { title: 'B' }, { is_focused: false }, { minimized: true }, { id: '2' }])
      expect(sameWindow(win, { ...win, ...patch })).toBe(false)
  })
})
describe('Despacho del botón nativo', () => {
  const check = () => {}
  it('una respuesta incierta del proveedor no repite el clic ni reutiliza la referencia', async () => {
    vi.mocked(callAd).mockClear()
    const view = JSON.parse(await nativeControls({ op: 'leer' }, check)) as View
    const args = { op: 'pulsar', token: view.token, id: view.controls[1].id }
    vi.mocked(invokeButton).mockReturnValueOnce(Promise.resolve('error'))
    await expect(nativeControls(args, check)).rejects.toThrow()
    await expect(nativeControls(args, check)).rejects.toThrow()
    expect(vi.mocked(callAd).mock.calls.filter(([op]) => op === 'click')).toHaveLength(0)
  })
  it('si el equipo no preparó el botón usa la referencia del árbol una sola vez', async () => {
    vi.mocked(callAd).mockClear()
    const view = JSON.parse(await nativeControls({ op: 'leer' }, check)) as View
    await nativeControls({ op: 'pulsar', token: view.token, id: view.controls[1].id }, check)
    expect(vi.mocked(callAd).mock.calls.filter(([op]) => op === 'click')).toEqual([['click', { ref_id: '@s:e1' }, 3000]])
  })
  it('un campo se rellena entero y un desplegable se elige por la opción, una sola vez', async () => {
    vi.mocked(callAd).mockClear()
    let view = JSON.parse(await nativeControls({ op: 'leer' }, check)) as View
    const asunto = view.controls.find((c) => c.name === 'Asunto')!
    const args = { op: 'escribir', token: view.token, id: asunto.id, texto: 'Hola\nAna' }
    await nativeControls(args, check)
    await expect(nativeControls(args, check)).rejects.toThrow()
    view = JSON.parse(await nativeControls({ op: 'leer' }, check)) as View
    await nativeControls({ op: 'escribir', token: view.token, id: view.controls.find((c) => c.name === 'País')!.id, texto: 'España' }, check)
    const calls = vi.mocked(callAd).mock.calls.filter(([op]) => op === 'set_value' || op === 'select')
    expect(calls).toEqual([
      ['set_value', { ref_id: '@s:e1', value: 'Hola Ana' }, 3000],
      ['select', { ref_id: '@s:e1', value: 'España' }, 3000]
    ])
  })
  it('no escribe en un botón', async () => {
    const view = JSON.parse(await nativeControls({ op: 'leer' }, check)) as View
    await expect(nativeControls({ op: 'escribir', token: view.token, id: view.controls[0].id, texto: 'x' }, check)).rejects.toThrow()
  })
})
