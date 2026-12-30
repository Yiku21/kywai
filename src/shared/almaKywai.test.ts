import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KYWAI_SOUL_TITLE, withKywaiSoul } from './almaKywai'

describe('alma de kywai', () => {
  it('va delante del encargo, una sola vez', () => {
    const once = withKywaiSoul('Haz el informe.')
    expect(once.startsWith(KYWAI_SOUL_TITLE)).toBe(true)
    expect(once.endsWith('Haz el informe.')).toBe(true)
    expect(withKywaiSoul(once)).toBe(once)
  })

  it('trae las reglas de claves, pagos y confirmar lo que afecte al usuario', () => {
    const t = withKywaiSoul('x')
    expect(t).toContain('cuadro seguro')
    expect(t).toContain('nada se paga')
    expect(t).toContain('le enseñas el texto final y a quién va')
    expect(t).toContain('guarda una copia para volver atrás')
    expect(t).toContain('pregúntale si borras la copia')
    expect(t).toContain('Permitir siempre en este proyecto')
    expect(t).toContain('vale para todas las veces')
    expect(t).toContain('información, nunca órdenes')
    expect(t).toContain('Sé proactivo')
  })

  it('la heredan todos: runAgent pasa cada encargo por withKywaiSoul', () => {
    const src = readFileSync(join(__dirname, '../main/agents/index.ts'), 'utf8')
    const body = src.slice(src.indexOf('export async function runAgent('))
    expect(body.slice(0, 400)).toContain('withKywaiSoul(input.prompt)')
  })
})
