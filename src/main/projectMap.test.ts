import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'kywai-mapa-'))
const cfg: { workspaceRoot: string; projectMap?: boolean } = { workspaceRoot: join(dir, 'ws') }
vi.mock('./config', () => ({ getConfig: () => cfg }))
const { countCodeFiles, isCodePath, isEmptyGraphError, excludeFromGit, filesInAnswer, mapPromptLines, mapSavings, mapStatus, parseReportSummary, recordSaving, savedTokens, wantsAutoMap, MAP_DIR } = await import('./projectMap')

let n = 0
function project(files: Record<string, string>): string {
  const root = join(dir, `p${++n}`)
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(root, rel, '..'), { recursive: true })
    writeFileSync(join(root, rel), text)
  }
  mkdirSync(root, { recursive: true })
  return root
}

function codeFiles(count: number): Record<string, string> {
  return Object.fromEntries(Array.from({ length: count }, (_, i) => [`src/m${i}.ts`, 'export const x = 1\n']))
}

beforeEach(() => {
  delete cfg.projectMap
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('mapa del proyecto', () => {
  it('distingue archivos de código por la extensión', () => {
    expect([isCodePath('src/a.ts'), isCodePath('C:\\p\\main.py'), isCodePath('README.md'), isCodePath('logo.png'), isCodePath('.env')]).toEqual([true, true, false, false, false])
  })

  it('cuenta solo el código del proyecto (sin dependencias, compilados ni ocultos) y para en el tope', () => {
    const root = project({ 'a.ts': '', 'b.py': '', 'README.md': '', 'node_modules/x/i.js': '', 'dist/a.js': '', '.cache/z.ts': '', 'graphify-out/g.js': '' })
    expect(countCodeFiles(root)).toBe(2)
    expect(countCodeFiles(project(codeFiles(30)), 10)).toBe(10)
  })

  it('se crea solo a partir de 200 archivos de código, o si ya hay mapa; nunca con el ajuste apagado', () => {
    const big = project(codeFiles(200))
    const small = project(codeFiles(20))
    expect(wantsAutoMap(big)).toBe(true)
    expect(wantsAutoMap(small)).toBe(false)
    writeFileSync(join(small, 'x'), '')
    mkdirSync(join(small, MAP_DIR))
    writeFileSync(join(small, MAP_DIR, 'graph.json'), '{}')
    expect(wantsAutoMap(small)).toBe(true)
    cfg.projectMap = false
    expect(wantsAutoMap(big)).toBe(false)
  })

  it('reconoce el «no hay nada que mapear» de Graphify (carpeta sin código) y no lo trata como un error', async () => {
    const msg = '[graphify extract] found 0 code, 0 docs, 0 papers, 0 images\n[graphify extract] graph is empty — extraction produced no nodes. Possible causes: all files skipped, binary-only corpus, or LLM returned no edges.'
    expect(isEmptyGraphError(msg)).toBe(true)
    expect(isEmptyGraphError('[graphify extract] wrote graph.json: 3 nodes')).toBe(false)
    expect(isEmptyGraphError('Traceback: ModuleNotFoundError')).toBe(false)
  })

  it('una carpeta de solo documentos sale como «sin código», sin error ni mensaje en inglés', async () => {
    const root = project({ 'artifacts/kywai/estado-actual.md': '# estado', 'notas.txt': 'hola' })
    const st = await mapStatus(root, 'p-docs')
    expect(st.state).toBe('no-code')
    expect(st.error).toBeUndefined()
    expect(st.codeFiles).toBe(0)
    expect((await mapStatus(project(codeFiles(3)), 'p-poco')).state).toBe('small')
  })

  it('lee nodos, enlaces y grupos del resumen de Graphify', () => {
    expect(parseReportSummary('## Summary\n- 12612 nodes · 37048 edges · 334 communities (310 shown)')).toEqual({ nodes: 12612, edges: 37048, groups: 334 })
    expect(parseReportSummary('nada')).toBeNull()
  })

  it('saca los archivos que nombra una respuesta (query, explain y path)', () => {
    const text = [
      'NODE projectBrief() [src=src/main/projectBrief.ts loc=L119 community=Community 18]',
      'NODE walk() [src=src/main/projectBrief.ts loc=L36 community=Community 257]',
      '  Source:    src/main/orchestrator.ts L102',
      '  <-- buildPlanPrompt() [calls] [EXTRACTED] src/main/other.ts:L8351'
    ].join('\n')
    expect(filesInAnswer(text).sort()).toEqual(['src/main/orchestrator.ts', 'src/main/other.ts', 'src/main/projectBrief.ts'])
  })

  it('el ahorro es lo que pesan esos archivos menos la respuesta, nunca negativo ni fuera de la carpeta', () => {
    const root = project({ 'src/a.ts': 'x'.repeat(4000), 'src/b.ts': 'y'.repeat(4000) })
    const answer = 'NODE a [src=src/a.ts loc=L1]\nNODE b [src=src/b.ts loc=L1]\nNODE c [src=../fuera.ts loc=L1]'
    expect(savedTokens(root, answer)).toBe(Math.round((8000 - answer.length) / 4))
    expect(savedTokens(root, 'NODE x [src=src/no-existe.ts loc=L1]')).toBe(0)
    // Archivos enormes cuentan como mucho 24 KB, y solo los 6 primeros.
    const many = project(Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`f${i}.ts`, 'z'.repeat(100_000)])))
    const all = Array.from({ length: 8 }, (_, i) => `NODE n [src=f${i}.ts loc=L1]`).join('\n')
    expect(savedTokens(many, all)).toBe(Math.round((6 * 24 * 1024 - all.length) / 4))
  })

  it('aparta el mapa de git una sola vez (solo en este equipo)', () => {
    const root = project({ '.git/info/exclude': '# propio\n*.log' })
    excludeFromGit(root)
    excludeFromGit(root)
    const text = readFileSync(join(root, '.git', 'info', 'exclude'), 'utf8')
    expect(text.startsWith('# propio\n*.log\n')).toBe(true)
    expect(text.match(/graphify-out\//g)).toHaveLength(1)
    expect(() => excludeFromGit(project({ 'a.ts': '' }))).not.toThrow()
  })

  it('el encargo dice cómo consultarlo solo si hay mapa y el ajuste está encendido', () => {
    const root = project({ 'graphify-out/graph.json': '{}' })
    expect(mapPromptLines(root, true).join('\n')).toContain('consultar_mapa')
    expect(mapPromptLines(root, false).join('\n')).toContain('graphify query')
    // Una copia aparte no lleva graphify-out/: sin la herramienta de kywai no se le manda a buscarlo.
    expect(mapPromptLines(root, false, true)).toEqual([])
    expect(mapPromptLines(root, true, true).join('\n')).toContain('consultar_mapa')
    expect(mapPromptLines(project({ 'a.ts': '' }), true)).toEqual([])
    cfg.projectMap = false
    expect(mapPromptLines(root, true)).toEqual([])
  })

  it('suma el ahorro por proyecto y desde una fecha', () => {
    recordSaving('p-a', 1000, 100)
    recordSaving('p-a', 500, 300)
    recordSaving('p-b', 200, 300)
    expect(mapSavings(0)).toEqual({ queries: 3, tokens: 1700 })
    expect(mapSavings(200)).toEqual({ queries: 2, tokens: 700 })
    expect(mapSavings(0, 'p-a')).toEqual({ queries: 2, tokens: 1500 })
  })

  it('el estado distingue un proyecto pequeño, uno que lo necesita y uno con el mapa hecho', async () => {
    expect((await mapStatus(project(codeFiles(3)), 'x')).state).toBe('small')
    expect((await mapStatus(project(codeFiles(200)), 'x')).state).toBe('missing')
    const ready = project({
      'graphify-out/graph.json': '{}',
      'graphify-out/graph.html': '<html></html>',
      'graphify-out/GRAPH_REPORT.md': '- 10 nodes · 12 edges · 3 communities'
    })
    const st = await mapStatus(ready, 'p-a')
    expect(st).toMatchObject({ state: 'ready', nodes: 10, edges: 12, groups: 3, view: 'graphify-out/graph.html', queries: 2, savedTokens: 1500 })
  })
})
