import { describe, expect, it } from 'vitest'
import { codeWithoutTests, mentionsTests } from './faltanPruebas'

const f = (path: string, add = 30, status: 'A' | 'M' | 'D' = 'M') => ({ path, add, status })

describe('código sin pruebas', () => {
  it('ofrece los archivos de código, el que más cambió primero', () => {
    expect(codeWithoutTests([f('src/a.ts', 5), f('src/b.ts', 40), f('README.md', 90), f('src/a.ts', 5)])).toEqual(['src/b.ts', 'src/a.ts'])
  })

  it('si ya se tocó una prueba, no; si solo se borró, sí', () => {
    expect(codeWithoutTests([f('src/a.ts'), f('src/a.test.ts', 3)])).toEqual([])
    expect(codeWithoutTests([f('app/a.py'), f('tests/test_a.py', 10, 'A')])).toEqual([])
    expect(codeWithoutTests([f('src/a.ts'), f('src/a.test.ts', 0, 'D')])).toEqual(['src/a.ts'])
  })

  it('retoques, estilos, configuración y lo generado no', () => {
    expect(codeWithoutTests([f('src/a.ts', 19)])).toEqual([])
    expect(codeWithoutTests([f('index.html'), f('style.css'), f('vite.config.ts'), f('dist/app.js'), f('src/x.d.ts'), f('node_modules/x/i.js')])).toEqual([])
    expect(codeWithoutTests([f('src/a.ts', 0, 'D')])).toEqual([])
  })

  it('sabe si la petición ya hablaba de pruebas', () => {
    expect(mentionsTests('Añade el cálculo y sus pruebas')).toBe(true)
    expect(mentionsTests('add it with tests')).toBe(true)
    expect(mentionsTests('Añade el cálculo de portes')).toBe(false)
  })
})
