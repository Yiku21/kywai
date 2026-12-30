// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accelerateStamp, acceleratePrompt, parseAccelerateRequest } from './acelerar'
import { FAST_ANYTHING_VERSION } from './fastAnythingSkill'

const ctx = (over: Partial<Parameters<typeof acceleratePrompt>[1]> = {}) => ({ projectRoot: '/proyecto', git: true, skillsDir: '', stamp: '2026-11-30-1830', lang: 'español', ...over })

describe('/acelerar', () => {
  it('entiende la orden y sus otros nombres, y deja pasar lo demás', () => {
    expect(parseAccelerateRequest('/acelerar python app.py')).toEqual({ note: 'python app.py' })
    expect(parseAccelerateRequest('  /acelera  ')).toEqual({ note: '' })
    expect(parseAccelerateRequest('/speedup node index.js')).toEqual({ note: 'node index.js' })
    expect(parseAccelerateRequest('/acelerarlo todo')).toBeNull()
    expect(parseAccelerateRequest('acelera mi programa')).toBeNull()
    expect(parseAccelerateRequest('/seo kywai.app')).toBeNull()
  })

  it('el encargo pide el sí antes de instalar, fija la versión y no activa nada sin verificar', () => {
    const p = acceleratePrompt({ note: 'python app.py' }, ctx())
    expect(p).toContain('python app.py')
    expect(p).toContain('NO lo instales todavía')
    expect(p).toContain(FAST_ANYTHING_VERSION)
    expect(p).toContain('Nunca actives un port que no pasó la verificación')
    expect(p).toContain('acelerar/informe-2026-11-30-1830.md')
    expect(p).toContain('acelerar-2026-11-30-1830')
    expect(p).toContain('Sigue este método')
  })

  it('en una carpeta sin git trabaja en una copia aparte y, sin encargo, mira la carpeta del proyecto', () => {
    const p = acceleratePrompt({ note: '' }, ctx({ git: false }))
    expect(p).toContain('copia aparte')
    expect(p).not.toContain('crea una rama nueva')
    expect(p).toContain('/proyecto')
  })

  it('si la habilidad sigue en la carpeta de habilidades, manda leerla ahí', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-acel-'))
    mkdirSync(join(dir, 'acelerar-con-rust'))
    writeFileSync(join(dir, 'acelerar-con-rust', 'SKILL.md'), 'x')
    const p = acceleratePrompt({ note: '' }, ctx({ skillsDir: dir }))
    expect(p).toContain(join(dir, 'acelerar-con-rust', 'SKILL.md'))
    expect(p).not.toContain('Sigue este método')
  })

  it('el sello sale como en las demás órdenes', () => {
    expect(accelerateStamp(new Date(2026, 10, 30, 4, 5))).toBe('2026-11-30-0405')
  })
})
