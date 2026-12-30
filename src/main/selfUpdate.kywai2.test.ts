import { describe, expect, it } from 'vitest'

import { estadoKywai2, leerDescargaKywai2, versionKywai2 } from './selfUpdate'

describe('Buscar actualizaciones en kywai 2.0', () => {
  it('la versión de kywai 2.0 sale de la del núcleo', () => {
    expect(versionKywai2('1.299.0')).toBe('2.299.0')
  })
  it('avisa de la versión nueva sin hablar de git', () => {
    const r = estadoKywai2('2.297.1', '2.299.0')
    expect(r.reason).toContain('2.299.0')
    expect(r.reason).not.toMatch(/git/i)
  })
  it('dice que está al día o que no pudo mirar', () => {
    expect(estadoKywai2('2.299.0', '2.299.0').reason).toContain('2.299.0')
    expect(estadoKywai2('2.299.0', null).reason).toBeTruthy()
  })
})

describe('Barra de descarga de kywai 2.0', () => {
  it('lee lo que deja la ventana mientras descarga', () => {
    const d = leerDescargaKywai2('{"version":"2.327.0","estado":"descargando","recibido":25,"total":100,"error":null}')
    expect(d).toEqual({ version: '2.327.0', state: 'downloading', received: 25, total: 100, progress: 25 })
  })
  it('sin tamaño total no inventa el porcentaje', () => {
    expect(leerDescargaKywai2('{"version":"2.327.0","estado":"descargando","recibido":25,"total":null}')?.progress).toBeUndefined()
  })
  it('lista es el 100 % y lo raro no cuenta', () => {
    expect(leerDescargaKywai2('{"version":"2.327.0","estado":"lista","recibido":9,"total":9}')?.progress).toBe(100)
    expect(leerDescargaKywai2('a medias {')).toBeNull()
    expect(leerDescargaKywai2('{"version":"2.327.0","estado":"otro"}')).toBeNull()
  })
  it('el aviso dice que está descargando y lleva la barra', () => {
    const d = leerDescargaKywai2('{"version":"2.327.0","estado":"descargando","recibido":50,"total":100}')
    const r = estadoKywai2('2.326.1', '2.327.0', d)
    expect(r.descarga?.progress).toBe(50)
    expect(r.reason).toContain('2.327.0')
  })
  it('una descarga de la versión que ya tienes no sale', () => {
    const d = leerDescargaKywai2('{"version":"2.327.0","estado":"lista","recibido":9,"total":9}')
    expect(estadoKywai2('2.327.0', '2.327.0', d).descarga).toBeUndefined()
  })
})

describe('Descargar e instalar desde ⚙ → Buscar actualizaciones (kywai 2.0)', () => {
  it('si hay versión nueva, avisa con el botón de descargar aunque la ventana aún no la haya visto', () => {
    const r = estadoKywai2('2.327.0', '2.338.0')
    expect(r.descarga).toEqual({ version: '2.338.0', state: 'available', received: 0 })
  })
  it('lee «disponible» e «instalando» de la ventana', () => {
    expect(leerDescargaKywai2('{"version":"2.338.0","estado":"disponible","recibido":0}')?.state).toBe('available')
    expect(leerDescargaKywai2('{"version":"2.338.0","estado":"instalando","recibido":0}')?.state).toBe('installing')
  })
  it('al día: sin botón', () => {
    expect(estadoKywai2('2.338.0', '2.338.0').descarga).toBeUndefined()
  })
})
