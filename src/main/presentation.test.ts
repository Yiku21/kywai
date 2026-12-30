import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { isKywaiCommand } from '@shared/chatCommands'
import { parsePresentationRequest, pptMasterDir, presentationPrompt, presentationSlug } from './presentation'

describe('/presentacion', () => {
  it('solo reconoce la orden y sus nombres cortos', () => {
    expect(parsePresentationRequest('haz una presentación')).toBeNull()
    expect(parsePresentationRequest('/presentar algo')).toBeNull()
    expect(parsePresentationRequest('/presentacion')).toEqual({ what: '', quick: false, vertical: false })
    expect(parsePresentationRequest('/presentación plan de ventas')?.what).toBe('plan de ventas')
    expect(parsePresentationRequest('/ppt x')?.what).toBe('x')
    expect(parsePresentationRequest('/diapositivas x')?.what).toBe('x')
    expect(isKywaiCommand('/presentacion plan')).toBe(true)
    expect(isKywaiCommand('/slides plan')).toBe(true)
  })

  it('entiende rápida, vertical y el número de diapositivas', () => {
    expect(parsePresentationRequest('/presentacion rápida plan de ventas 2027 en 10 diapositivas')).toEqual({ what: 'plan de ventas 2027 en', quick: true, vertical: false, slides: 10 })
    expect(parsePresentationRequest('/ppt vertical 8 slides resultados')).toEqual({ what: 'resultados', quick: false, vertical: true, slides: 8 })
    // Un número que no es de diapositivas se queda en el tema.
    expect(parsePresentationRequest('/ppt ventas 2027')).toEqual({ what: 'ventas 2027', quick: false, vertical: false })
    expect(parsePresentationRequest('/ppt 300 diapositivas x')?.slides).toBeUndefined()
  })

  it('el encargo descarga PPT Master si falta, usa su propio Python y no se para en las esperas', () => {
    const root = pptMasterDir('/w')
    expect(root).toBe(join('/w', 'extensiones', 'ppt-master'))
    const p = presentationPrompt({ what: 'Plan de ventas 2027', quick: false, vertical: false, slides: 10 }, { attachments: ['adjuntos/datos.xlsx'], skillRoot: root, lang: 'español', stamp: 'abc' })
    expect(p).toContain('git clone --depth 1 https://github.com/hugohe3/ppt-master')
    expect(p).toContain(join(root, '.venv'))
    expect(p).toContain(join(root, 'skills', 'ppt-master'))
    expect(p).toContain('presentaciones/plan-de-ventas-2027-abc/')
    expect(p).toContain('Número de diapositivas: 10.')
    expect(p).toContain('adjuntos/datos.xlsx')
    expect(p).toContain('(Default)')
    expect(p).toContain('⛔ BLOCKING')
    expect(p).toContain('en español')
    expect(p).not.toContain('cliente ideal')
    const q = presentationPrompt({ what: '', quick: true, vertical: true }, { attachments: ['informe.pdf'], skillRoot: root, lang: 'English', stamp: 'x' })
    expect(q).toContain('modo Quick')
    expect(q).toContain('vertical 9:16')
    expect(q).toContain('presentaciones/informe-x/')
  })

  it('el nombre de la carpeta sale limpio', () => {
    expect(presentationSlug('Resultados del Año: Q3 & Q4')).toBe('resultados-del-ano-q3-q4')
    expect(presentationSlug('')).toBe('presentacion')
  })
})
