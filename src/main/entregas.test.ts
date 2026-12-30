import { describe, expect, it } from 'vitest'
import { announcePlan } from './anuncioPlan'
import { forAgent, keepWhole, shareOut } from './entregas'

describe('repartir el sitio entre entregas', () => {
  it('las cortas van enteras y solo se recorta la que no cabe, sin pasarse', () => {
    const big = `INICIO ${'x'.repeat(50_000)} FIN`
    const [a, b, c] = shareOut(['corta', big, undefined], 10_000)
    expect([a, c]).toEqual(['corta', ''])
    expect(b.length).toBeLessThanOrEqual(10_000)
    expect(b).toMatch(/^INICIO/)
    expect(b).toMatch(/FIN$/)
    expect(b).toContain('NO está completa')
  })

  it('lo que cabe no se toca, y lo guardado avisa si pasa del tope', () => {
    expect(forAgent(' justo ', 5)).toBe('justo')
    expect(keepWhole('x'.repeat(100_000)).length).toBe(100_000)
    const cut = keepWhole(`${'x'.repeat(250_000)} FIN`)
    expect(cut.length).toBeLessThanOrEqual(200_100)
    expect(cut).toContain('aquí faltan')
    expect(cut).toMatch(/FIN$/)
  })
})

describe('el anuncio del plan', () => {
  const t = (key: string, agent: string, dependsOn: string[] = []) => ({ key, title: `T${key}`, agent, dependsOn })
  const team = ['Claude', 'Codex', 'Antigravity']

  it('si coincide, no cambia ni una letra', () => {
    const reply = 'Codex hace el contrato y Antigravity las pruebas a la vez.'
    expect(announcePlan(reply, [t('1', 'Codex'), t('2', 'Antigravity')], team, false)).toBe(reply)
  })

  it('conserva lo que supuso, las preguntas y el código', () => {
    const out = announcePlan('Supuse euros. Codex y Antigravity van en paralelo.\n¿Quieres que Codex use otra moneda?\n```\nCodex\n```', [t('1', 'Claude'), t('2', 'Claude')], team, true)
    expect(out).toContain('Supuse euros.')
    expect(out).not.toContain('van en paralelo')
    expect(out).toContain('¿Quieres que Codex use otra moneda?')
    expect(out).toContain('```\nCodex\n```')
    expect(out).toContain('- Claude: «T1»\n- Claude: «T2»')
  })

  it('si nadie cambió, explicar por qué otro agente no trabaja se queda', () => {
    const out = announcePlan('Codex está sin cuota, así que lo hace Claude.', [t('1', 'Claude')], team, false)
    expect(out).toMatch(/^Codex está sin cuota/)
    expect(out).toContain('- Claude: «T1»')
  })
})
