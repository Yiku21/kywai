import { describe, expect, it } from 'vitest'
import { isKywaiCommand } from '@shared/chatCommands'
import { designPrompt, designSlug, parseDesignRequest } from './design'

describe('/diseno', () => {
  it('solo reconoce la orden y sus nombres cortos', () => {
    expect(parseDesignRequest('haz un diseño')).toBeNull()
    expect(parseDesignRequest('/disenador x')).toBeNull()
    expect(parseDesignRequest('/diseno')).toEqual({ what: '', mobile: false })
    expect(parseDesignRequest('/diseño landing de mi cafetería')?.what).toBe('landing de mi cafetería')
    expect(parseDesignRequest('/design x')?.what).toBe('x')
    expect(parseDesignRequest('/landing x')?.what).toBe('x')
    expect(isKywaiCommand('/diseno algo')).toBe(true)
    expect(isKywaiCommand('/prototipo algo')).toBe(true)
  })

  it('entiende «móvil»', () => {
    expect(parseDesignRequest('/diseno móvil app de recetas')).toEqual({ what: 'app de recetas', mobile: true })
    expect(parseDesignRequest('/maqueta panel de ventas para movil')).toEqual({ what: 'panel de ventas', mobile: true })
  })

  it('el encargo usa Open Design si está, y si no lo hace el agente con las mismas reglas', () => {
    const p = designPrompt({ what: 'Landing de mi cafetería', mobile: false }, { attachments: ['boceto.png'], lang: 'español', stamp: 'abc' })
    expect(p).toContain('http://127.0.0.1:7456/')
    expect(p).toContain('od mcp install <tu programa>')
    expect(p).toContain('no lo instales')
    expect(p).toContain('diseno/landing-de-mi-cafeteria-abc/')
    expect(p).toContain('1440×900')
    expect(p).toContain('boceto.png')
    expect(p).toContain('en español')
    expect(p).toContain('/presentacion')
    expect(p).toContain('cara de IA')
    expect(p).toContain('más de 2 botones de acción')
    expect(p).toContain('un solo color de acento')
    expect(p).not.toContain('cliente ideal')
    const q = designPrompt({ what: '', mobile: true }, { attachments: ['captura.jpg'], lang: 'English', stamp: 'x' })
    expect(q).toContain('diseno/captura-x/')
    expect(q).toContain('390×844')
  })

  it('el nombre de la carpeta sale limpio', () => {
    expect(designSlug('Panel: Ventas & Año')).toBe('panel-ventas-ano')
    expect(designSlug('')).toBe('diseno')
  })
})
