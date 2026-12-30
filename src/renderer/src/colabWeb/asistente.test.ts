// @vitest-environment jsdom
// La barra para hablar con los agentes en la web: lo que se pide va al portal y de ahí al espacio de kywai Cloud.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { cargarAsistente, pedirAlEspacio, subirAlEspacio } from './asistente'
import { useCowork } from './store'

const json = (cuerpo: unknown, status = 200): Response => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  useCowork.setState({ live: { project: null, conversation: null, activeRunIds: [] } })
})

describe('el asistente de kywai Colab en la web', () => {
  it('la barra se enseña siempre en la web', () => {
    expect(useCowork.getState().sinAsistente).toBe(false)
  })

  it('carga el proyecto más reciente de tu espacio y si los agentes trabajan', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ listo: true, proyectos: [{ id: 'p1', nombre: 'Mi proyecto', ocupado: true }] })))
    expect(await cargarAsistente()).toBe(true)
    expect(useCowork.getState().live.project).toEqual({ id: 'p1', name: 'Mi proyecto' })
    expect(useCowork.getState().live.activeRunIds.length).toBe(1)
  })

  it('sin espacio listo no hay proyecto (la barra avisa al pedir)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ listo: false, proyectos: [] })))
    expect(await cargarAsistente()).toBe(false)
    expect(useCowork.getState().live.project).toBeNull()
  })

  it('pedir manda proyecto y texto al portal con la cookie y enciende el logo', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(async () => json({ ok: true, proyecto: 'p1' }))
    vi.stubGlobal('fetch', fetchMock)
    const r = await api!.sendMessage({ projectId: 'p1', text: 'Resume la pizarra', filePaths: [] })
    expect(r).toEqual({ runId: '' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/pizarras-asistente')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(JSON.parse(String(init.body))).toEqual({ proyecto: 'p1', texto: 'Resume la pizarra', archivos: [] })
    expect(useCowork.getState().live.activeRunIds.length).toBe(1)
  })

  it('si el portal lo rechaza, falla para que la barra avise', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false }, 409)))
    await expect(api!.sendMessage({ projectId: 'p1', text: 'hola', filePaths: [] })).rejects.toThrow()
  })

  it('una foto de la barra sube al espacio por el portal y devuelve su ruta', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true, ruta: '/tmp/ai-cowork-pegados/1-ab/captura.png', nombre: 'captura.png' }))
    vi.stubGlobal('fetch', fetchMock)
    const ruta = await subirAlEspacio('captura 1.png', new Uint8Array([1, 2, 3]))
    expect(ruta).toBe('/tmp/ai-cowork-pegados/1-ab/captura.png')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/pizarras-asistente/archivo?name=captura%201.png')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
  })

  it('si el portal no la acepta, la subida falla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false }, 502)))
    await expect(subirAlEspacio('a.png', new Uint8Array([1]))).rejects.toThrow()
  })

  it('pedir con adjuntos manda sus rutas', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true, proyecto: 'p1' }))
    vi.stubGlobal('fetch', fetchMock)
    await pedirAlEspacio('p1', 'mira esto', ['/tmp/ai-cowork-pegados/1-ab/a.png'])
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect(JSON.parse(String(init.body)).archivos).toEqual(['/tmp/ai-cowork-pegados/1-ab/a.png'])
  })
})
