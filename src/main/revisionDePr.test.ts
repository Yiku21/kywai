import { describe, expect, it } from 'vitest'
import type { TraceEntry } from '@shared/types'
import { diceListo, esRevisionDePr, hablaDePr, porPr, prsDe, prsDeTarea, pruebasDeRevision, reglaRevisarPr, separarOtrosPr, sinListo } from './revisionDePr'

const cmd = (body: string, ok = true, output = ''): TraceEntry => ({ id: body, ts: 0, kind: 'tool', tool: 'command', title: `Ejecutando: ${body}`, body, ok, output })
const edit = (file: string): TraceEntry => ({ id: file, ts: 0, kind: 'tool', tool: 'edit', title: `Editando ${file}`, ok: true })

describe('qué PR nombra una tarea', () => {
  it('saca los números', () => {
    expect([...prsDe('Revisa el PR #2849 y https://github.com/a/b/pull/12')]).toEqual(['2849', '12'])
    expect([...prsDe('PRs 12, 13 y #14')]).toEqual(['12', '13', '14'])
    expect([...prsDe('PR 12 y 3 archivos')]).toEqual(['12'])
    expect([...prsDe('PR-12')]).toEqual(['12'])
    expect(prsDe('PR 1.518.0').size).toBe(0)
    expect([...prsDe('PR 12 y #13')]).toEqual(['12', '13'])
    expect(prsDe('compré 3 sprays').size).toBe(0)
  })
  it('manda el título', () => {
    expect([...prsDeTarea({ title: 'Revisar PR 5', description: 'como el PR 4' })]).toEqual(['5'])
    expect([...prsDeTarea({ title: 'Revisar', description: 'el PR 4' })]).toEqual(['4'])
  })
  it('distingue revisar de arreglar', () => {
    expect(esRevisionDePr({ title: 'Revisar el PR 5' })).toBe(true)
    expect(esRevisionDePr({ title: 'Arreglar el PR 5' })).toBe(false)
    for (const title of ['Segunda revisión del PR 5', 'Hacer otra revisión del PR 5', 'PR 5: revisión', 'Analizar el PR 5', 'Second review of PR 5']) expect(esRevisionDePr({ title })).toBe(true)
    for (const title of ['Corregir lo de la revisión del PR 5', 'Preparar el PR 5 para revisión', 'Añadir comprobaciones al PR 5']) expect(esRevisionDePr({ title })).toBe(false)
    expect(esRevisionDePr({ title: 'Revisar la portada' })).toBe(false)
    expect(hablaDePr({ title: 'Arreglar el pull request' })).toBe(true)
  })
})

describe('comandos de PowerShell y con tubería', () => {
  it('manda el último paso, y con tubería lo que dice la salida', () => {
    expect(pruebasDeRevision([cmd('cd C:/tmp/pr910; npm test')])).toBe(true)
    expect(pruebasDeRevision([cmd('npm test; echo hecho')])).toBe(false)
    expect(pruebasDeRevision([cmd('npm test 2>&1 | tail -40', true, 'Tests  12 passed (12)')])).toBe(true)
    expect(pruebasDeRevision([cmd('npm test 2>&1 | tail -40', true, 'Tests  1 failed | 11 passed (12)')])).toBe(false)
    expect(pruebasDeRevision([cmd('npm test 2>&1 | tail -40', true, '')])).toBe(false)
  })
})

describe('«listo para fusionar»', () => {
  it.each(['Está listo para fusionar.', 'No hay fallos, listo para mergear', 'Veredicto: **listo para fusionar**', 'No vi problemas y está listo para el merge.', 'Se puede fusionar.', 'Puedes fusionarlo ya.', 'This PR is ready to merge.', 'Prêt à fusionner', '可以合并', 'El PR que revisé sin problemas está listo para fusionar.', 'Listo para hacer el merge', 'Listo para hacer merge', 'Recomiendo fusionarlo', 'You can merge it', 'It can be merged', 'LGTM, merge it', 'Lista para su fusión', 'Se considera listo para fusionar', 'Se puede fusionar sin problema', 'Está listo para fusionar cuando quieras', 'Puedes fusionarlo cuando quieras', 'Puedes hacer merge', 'Fusiónalo cuando quieras', 'PR aprobado', 'I recommend merging'])('lo afirma: %s', (s) => {
    expect(diceListo(s)).toBe(true)
    expect(diceListo(sinListo(s))).toBe(false)
  })
  it.each(['No está listo para fusionar.', 'Aún no se puede fusionar', '¿Está listo para fusionar?', 'Estará listo para fusionar cuando pasen las pruebas', 'Cuando pase todo se puede fusionar', 'It is not ready to merge', 'Is it ready to merge?', '不可以合并', 'Listo el informe', 'No recomiendo fusionarlo', 'You can merge it once the tests pass', 'Sin las pruebas no está listo para fusionar', 'Quiero que me digas si está listo para fusionar', 'Listo para fusionar: no', '**Listo para fusionar:** todavía no', 'No lo fusiones'])('no lo afirma: %s', (s) => {
    expect(diceListo(s)).toBe(false)
    expect(sinListo(s)).toBe(s)
  })
})

describe('pruebas de la revisión', () => {
  it('cuentan las ejecutadas que pasaron, aunque después escriba el informe', () => {
    expect(pruebasDeRevision([cmd('npm test'), edit('informe.md')])).toBe(true)
    expect(pruebasDeRevision([cmd('npm test'), edit('src/a.ts')])).toBe(false)
  })
  it('no cuentan compilar, fallar ni esconder el resultado', () => {
    expect(pruebasDeRevision([])).toBe(false)
    expect(pruebasDeRevision([cmd('npx tsc --noEmit')])).toBe(false)
    expect(pruebasDeRevision([cmd('npm test', false)])).toBe(false)
    expect(pruebasDeRevision([cmd('npm test | tail -5')])).toBe(false)
  })
  it.each(['npm ci', 'npx eslint tests', 'npx tsc --noEmit -p tests', 'cargo check --tests', 'python -m mypy tests', 'cd tests && npx tsc --noEmit', 'gh pr checkout 12 && npm test || true', 'gh pr checkout 12 && npm test | tail'])('no son pruebas: %s', (c) => expect(pruebasDeRevision([cmd(c)])).toBe(false))
  it.each(['npm test', 'npm run ci', 'npx vitest run', 'cd app && npm test', 'python -m pytest', 'uv run pytest', 'cargo test', 'go test ./...', 'npm run test:unit', 'flutter test', 'php artisan test', 'bundle exec rspec', 'pnpm -r test', 'xcodebuild -scheme App test', 'gh pr checkout 12 && npm test', 'gh pr checkout 12 && npm ci && npm test 2>&1'])('sí son pruebas: %s', (c) => expect(pruebasDeRevision([cmd(c)])).toBe(true))
  it('las de GitHub, solo si son de este PR', () => {
    const ci = (n: string) => cmd(`gh pr checks ${n}`, true, 'unit tests\tpass\t1m')
    expect(pruebasDeRevision([ci('99')], new Set(['12']))).toBe(false)
    expect(pruebasDeRevision([ci('12 --watch')], new Set(['12']))).toBe(true)
    expect(pruebasDeRevision([ci('https://github.com/a/b/pull/12')], new Set(['12']))).toBe(true)
    expect(pruebasDeRevision([ci('')], new Set(['12']))).toBe(true)
    expect(pruebasDeRevision([ci('12')], new Set(['12', '13']))).toBe(false)
    expect(pruebasDeRevision([ci('12'), ci('13')], new Set(['12', '13']))).toBe(true)
  })
  it('valen las que ejecutó GitHub en el PR', () => {
    expect(pruebasDeRevision([cmd('gh pr checks 12', true, 'unit tests\tpass\t1m')])).toBe(true)
    expect(pruebasDeRevision([cmd('gh pr checks 12', true, 'deploy preview\tpass\t1m')])).toBe(false)
  })
})

describe('una tarea, un PR', () => {
  const prs = new Set(['12'])
  it('aparta la sección y los puntos de otros PR', () => {
    const r = separarOtrosPr('- a.ts:3: falla\n  porque sí\n- PR #13: falta un índice\n\nOTROS PR:\n- PR #14: sin permiso', prs)
    expect(r.propio).toBe('- a.ts:3: falla\n  porque sí')
    expect(r.otros).toEqual(['PR #13: falta un índice', 'PR #14: sin permiso'])
  })
  it('no aparta lo que también es de este PR ni inventa nada', () => {
    expect(separarOtrosPr('- PR 12 choca con el PR 13', prs).otros).toEqual([])
    expect(separarOtrosPr('- src/pagos/cobro.ts:40: choca con lo que ya hizo el PR 13', prs).otros).toEqual([])
    expect(separarOtrosPr('- PR 13: es de antes', prs, true)).toEqual({ propio: '- PR 13: es de antes', otros: [] })
    expect(separarOtrosPr('- PR 13: x', new Set()).otros).toEqual([])
    expect(separarOtrosPr('Bien.\nOTROS PR: ninguno', prs)).toEqual({ propio: 'Bien.', otros: [] })
    expect(separarOtrosPr('Mal\nOTROS PR:\n- PR 12: esto es de aquí', prs)).toEqual({ propio: 'Mal\n- PR 12: esto es de aquí', otros: [] })
  })
  it('un fallo de este PR nunca se pierde por estar cerca de los de otro', () => {
    expect(separarOtrosPr('OTROS PR: ninguno\n- src/a.ts:3 falta validar el permiso', prs)).toEqual({ propio: '- src/a.ts:3 falta validar el permiso', otros: [] })
    expect(separarOtrosPr('- PR #13 es la base y este PR rompe su migración: hay que corregirlo aquí', prs).otros).toEqual([])
    expect(separarOtrosPr('- PR #13: es la base y este PR rompe su migración', prs).otros).toEqual([])
    const r = separarOtrosPr('- PR #13: falta x\n\nOTROS PR:\n- PR #14: algo\n\n## Fallos de este PR\n- El login permite entrar sin clave', prs)
    expect(r.propio).toContain('- El login permite entrar sin clave')
    expect(r.otros).toEqual(['PR #13: falta x', 'PR #14: algo'])
    expect(separarOtrosPr('OTROS PR:\n- PR #13: algo\n\nEl cambio de esta tarea borra la tabla de usuarios.', prs)).toEqual({ propio: 'El cambio de esta tarea borra la tabla de usuarios.', otros: ['PR #13: algo'] })
    expect(separarOtrosPr('Hecho.\nOTROS PR: PR #14 sin permiso', prs, true)).toEqual({ propio: 'Hecho.', otros: ['PR #14 sin permiso'] })
  })
  it('junta por PR sin repetir', () => {
    expect(porPr(['PR 13: a', 'PR 14: b', 'PR 13: a', 'PR 13: c'])).toEqual([
      { pr: '13', puntos: ['PR 13: a', 'PR 13: c'] },
      { pr: '14', puntos: ['PR 14: b'] }
    ])
  })
  it('el revisor abre el diff y sabe si hubo pruebas', () => {
    expect(reglaRevisarPr(prs, true, false).join('\n')).toContain('NO consta')
    expect(reglaRevisarPr(prs, false, false).join('\n')).not.toContain('segunda')
    expect(reglaRevisarPr(new Set(), false, false)).toEqual([])
  })
})

it.each(['El PR 5 está bien. Se puede hacer merge.', 'Recomendación: fusionar', '**Veredicto:** aprobado', 'Apruebo el PR'])('también da por listo: %s', (s) => {
  expect(diceListo(s)).toBe(true)
  expect(diceListo(sinListo(s))).toBe(false)
})
it('«no se puede hacer merge» no', () => expect(diceListo('Aún no se puede hacer merge.')).toBe(false))
it('«puedes integrar Stripe después» no es dar un PR por listo', () => expect(diceListo('Puedes integrar Stripe después')).toBe(false))
it.each(['Mi recomendación es fusionarlo', 'Adelante con el merge', 'Ya puede integrarse'])('sí lo es: %s', (s) => expect(diceListo(s)).toBe(true))
it('«puede integrarse con Stripe» tampoco', () => expect(diceListo('El módulo puede integrarse con Stripe')).toBe(false))
it.each(['PR listo para fusión', 'Se recomienda fusionar', 'OK para fusionar', 'Mergeable: sí', 'Veredicto: LISTO', 'He dejado el PR listo para que lo fusiones', 'Mi veredicto: aprobar y fusionar'])('décima revisión, da por listo: %s', (s) => {
  expect(diceListo(s)).toBe(true)
  expect(diceListo(sinListo(s))).toBe(false)
  expect(sinListo(s)).not.toMatch(/y fusionar/)
})
it.each(['Evaluar el PR 12', 'Valorar el PR 12', 'Mirar el PR 12'])('%s es una revisión', (title) => expect(esRevisionDePr({ title })).toBe(true))
