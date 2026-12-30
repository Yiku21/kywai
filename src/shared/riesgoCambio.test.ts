import { describe, expect, it } from 'vitest'
import type { PatchFile } from './pruebasDebiles'
import { changeRisk, changeSummary } from './riesgoCambio'

const f = (path: string, added: string[] = ['a'], removed: string[] = [], status: PatchFile['status'] = 'M'): PatchFile => ({ path, status, added, removed })
const ok = { green: true, weak: false }

describe('riesgo de lo que cambió una tarea', () => {
  it('textos y estilos con las pruebas en verde: poco', () => {
    expect(changeRisk([f('README.md'), f('src/styles/app.css')], ok)).toBe('low')
  })

  it('sin pruebas en verde, con código o con muchas líneas: como siempre', () => {
    expect(changeRisk([f('README.md')], { green: false, weak: false })).toBe('normal')
    expect(changeRisk([f('README.md'), f('src/app.ts')], ok)).toBe('normal')
    expect(changeRisk([f('guia.md', Array(400).fill('x'))], ok)).toBe('normal')
    expect(changeRisk([f('requirements.txt')], ok)).toBe('normal')
    expect(changeRisk([f('AGENTS.md')], ok)).toBe('normal')
    expect(changeRisk([f('guia.md', [], ['a'], 'D')], ok)).toBe('normal')
    expect(changeRisk([], ok)).toBe('normal')
  })

  it('cuentas, pagos, datos, comandos o pruebas aflojadas: mucho', () => {
    for (const p of ['src/auth/index.ts', 'src/userSession.ts', 'api/checkout.ts', 'db/migrations/003.ts', 'esquema.sql', 'src/permisos.ts', '.github/workflows/ci.yml'])
      expect(changeRisk([f(p)], ok), p).toBe('high')
    expect(changeRisk([f('src/a.ts', ['exec(cmd)'])], ok)).toBe('high')
    // Buscar en un texto no es ejecutar nada, y una prueba que arranca el programa no es delicada (aflojarla sí).
    expect(changeRisk([f('src/fecha.ts', ['const m = FECHA.exec(texto)'])], ok)).toBe('normal')
    expect(changeRisk([f('test/servidor.test.mjs', ["spawn('node', ['server.mjs'])"])], ok)).toBe('normal')
    expect(changeRisk([f('test/servidor.test.mjs', ["spawn('node', ['server.mjs'])"])], { ...ok, weak: true })).toBe('high')
    for (const l of ['execSync(cmd)', 'cp.exec(cmd)', 'db.exec(sql)', 'exec.Command("sh")', 'exec "$@"', 'promisify(exec)']) expect(changeRisk([f('src/a.ts', [l])], ok), l).toBe('high')
    for (const l of ['/x/g.exec(t)', 're.exec(t)', 'VERDICT_RE.exec(t)']) expect(changeRisk([f('src/a.ts', [l])], ok), l).toBe('normal')
    expect(changeRisk([f('tests/reset.sh', ['rm -rf datos'])], ok)).toBe('high')
    expect(changeRisk([f('README.md')], { green: true, weak: true })).toBe('high')
  })

  it('no confunde palabras parecidas', () => {
    expect(changeRisk([f('src/authors.ts')], ok)).toBe('normal')
    expect(changeRisk([f('src/obsession.ts')], ok)).toBe('normal')
  })
})

describe('resumen de cambios para quien revisa', () => {
  it('primero lo delicado, con límite, y dice cuánto falta', () => {
    const s = changeSummary([f('src/largo.ts', Array(500).fill('const x = 1')), f('src/auth/login.ts', ['nuevo'], ['viejo'])], ['src/largo.ts'], 1000).join('\n')
    expect(s.indexOf('src/auth/login.ts')).toBeLessThan(s.indexOf('src/largo.ts'))
    expect(s).toContain('-viejo\n+nuevo')
    expect(s).toMatch(/faltan \d+ líneas/)
    expect(s.length).toBeLessThan(1600)
  })

  it('de un archivo de claves solo sale el nombre', () => {
    const s = changeSummary([f('.env.local', ['CLAVE=supersecreta'])], []).join('\n')
    expect(s).toContain('.env.local')
    expect(s).not.toContain('supersecreta')
  })
})
