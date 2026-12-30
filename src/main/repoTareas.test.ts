import { describe, expect, it } from 'vitest'
import { checksOf, ciFixText, githubTareas, issueCardText, linearTareas, reviewComments, validLinearKey, type Exec, type Fetch } from './repoTareas'

describe('checksOf', () => {
  it('cuenta las que fallan y las que siguen en marcha', () => {
    const r = checksOf([
      { __typename: 'CheckRun', name: 'Probar', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://x/1' },
      { __typename: 'CheckRun', name: 'Tipos', status: 'IN_PROGRESS', conclusion: '' },
      { __typename: 'StatusContext', context: 'ci/otro', state: 'ERROR', targetUrl: 'https://x/2' },
      { __typename: 'CheckRun', name: 'Lint', status: 'COMPLETED', conclusion: 'SUCCESS' }
    ])
    expect(r.failing).toEqual([
      { name: 'Probar', url: 'https://x/1' },
      { name: 'ci/otro', url: 'https://x/2' }
    ])
    expect(r.pending).toBe(1)
    expect(r.total).toBe(4)
  })
  it('sin comprobaciones', () => {
    expect(checksOf(null)).toEqual({ failing: [], pending: 0, total: 0 })
  })
})

describe('reviewComments', () => {
  it('saca archivo, línea y autor, los más nuevos primero', () => {
    const r = reviewComments([
      { body: 'viejo', path: 'a.ts', line: 3, user: { login: 'ana' }, created_at: '2026-01-01T00:00:00Z' },
      { body: 'nuevo', path: 'b.ts', original_line: 9, user: { login: 'luis' }, created_at: '2026-02-01T00:00:00Z' },
      { nada: true }
    ])
    expect(r.map((c) => [c.body, c.path, c.line, c.author])).toEqual([
      ['nuevo', 'b.ts', 9, 'luis'],
      ['viejo', 'a.ts', 3, 'ana']
    ])
  })
})

describe('ciFixText', () => {
  it('lleva lo que falla, los comentarios y que nunca use --force', () => {
    const text = ciFixText({ number: 7, title: 'Carrito', url: 'https://github.com/o/r/pull/7', branch: 'carrito', failing: [{ name: 'Probar', url: 'https://x' }], comments: [{ author: 'ana', body: 'usa const', path: 'a.ts', line: 3 }] })
    expect(text).toContain('#7')
    expect(text).toContain('`carrito`')
    expect(text).toContain('- Probar (https://x)')
    expect(text).toContain('- a.ts:3 — ana: usa const')
    expect(text).toContain('--force')
  })
})

describe('githubTareas', () => {
  const exec =
    (answers: Record<string, string | Error>): Exec =>
    async (cmd, args) => {
      const key = `${cmd} ${args[0]} ${args[1]}`
      const a = Object.entries(answers).find(([k]) => key.startsWith(k))?.[1]
      if (a instanceof Error) throw a
      if (a === undefined) throw new Error(`sin respuesta para ${key}`)
      return a
    }

  it('sin remoto de GitHub lo dice', async () => {
    const r = await githubTareas('/p', exec({ 'git remote': 'https://gitlab.com/o/r.git' }))
    expect(r.repo).toBeNull()
    expect(r.error).toBeTruthy()
  })

  it('sin gh pide instalarlo', async () => {
    const missing = Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' })
    const r = await githubTareas('/p', exec({ 'git remote': 'git@github.com:o/r.git', 'gh pr': missing }))
    expect(r.repo).toBe('o/r')
    expect(r.error).toMatch(/gh/)
  })

  it('PRs con el encargo solo si algo falla o hay comentarios, e incidencias con su tarjeta', async () => {
    const prs = [
      { number: 1, title: 'Bien', url: 'u1', headRefName: 'a', isDraft: false, statusCheckRollup: [{ name: 'Probar', status: 'COMPLETED', conclusion: 'SUCCESS' }], reviews: [] },
      { number: 2, title: 'Mal', url: 'u2', headRefName: 'b', isDraft: true, statusCheckRollup: [{ name: 'Probar', status: 'COMPLETED', conclusion: 'FAILURE' }], reviews: [{ author: { login: 'ana' }, body: 'Falta la prueba', state: 'CHANGES_REQUESTED' }] }
    ]
    const r = await githubTareas(
      '/p',
      exec({
        'git remote': 'https://github.com/o/r.git\n',
        'gh pr': JSON.stringify(prs),
        'gh api': '[]',
        'gh issue': JSON.stringify([{ number: 5, title: 'Se cae', url: 'https://github.com/o/r/issues/5' }])
      })
    )
    expect(r.prs[0].fixText).toBeUndefined()
    expect(r.prs[1].draft).toBe(true)
    expect(r.prs[1].fixText).toContain('Falta la prueba')
    expect(r.issues[0]).toMatchObject({ source: 'github', key: '#5', cardText: 'GitHub #5: Se cae\nhttps://github.com/o/r/issues/5' })
  })
})

describe('linearTareas', () => {
  const answer =
    (status: number, body: unknown): Fetch =>
    async () => ({ ok: status < 400, status, json: async () => body })

  it('sin clave no llama a nadie', async () => {
    expect(await linearTareas(null, () => Promise.reject(new Error('no')))).toEqual({ connected: false, issues: [] })
  })

  it('lee las incidencias asignadas', async () => {
    const r = await linearTareas('lin_api_x', answer(200, { data: { viewer: { assignedIssues: { nodes: [{ identifier: 'KY-3', title: 'Login', url: 'https://linear.app/k/issue/KY-3', state: { name: 'Todo' } }] } } } }))
    expect(r.issues).toEqual([{ source: 'linear', key: 'KY-3', title: 'Login', url: 'https://linear.app/k/issue/KY-3', state: 'Todo', cardText: 'Linear KY-3: Login\nhttps://linear.app/k/issue/KY-3' }])
  })

  it('clave rechazada', async () => {
    const r = await linearTareas('lin_api_x', answer(401, {}))
    expect(r.connected).toBe(true)
    expect(r.error).toBeTruthy()
  })
})

describe('validLinearKey / issueCardText', () => {
  it('solo claves de Linear', () => {
    expect(validLinearKey('lin_api_abcdefghijklmnopqrstuvwxyz0123')).toBe(true)
    expect(validLinearKey('sk-abc')).toBe(false)
  })
  it('tarjeta de Linear', () => {
    expect(issueCardText({ source: 'linear', key: 'A-1', title: 'T', url: 'u' })).toBe('Linear A-1: T\nu')
  })
})
