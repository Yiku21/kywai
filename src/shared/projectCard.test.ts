import { describe, expect, it } from 'vitest'
import { continueText, countByStatus, extractRules, filterCards, looksSecret, statusFor, type ProjectCard } from './projectCard'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 30)
const tr = (key: string, vars: Record<string, string | number> = {}): string => key.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))

function card(over: Partial<ProjectCard>): ProjectCard {
  return {
    projectId: 'p',
    name: 'Proyecto',
    status: 'active',
    lastActivityAt: NOW,
    lastActivityFrom: 'commit',
    isGit: true,
    defaultBranch: 'main',
    currentBranch: 'main',
    dirtyFiles: 0,
    hanging: [],
    folders: [],
    cleanable: [],
    rules: [],
    rulesFrom: [],
    ...over
  }
}

describe('estado del proyecto', () => {
  it('activo, lento, dormido y sin decidir según los días sin movimiento', () => {
    expect(statusFor(NOW - 2 * DAY, NOW)).toBe('active')
    expect(statusFor(NOW - 7 * DAY, NOW)).toBe('active')
    expect(statusFor(NOW - 8 * DAY, NOW)).toBe('slow')
    expect(statusFor(NOW - 30 * DAY, NOW)).toBe('slow')
    expect(statusFor(NOW - 31 * DAY, NOW)).toBe('dormant')
    expect(statusFor(null, NOW)).toBe('undecided')
  })
  it('una fecha futura no rompe nada', () => {
    expect(statusFor(NOW + 5 * DAY, NOW)).toBe('active')
  })
})

describe('reglas de «no tocar»', () => {
  const md = [
    '# Reglas',
    '- Nunca escribas el código de acceso, claves ni la IP del servidor.',
    '- **No toques** `workspace/`: no está en git.',
    '- Usa el español en todo.',
    '```',
    '- Nunca esto dentro de un bloque de código',
    '```',
    '| Nunca | en una tabla |',
    '- Nunca uses password: hunter2hunter2 en ningún sitio',
    'Never push to master directly.'
  ].join('\n')
  it('saca solo las prohibiciones, sin adorno ni código ni secretos', () => {
    const r = extractRules(md)
    expect(r).toEqual(['Nunca escribas el código de acceso, claves ni la IP del servidor.', 'No toques workspace/: no está en git.', 'Never push to master directly.'])
  })
  it('máximo seis y sin repetir', () => {
    const many = Array.from({ length: 12 }, (_, i) => `- Nunca toques la pieza número ${i}`).join('\n')
    expect(extractRules(`${many}\n${many}`)).toHaveLength(6)
  })
  it('detecta lo que parece un secreto', () => {
    expect(looksSecret('token: abcdef123456')).toBe(true)
    expect(looksSecret('entra con ?t=abcdef123456')).toBe(true)
    expect(looksSecret('el servidor está en 10.0.0.12')).toBe(true)
    expect(looksSecret('Nunca subas código al repositorio público')).toBe(false)
  })
})

describe('filtros', () => {
  const cards = [
    card({ projectId: 'a', name: 'Tienda', status: 'dormant', lastActivityAt: NOW - 90 * DAY }),
    card({ projectId: 'b', name: 'Árbol de ramas', status: 'active', hanging: [{ name: 'feat/pagos', ahead: 2, lastAt: NOW, subject: 'x' }] }),
    card({ projectId: 'c', name: 'Web', status: 'slow', dirtyFiles: 3, rules: ['Nunca toques dist/'] }),
    card({ projectId: 'd', name: 'Vieja', status: 'undecided', lastActivityAt: null })
  ]
  it('ordena por estado y por fecha', () => {
    expect(filterCards(cards, { query: '', statuses: [] }).map((c) => c.projectId)).toEqual(['b', 'c', 'a', 'd'])
  })
  it('busca sin acentos por nombre, rama o regla', () => {
    expect(filterCards(cards, { query: 'arbol', statuses: [] }).map((c) => c.projectId)).toEqual(['b'])
    expect(filterCards(cards, { query: 'pagos', statuses: [] }).map((c) => c.projectId)).toEqual(['b'])
    expect(filterCards(cards, { query: 'dist', statuses: [] }).map((c) => c.projectId)).toEqual(['c'])
  })
  it('filtra por estado y por trabajo a medias', () => {
    expect(filterCards(cards, { query: '', statuses: ['dormant', 'undecided'] }).map((c) => c.projectId)).toEqual(['a', 'd'])
    expect(filterCards(cards, { query: '', statuses: [], onlyLoose: true }).map((c) => c.projectId)).toEqual(['b', 'c'])
  })
  it('una rama que ya parece fusionada no cuenta como a medias', () => {
    const c = card({ hanging: [{ name: 'viejo', ahead: 4, lastAt: NOW, subject: '', likelyMerged: true }] })
    expect(filterCards([c], { query: '', statuses: [], onlyLoose: true })).toEqual([])
  })
  it('cuenta por estado', () => {
    expect(countByStatus(cards)).toEqual({ active: 1, slow: 1, dormant: 1, undecided: 1 })
  })
})

describe('«Continuar»', () => {
  it('escribe dónde se quedó, lo que está a medias y las reglas', () => {
    const text = continueText(
      card({
        name: 'Tienda',
        currentBranch: 'feat/pagos',
        dirtyFiles: 2,
        hanging: [
          { name: 'feat/pagos', ahead: 3, lastAt: NOW - 2 * DAY, subject: 'Añade Stripe' },
          { name: 'viejo', ahead: 1, lastAt: NOW, subject: '', likelyMerged: true }
        ],
        rules: ['Nunca toques dist/']
      }),
      NOW,
      tr
    )
    expect(text).toContain('Quiero seguir con «Tienda».')
    expect(text).toContain('Rama de la carpeta: feat/pagos.')
    expect(text).toContain('- feat/pagos: 3 commits, el último hace 2 días («Añade Stripe»)')
    expect(text).not.toContain('viejo')
    expect(text).toContain('Hay 2 archivos con cambios sin guardar')
    expect(text).toContain('- Nunca toques dist/')
    expect(text).toContain('No borres ni cambies carpetas sin preguntarme.')
  })
  it('sin nada a medias ni reglas, solo lo básico', () => {
    const text = continueText(card({ status: 'dormant', lastActivityAt: NOW - 90 * DAY }), NOW, tr)
    expect(text).toContain('dormido, último movimiento hace 3 meses')
    expect(text).not.toContain('Trabajo sin fusionar')
    expect(text).not.toContain('Reglas del proyecto')
  })
})
