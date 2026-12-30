import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { __setSkillScanRunnerForTests } from './skillScan'
import { AWESOME_MCP_LIST, FEATURED_MCP, mcpCatalog, FEATURED_SKILLS, TRUSTED_SKILL_SOURCES, __setFetchForTests, matchAwesome, parseAwesomeMcp, resetAwesomeCache, catalogItemOf, guardInstalledSkills, installSkill, installSkillsFromUrl, parseGithubUrl, referencedFiles, removeSkillFiles, repoInfo, repoStars, searchMcpCatalog, searchSkillCatalog, verifiedName } from './catalog'
import { isVideoExtension } from '@shared/videoExtensions'

/** Un «internet» de mentira: dirección → respuesta (texto o JSON). */
function fakeWeb(pages: Record<string, unknown>): void {
  __setFetchForTests((async (input: string | URL) => {
    const url = String(input)
    const hit = Object.keys(pages).find((k) => url === k || (k.endsWith('*') && url.startsWith(k.slice(0, -1))))
    if (!hit) return new Response('no', { status: 404 })
    const body = pages[hit]
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 })
  }) as typeof fetch)
}

const SKILL = (name: string, extra = ''): string => `---\nname: ${name}\ndescription: prueba\n---\n\n# ${name}\n${extra}`

let dirs: string[] = []
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'kywai-cat-'))
  dirs.push(d)
  return d
}

// Sin SkillSpector (aunque el equipo de pruebas lo tenga instalado), salvo en la prueba que lo usa.
beforeEach(() => __setSkillScanRunnerForTests(async () => ({ code: null, missing: true })))

afterEach(() => {
  __setFetchForTests(null)
  resetAwesomeCache()
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
  dirs = []
})

describe('catálogo de servidores MCP', () => {
  it('convierte un paquete npm en su orden, con las claves para rellenar', () => {
    const item = catalogItemOf({
      name: 'io.github.acme/notas-mcp',
      title: 'Notas',
      version: '1.2.0',
      packages: [{ registryType: 'npm', identifier: '@acme/notas-mcp', version: '1.2.0', transport: { type: 'stdio' }, environmentVariables: [{ name: 'NOTAS_TOKEN', description: 'Tu token', isRequired: true, isSecret: true }] }]
    })!
    expect(item.kind).toBe('stdio')
    expect(item.install).toMatchObject({ id: 'notas', transport: 'stdio', command: 'npx', args: ['-y', '@acme/notas-mcp@1.2.0'], env: { NOTAS_TOKEN: '' } })
    expect(item.keys).toEqual([{ name: 'NOTAS_TOKEN', description: 'Tu token', required: true, secret: true }])
    expect(item.verified).toBe(false)
    expect(item.needsEdit).toBe(false)
  })

  it('no repite el -y y avisa si falta un argumento obligatorio', () => {
    const item = catalogItemOf({
      name: 'x/y',
      packages: [{ registryType: 'npm', identifier: 'y-mcp', runtimeArguments: [{ type: 'positional', value: '-y' }], packageArguments: [{ type: 'named', name: '--dir', isRequired: true, valueHint: 'carpeta' }] }]
    })!
    expect(item.install?.args).toEqual(['-y', 'y-mcp', '--dir=<carpeta>'])
    expect(item.needsEdit).toBe(true)
  })

  it('Python con uvx, Docker con sus variables y los remotos por HTTP', () => {
    expect(catalogItemOf({ name: 'a/py', version: '2.0', packages: [{ registryType: 'pypi', identifier: 'mcp-py', version: '2.0' }] })!.install).toMatchObject({ command: 'uvx', args: ['mcp-py==2.0'] })
    expect(catalogItemOf({ name: 'a/dk', packages: [{ registryType: 'oci', identifier: 'ghcr.io/a/dk', version: '3', environmentVariables: [{ name: 'K' }] }] })!.install).toMatchObject({ command: 'docker', args: ['run', '-i', '--rm', '-e', 'K', 'ghcr.io/a/dk:3'] })
    const remote = catalogItemOf({ name: 'com.github/github', remotes: [{ type: 'streamable-http', url: 'https://api.example.com/mcp', headers: [{ name: 'Authorization', isRequired: true, isSecret: true }] }] })!
    expect(remote.install).toMatchObject({ transport: 'http', url: 'https://api.example.com/mcp', headers: { Authorization: '' } })
    expect(remote.verified).toBe(true)
  })

  it('los que solo van por SSE o no dicen cómo se instalan no se pueden instalar', () => {
    expect(catalogItemOf({ name: 'a/sse', remotes: [{ type: 'sse', url: 'https://x/sse' }] })!.install).toBeNull()
    expect(catalogItemOf({ name: 'a/nada' })!.unsupported).toBeTruthy()
    expect(catalogItemOf({})).toBeNull()
  })

  it('verificado solo para los publicadores conocidos, no para quien se parezca', () => {
    expect(verifiedName('com.microsoft/playwright')).toBe(true)
    expect(verifiedName('com.microsoft.azure/x')).toBe(true)
    expect(verifiedName('com.microsoftt/x')).toBe(false)
    expect(verifiedName('io.github.alguien/github')).toBe(false)
  })

  it('busca en el registro: sin repetidos, los verificados primero y con la página siguiente', async () => {
    fakeWeb({
      'https://registry.modelcontextprotocol.io/v0/servers*': {
        servers: [
          { server: { name: 'io.github.otro/notion', packages: [{ registryType: 'npm', identifier: 'n1' }] } },
          { server: { name: 'com.notion/mcp', remotes: [{ type: 'streamable-http', url: 'https://mcp.notion.com/mcp' }] } },
          { server: { name: 'io.github.otro/notion', packages: [{ registryType: 'npm', identifier: 'n1' }] } }
        ],
        metadata: { nextCursor: 'c2' }
      }
    })
    const r = await searchMcpCatalog('notion')
    expect(r.items.map((x) => x.name)).toEqual(['com.notion/mcp', 'io.github.otro/notion'])
    expect(r.next).toBe('c2')
    expect(r.items[0].title).toBe('Notion')
  })

  it('un error del registro se dice, no se queda colgado', async () => {
    fakeWeb({})
    await expect(searchMcpCatalog('x')).rejects.toThrow()
  })
})

describe('catálogo de habilidades', () => {
  it('busca en skills.sh y descarta lo que no tiene forma de repositorio', async () => {
    fakeWeb({
      'https://skills.sh/api/search?q=pdf': {
        skills: [
          { source: 'alguien/cosas', skillId: 'pdf-x', name: 'pdf-x', installs: 5 },
          { source: 'anthropics/skills', skillId: 'pdf', name: 'pdf', installs: 900 },
          { source: '../malo', skillId: 'pdf', name: 'pdf' }
        ]
      }
    })
    const r = await searchSkillCatalog('pdf')
    expect(r.map((x) => `${x.source}/${x.skillId}`)).toEqual(['anthropics/skills/pdf', 'alguien/cosas/pdf-x'])
    expect(r[0].verified).toBe(true)
  })

  it('entiende los enlaces de GitHub y rechaza los que salen del repositorio', () => {
    expect(parseGithubUrl('https://github.com/obra/superpowers')).toEqual({ repo: 'obra/superpowers', ref: 'HEAD', path: '' })
    expect(parseGithubUrl('https://github.com/a/b/tree/main/skills/pdf/')).toEqual({ repo: 'a/b', ref: 'main', path: 'skills/pdf' })
    expect(parseGithubUrl('https://github.com/a/b/blob/main/skills/pdf/SKILL.md')).toEqual({ repo: 'a/b', ref: 'main', path: 'skills/pdf' })
    expect(parseGithubUrl('a/b')).toEqual({ repo: 'a/b', ref: 'HEAD', path: '' })
    expect(parseGithubUrl('https://github.com/a/b/tree/main/../../x')).toBeNull()
    expect(parseGithubUrl('https://gitlab.com/a/b')).toBeNull()
  })

  it('saca los archivos que cita un SKILL.md, sin enlaces de fuera ni rutas que suban', () => {
    const files = referencedFiles('Mira [la guía](reference/guia.md), ejecuta `scripts/fill.py` y lee FORMS.md. No [esto](https://x.com/a.md) ni `../fuera.sh`.')
    expect(files).toEqual(expect.arrayContaining(['reference/guia.md', 'scripts/fill.py', 'FORMS.md']))
    expect(files.some((f) => f.includes('..') || f.startsWith('http'))).toBe(false)
  })

  it('instala una skill con sus archivos usando el árbol del repositorio', async () => {
    const dir = tmp()
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree: [{ path: 'skills/pdf/SKILL.md', type: 'blob' }, { path: 'skills/pdf/scripts/a.py', type: 'blob' }, { path: 'skills/otra/SKILL.md', type: 'blob' }] },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/pdf/SKILL.md': SKILL('pdf'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/pdf/scripts/a.py': 'print(1)'
    })
    expect(await installSkill(dir, 'acme/kit', 'pdf')).toEqual(['pdf'])
    expect(readFileSync(join(dir, 'pdf', 'scripts', 'a.py'), 'utf8')).toBe('print(1)')
    expect(existsSync(join(dir, 'otra'))).toBe(false)
  })

  it('las de fuentes conocidas se copian enteras, también los binarios', async () => {
    const dir = tmp()
    const tree = [{ path: 'skills/big/SKILL.md', type: 'blob' }, ...Array.from({ length: 60 }, (_, k) => ({ path: `skills/big/scripts/f${k}.py`, type: 'blob' })), { path: 'skills/big/assets/logo.png', type: 'blob', size: 900_000 }]
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/big/SKILL.md': SKILL('big'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/big/assets/logo.png': '\u0089PNG' + 'x'.repeat(900_000),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/big/*': 'print(1)'
    })
    expect(await installSkill(dir, 'acme/kit', 'big', { big: true })).toEqual(['big'])
    expect(readdirSync(join(dir, 'big', 'scripts'))).toHaveLength(60)
    expect(existsSync(join(dir, 'big', 'assets', 'logo.png'))).toBe(true)
    // Sin ser de una fuente conocida, con los topes de siempre.
    const small = tmp()
    await installSkill(small, 'acme/kit', 'big')
    expect(readdirSync(join(small, 'big', 'scripts')).length).toBeLessThanOrEqual(40)
    expect(existsSync(join(small, 'big', 'assets', 'logo.png'))).toBe(false)
  })

  it('una con el SKILL.md con otro nombre (Graphify) se copia con sus referencias y sin el resto de la carpeta', async () => {
    const dir = tmp()
    fakeWeb({
      'https://api.github.com/repos/acme/graph/git/trees/HEAD?recursive=1': {
        tree: [{ path: 'graph/skill.md', type: 'blob' }, { path: 'graph/motor.py', type: 'blob' }, { path: 'graph/skills/claude/references/query.md', type: 'blob' }]
      },
      'https://raw.githubusercontent.com/acme/graph/HEAD/graph/skill.md': SKILL('graph'),
      'https://raw.githubusercontent.com/acme/graph/HEAD/graph/skills/claude/references/query.md': '# query',
      'https://raw.githubusercontent.com/acme/graph/HEAD/graph/motor.py': 'print(1)'
    })
    expect(await installSkill(dir, 'acme/graph', 'graph', { big: true, md: 'graph/skill.md', extra: { 'graph/skills/claude/references': 'references' } })).toEqual(['graph'])
    expect(readFileSync(join(dir, 'graph', 'SKILL.md'), 'utf8')).toContain('name: graph')
    expect(readFileSync(join(dir, 'graph', 'references', 'query.md'), 'utf8')).toBe('# query')
    expect(existsSync(join(dir, 'graph', 'motor.py'))).toBe(false)
  })

  it('las destacadas nuevas son de fuentes conocidas y Bang Motion va al estudio de vídeo', () => {
    for (const id of ['humanizer', 'last30days', 'graphify', 'diagram-design', 'hallmark', 'reverse-engineer-anything', 'bang-motion']) {
      const f = FEATURED_SKILLS.find((x) => x.skillId === id)
      expect(f, id).toBeTruthy()
      expect(TRUSTED_SKILL_SOURCES).toContain(f!.source.toLowerCase())
    }
    expect(isVideoExtension('bang-motion', FEATURED_SKILLS.find((x) => x.skillId === 'bang-motion')!.description)).toBe(true)
    expect(isVideoExtension('humanizer', FEATURED_SKILLS.find((x) => x.skillId === 'humanizer')!.description)).toBe(false)
  })

  it('transitions.dev es solo una ficha: la instala la persona, nunca kywai solo, y dice qué es gratis y qué es Pro', () => {
    const f = FEATURED_SKILLS.find((x) => x.skillId === 'transitions-dev')!
    expect(f.url).toBe('https://github.com/Jakubantalik/transitions.dev')
    expect(f).toMatchObject({ verified: false, big: true })
    expect(TRUSTED_SKILL_SOURCES).not.toContain(f.source.toLowerCase())
    expect(f.description).toContain('la Pro es de pago')
    expect(isVideoExtension('transitions-dev', f.description)).toBe(false)
  })

  it('si el repositorio ya no la tiene, lo dice y enseña las que hay', async () => {
    const dir = tmp()
    fakeWeb({ 'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree: [{ path: 'skills/pdf/SKILL.md', type: 'blob' }, { path: 'skills/otra/SKILL.md', type: 'blob' }] } })
    await expect(installSkill(dir, 'acme/kit', 'general-video')).rejects.toThrow(/ya no está en acme\/kit.*pdf, otra/)
  })

  it('sin la API de GitHub la busca en los sitios de siempre y trae lo que cita', async () => {
    const dir = tmp()
    fakeWeb({
      'https://raw.githubusercontent.com/acme/kit/HEAD/.claude/skills/diseno/SKILL.md': SKILL('diseno', 'Lee `references/colores.md`.'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/.claude/skills/diseno/references/colores.md': '# colores'
    })
    expect(await installSkill(dir, 'acme/kit', 'diseno')).toEqual(['diseno'])
    expect(readFileSync(join(dir, 'diseno', 'references', 'colores.md'), 'utf8')).toBe('# colores')
  })

  it('un nombre en el SKILL.md no puede escribir fuera de la carpeta de habilidades', async () => {
    const dir = tmp()
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree: [{ path: 'skills/x/SKILL.md', type: 'blob' }, { path: 'skills/x/../../../fuera.txt', type: 'blob' }] },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/x/SKILL.md': SKILL('../../escapa'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/*': 'malo'
    })
    const [name] = await installSkill(dir, 'acme/kit', 'x')
    expect(name).not.toContain('/')
    expect(existsSync(join(dir, '..', 'fuera.txt'))).toBe(false)
  })

  it('un enlace a un repositorio instala todas sus skills, sin las de pruebas ni las anidadas', async () => {
    const dir = tmp()
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': {
        tree: ['skills/a/SKILL.md', 'skills/b/SKILL.md', 'skills/b/sub/SKILL.md', 'tests/fixtures/c/SKILL.md'].map((path) => ({ path, type: 'blob' }))
      },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/a/SKILL.md': SKILL('a'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/b/SKILL.md': SKILL('b'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/b/sub/SKILL.md': SKILL('sub')
    })
    expect(await installSkillsFromUrl(dir, 'https://github.com/acme/kit')).toEqual(['a', 'b'])
    expect(existsSync(join(dir, 'b', 'sub', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(dir, 'c'))).toBe(false)
  })

  it('un enlace sin skills o que no es de GitHub da un error claro', async () => {
    const dir = tmp()
    fakeWeb({ 'https://api.github.com/repos/acme/vacio/git/trees/HEAD?recursive=1': { tree: [{ path: 'README.md', type: 'blob' }] } })
    await expect(installSkillsFromUrl(dir, 'https://github.com/acme/vacio')).rejects.toThrow(/SKILL\.md/)
    await expect(installSkillsFromUrl(dir, 'https://ejemplo.com/x')).rejects.toThrow(/GitHub/)
  })

  it('SkillSpector: borra las que no recomienda y avisa de las de «con cuidado»', async () => {
    const dir = tmp()
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree: ['skills/a/SKILL.md', 'skills/b/SKILL.md'].map((path) => ({ path, type: 'blob' })) },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/a/SKILL.md': SKILL('a'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/b/SKILL.md': SKILL('b')
    })
    const names = await installSkillsFromUrl(dir, 'https://github.com/acme/kit')
    const verdicts: Record<string, string> = { a: 'CAUTION', b: 'DO_NOT_INSTALL' }
    __setSkillScanRunnerForTests(async (args) => {
      const target = args[1]
      const rec = verdicts[target.split(/[\\/]/).pop()!]
      writeFileSync(args[args.indexOf('--output') + 1], JSON.stringify({ risk_assessment: { score: 70, recommendation: rec }, issues: [{ severity: 'HIGH', category: 'Prompt Injection', pattern: 'Instruction Override' }, { severity: 'HIGH', category: 'YARA Match', pattern: "YARA rule 'x'" }] }))
      return { code: rec === 'DO_NOT_INSTALL' ? 1 : 0, missing: false }
    })
    try {
      await expect(guardInstalledSkills(dir, names)).rejects.toThrow(/«b»/)
      expect(existsSync(join(dir, 'b'))).toBe(false)
      expect(existsSync(join(dir, 'a', 'SKILL.md'))).toBe(true)
      verdicts.b = 'SAFE'
      expect(await guardInstalledSkills(dir, ['a'])).toEqual([expect.stringContaining('«a»')])
    } finally {
      __setSkillScanRunnerForTests(async () => ({ code: null, missing: true }))
    }
  })

  it('instalación automática (estricta): solo se queda la que SkillSpector da por segura', async () => {
    const dir = tmp()
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree: ['skills/a/SKILL.md', 'skills/b/SKILL.md', 'skills/c/SKILL.md'].map((path) => ({ path, type: 'blob' })) },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/a/SKILL.md': SKILL('a'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/b/SKILL.md': SKILL('b'),
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/c/SKILL.md': SKILL('c')
    })
    await installSkillsFromUrl(dir, 'https://github.com/acme/kit')
    const verdicts: Record<string, string> = { a: 'SAFE', b: 'CAUTION' }
    __setSkillScanRunnerForTests(async (args) => {
      const target = args[1]
      const rec = verdicts[target.split(/[\\/]/).pop()!]
      // Sin veredicto para «c»: como si SkillSpector no estuviera en el equipo.
      if (!rec) return { code: null, missing: true }
      writeFileSync(args[args.indexOf('--output') + 1], JSON.stringify({ risk_assessment: { score: 40, recommendation: rec }, issues: [{ severity: 'MEDIUM', category: 'Data Exfiltration', pattern: 'Network call' }] }))
      return { code: 0, missing: false }
    })
    try {
      expect(await guardInstalledSkills(dir, ['a'], true)).toEqual([])
      expect(existsSync(join(dir, 'a', 'SKILL.md'))).toBe(true)
      await expect(guardInstalledSkills(dir, ['b'], true)).rejects.toThrow(/«b»/)
      expect(existsSync(join(dir, 'b'))).toBe(false)
      await expect(guardInstalledSkills(dir, ['c'], true)).rejects.toThrow(/no se pudo revisar/)
      expect(existsSync(join(dir, 'c'))).toBe(false)
    } finally {
      __setSkillScanRunnerForTests(async () => ({ code: null, missing: true }))
    }
  })

  it('quitar solo borra dentro de la carpeta de habilidades', () => {
    const dir = tmp()
    expect(() => removeSkillFiles(dir, join(dir, '..', 'otra', 'SKILL.md'))).toThrow()
  })
})

describe('habilidades de vídeo', () => {
  it('reconoce lo que es de vídeo y lo que no', async () => {
    const { isVideoExtension } = await import('@shared/videoExtensions')
    expect(isVideoExtension('hyperframes', 'Make videos from HTML')).toBe(true)
    expect(isVideoExtension('montaje', 'Edita vídeos con ffmpeg')).toBe(true)
    expect(isVideoExtension('pdf', 'Rellena formularios PDF')).toBe(false)
    expect(isVideoExtension('docs', 'Writes documentation')).toBe(false)
  })

  it('al instalarla, la de vídeo pasa a habilidades/video y sale marcada', async () => {
    const { initSkills } = await import('./skills')
    const { installCatalogSkill, installedSkills, removeSkill } = await import('./catalog')
    const ws = tmp()
    initSkills(ws)
    fakeWeb({
      'https://api.github.com/repos/acme/kit/git/trees/HEAD?recursive=1': { tree: [{ path: 'skills/clips/SKILL.md', type: 'blob' }, { path: 'skills/pdf/SKILL.md', type: 'blob' }] },
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/clips/SKILL.md': '---\nname: clips\ndescription: Make short videos\n---\n# clips\n',
      'https://raw.githubusercontent.com/acme/kit/HEAD/skills/pdf/SKILL.md': SKILL('pdf')
    })
    await installCatalogSkill('acme/kit', 'clips')
    await installCatalogSkill('acme/kit', 'pdf')
    expect(existsSync(join(ws, 'habilidades', 'video', 'clips', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(ws, 'habilidades', 'pdf', 'SKILL.md'))).toBe(true)
    expect(installedSkills()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'clips', video: true }), expect.objectContaining({ name: 'pdf' })]))
    expect(installedSkills().find((x) => x.name === 'pdf')?.video).toBeUndefined()
    removeSkill('clips')
    expect(existsSync(join(ws, 'habilidades', 'video', 'clips'))).toBe(false)
  })
})

describe('destacados del 17 nov', () => {
  it('trae Chrome DevTools y Stitch entre los servidores, con su orden o su clave', () => {
    const devtools = FEATURED_MCP.find((m) => m.install?.id === 'chrome-devtools')
    expect(devtools?.install?.args).toEqual(['-y', 'chrome-devtools-mcp@latest', '--headless', '--isolated'])
    const stitch = FEATURED_MCP.find((m) => m.install?.id === 'stitch')
    expect(stitch?.install?.url).toBe('https://stitch.googleapis.com/mcp')
    expect(stitch?.keys.map((k) => k.name)).toEqual(['X-Goog-Api-Key'])
  })

  it('trae las cinco habilidades nuevas, todas de fuentes de confianza', () => {
    const nuevas = ['GoogleChrome/modern-web-guidance', 'addyosmani/agent-skills', 'alibaba/open-code-review', 'vercel-labs/agent-browser', 'google-labs-code/stitch-skills']
    for (const src of nuevas) {
      expect(FEATURED_SKILLS.some((s) => s.source === src)).toBe(true)
      expect(TRUSTED_SKILL_SOURCES).toContain(src.toLowerCase())
    }
    // De Open Code Review solo el modo que usa la cuenta del agente (el otro pide clave de API).
    expect(FEATURED_SKILLS.find((s) => s.source === 'alibaba/open-code-review')?.skillId).toBe('open-code-review-delegate')
  })
})

describe('destacados del 18 nov', () => {
  it('trae Scrapling, changedetection.io y PaddleOCR entre los servidores, con su orden o su clave', () => {
    const scrapling = FEATURED_MCP.find((m) => m.install?.id === 'scrapling')
    expect(scrapling?.install?.command).toBe('uvx')
    expect(scrapling?.install?.args).toEqual(['--from', 'scrapling[ai]', 'scrapling', 'mcp'])
    expect(scrapling?.keys).toEqual([])
    const watch = FEATURED_MCP.find((m) => m.install?.id === 'changedetection')
    expect(watch?.install?.url).toBe('http://localhost:5000/mcp/v1')
    expect(watch?.keys.map((k) => k.name)).toEqual(['x-api-key'])
    const ocr = FEATURED_MCP.find((m) => m.install?.id === 'paddleocr')
    expect(ocr?.install?.args).toEqual(['--from', 'paddleocr-mcp[local-cpu]', 'paddleocr_mcp'])
    expect(ocr?.install?.env).toEqual({ PADDLEOCR_MCP_MODEL: 'PP-OCRv5', PADDLEOCR_MCP_PPOCR_SOURCE: 'local' })
  })

  it('las habilidades de Scrapling son de fuentes de confianza y salen de su carpeta', () => {
    const scrapling = FEATURED_SKILLS.find((s) => s.source === 'D4Vinci/Scrapling')
    expect(scrapling?.md).toBe('agent-skill/Scrapling-Skill/SKILL.md')
    expect(Object.values(scrapling?.extra ?? {})).toEqual(['references', 'examples'])
    for (const src of ['d4vinci/scrapling']) expect(TRUSTED_SKILL_SOURCES).toContain(src)
  })
})

describe('destacados del 26 nov (reel de duncanrogoff)', () => {
  it('trae Browser Use y agentmemory entre los servidores, sin clave y con la versión fija', () => {
    const bu = FEATURED_MCP.find((m) => m.install?.id === 'browser-use')
    expect(bu?.install?.command).toBe('uvx')
    expect(bu?.install?.args).toEqual(['--from', 'browser-use==1.0.8', 'browser-use', '--cli-mcp'])
    expect(bu?.install?.env).toEqual({ ANONYMIZED_TELEMETRY: 'false' })
    expect(bu?.keys).toEqual([])
    const mem = FEATURED_MCP.find((m) => m.install?.id === 'agentmemory')
    expect(mem?.install?.command).toBe('npx')
    expect(mem?.install?.args).toEqual(['-y', '@agentmemory/mcp@0.9.33'])
    expect(mem?.keys).toEqual([])
    for (const m of [bu, mem]) expect(m?.needsEdit).toBe(false)
  })

  it('las 17 habilidades de agentmemory salen de su carpeta y las tres fuentes son de confianza', () => {
    const sk = FEATURED_SKILLS.find((s) => s.source === 'rohitg00/agentmemory')
    expect(sk?.skillId).toBe('')
    expect(sk?.folder).toBe('plugin/skills')
    for (const src of ['rohitg00/agentmemory', 'mukul975/anthropic-cybersecurity-skills', 'k-dense-ai/scientific-agent-skills']) expect(TRUSTED_SKILL_SOURCES).toContain(src)
    expect(parseGithubUrl(`https://github.com/rohitg00/agentmemory/tree/HEAD/${sk!.folder}`)).toEqual({ repo: 'rohitg00/agentmemory', ref: 'HEAD', path: 'plugin/skills' })
  })
})

describe('lista Awesome MCP Servers', () => {
  const MD = [
    '### 🔗 <a name="aggregators"></a>Aggregators',
    '- [1mcp/agent](https://github.com/1mcp-app/agent) 📇 ☁ 🏠 🍎 🪟 🐧 - Aggregates multiple MCP servers into one unified server.',
    '- [tadas-github/a2asearch-mcp](https://github.com/tadas-github/a2asearch-mcp) [![tadas-github/a2asearch-mcp MCP server](https://glama.ai/mcp/servers/x/badge)](https://glama.ai/mcp/servers/x) 📇 ☁ - Search a directory of agents.',
    '- [notion/notion-mcp](https://github.com/makenotion/notion-mcp-server) 🎖️ 📇 ☁ - Official Notion pages and databases.',
    '- [otro/notion-lite](https://github.com/otro/notion-lite) 🐍 🏠 - Read Notion exports offline.',
    '- [mal](javascript:alert(1)) - nada',
    '- [sin/descripcion](https://github.com/sin/descripcion) 📇',
    '* [Bitbucket](https://bitbucket.org/) cosa sin guion'
  ].join('\n')

  it('lee nombre, enlace, si es remoto y la descripción; ignora insignias y líneas raras', () => {
    const list = parseAwesomeMcp(MD)
    expect(list.map((e) => e.name)).toEqual(['1mcp/agent', 'tadas-github/a2asearch-mcp', 'notion/notion-mcp', 'otro/notion-lite'])
    expect(list[0]).toMatchObject({ url: 'https://github.com/1mcp-app/agent', cloud: false, official: false, description: 'Aggregates multiple MCP servers into one unified server.' })
    expect(list[1]).toMatchObject({ cloud: true, description: 'Search a directory of agents.' })
    expect(list[2].official).toBe(true)
  })

  it('filtra por todas las palabras y pone primero las oficiales', () => {
    const list = parseAwesomeMcp(MD)
    expect(matchAwesome(list, 'notion').map((e) => e.name)).toEqual(['notion/notion-mcp', 'otro/notion-lite'])
    expect(matchAwesome(list, 'notion offline').map((e) => e.name)).toEqual(['otro/notion-lite'])
    expect(matchAwesome(list, '')).toEqual([])
  })

  it('al buscar, salen detrás del registro, sin repetir los que el registro ya trae y sin botón de instalar', async () => {
    fakeWeb({
      'https://registry.modelcontextprotocol.io/v0/servers*': {
        servers: [{ server: { name: 'com.notion/mcp', repository: { url: 'https://github.com/makenotion/notion-mcp-server' }, remotes: [{ type: 'streamable-http', url: 'https://mcp.notion.com/mcp' }] } }]
      },
      [AWESOME_MCP_LIST]: MD
    })
    const r = await searchMcpCatalog('notion')
    expect(r.items.map((x) => x.name)).toEqual(['com.notion/mcp', 'otro/notion-lite'])
    const extra = r.items[1]
    expect(extra).toMatchObject({ from: 'awesome', install: null, verified: false, repo: 'https://github.com/otro/notion-lite', kind: 'stdio' })
    expect(extra.unsupported).toContain('Awesome MCP Servers')
    // La página siguiente es solo del registro.
    const more = await searchMcpCatalog('notion', 'c2')
    expect(more.items.every((x) => !x.from)).toBe(true)
  })

  it('si el registro falla pero la lista responde, enseña los de la lista', async () => {
    fakeWeb({ [AWESOME_MCP_LIST]: MD })
    const r = await searchMcpCatalog('aggregates')
    expect(r.items.map((x) => x.name)).toEqual(['1mcp/agent'])
  })
})

describe('repoStars', () => {
  it('pide las estrellas de cada repositorio válido una vez y deja fuera lo que falla', async () => {
    const asked: string[] = []
    __setFetchForTests((async (url: string) => {
      asked.push(url)
      if (url.endsWith('/rota/repo')) return new Response('no', { status: 500 })
      return new Response(JSON.stringify({ stargazers_count: 42, pushed_at: '2026-12-01T10:00:00Z', topics: ['agents', 'testing'] }), { status: 200 })
    }) as typeof fetch)
    try {
      const out = await repoStars(['obra/superpowers', 'Obra/Superpowers', 'rota/repo', '../mal', 7])
      expect(out).toEqual({ 'obra/superpowers': 42 })
      expect(asked).toHaveLength(2)
      await repoStars(['obra/superpowers'])
      expect(asked).toHaveLength(2)
      expect(await repoInfo(['obra/superpowers'])).toEqual({ 'obra/superpowers': { stars: 42, pushedAt: Date.parse('2026-12-01T10:00:00Z'), topics: ['agents', 'testing'] } })
      expect(asked).toHaveLength(2)
    } finally {
      __setFetchForTests(null)
    }
  })
})

describe('Google Colab (15 dic 2026)', () => {
  it('es la orden oficial con uvx, sin claves, y su texto no la vende como GPU gratis', () => {
    const colab = FEATURED_MCP.find((m) => m.install?.id === 'colab')
    expect(colab?.install?.command).toBe('uvx')
    expect(colab?.install?.args).toEqual(['git+https://github.com/googlecolab/colab-mcp'])
    expect(colab?.keys).toEqual([])
    expect(colab?.needsEdit).toBe(false)
    expect(colab?.description).toContain('no es GPU gratis')
    expect(colab?.description).toContain('apágala al terminar')
  })

  it('sale en el escritorio y no en kywai Cloud', async () => {
    const ids = async (): Promise<string[]> => (await mcpCatalog('')).items.map((m) => m.install?.id ?? '')
    vi.stubEnv('KYWAI_CLOUD', '')
    expect(await ids()).toContain('colab')
    vi.stubEnv('KYWAI_CLOUD', '1')
    expect(await ids()).not.toContain('colab')
    vi.unstubAllEnvs()
  })
})
