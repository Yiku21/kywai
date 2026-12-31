// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AFondoDetalle, AFondoMapa } from '@shared/aFondo'

const h = vi.hoisted(() => ({ api: {} as Record<string, ReturnType<typeof vi.fn>> }))
vi.mock('@/lib/api', () => ({ api: h.api, isWeb: false, clientBridge: null, hasBackend: true }))
vi.mock('./Diagrama', () => ({ Diagrama: ({ codigo }: { codigo: string }) => <pre data-diagrama="">{codigo}</pre>, comoImagen: (x: string) => `data:image/svg+xml,${encodeURIComponent(x)}`, ancho: () => 100, dibujarSuelto: async () => '<svg/>' }))
import { AFondo } from './AFondo'
import { enGitHub, guiaEnHtml, nombreDeArchivo } from './descargar'
import { nombreDe } from './nombreDe'

const guia: AFondoDetalle = {
  id: 'guia-1', nombre: 'tienda', origen: { tipo: 'repo', valor: 'x' }, estado: 'listo', agente: 'Claude', creado: 1, actualizado: 1, listas: 2, preguntas: [], sinCubrir: ['robots'],
  paginas: [
    { id: 'p1', titulo: 'Vista general', descripcion: 'Qué es.', archivos: ['README.md'], estado: 'lista', texto: 'Vende cosas. [[src/a.ts:2-3]]\n\n## Partes\n\n![espía](https://malo.example/x.png)\n\n<script>1</script>\n\n```mermaid\nflowchart LR\nA-->B\n```\n\n## Datos\n\nFin.' },
    { id: 'p2', titulo: 'Pagos', descripcion: 'Cobra.', archivos: ['src'], estado: 'lista', texto: 'Cobra.', vieja: true }
  ]
}
const mapa: AFondoMapa = {
  archivos: 2, lineas: 30,
  bloques: [
    { id: 'a', nombre: 'Entrada', lineas: 20, archivos: ['src/a.ts'], fila: 'empieza', usa: ['b'], usadoPor: [] },
    { id: 'b', nombre: 'Pagos', pagina: 'p2', lineas: 10, archivos: ['src/b.ts'], fila: 'base', usa: [], usadoPor: ['a'] }
  ]
}
let root: Root
let caja: HTMLElement
const boton = (texto: string): HTMLButtonElement => [...caja.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)?.includes(texto))!
const pulsar = (texto: string): Promise<void> => act(async () => boton(texto).click())
const escribir = (el: HTMLInputElement | HTMLTextAreaElement, v: string): Promise<void> =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia ??= ((): MediaQueryList => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
  Object.assign(h.api, {
    aFondoLista: vi.fn(async () => [{ ...guia, paginas: 2 }]),
    aFondoDetalle: vi.fn(async () => guia),
    aFondoMapa: vi.fn(async () => mapa),
    aFondoTrozo: vi.fn(async () => ({ ruta: 'src/a.ts', desde: 1, total: 3, lineas: ['uno', 'dos', 'tres'] })),
    aFondoCrear: vi.fn(async () => ({ ...guia, paginas: 0 })),
    aFondoCubrir: vi.fn(async () => undefined),
    aFondoBorrar: vi.fn(async () => undefined),
    aFondoPreguntar: vi.fn(async () => undefined),
    listProjects: vi.fn(async () => [{ id: 'pr1', name: 'Mi app' }]),
    onEvent: vi.fn(() => () => undefined)
  })
  // En Chrome devuelve una promesa: un efecto que la devuelva rompe la pantalla.
  Element.prototype.scrollTo = (() => Promise.resolve()) as never
  caja = document.body.appendChild(document.createElement('div'))
  root = createRoot(caja)
  await act(async () => root.render(<AFondo />))
})
afterEach(() => {
  act(() => root.unmount())
  caja.remove()
})

describe('A fondo', () => {
  it('se pide con una dirección o con un proyecto', async () => {
    await escribir(caja.querySelector('input')!, 'dueno/repo')
    await act(async () => caja.querySelector('form')!.requestSubmit())
    expect(h.api.aFondoCrear).toHaveBeenCalledWith({ valor: 'dueno/repo' })
    await pulsar('Volver a la lista')
    await pulsar('Mi app')
    expect(h.api.aFondoCrear).toHaveBeenLastCalledWith({ projectId: 'pr1' })
  })
  it('una página: citas que abren sus líneas, diagrama, apartados y nada de fuera', async () => {
    await pulsar('tienda')
    expect(caja.querySelector('article h1')!.textContent).toBe('Vista general')
    expect(caja.querySelector('article img, article script')).toBeNull()
    expect(caja.querySelector('[data-diagrama]')!.textContent).toContain('A-->B')
    const indice = [...caja.querySelectorAll('nav[aria-label="En esta página"] button')].map((b) => b.textContent)
    expect(indice).toEqual(['Partes', 'Datos'])
    expect([...caja.querySelectorAll('article h2')].map((x) => x.id)).toEqual(['p1-apartado-3', 'p1-apartado-14'])
    await pulsar('Ver src/a.ts, líneas 2-3')
    expect([...caja.querySelectorAll('aside [data-marca] code')].map((x) => x.textContent)).toEqual(['dos', 'tres'])
  })
  it('una web: sin mapa del código, y la cita lleva a la página original', async () => {
    h.api.aFondoDetalle.mockResolvedValue({ ...guia, origen: { tipo: 'web', valor: 'https://a.dev/' }, sinCubrir: [], direcciones: { 'src/a.ts': 'https://a.dev/a' }, webSigue: true })
    await pulsar('tienda')
    expect(boton('Mapa del código')).toBeUndefined()
    expect(caja.querySelector('nav')!.textContent).toContain('Páginas de la web leídas: 1. Tiene más')
    await pulsar('Ver src/a.ts, líneas 2-3')
    expect(caja.querySelector('aside header a')!.getAttribute('href')).toBe('https://a.dev/a')
  })
  it('un tema: el botón cambia, y cada página dice quién la comprobó y sus dudas', async () => {
    await escribir(caja.querySelector('input')!, 'qué apps compiten con esta')
    expect(caja.querySelector('form button[type=submit]')!.textContent).toBe('Investigar')
    await escribir(caja.querySelector('input')!, 'dueno/repo')
    expect(caja.querySelector('form button[type=submit]')!.textContent).toBe('Explicar')
    const [p1, p2] = guia.paginas
    h.api.aFondoDetalle.mockResolvedValue({ ...guia, origen: { tipo: 'tema', valor: 'x' }, sinCubrir: [], direcciones: { 'src/a.ts': 'https://a.dev/a' }, paginas: [{ ...p1, resumen: true, revisada: 'Codex', corregidas: 2, dudas: ['El precio no tiene fecha.'] }, { ...p2, vieja: undefined }] })
    await pulsar('tienda')
    expect(boton('Mapa del código')).toBeUndefined()
    expect(caja.querySelector('nav')!.textContent).toContain('Fuentes leídas: 1')
    expect(caja.querySelector('article')!.textContent).toContain('Comprobada con sus fuentes por Codex. Correcciones: 2.')
    expect(caja.querySelector('section[aria-label="Dudas de quien la comprobó"]')!.textContent).toContain('El precio no tiene fecha.')
    await pulsar('Pagos')
    expect(caja.querySelector('article')!.textContent).toContain('Ningún otro agente pudo comprobarla')
  })
  it('un documento: se elige o se suelta, y la guía dice con qué se leyó', async () => {
    const file = new File(['x'], 'Contrato.pdf', { type: 'application/pdf' })
    h.api.savePastedFile = vi.fn(async () => '/tmp/paso/1.pdf')
    const elegir = caja.querySelector<HTMLInputElement>('input[type=file]')!
    Object.defineProperty(elegir, 'files', { value: [file] })
    h.api.aFondoDetalle.mockResolvedValue({ ...guia, origen: { tipo: 'documento', valor: '/x.pdf' }, sinCubrir: [], documento: { total: 9, leidas: 7, lector: 'mineru' } })
    await act(async () => {
      elegir.dispatchEvent(new Event('change', { bubbles: true }))
      await vi.waitFor(() => expect(h.api.aFondoCrear).toHaveBeenCalled())
    })
    expect(h.api.aFondoCrear.mock.calls[0][0]).toMatchObject({ nombre: 'Contrato.pdf' })
    expect(boton('Mapa del código')).toBeUndefined()
    expect(caja.textContent).toContain('Páginas leídas: 7 de 9.')
    expect(caja.querySelector('a[href="https://github.com/opendatalab/MinerU"]')!.textContent).toBe('Leído con MinerU')
  })
  it('las páginas de un documento se citan por su número', () => {
    expect(['pagina-007.md', 'pagina-007-2.md', 'paginas-001-005.md', 'parte-012.md', 'docs/pagina-1.md', 'README.md'].map(nombreDe)).toEqual(['Página 7', 'Página 7', 'Páginas 1 a 5', 'Parte 12', 'docs/pagina-1.md', 'README.md'])
  })
  it('avisa de la página vieja, y explica una carpeta que faltaba', async () => {
    await pulsar('tienda')
    await pulsar('Pagos')
    expect(caja.querySelector('article')!.textContent).toContain('han cambiado')
    await pulsar('robots')
    expect(h.api.aFondoCubrir).toHaveBeenCalledWith('guia-1', 'robots')
  })
  it('el mapa dice quién usa a quién y lleva a su página', async () => {
    await pulsar('tienda')
    await pulsar('Mapa del código')
    expect(caja.querySelector('main')!.textContent).toContain('Empieza en una parte. Se apoya en una.')
    await act(async () => caja.querySelector<HTMLElement>('[data-bloque]')!.click())
    await act(async () => [...caja.querySelectorAll<HTMLElement>('section[aria-label="Entrada"] p button')][0].click())
    await pulsar('Leer su página')
    expect(caja.querySelector('article h1')!.textContent).toBe('Pagos')
  })
  it('se pregunta desde la página abierta; borrar pide un segundo toque', async () => {
    await pulsar('tienda')
    await escribir(caja.querySelector('textarea')!, '¿Dónde se cobra?')
    await act(async () => caja.querySelector('form')!.requestSubmit())
    expect(h.api.aFondoPreguntar).toHaveBeenCalledWith('guia-1', { pregunta: '¿Dónde se cobra?', paginaId: 'p1' })
    await pulsar('Borrar la guía')
    expect(h.api.aFondoBorrar).not.toHaveBeenCalled()
    await pulsar('¿Borrar la guía?')
    expect(h.api.aFondoBorrar).toHaveBeenCalledWith('guia-1')
    expect(caja.querySelector('form input')).toBeTruthy()
  })
  it('una guía se descarga desde la lista en un archivo que se abre solo', async () => {
    const pedidos: { nombre: string; blob: Blob }[] = []
    let blob: Blob
    URL.createObjectURL = (b) => ((blob = b as Blob), 'blob:x')
    URL.revokeObjectURL = () => undefined
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      pedidos.push({ nombre: this.download, blob })
    })
    await act(async () => {
      boton('Descargar: tienda').click()
      await vi.waitFor(() => expect(pedidos).toHaveLength(1))
    })
    clic.mockRestore()
    expect(pedidos[0].nombre).toBe('tienda.html')
    // Descargar no abre la guía.
    expect(caja.querySelector('article')).toBeNull()
  })
  it('el archivo lleva páginas, diagramas, mapa y respuestas, y nada que se ejecute o venga de fuera', async () => {
    const html = await guiaEnHtml({ ...guia, nombre: 'a<b', preguntas: [{ id: 'q1', pregunta: '¿Cobra?', respuesta: 'Sí.', en: 1 }] }, mapa, async () => '<svg/>')
    const d = new DOMParser().parseFromString(html, 'text/html')
    expect(d.title).toBe('a<b')
    expect([...d.querySelectorAll('section > h2')].map((x) => x.textContent)).toEqual(['Vista general', 'Pagos', 'Mapa del código', 'Preguntas'])
    expect([...d.querySelectorAll('nav a')].every((a) => d.getElementById(a.getAttribute('href')!.slice(1)))).toBe(true)
    expect(d.querySelector('script')).toBeNull()
    expect([...d.images].map((x) => x.src.slice(0, 5))).toEqual(['data:'])
    expect(d.querySelector('.cita')!.textContent).toBe('src/a.ts:2-3')
    expect(d.querySelector('tbody tr')!.textContent).toBe('EntradaPagos')
    // Un diagrama que no se puede dibujar deja su código.
    expect(await guiaEnHtml(guia, null, async () => Promise.reject(new Error('x')))).toContain('flowchart LR')
  })
  it('las citas de GitHub llevan a sus líneas; las de una carpeta, no', () => {
    const c = { ruta: 'app/(tabs)/a b.ts', desde: 2, hasta: 5 }
    expect(enGitHub({ tipo: 'repo', valor: 'https://github.com/d/r.git' }, 'abc1234', c)).toBe('https://github.com/d/r/blob/abc1234/app/(tabs)/a%20b.ts#L2-L5')
    expect(enGitHub({ tipo: 'carpeta', valor: '/x' }, 'abc1234', c)).toBeNull()
    expect(enGitHub({ tipo: 'repo', valor: 'https://gitlab.com/d/r.git' }, 'abc1234', c)).toBeNull()
    expect(nombreDeArchivo('d/r: x')).toBe('d-r-x.html')
  })
})
