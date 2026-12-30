import { describe, expect, it, vi } from 'vitest'
import { APPS_REFRESH_EVERY_MS, APPS_REFRESH_FORCED_MS, createAppsFreshener, talksAboutConnecting } from './appsAlDia'

describe('lista de apps conectadas al día antes de cada tarea', () => {
  it('reconoce cuando la tarea habla de conectar o de volver a comprobar', () => {
    expect(talksAboutConnecting('Vuelvo a intentar crear el espacio en Miro, ahora que está conectado')).toBe(true)
    expect(talksAboutConnecting('mira, la conexión sí está hecha')).toBe(true)
    expect(talksAboutConnecting('vuelve a comprobar si Miro funciona')).toBe(true)
    expect(talksAboutConnecting('haz un resumen del documento')).toBe(false)
  })

  it('sin quien pregunte, no hace nada', async () => {
    const f = createAppsFreshener()
    await expect(f.freshen('ya está conectado')).resolves.toBeUndefined()
  })

  it('pregunta la primera vez y luego como mucho cada 2 minutos', async () => {
    let t = 1_000_000
    const f = createAppsFreshener({ now: () => t })
    const fn = vi.fn(async () => undefined)
    f.setRefresher(fn)
    await f.freshen('haz un resumen')
    await f.freshen('haz otro resumen')
    expect(fn).toHaveBeenCalledTimes(1)
    t += APPS_REFRESH_EVERY_MS
    await f.freshen('y otro')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('el caso de Miro: tras conectarla y pedir que lo vuelva a intentar, pregunta otra vez aunque no hayan pasado 2 minutos', async () => {
    let t = 1_000_000
    const f = createAppsFreshener({ now: () => t })
    const fn = vi.fn(async () => undefined)
    f.setRefresher(fn)
    await f.freshen('Crear el espacio la tienda en Miro')
    t += APPS_REFRESH_FORCED_MS
    await f.freshen('Vuelvo a intentar crear el espacio en Miro, ahora que está conectado')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('si ya hay una pregunta en marcha, espera a esa en vez de lanzar otra', async () => {
    const f = createAppsFreshener()
    let release!: () => void
    const fn = vi.fn(() => new Promise<void>((r) => (release = r)))
    f.setRefresher(fn)
    const a = f.freshen('conecta Miro')
    const b = f.freshen('ya está conectado')
    release()
    await Promise.all([a, b])
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('un portal lento o caído no frena la tarea', async () => {
    const f = createAppsFreshener({ waitMs: 20 })
    f.setRefresher(() => new Promise(() => undefined))
    const start = Date.now()
    await f.freshen('ya está conectado')
    expect(Date.now() - start).toBeLessThan(1000)
    const g = createAppsFreshener()
    g.setRefresher(async () => {
      throw new Error('offline')
    })
    await expect(g.freshen('ya está conectado')).resolves.toBeUndefined()
  })
})
