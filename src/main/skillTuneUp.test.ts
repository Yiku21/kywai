// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ChatMessage, Task } from '@shared/types'
import { lessonsFile, reviewHome, parseSkillTuneUp, projectWeek, readLessons, readTunedSkills, skillWeek, tuneUpPrompt } from './skillTuneUp'

const NOW = 1_800_000_000_000
const task = (p: Partial<Task>): Task =>
  ({ id: Math.random().toString(36), projectId: 'p', runId: 'r', title: 'Informe', description: '', agentId: 'claude', dependsOn: [], status: 'done', difficulty: 'medium', createdAt: NOW - 3600_000, finishedAt: NOW - 3000_000, artifactIds: [], ...p }) as Task

describe('repaso de habilidades', () => {
  it('reconoce la orden y su nota', () => {
    expect(parseSkillTuneUp('/repasar-habilidades')).toEqual({ note: '' })
    expect(parseSkillTuneUp('/mejorar-habilidades sobre todo informes')).toEqual({ note: 'sobre todo informes' })
    expect(parseSkillTuneUp('/repasar las habilidades')).toBeNull()
  })

  it('solo salen las habilidades de esta semana que dieron problemas, la peor primero', () => {
    const tasks = [
      task({ skills: ['informes'], status: 'failed', error: 'No encontró la plantilla' }),
      task({ skills: ['informes', 'tablas'], runId: 'mala' }),
      task({ skills: ['tablas'], verification: { by: 'codex', byName: 'Codex', status: 'passed', ok: true, fixes: 1, notes: 'Faltaban totales' } as Task['verification'] }),
      task({ skills: ['correo'] }),
      task({ skills: ['viejo'], status: 'failed', error: 'x', finishedAt: NOW - 9 * 86_400_000 }),
      task({ skills: ['informes'], status: 'running' })
    ]
    const messages = [{ id: 'm', projectId: 'p', runId: 'mala', author: { type: 'agent' }, text: '', createdAt: NOW, rating: 'down' }] as unknown as ChatMessage[]
    const week = skillWeek(tasks, messages, NOW)
    expect(week.map((w) => w.name)).toEqual(['informes', 'tablas'])
    expect(week[0].uses).toBe(2)
    expect(week[0].problems.join('\n')).toMatch(/Falló «Informe»: No encontró la plantilla[\s\S]*👎/)
    expect(week[1].problems.join('\n')).toContain('Faltaban totales')
    expect(skillWeek([task({ skills: ['correo'] })], [], NOW)).toEqual([])
  })

  it('el encargo lleva la habilidad y lo que falló; solo se aceptan las pedidas y bien escritas', () => {
    const prompt = tuneUpPrompt({ items: [{ name: 'informes', uses: 2, problems: ['Falló X'], file: '/h/informes/SKILL.md', text: '---\nname: informes\n---\nPasos' }], dir: '/w/repaso', note: '', lang: 'español' })
    expect(prompt).toContain('/w/repaso/<nombre>.md')
    expect(prompt).toContain('- Falló X')
    const dir = mkdtempSync(join(tmpdir(), 'repaso-'))
    const body = '1. Busca la plantilla en plantillas/ antes de empezar, porque sin ella el informe sale sin formato.\n2. Comprueba los totales.'
    writeFileSync(join(dir, 'informes.md'), `---\nname: Informes\ndescription: Cómo hacemos informes\n---\n\n${body}\n`)
    writeFileSync(join(dir, 'otra.md'), `---\nname: otra\ndescription: No pedida\n---\n\n${body}\n`)
    writeFileSync(join(dir, 'tablas.md'), 'sin encabezado')
    expect(readTunedSkills(dir, ['informes', 'tablas'])).toEqual([{ name: 'informes', description: 'Cómo hacemos informes', body }])
    expect(readTunedSkills(join(dir, 'no-existe'), ['informes'])).toEqual([])
    rmSync(dir, { recursive: true, force: true })
  })
})

describe('lecciones de cada proyecto', () => {
  it('junta lo que salió mal en el proyecto (con o sin habilidades) y nada si la semana fue bien', () => {
    const tasks = [
      task({ status: 'failed', error: 'npm test no existe' }),
      task({ title: 'Login', verification: { by: 'codex', byName: 'Codex', status: 'passed', ok: true, fixes: 2, notes: 'Faltaba la prueba' } as Task['verification'] }),
      task({ status: 'failed', error: 'viejo', finishedAt: NOW - 9 * 86_400_000 }),
      task({ status: 'running' })
    ]
    const messages = [
      { id: 'a', projectId: 'p', runId: 'solo', author: { type: 'agent' }, text: 'Respuesta   mala', createdAt: NOW - 1000, rating: 'down' },
      { id: 'b', projectId: 'p', runId: 'vieja', author: { type: 'agent' }, text: 'x', createdAt: NOW - 9 * 86_400_000, rating: 'down' }
    ] as unknown as ChatMessage[]
    const w = projectWeek({ id: 'p', name: 'Web' }, tasks, messages, NOW)
    expect(w?.projectId).toBe('p')
    expect(w?.problems).toEqual([
      'Falló «Informe»: npm test no existe',
      'El verificador mandó corregir «Login»: Faltaba la prueba',
      'El usuario marcó con 👎 esta respuesta: «Respuesta mala»'
    ])
    expect(projectWeek({ id: 'p', name: 'Web' }, [task({})], [], NOW)).toBeNull()
  })

  it('el encargo pide un archivo por proyecto y solo se leen «Ya probado» y hechos de ese archivo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lecciones-'))
    const projects = [{ projectId: 'p1', name: 'Web', problems: ['Falló X'] }]
    const prompt = tuneUpPrompt({ items: [], dir, note: '', lang: 'español', projects })
    expect(prompt).toContain(lessonsFile(dir, 'p1'))
    expect(prompt).toContain('- Falló X')
    expect(prompt).not.toContain('habilidades del equipo')
    mkdirSync(join(dir, 'lecciones'), { recursive: true })
    writeFileSync(
      lessonsFile(dir, 'p1'),
      '## Para la memoria\n- descartado: npm test no existe, los tests van con npm run test:unit\n- preferencia: respuestas cortas\n- hecho: el login necesita la prueba e2e\n- hecho: la API pide fechas en UTC\n- hecho: cuarta que sobra\n'
    )
    expect(readLessons(dir, 'p1')).toEqual([
      { kind: 'ruled_out', text: 'npm test no existe, los tests van con npm run test:unit' },
      { kind: 'fact', text: 'el login necesita la prueba e2e' },
      { kind: 'fact', text: 'la API pide fechas en UTC' }
    ])
    expect(readLessons(dir, 'otro')).toEqual([])
    rmSync(dir, { recursive: true, force: true })
  })
})

describe('mejora continua: dónde vive la rutina del repaso', () => {
  it('en el proyecto usado más hace poco', () => {
    expect(reviewHome([
      { id: 'a', updatedAt: 1, routines: [] },
      { id: 'b', updatedAt: 5, routines: [{ request: 'resumen' }] }
    ])).toEqual({ already: false, projectId: 'b' })
  })
  it('no la repite si ya hay una en cualquier proyecto, y sin proyectos no hace nada', () => {
    expect(reviewHome([{ id: 'a', updatedAt: 9, routines: [] }, { id: 'b', updatedAt: 1, routines: [{ request: ' /Repasar-Habilidades ' }] }])).toEqual({ already: true, projectId: null })
    expect(reviewHome([])).toEqual({ already: false, projectId: null })
  })
})
