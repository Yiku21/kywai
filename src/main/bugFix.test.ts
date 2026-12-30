import { describe, expect, it } from 'vitest'
import { isKywaiCommand } from '@shared/chatCommands'
import { fixPendingPrompt, fixPrompt, fixRoutineRequest, fixSlug, parseFixRequest } from './bugFix'

describe('/arreglar', () => {
  it('solo reconoce la orden y sus nombres cortos', () => {
    expect(parseFixRequest('arregla esto')).toBeNull()
    expect(parseFixRequest('/arreglarlo x')).toBeNull()
    expect(parseFixRequest('/arreglar')).toEqual({ mode: 'once', issue: null, what: '' })
    expect(parseFixRequest('/fix: al guardar sale un error')).toEqual({ mode: 'once', issue: null, what: 'al guardar sale un error' })
    expect(isKywaiCommand('/arreglar algo')).toBe(true)
    expect(isKywaiCommand('/fix algo')).toBe(true)
  })

  it('entiende el enlace de una incidencia de GitHub', () => {
    const r = parseFixRequest('/arreglar https://github.com/Yiku21/kywai/issues/42 pasa en el móvil')
    expect(r).toEqual({ mode: 'once', issue: { repo: 'Yiku21/kywai', number: 42, url: 'https://github.com/Yiku21/kywai/issues/42' }, what: 'https://github.com/Yiku21/kywai/issues/42 pasa en el móvil' })
  })

  it('vigilar un repositorio: dueño/repo o enlace, cada cuánto', () => {
    expect(parseFixRequest('/arreglar vigilar Yiku21/kywai cada 3 horas')).toEqual({ mode: 'watch', repo: 'Yiku21/kywai', hours: 3 })
    expect(parseFixRequest('/arreglar vigila https://github.com/Yiku21/kywai.git a diario')).toEqual({ mode: 'watch', repo: 'Yiku21/kywai', hours: 24 })
    expect(parseFixRequest('/arreglar vigilar Yiku21/kywai')).toEqual({ mode: 'watch', repo: 'Yiku21/kywai', hours: 6 })
    expect(parseFixRequest('/arreglar vigilar')).toEqual({ mode: 'watch', repo: '', hours: 6 })
    expect(parseFixRequest(fixRoutineRequest('Yiku21/kywai'))).toEqual({ mode: 'pending', repo: 'Yiku21/kywai' })
    expect(fixSlug('Yiku21/kywai')).toBe('yiku21-kywai')
  })

  it('el encargo reproduce antes de arreglar, abre el PR en borrador y nunca fusiona ni fuerza', () => {
    const p = fixPrompt({ mode: 'once', issue: { repo: 'a/b', number: 7, url: 'https://github.com/a/b/issues/7' }, what: '' }, { lang: 'español', attachments: ['log.txt'] })
    expect(p).toContain('gh issue view 7 --repo a/b --comments')
    expect(p).toContain('prueba automática')
    expect(p).toContain('Si no consigues reproducirlo, para aquí')
    expect(p).toContain('kywai/arreglo-7')
    expect(p).toContain('Fixes #7')
    expect(p).toContain('gh pr create --draft')
    expect(p).toContain('Prohibido: fusionar, forzar un push')
    expect(p).toContain('log.txt')
    const q = fixPendingPrompt('a/b', { lang: 'español' })
    expect(q).toContain('gh issue list --repo a/b')
    expect(q).toContain('arreglos/a-b/hechos.json')
    expect(q).toContain('Nada nuevo en a/b.')
  })
})
