import { describe, expect, it } from 'vitest'
import data from './hazloConKywai.json'
import { BUILD_CATEGORIES, buildPrompt, findApps, yearlySaving, type BuildData } from './hazloConKywai'

const d = data as BuildData

describe('Hazlo con kywai', () => {
  it('trae las apps con veredicto «sí», con su encargo y la licencia de la fuente', () => {
    expect(d.apps.length).toBeGreaterThan(100)
    expect(d.license).toContain('MIT')
    for (const a of d.apps) {
      expect(a.prompt.length).toBeGreaterThan(100)
      expect(['sitting', 'weekend', 'days']).toContain(a.time)
      expect(BUILD_CATEGORIES[a.category], a.category).toBeTruthy()
    }
  })

  it('busca sin acentos, también por la categoría en español', () => {
    expect(findApps(d.apps, 'TALLY').map((a) => a.name)).toContain('Tally')
    const forms = findApps(d.apps, 'formularios')
    expect(forms.every((a) => a.category === 'forms')).toBe(true)
    expect(findApps(d.apps, '', 'forms').length).toBe(forms.length)
    expect(findApps(d.apps, 'zzzz-nada')).toEqual([])
  })

  it('el encargo pide su propia carpeta y lleva el original detrás', () => {
    const a = d.apps[0]
    const p = buildPrompt(a)
    expect(p).toContain(`la carpeta «${a.slug}»`)
    expect(p.endsWith(a.prompt)).toBe(true)
    expect(
      yearlySaving([
        { ...a, price: 10 },
        { ...a, price: null }
      ])
    ).toBe(120)
  })
})
