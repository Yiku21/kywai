import { describe, expect, it } from 'vitest'
import { apartados, citasAEnlaces, leerEnlaceCita } from './aFondo'

describe('A fondo: citas y apartados', () => {
  it('una cita va y vuelve, también con paréntesis en la ruta', () => {
    const enlace = /\((#cita.*)\)$/.exec(citasAEnlaces('[[app/(tabs)/index.tsx:3-9]]'))![1]
    expect(enlace).not.toMatch(/[()]/)
    expect(leerEnlaceCita(enlace)).toEqual({ ruta: 'app/(tabs)/index.tsx', desde: 3, hasta: 9 })
    expect(leerEnlaceCita('https://kywai.app')).toBeNull()
  })
  it('dentro de un bloque de código no hay citas ni apartados', () => {
    const x = 'Hola\n\n```sh\n## no\n[[a.ts]]\n```\n\n## Sí `a` [[a.ts:1]]\n'
    expect(citasAEnlaces(x)).toContain('\n[[a.ts]]\n')
    expect(apartados(x)).toEqual([{ id: 'apartado-8', titulo: 'Sí a' }])
  })
})
