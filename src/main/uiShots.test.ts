import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { __setUiCapturerForChecks, capturePages, captureUi, compareWithOriginal, entryPage, isLocalUrl, pagesToShoot, touchesUi } from './uiShots'

const dirs: string[] = []
function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'uishots-'))
  dirs.push(dir)
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true })
    writeFileSync(join(dir, f), body)
  }
  return dir
}

afterEach(() => {
  __setUiCapturerForChecks(null)
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('capturas de la interfaz para el verificador', () => {
  it('solo cuenta como interfaz lo que se ve: HTML, estilos, componentes y JS de carpetas de interfaz', () => {
    expect(touchesUi(['web/index.html'])).toBe(true)
    expect(touchesUi(['src/App.tsx'])).toBe(true)
    expect(touchesUi(['styles/main.scss'])).toBe(true)
    expect(touchesUi(['src/main.ts'])).toBe(true)
    expect(touchesUi(['scripts/build.ts', 'README.md', 'server/db.js'])).toBe(false)
  })

  it('abre las HTML que cambió (index primero) o, si no, la entrada ya compilada de la web', () => {
    const dir = project({ 'web/about.html': 'a', 'web/index.html': 'i', 'dist/index.html': 'd', 'index.html': 'r' })
    expect(pagesToShoot(dir, ['web/about.html', 'web/index.html', 'notas.md'])).toEqual(['web/index.html', 'web/about.html'])
    expect(pagesToShoot(dir, ['src/Boton.tsx'])).toEqual(['dist/index.html'])
    expect(pagesToShoot(dir, ['server/db.js'])).toEqual([])
    // Lo que no existe o es de kywai no se abre.
    expect(pagesToShoot(dir, ['borrada.html', '.ai-cowork/x.html'])).toEqual(['dist/index.html'])
    expect(pagesToShoot(project({}), ['src/App.css'])).toEqual([])
  })

  it('guarda en .ai-cowork/verificacion y no cuenta una captura vacía ni un fallo', async () => {
    const dir = project({ 'index.html': '<h1>Hola</h1>' })
    let out = ''
    __setUiCapturerForChecks(async (_d, pages, outDir, tag) => {
      out = outDir
      return { shots: [{ path: `.ai-cowork/verificacion/${tag}.png`, page: pages[0], view: 'escritorio' }], errors: [] }
    })
    expect(await captureUi(dir, ['index.html'], 'ab/c..d')).toEqual({ shots: [{ path: '.ai-cowork/verificacion/abcd.png', page: 'index.html', view: 'escritorio' }], errors: [] })
    expect(out).toBe(join(dir, '.ai-cowork', 'verificacion'))
    __setUiCapturerForChecks(async () => ({ shots: [], errors: ['x'] }))
    expect(await captureUi(dir, ['index.html'], 't')).toBeNull()
    __setUiCapturerForChecks(async () => {
      throw new Error('sin pantalla')
    })
    expect(await captureUi(dir, ['index.html'], 't')).toBeNull()
  })

  // kywai 2.0 sin Electron: con el Edge o Chrome del equipo; sin ninguno, nada (como antes).
  it('fuera de Electron captura con el navegador del equipo, si lo hay', async () => {
    const dir = project({ 'index.html': '<h1>Hola</h1><script>console.error("roto")</script><img src="falta.png">' })
    const r = await captureUi(dir, ['index.html'], 't')
    if (r === null) return
    expect(r.shots.map((s) => s.view)).toEqual(['escritorio', 'móvil'])
    expect(r.errors.some((e) => e.includes('consola: roto'))).toBe(true)
    expect(r.errors.some((e) => e.includes('404 al pedir falta.png'))).toBe(true)
    // Comparada consigo misma, se parece del todo.
    const same = await compareWithOriginal(dir, r.shots[0].path, 'index.html', 'yo')
    expect(same?.views[0].score).toBeGreaterThan(90)
  }, 60_000)

  it('solo abre por dirección un servidor de este equipo', () => {
    expect(isLocalUrl('http://localhost:5173/')).toBe(true)
    expect(isLocalUrl('http://127.0.0.1:3000/app')).toBe(true)
    expect(isLocalUrl('https://kywai.app/')).toBe(false)
    expect(isLocalUrl('file:///etc/passwd')).toBe(false)
    expect(isLocalUrl('http://localhost.evil.com/')).toBe(false)
  })

  it('la entrada de la web: lo compilado primero', () => {
    expect(entryPage(project({ 'index.html': 'r', 'dist/index.html': 'd' }))).toBe('dist/index.html')
    expect(entryPage(project({}))).toBeNull()
  })

  it('sigue el guion de la carpeta y avisa si está roto', async () => {
    const dir = project({ 'index.html': '<h1>Hola</h1>', '.ai-cowork/guion-pantalla.json': '[{"clic": "Enviar"}]' })
    let seen: unknown
    __setUiCapturerForChecks(async (_d, pages, _o, tag, opts) => {
      seen = opts
      return { shots: [{ path: `.ai-cowork/verificacion/${tag}.png`, page: pages[0], view: 'escritorio' }], errors: [], problems: ['[escritorio] Imágenes que no cargan: a.png'] }
    })
    expect((await captureUi(dir, ['index.html'], 't'))!.problems).toEqual(['[escritorio] Imágenes que no cargan: a.png'])
    expect(seen).toEqual({ steps: [{ clic: 'Enviar' }] })
    // El guion que pasa la herramienta manda sobre el de la carpeta.
    await capturePages(dir, ['index.html'], 't', { steps: [{ tecla: 'Enter' }] })
    expect(seen).toEqual({ steps: [{ tecla: 'Enter' }] })
    writeFileSync(join(dir, '.ai-cowork/guion-pantalla.json'), 'roto')
    expect((await captureUi(dir, ['index.html'], 't'))!.problems![0]).toMatch(/^\[guion\] .*no es JSON válido/)
  })
})
