import { describe, expect, it } from 'vitest'
import { turnosGarantizados } from './turnos'

describe('turnosGarantizados', () => {
  it('el encargo pequeño pasa antes que el resto del grande', () => {
    expect(turnosGarantizados([{ id: 'grande', running: 3 }, { id: 'pequeno', running: 0 }])).toEqual(['pequeno'])
  })
  it('sin nada corriendo, por orden de llegada', () => {
    expect(turnosGarantizados([{ id: 'a', running: 0 }, { id: 'b', running: 0 }, { id: 'c', running: 1 }])).toEqual(['a', 'b'])
  })
  it('si todos tienen algo corriendo, nadie se cuela', () => {
    expect(turnosGarantizados([{ id: 'a', running: 2 }, { id: 'b', running: 1 }])).toEqual([])
  })
})

describe('mismoArchivo', () => {
  it('solo cuenta el mismo archivo concreto, no una carpeta ni un comodín', async () => {
    const { mismoArchivo } = await import('./turnos')
    expect(mismoArchivo(['src/pagos.ts', 'a.md'], ['./src/Pagos.ts'])).toBe(true)
    expect(mismoArchivo(['src/'], ['src/pagos.ts'])).toBe(false)
    expect(mismoArchivo(['src/v1.2/'], ['src/v1.2/'])).toBe(false)
    expect(mismoArchivo(['src/*.ts'], ['src/*.ts'])).toBe(false)
    expect(mismoArchivo(undefined, ['src/pagos.ts'])).toBe(false)
  })
})

describe('chocan', () => {
  it('mismo archivo, o una carpeta y algo dentro', async () => {
    const { chocan } = await import('./turnos')
    expect(chocan(['src/pagos.ts'], ['./src/pagos.ts'])).toBe(true)
    expect(chocan(['src/'], ['src/ui/Boton.tsx'])).toBe(true)
    expect(chocan(['src\\ui\\Boton.tsx'], ['src/ui'])).toBe(true)
    expect(chocan(['src/pagos.ts'], ['src/pagos.test.ts'])).toBe(false)
    expect(chocan(['src/a'], ['src/ab'])).toBe(false)
    expect(chocan([], ['src/a.ts'])).toBe(false)
    expect(chocan(undefined, ['src/a.ts'])).toBe(false)
  })
})
