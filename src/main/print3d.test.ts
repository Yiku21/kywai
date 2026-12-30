import { describe, expect, it } from 'vitest'
import { parsePrint3dRequest, print3dPrompt, print3dSlug } from './print3d'

describe('/imprimir3d', () => {
  it('entiende la medida, el material y lo que hay que hacer', () => {
    expect(parsePrint3dRequest('/imprimir3d soporte para el móvil 80 mm')).toEqual({ what: 'soporte para el móvil', sizeMm: 80, material: 'PLA' })
    expect(parsePrint3dRequest('/stl tapa para bote en PETG 7,5 cm')).toEqual({ what: 'tapa para bote', sizeMm: 75, material: 'PETG' })
    expect(parsePrint3dRequest('/pieza3d figura en resina')).toEqual({ what: 'figura', material: 'resina' })
    expect(parsePrint3dRequest('/imprimir3d')).toEqual({ what: '', material: 'PLA' })
    expect(parsePrint3dRequest('imprime esto')).toBeNull()
    expect(parsePrint3dRequest('/imprimir3dx')).toBeNull()
  })

  it('el encargo pide CAD paramétrico, comprobar la pieza y los archivos para el laminador', () => {
    const p = print3dPrompt({ what: 'gancho de pared', sizeMm: 60, material: 'PLA' }, { attachments: ['fotos/gancho.jpg'], lang: 'español', stamp: 'abc' })
    expect(p).toContain('piezas3d/gancho-de-pared-abc/')
    expect(p).toContain('build123d')
    expect(p).toContain('fotos/gancho.jpg')
    expect(p).toContain('60 mm')
    expect(p).toMatch(/pieza\.stl y pieza\.3mf/)
    expect(p).toContain('watertight')
    expect(print3dSlug('¡Tapa del bote!')).toBe('tapa-del-bote')
  })
})
