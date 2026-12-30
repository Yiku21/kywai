import { afterEach, describe, expect, it, vi } from 'vitest'
import { plataforma, plataformaSistema, setPlataforma, type Plataforma, type RutaNombre } from './plataforma'

const { appMock } = vi.hoisted(() => ({
  appMock: {
    getPath: vi.fn((n: string) => `/path/${n}`),
    setPath: vi.fn(),
    getAppPath: vi.fn(() => '/app/path'),
    getVersion: vi.fn(() => '1.2.3'),
    getLocale: vi.fn(() => 'es-ES'),
    quit: vi.fn(),
    exit: vi.fn(),
    relaunch: vi.fn()
  }
}))
vi.mock('./sistema', () => ({ app: appMock }))

afterEach(() => {
  setPlataforma(plataformaSistema())
  appMock.getPath.mockClear()
  appMock.setPath.mockClear()
  appMock.exit.mockClear()
  appMock.quit.mockClear()
  appMock.relaunch.mockClear()
})

describe('plataformaSistema', () => {
  const p = plataformaSistema()

  it('rutaDe delega en app.getPath', () => {
    const nombres: RutaNombre[] = ['userData', 'appData', 'home', 'temp', 'downloads', 'documents', 'logs', 'exe']
    for (const n of nombres) expect(p.rutaDe(n)).toBe(`/path/${n}`)
    expect(appMock.getPath).toHaveBeenCalledTimes(nombres.length)
  })

  it('rutaApp, version e idioma delegan en app', () => {
    expect(p.rutaApp()).toBe('/app/path')
    expect(p.version()).toBe('1.2.3')
    expect(p.idioma()).toBe('es-ES')
  })

  it('setRuta delega en app', () => {
    p.setRuta('userData', '/x')
    expect(appMock.setPath).toHaveBeenCalledWith('userData', '/x')
  })

  it('salir sin código llama a quit, con código a exit', () => {
    p.salir()
    expect(appMock.quit).toHaveBeenCalledTimes(1)
    expect(appMock.exit).not.toHaveBeenCalled()
    p.salir(0)
    expect(appMock.exit).toHaveBeenCalledWith(0)
  })

  it('reiniciar delega en app.relaunch', () => {
    p.reiniciar()
    expect(appMock.relaunch).toHaveBeenCalledTimes(1)
  })
})

describe('setPlataforma / plataforma', () => {
  it('devuelve la plataforma que se haya puesto', () => {
    const stub: Plataforma = {
      rutaDe: (n) => `stub/${n}`,
      rutaApp: () => 'stub-app',
      version: () => '9.9.9',
      setRuta: vi.fn(),
      idioma: () => 'fr-FR',
      salir: vi.fn(),
      reiniciar: vi.fn()
    }
    setPlataforma(stub)
    expect(plataforma()).toBe(stub)
    expect(plataforma().version()).toBe('9.9.9')
    expect(plataforma().idioma()).toBe('fr-FR')
  })
})
