import { describe, expect, it } from 'vitest'
import { APPS_DIRECTAS, directaDeComposio, sqlQueBorra, tipoDeHerramienta } from './appsDirectas'

describe('apps directas', () => {
  it('el catálogo no repite apps y todas van por https', () => {
    expect(new Set(APPS_DIRECTAS.map((a) => a.slug)).size).toBe(APPS_DIRECTAS.length)
    for (const a of APPS_DIRECTAS) {
      expect(new URL(a.url).protocol).toBe('https:')
      if (a.modo !== 'navegador') expect(a.crear).toMatch(/^https:/)
    }
  })

  it('sabe qué apps de Composio tienen vía directa', () => {
    expect(directaDeComposio('jira')?.slug).toBe('atlassian')
    expect(directaDeComposio('gmail')).toBeNull()
    expect(directaDeComposio('github')).toBeNull()
  })

  it('distingue leer, escribir y borrar; lo dudoso cuenta como escribir', () => {
    const t = (name: string, annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }): string => tipoDeHerramienta({ name, annotations })
    expect(['get_issue', 'notion-search', 'listPages'].map((n) => t(n))).toEqual(['leer', 'leer', 'leer'])
    expect(['create_issue', 'get_or_create_page', 'algo_raro', 'execute_sql'].map((n) => t(n))).toEqual(['escribir', 'escribir', 'escribir', 'escribir'])
    expect(['delete_issue', 'removeMember'].map((n) => t(n, { readOnlyHint: true }))).toEqual(['borrar', 'borrar'])
    expect(t('raro', { readOnlyHint: true })).toBe('leer')
    expect(t('get_x', { readOnlyHint: false })).toBe('escribir')
  })

  it('ve las órdenes que borran datos, también escondidas en comentarios, y no confunde un texto normal', () => {
    expect(sqlQueBorra({ query: 'DROP TABLE x' })).toBe(true)
    expect(sqlQueBorra({ pasos: [{ sql: 'delete /* */ from x' }] })).toBe(true)
    expect(sqlQueBorra({ query: 'select * from x' })).toBe(false)
    expect(sqlQueBorra({ texto: 'How to delete from a list' })).toBe(false)
  })
})
