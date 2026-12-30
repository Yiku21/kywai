import { afterEach, describe, expect, it, vi } from 'vitest'
import { pedirOrdenNativa } from './ordenNativa'
import { escritorioMirarTecla, manosEnLaVentana, volverAEsteEquipo } from './api'
import { actualizarApp, mirarApp, type EstadoVentana } from './appVentana'
import { pedirAVentana } from '../ui/header/DescargaKywai2Progress'

const principalReal = window as Window & { __kywaiEstadoApp?: (estado: EstadoVentana) => void }

afterEach(() => {
  vi.unstubAllGlobals()
  delete principalReal.__kywaiEstadoApp
})

function ventana(conPuente: boolean, iframe = false) {
  const asignar = vi.fn()
  const puente = vi.fn()
  const principal = {
    top: null as unknown,
    location: { assign: asignar },
    setTimeout: principalReal.setTimeout.bind(principalReal),
    clearTimeout: principalReal.clearTimeout.bind(principalReal),
    __KYWAI_ORDEN_NATIVA__: conPuente ? puente : undefined,
    __KYWAI_EN_APP__: true,
    __KYWAI_MANOS__: 1
  }
  principal.top = iframe ? {} : principal
  vi.stubGlobal('window', principal)
  return { asignar, puente }
}

describe('órdenes de la interfaz a la ventana nativa', () => {
  it('la app nueva usa el puente privado del marco principal', () => {
    const { asignar, puente } = ventana(true)
    pedirOrdenNativa('https://actualizar-app.invalid/todo')
    expect(puente).toHaveBeenCalledWith('https://actualizar-app.invalid/todo')
    expect(asignar).not.toHaveBeenCalled()
  })

  it('la interfaz nueva sigue funcionando en apps antiguas, también en Windows', () => {
    const { asignar, puente } = ventana(false)
    pedirOrdenNativa('https://este-equipo.invalid/')
    expect(asignar).toHaveBeenCalledWith('https://este-equipo.invalid/')
    expect(puente).not.toHaveBeenCalled()
  })

  it.each([true, false])('un iframe no usa ni el puente ni el camino antiguo (puente: %s)', (conPuente) => {
    const { asignar, puente } = ventana(conPuente, true)
    pedirOrdenNativa('https://actualizar-app.invalid/todo')
    expect(asignar).not.toHaveBeenCalled()
    expect(puente).not.toHaveBeenCalled()
  })

  it.each([true, false])('todas las funciones conservan sus argumentos y eligen el camino de la app (puente: %s)', async (conPuente) => {
    const { asignar, puente } = ventana(conPuente)
    volverAEsteEquipo()
    await escritorioMirarTecla({ accel: 'Control+Shift+K' })
    await escritorioMirarTecla(null)
    await manosEnLaVentana(true)
    await manosEnLaVentana(false)
    await actualizarApp()
    pedirAVentana('descargar')
    pedirAVentana('instalar')
    expect((conPuente ? puente : asignar).mock.calls.map(([url]) => url)).toEqual([
      'https://este-equipo.invalid/',
      'https://atajo-hablar.invalid/?tecla=Control%2BShift%2BK',
      'https://atajo-hablar.invalid/',
      'https://kywai-equipo.invalid/manos?on=1',
      'https://kywai-equipo.invalid/manos?on=0',
      'https://actualizar-app.invalid/todo',
      'https://descargar-actualizacion.invalid/',
      'https://instalar-actualizacion.invalid/'
    ])
    expect(conPuente ? asignar : puente).not.toHaveBeenCalled()
  })

  it.each([true, false])('la consulta de estado sigue recibiendo la respuesta nativa (puente: %s)', async (conPuente) => {
    const { asignar, puente } = ventana(conPuente)
    const estado = mirarApp()
    expect(conPuente ? puente : asignar).toHaveBeenCalledWith('https://actualizar-app.invalid/estado')
    principalReal.__kywaiEstadoApp?.({ actual: '2.506.9', configurado: true, descarga: null })
    await expect(estado).resolves.toMatchObject({ state: 'current', current: '1.506.9' })
  })
})
