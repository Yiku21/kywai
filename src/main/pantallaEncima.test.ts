import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp' } }))

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanMark, layerPage, sayMs } from './pantallaEncima'

const area = { width: 1440, height: 900 }

describe('Lo que el Agente kywai pinta encima de la pantalla', () => {
  it('deja la señal dentro de la pantalla', () => {
    expect(cleanMark({ forma: 'circulo', x: -50, y: 5000, texto: '  aquí  ' }, area)).toEqual({ forma: 'circulo', x: 0, y: 900, texto: 'aquí' })
  })

  it('el recuadro lleva tamaño y el paso su número', () => {
    expect(cleanMark({ forma: 'recuadro', x: 100, y: 100 }, area)).toMatchObject({ ancho: 160, alto: 48 })
    expect(cleanMark({ forma: 'paso', x: 10, y: 10, numero: 2.4 }, area)).toMatchObject({ numero: 2 })
  })

  it('una forma que no existe sale como círculo', () => {
    expect(cleanMark({ forma: 'estrella' as never, x: 1, y: 1 }, area).forma).toBe('circulo')
  })

  it('la respuesta dura más cuanto más larga, con un tope', () => {
    expect(sayMs('hecho')).toBeLessThan(sayMs('x'.repeat(200)))
    expect(sayMs('x'.repeat(5000))).toBe(25_000)
  })

  it('la capa no carga nada de fuera', () => {
    expect(layerPage()).toContain("default-src 'none'")
  })

  it('la capa de Tauri pinta la misma página, con el logo de «te escucho»', () => {
    const page = layerPage()
    expect(readFileSync(join(__dirname, '../../src-tauri/cargando/capa.html'), 'utf8')).toBe(page)
    expect(page).toContain("o.kind==='escucha'")
    expect(page).toContain('#207EFE')
  })
})
