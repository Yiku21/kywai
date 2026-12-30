import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'

it('Manos libres en la extensión valida la pestaña y la referencia justo antes de pulsar', () => {
  const scope: Record<string, any> = { kywaiRules: { privateField: (a: { type: string }) => a.type === 'password', agentHue: () => 42 } }
  document.title = 'Bandeja de prueba'
  document.body.innerHTML = '<button aria-label="Primero">Primero</button><button aria-label="Segundo">Segundo</button><input type="password" value="privado">'
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 5,
    y: 5,
    width: 160,
    height: 30,
    top: 5,
    bottom: 35,
    left: 5,
    right: 165
  } as DOMRect)
  const button = document.querySelector('button')!
  const click = vi.fn()
  button.addEventListener('click', click)
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => button })
  try {
    const code = readFileSync('extension-navegador/content.js', 'utf8')
    new Function('globalThis', code)(scope)
    const op = scope.__kywaiOps.manos
    const args = { title: document.title, op: 'leer' }
    const v = op(args)
    expect(v.controls.map((c: { name: string }) => c.name)).toEqual(['Primero', 'Segundo'])
    const input = { ...args, op: 'pulsar', id: 1, token: v.token }
    expect(op(input)).toEqual({ ok: true })
    expect(op(input)).toBeNull()
    const next = op(args)
    button.setAttribute('aria-label', 'Otro')
    expect(op({ ...input, token: next.token })).toBeNull()
    expect(op({ ...args, title: 'Otra ventana' })).toBeNull()
    expect(click).toHaveBeenCalledTimes(1)
  } finally {
    vi.restoreAllMocks()
    Reflect.deleteProperty(document, 'elementFromPoint')
    document.body.innerHTML = ''
  }
})

it('Manos libres en la extensión escribe en campos y elige en listas sin leer su contenido', () => {
  const scope: Record<string, any> = { kywaiRules: { privateField: (a: { type: string }) => a.type === 'password', agentHue: () => 42 } }
  document.title = 'Formulario de prueba'
  document.body.innerHTML =
    '<input aria-label="Asunto" value="borrador secreto"><select aria-label="País"><option value="co">Colombia</option><option value="es">España</option></select>' +
    '<input type="checkbox" aria-label="Recordarme" checked><input type="password" aria-label="Clave">'
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 5, y: 5, width: 160, height: 30, top: 5, bottom: 35, left: 5, right: 165 } as DOMRect)
  let under: Element | null = null
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under })
  try {
    new Function('globalThis', readFileSync('extension-navegador/content.js', 'utf8'))(scope)
    const op = scope.__kywaiOps.manos
    const args = { title: document.title, op: 'leer' }
    let v = op(args)
    expect(v.controls.map((c: { name: string; role: string }) => c.role + ':' + c.name)).toEqual(['textfield:Asunto', 'combobox:País', 'checkbox:Recordarme'])
    expect(JSON.stringify(v)).not.toContain('borrador secreto')
    expect(v.controls[2].checked).toBe(true)
    const input = document.querySelector('input') as HTMLInputElement
    under = input
    expect(op({ ...args, op: 'escribir', id: 1, token: v.token, texto: 'Hola Ana' })).toEqual({ ok: true })
    expect(input.value).toBe('Hola Ana')
    v = op(args)
    const select = document.querySelector('select') as HTMLSelectElement
    under = select
    expect(op({ ...args, op: 'escribir', id: 2, token: v.token, texto: 'españa' })).toEqual({ ok: true })
    expect(select.value).toBe('es')
    v = op(args)
    under = input // algo tapa la lista: no se toca
    expect(op({ ...args, op: 'escribir', id: 2, token: v.token, texto: 'Colombia' })).toBeNull()
    expect(select.value).toBe('es')
  } finally {
    vi.restoreAllMocks()
    Reflect.deleteProperty(document, 'elementFromPoint')
    document.body.innerHTML = ''
  }
})
