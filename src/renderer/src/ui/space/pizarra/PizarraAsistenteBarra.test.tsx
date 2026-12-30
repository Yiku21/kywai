// La barra del asistente: sugerencias que rellenan la caja, enviar con Intro, aviso de «trabajando».
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PizarraAsistenteBarra } from './PizarraAsistenteBarra'

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

// React escucha el valor del input a través del setter nativo
function escribir(input: HTMLInputElement, v: string): void {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  set.call(input, v)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('PizarraAsistenteBarra', () => {
  const montar = (p: Partial<React.ComponentProps<typeof PizarraAsistenteBarra>> = {}): void =>
    act(() => root.render(<PizarraAsistenteBarra trabajando={false} soloLectura={false} alEnviar={async () => true} alCerrar={() => undefined} {...p} />))
  const campo = (): HTMLInputElement => host.querySelector('input') as HTMLInputElement

  it('enseña las sugerencias y una sugerencia deja su texto en la caja', async () => {
    montar()
    const chips = Array.from(host.querySelectorAll('button')).map((b) => b.textContent)
    expect(chips).toContain('Resumir la pizarra')
    expect(chips).toContain('Hacer un diagrama')
    const chip = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Hacer un diagrama') as HTMLButtonElement
    await act(async () => chip.click())
    expect(campo().value).toBe('Haz un diagrama de ')
  })

  it('Intro envía la petición y vacía la caja; con la caja vacía no envía nada', async () => {
    const alEnviar = vi.fn(async () => true)
    montar({ alEnviar })
    await act(async () => campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(alEnviar).not.toHaveBeenCalled()
    await act(async () => escribir(campo(), 'un diagrama de ganancias'))
    await act(async () => campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(alEnviar).toHaveBeenCalledWith('un diagrama de ganancias', [])
    expect(campo().value).toBe('')
  })

  it('si no se pudo enviar, el texto se queda para reintentar', async () => {
    montar({ alEnviar: async () => false })
    await act(async () => escribir(campo(), 'algo'))
    await act(async () => (host.querySelector('[aria-label="Enviar a kywai"]') as HTMLButtonElement).click())
    expect(campo().value).toBe('algo')
  })

  it('enseña que kywai está trabajando y, con solo ver, cambia la pregunta', () => {
    montar({ trabajando: true, soloLectura: true })
    expect(host.textContent).toContain('kywai está trabajando')
    expect(campo().placeholder).toContain('Pregúntale algo a kywai')
  })

  it('el botón de cerrar avisa', async () => {
    const alCerrar = vi.fn()
    montar({ alCerrar })
    await act(async () => (host.querySelector('[aria-label="Ocultar el asistente"]') as HTMLButtonElement).click())
    expect(alCerrar).toHaveBeenCalled()
  })

  it('la barrita lo esconde y queda el logo de kywai, que lo vuelve a abrir', async () => {
    window.localStorage.clear()
    montar()
    await act(async () => (host.querySelector('[aria-label="Esconder el asistente"]') as HTMLButtonElement).click())
    expect(host.querySelector('input')).toBeNull()
    const logo = host.querySelector('[aria-label="Abrir el asistente de kywai"]') as HTMLButtonElement
    expect(logo).not.toBeNull()
    expect(logo.querySelector('svg')).not.toBeNull()
    await act(async () => logo.click())
    expect(host.querySelector('input')).not.toBeNull()
    window.localStorage.clear()
  })

  it('la X de las sugerencias queda fuera de la fila que se desliza', () => {
    montar()
    const x = host.querySelector('[aria-label="Ocultar las sugerencias"]') as HTMLElement
    const fila = host.querySelector('button:not([aria-label])')!.parentElement as HTMLElement
    expect(fila.contains(x)).toBe(false)
  })

  it('el logo de kywai enciende la voz en directo y, con la llamada en marcha, la cuelga', async () => {
    const alPulsar = vi.fn()
    montar({ voz: { activa: false, conectando: false, alPulsar } })
    const logo = host.querySelector('[aria-label="Hablar con kywai por voz"]') as HTMLButtonElement
    expect(logo).not.toBeNull()
    expect(logo.getAttribute('aria-pressed')).toBe('false')
    await act(async () => logo.click())
    expect(alPulsar).toHaveBeenCalledTimes(1)
    montar({ voz: { activa: true, conectando: false, alPulsar } })
    const colgar = host.querySelector('[aria-label="Colgar la conversación por voz"]') as HTMLButtonElement
    expect(colgar.getAttribute('aria-pressed')).toBe('true')
    await act(async () => colgar.click())
    expect(alPulsar).toHaveBeenCalledTimes(2)
  })

  it('sin voz disponible el logo es solo adorno (no es un botón)', () => {
    montar()
    expect(host.querySelector('[aria-label="Hablar con kywai por voz"]')).toBeNull()
  })

  const foto = (nombre = 'captura.png', tipo = 'image/png'): File => new File([new Uint8Array([1, 2, 3])], nombre, { type: tipo })
  const pegar = (el: HTMLElement, files: File[]): Event => {
    const e = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'clipboardData', { value: { files } })
    el.dispatchEvent(e)
    return e
  }

  it('pegar una foto (Ctrl+V) la adjunta, no la pega como texto, y se manda con el pedido', async () => {
    const alEnviar = vi.fn(async () => true)
    montar({ alEnviar })
    const f = foto()
    let e: Event | undefined
    await act(async () => { e = pegar(campo(), [f]) })
    expect(e!.defaultPrevented).toBe(true)
    expect(host.textContent).toContain('captura.png')
    await act(async () => escribir(campo(), 'úsala de portada'))
    await act(async () => campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(alEnviar).toHaveBeenCalledWith('úsala de portada', [f])
    expect(host.textContent).not.toContain('captura.png')
  })

  it('pegar solo texto no se toca', async () => {
    montar()
    let e: Event | undefined
    await act(async () => { e = pegar(campo(), []) })
    expect(e!.defaultPrevented).toBe(false)
  })

  it('el clip abre el selector y lo elegido se adjunta; con solo un adjunto ya se puede enviar y se quita con su X', async () => {
    const alEnviar = vi.fn(async () => true)
    montar({ alEnviar })
    const sel = host.querySelector('[data-testid="asistente-archivos"]') as HTMLInputElement
    const clip = host.querySelector('[aria-label="Adjuntar fotos o archivos"]') as HTMLButtonElement
    const abrir = vi.spyOn(sel, 'click')
    await act(async () => clip.click())
    expect(abrir).toHaveBeenCalled()
    const f = foto('notas.pdf', 'application/pdf')
    await act(async () => {
      Object.defineProperty(sel, 'files', { value: [f], configurable: true })
      sel.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.textContent).toContain('notas.pdf')
    const enviar = host.querySelector('[aria-label="Enviar a kywai"]') as HTMLButtonElement
    expect(enviar.disabled).toBe(false)
    await act(async () => (host.querySelector('[aria-label="Quitar notas.pdf"]') as HTMLButtonElement).click())
    expect(host.textContent).not.toContain('notas.pdf')
    expect(enviar.disabled).toBe(true)
    await act(async () => { Object.defineProperty(sel, 'files', { value: [f], configurable: true }); sel.dispatchEvent(new Event('change', { bubbles: true })) })
    await act(async () => enviar.click())
    expect(alEnviar).toHaveBeenCalledWith('', [f])
  })

  it('arrastrar archivos a la barra los adjunta y no llegan a la pizarra', async () => {
    montar()
    const raiz = host.querySelector('[role="group"]') as HTMLElement
    const f = foto('logo.png')
    const e = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], files: [f] } })
    const llegoArriba = vi.fn()
    document.body.addEventListener('drop', llegoArriba)
    await act(async () => { raiz.dispatchEvent(e) })
    expect(e.defaultPrevented).toBe(true)
    expect(llegoArriba).not.toHaveBeenCalled()
    expect(host.textContent).toContain('logo.png')
  })

  it('más de seis o archivos de más de 20 MB: avisa y no los adjunta', async () => {
    montar()
    const muchos = Array.from({ length: 8 }, (_, i) => foto(`f${i}.png`))
    await act(async () => { pegar(campo(), muchos) })
    expect(host.querySelectorAll('[aria-label^="Quitar "]').length).toBe(6)
    expect(host.textContent).toContain('Máximo 6 archivos')
    const enorme = new File([new Uint8Array(1)], 'enorme.mov')
    Object.defineProperty(enorme, 'size', { value: 21 * 1024 * 1024 })
    await act(async () => { pegar(campo(), [enorme]) })
    expect(host.textContent).not.toContain('enorme.mov')
  })
})
