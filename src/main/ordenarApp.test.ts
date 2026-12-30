// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ORDER_COMPANIONS, orderPrompt, orderStamp, parseOrderRequest } from './ordenarApp'
import { PACK_SOURCES, planSource } from './skillPack'

const ctx = (over: Partial<Parameters<typeof orderPrompt>[1]> = {}) => ({ projectRoot: '/proyecto', git: true, skillsDir: '', stamp: '2026-11-30-1830', lang: 'español', ...over })

describe('/ordenar-app', () => {
  it('entiende la orden y sus otros nombres, y deja pasar lo demás', () => {
    expect(parseOrderRequest('/ordenar-app src/main')).toEqual({ note: 'src/main' })
    expect(parseOrderRequest('  /ordenar  ')).toEqual({ note: '' })
    expect(parseOrderRequest('/arquitectura el login')).toEqual({ note: 'el login' })
    expect(parseOrderRequest('/improve-codebase-architecture')).toEqual({ note: '' })
    expect(parseOrderRequest('/ordenarlo todo')).toBeNull()
    expect(parseOrderRequest('ordena mi app')).toBeNull()
    expect(parseOrderRequest('/seo kywai.app')).toBeNull()
  })

  it('el encargo solo escribe el informe: nada de cambiar código, ramas ni instalar', () => {
    const p = orderPrompt({ note: 'src/main' }, ctx())
    expect(p).toContain('src/main')
    expect(p).toContain('ordenar/informe-2026-11-30-1830.html')
    expect(p).toContain('como mucho 3 mejoras')
    expect(p).toContain('No edites, muevas ni borres archivos del proyecto')
    expect(p).toContain('no crees ramas ni commits')
    expect(p).toContain('¿Cuál de estas quieres explorar?')
    expect(p).toContain('NO en la carpeta temporal del sistema')
  })

  it('sin indicación y con git, mira primero lo que más cambia; sin git, la carpeta de código', () => {
    expect(orderPrompt({ note: '' }, ctx())).toContain('git log --oneline')
    const sin = orderPrompt({ note: '' }, ctx({ git: false }))
    expect(sin).not.toContain('git log --oneline')
    expect(sin).toContain('No hay historial de git')
    expect(sin).toContain('/proyecto')
  })

  it('sin la habilidad en el paquete, lleva su idea de fondo en el propio encargo', () => {
    const p = orderPrompt({ note: '' }, ctx())
    expect(p).toContain('no está en el paquete')
    expect(p).toContain('test de borrado')
  })

  it('con la habilidad en el paquete, manda leerla por su ruta y nombra a sus compañeras', () => {
    const skills = mkdtempSync(join(tmpdir(), 'aicw-ordenar-'))
    const src = join(skills, 'kywai-default-skills', 'mattpocock__skills')
    for (const n of ['improve-codebase-architecture', 'codebase-design', 'grilling']) {
      mkdirSync(join(src, n), { recursive: true })
      writeFileSync(join(src, n, 'SKILL.md'), `---\nname: ${n}\ndescription: x\n---\nx`)
    }
    writeFileSync(join(skills, '.kywai-default-skills.json'), JSON.stringify({ sources: { 'mattpocock/skills': { names: [] } }, failed: {}, removed: [] }))
    const p = orderPrompt({ note: '' }, ctx({ skillsDir: skills }))
    expect(p).toContain(join(src, 'improve-codebase-architecture', 'SKILL.md'))
    expect(p).toContain('«codebase-design»')
    expect(p).toContain('«grilling»')
    expect(p).not.toContain('domain-modeling')
    expect(p).not.toContain('test de borrado')
  })

  it('el paquete trae la habilidad y sus tres compañeras aunque estén en subcarpetas del repositorio (como en mattpocock/skills)', () => {
    const md = (n: string): Buffer => Buffer.from(`---\nname: ${n}\ndescription: d\n---\ncuerpo`)
    const files = new Map<string, Buffer>([
      ['engineering/improve-codebase-architecture/SKILL.md', md('improve-codebase-architecture')],
      ['engineering/improve-codebase-architecture/HTML-REPORT.md', Buffer.from('guía')],
      ['engineering/codebase-design/SKILL.md', md('codebase-design')],
      ['productivity/grilling/SKILL.md', md('grilling')],
      ['engineering/domain-modeling/SKILL.md', md('domain-modeling')]
    ])
    const src = PACK_SOURCES.find((s) => s.source === 'mattpocock/skills')!
    const plan = planSource(src, files)
    const names = plan.map((x) => x.name)
    for (const n of ['improve-codebase-architecture', ...ORDER_COMPANIONS]) expect(names).toContain(n)
    expect([...plan.find((x) => x.name === 'improve-codebase-architecture')!.files.keys()].sort()).toEqual(['HTML-REPORT.md', 'SKILL.md'])
  })

  it('el sello sale como en las demás órdenes', () => {
    expect(orderStamp(new Date(2026, 10, 30, 4, 5))).toBe('2026-11-30-0405')
  })
})
