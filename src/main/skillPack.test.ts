// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { __setFetchForTests } from './plugins'
import { __setSkillScanRunnerForTests } from './skillScan'
import { initSkills, listSkills, packSkills, readSkill, relevantSkills, searchSkills, skillPromptLines, skillsDir } from './skills'
import { installPackSource, PACK_FOLDER, PACK_SOURCES, planAgents, planSource, removePackSkill, removeSkillPack, restoreSkillPack, seedSkillPack, skillPackStatus, sourceFolder, type PackSource } from './skillPack'

/** Un .tar.gz como los de codeload.github.com: todo dentro de «repo-sha/». */
function tgz(files: Record<string, string>): Buffer {
  const blocks: Buffer[] = []
  const header = (name: string, size: number): Buffer => {
    const h = Buffer.alloc(512)
    h.write(name, 0, 'utf8')
    h.write('0000644\0', 100)
    h.write('0000000\0', 108)
    h.write('0000000\0', 116)
    h.write(`${size.toString(8).padStart(11, '0')}\0`, 124)
    h.write('00000000000\0', 136)
    h.write('0', 156)
    h.write('ustar\0', 257)
    h.write('00', 263)
    h.fill(' ', 148, 156)
    let sum = 0
    for (const b of h) sum += b
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148)
    return h
  }
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text)
    blocks.push(header(`repo-abc/${name}`, data.length), Buffer.concat([data, Buffer.alloc((512 - (data.length % 512)) % 512)]))
  }
  blocks.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(blocks))
}

const SKILL = (name: string, description = `hace ${name}`): string => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n\nPasos de ${name}.\n`
const asMap = (files: Record<string, string>): Map<string, Buffer> => new Map(Object.entries(files).map(([k, v]) => [k, Buffer.from(v)]))

const SUPER: PackSource = { source: 'acme/super', label: 'Super', what: 'planificar y depurar' }
const VIDEO: PackSource = { source: 'acme/frames', label: 'Frames', what: 'vídeos con HTML' }
const BROKEN: PackSource = { source: 'acme/roto', label: 'Roto', what: 'no existe' }

let ws = ''
let web: Record<string, Buffer> = {}
let calls: string[] = []

beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), 'kywai-pack-'))
  initSkills(ws)
  __setSkillScanRunnerForTests(async () => ({ code: null, missing: true }))
  calls = []
  web = {
    'https://codeload.github.com/acme/super/tar.gz/HEAD': tgz({
      'skills/writing-plans/SKILL.md': SKILL('writing-plans', 'Write implementation plans before coding'),
      'skills/writing-plans/plantilla.md': 'plantilla',
      'skills/systematic-debugging/SKILL.md': SKILL('systematic-debugging', 'Debug any bug methodically, finding the root cause'),
      'tests/fixture/SKILL.md': SKILL('de-prueba'),
      'README.md': '# super'
    }),
    'https://codeload.github.com/acme/frames/tar.gz/HEAD': tgz({ 'skills/hyperframes/SKILL.md': SKILL('hyperframes', 'Create videos from HTML with HyperFrames') })
  }
  __setFetchForTests((async (input: string | URL) => {
    const url = String(input)
    calls.push(url)
    const body = web[url]
    return body ? new Response(body, { status: 200 }) : new Response('no', { status: 404 })
  }) as typeof fetch)
})

afterEach(() => {
  __setFetchForTests(null)
  __setSkillScanRunnerForTests(null)
  rmSync(ws, { recursive: true, force: true })
})

describe('paquete «kywai default skills»', () => {
  it('saca las habilidades de cada fuente: sin las de pruebas, sin las de dentro de otra y sin repetir nombre', () => {
    const plan = planSource({ source: 'anthropics/knowledge-work-plugins', label: 'KW', what: '' }, asMap({
      'sales/skills/research/SKILL.md': SKILL('research'),
      'sales/skills/research/inner/SKILL.md': SKILL('dentro'),
      'legal/skills/research/SKILL.md': SKILL('research'),
      'node_modules/x/SKILL.md': SKILL('x')
    }))
    expect(plan.map((p) => p.name)).toEqual(['research', 'sales-research'])
    expect([...plan[1].files.keys()].sort()).toEqual(['SKILL.md', 'inner/SKILL.md'])
    expect(planSource({ ...SUPER, only: ['impeccable'] }, asMap({ 'a/impeccable/SKILL.md': SKILL('impeccable'), 'a/otra/SKILL.md': SKILL('otra') })).map((p) => p.name)).toEqual(['impeccable'])
    const md = planSource({ ...SUPER, md: 'g/skill.md', extra: { 'g/refs': 'references' } }, asMap({ 'g/skill.md': SKILL('graphify'), 'g/refs/a.md': 'a' }))
    expect(md).toHaveLength(1)
    expect([...md[0].files.keys()].sort()).toEqual(['SKILL.md', 'references/a.md'])
    // Una en la raíz lleva sus carpetas (menos pruebas y ocultas); con «only», las copias repetidas no se duplican.
    const root = planSource(SUPER, asMap({ 'SKILL.md': SKILL('stop-slop'), 'references/phrases.md': 'p', 'tests/x.md': 'x', '.github/ci.yml': 'c' }))
    expect([...root[0].files.keys()].sort()).toEqual(['SKILL.md', 'references/phrases.md'])
    expect(planSource({ ...SUPER, only: ['ui'] }, asMap({ '.claude/skills/ui/SKILL.md': SKILL('ui'), 'src/ui/SKILL.md': SKILL('ui') })).map((p) => p.name)).toEqual(['ui'])
  })

  it('«subdomains» deja solo las habilidades de esos temas (sin guiones ni mayúsculas) y «max» sube el tope', () => {
    const sk = (name: string, sub: string): string => `---\nname: ${name}\ndescription: d\nsubdomain: ${sub}\n---\n# ${name}`
    const files = asMap({
      'skills/auditando-xss/SKILL.md': sk('auditando-xss', 'web-application-security'),
      'skills/escaneando-imagenes/SKILL.md': sk('escaneando-imagenes', 'Container Security'),
      'skills/volcado-de-memoria/SKILL.md': sk('volcado-de-memoria', 'digital-forensics'),
      'skills/sin-tema/SKILL.md': SKILL('sin-tema')
    })
    const only = planSource({ ...SUPER, subdomains: ['web-application-security', 'container-security'] }, files)
    expect(only.map((x) => x.name)).toEqual(['auditando-xss', 'escaneando-imagenes'])
    expect(planSource(SUPER, files)).toHaveLength(4)
    const many: Record<string, string> = {}
    for (let i = 0; i < 160; i++) many[`skills/s${String(i).padStart(3, '0')}/SKILL.md`] = SKILL(`s${String(i).padStart(3, '0')}`)
    expect(planSource(SUPER, asMap(many))).toHaveLength(150)
    expect(planSource({ ...SUPER, max: 250 }, asMap(many))).toHaveLength(160)
  })

  it('trae Cybersecurity Skills solo con los temas de defensa del código, y Scientific Skills sin quedarse en 150', () => {
    const cyber = PACK_SOURCES.find((x) => x.source === 'mukul975/Anthropic-Cybersecurity-Skills')
    expect(cyber?.folder).toBe('skills')
    expect(cyber?.subdomains).toEqual(expect.arrayContaining(['web-application-security', 'api-security', 'devsecops', 'supply-chain-security']))
    // Nada de ataque, malware, forense ni control industrial.
    for (const fuera of ['red-teaming', 'malware-analysis', 'digital-forensics', 'ot-ics-security', 'penetration-testing']) expect(cyber?.subdomains).not.toContain(fuera)
    expect(PACK_SOURCES.find((x) => x.source === 'K-Dense-AI/scientific-agent-skills')?.max).toBeGreaterThan(150)
  })

  it('trae todo lo que hemos ido poniendo en kywai, sin Remotion ni Ponytail, y cada fuente una sola vez', () => {
    const src = PACK_SOURCES.map((p) => p.source.toLowerCase())
    for (const s of ['obra/superpowers', 'pbakaus/impeccable', 'nutlope/hallmark', 'morluto/rea', 'cloudflare/security-audit-skill', 'anthropics/knowledge-work-plugins', 'heygen-com/hyperframes', 'earthtojake/text-to-cad', 'kalil0321/reverse-api-engineer', 'mattpocock/skills', 'hardikpandya/stop-slop', 'heydamir/unslop'])
      expect(src).toContain(s)
    expect(src.some((s) => s.includes('remotion') || s.includes('remocn') || s.includes('ponytail'))).toBe(false)
    expect(new Set(src).size).toBe(src.length)
    for (const p of PACK_SOURCES) expect(p.what.length).toBeGreaterThan(5)
  })

  it('Unslop (CC BY 4.0) entra entera desde su carpeta «skills», sin los ejemplos ni las pruebas del repositorio, y con su atribución', () => {
    const un = PACK_SOURCES.find((x) => x.source === 'heydamir/unslop')!
    expect(un.label).toBe('Unslop')
    expect(un.what).toMatch(/Damir Sokolovsky/)
    expect(un.what).toMatch(/CC BY 4\.0/)
    const plan = planSource(un, asMap({
      'skills/unslop/SKILL.md': SKILL('unslop', 'Turns vibecoded UI into a designed interface'),
      'skills/unslop/references/signs.md': '# signs',
      'skills/unslop/scripts/snapshot.mjs': '// snapshot',
      'examples/dashboard.html': '<html></html>',
      'test/story.test.mjs': '// test',
      'LICENSE': 'CC BY 4.0'
    }))
    expect(plan.map((x) => x.name)).toEqual(['unslop'])
    expect([...plan[0].files.keys()].sort()).toEqual(['SKILL.md', 'references/signs.md', 'scripts/snapshot.mjs'])
  })

  it('«exclude» deja fuera las habilidades que dependen de lo que kywai no trae', () => {
    const files = asMap({ 'skills/tdd-workflow/SKILL.md': SKILL('tdd-workflow'), 'skills/gateguard/SKILL.md': SKILL('gateguard'), 'skills/security-bounty-hunter/SKILL.md': SKILL('security-bounty-hunter') })
    expect(planSource({ ...SUPER, exclude: ['gateguard', 'security-bounty-hunter'] }, files).map((x) => x.name)).toEqual(['tdd-workflow'])
    expect(planSource(SUPER, files)).toHaveLength(3)
  })

  it('los subagentes elegidos pasan a ser habilidades «agente-…» con solo name y description', () => {
    const src: PackSource = { ...SUPER, label: 'ECC', agents: { folder: 'agents', prefix: 'agente-', only: ['code-reviewer', 'planner'] } }
    const agent = (name: string, extra = ''): string => `---\nname: ${name}\ndescription: "Revisa ${name}.\n  Úsalo al terminar."\ntools: Read, Grep\nmodel: sonnet\n${extra}---\n\nEres ${name}.\n`
    const plan = planAgents(src, asMap({
      'code-reviewer.md': `---\nname: code-reviewer\ndescription: Revisa código con ojo crítico\ntools: Read, Grep\nmodel: sonnet\n---\n\nEres un revisor.\n\n## Proceso\n1. Mira el diff.\n`,
      'planner.md': agent('planner'),
      'rust-reviewer.md': agent('rust-reviewer'),
      'README.md': '# agentes',
      'sub/planner.md': agent('planner')
    }))
    expect(plan.map((x) => x.name)).toEqual(['agente-code-reviewer', 'agente-planner'])
    const md = plan[0].files.get('SKILL.md')!.toString('utf8')
    expect(md.startsWith('---\nname: agente-code-reviewer\ndescription: Revisa código con ojo crítico\n---\n')).toBe(true)
    expect(md).toContain('perfil de un subagente de ECC')
    expect(md).toContain('## Proceso')
    expect(md).not.toMatch(/tools:|model:/)
    expect(planAgents(SUPER, asMap({ 'planner.md': agent('planner') }))).toEqual([])
  })

  it('una fuente con subagentes se baja una sola vez y deja las habilidades y los perfiles', async () => {
    const ecc: PackSource = { source: 'acme/ecc', label: 'ECC', what: 'ingeniería con agentes', folder: 'skills', exclude: ['gateguard'], agents: { folder: 'agents', prefix: 'agente-', only: ['planner'] } }
    web['https://codeload.github.com/acme/ecc/tar.gz/HEAD'] = tgz({
      'skills/tdd-workflow/SKILL.md': SKILL('tdd-workflow', 'Test-driven development workflow'),
      'skills/gateguard/SKILL.md': SKILL('gateguard'),
      'agents/planner.md': '---\nname: planner\ndescription: Plans features before coding\ntools: Read\n---\n\nEres el planificador.\n',
      'agents/otro.md': '---\nname: otro\ndescription: no entra\n---\n\notro\n',
      'README.md': '# ecc'
    })
    expect(await seedSkillPack(skillsDir(), [ecc])).toEqual(['acme/ecc'])
    expect(calls.filter((u) => u.includes('acme/ecc'))).toHaveLength(1)
    expect(packSkills().map((x) => x.name).sort()).toEqual(['agente-planner', 'tdd-workflow'])
    expect(readSkill('agente-planner')?.text).toContain('Eres el planificador')
    // Quitar un perfil: no vuelve al ponerlo al día.
    removePackSkill(skillsDir(), 'acme/ecc', 'agente-planner')
    restoreSkillPack(skillsDir(), false, [ecc])
    await seedSkillPack(skillsDir(), [ecc])
    expect(packSkills().map((x) => x.name)).toEqual(['tdd-workflow'])
  })

  it('trae ECC (sin lo que depende de sus ganchos ni lo de ataque) y Watch, ambos MIT', () => {
    const ecc = PACK_SOURCES.find((x) => x.source === 'affaan-m/ECC')
    expect(ecc?.folder).toBe('skills')
    expect(ecc?.max).toBeGreaterThanOrEqual(300)
    for (const fuera of ['gateguard', 'hookify-rules', 'configure-ecc', 'continuous-learning-v2', 'security-bounty-hunter', 'osint-investigation']) expect(ecc?.exclude).toContain(fuera)
    expect(ecc?.exclude).not.toContain('tdd-workflow')
    expect(ecc?.agents?.prefix).toBe('agente-')
    expect(ecc?.agents?.only).toEqual(expect.arrayContaining(['planner', 'code-reviewer', 'security-reviewer', 'tdd-guide']))
    expect(PACK_SOURCES.find((x) => x.source === 'bradautomates/claude-video')?.only).toEqual(['watch'])
  })

  it('se pone solo, una vez por fuente; la que falla se reintenta al día siguiente', async () => {
    const now = Date.parse('2026-11-20T06:00:00Z')
    expect(await seedSkillPack(skillsDir(), [SUPER, VIDEO, BROKEN], now)).toEqual(['acme/super', 'acme/frames'])
    const dir = join(skillsDir(), PACK_FOLDER, sourceFolder('acme/super'))
    expect(readFileSync(join(dir, 'writing-plans', 'plantilla.md'), 'utf8')).toBe('plantilla')
    expect(existsSync(join(dir, 'de-prueba'))).toBe(false)
    calls = []
    expect(await seedSkillPack(skillsDir(), [SUPER, VIDEO, BROKEN], now + 60_000)).toEqual([])
    expect(calls).toEqual([])
    await seedSkillPack(skillsDir(), [SUPER, VIDEO, BROKEN], now + 25 * 3600_000)
    expect(calls).toEqual(['https://codeload.github.com/acme/roto/tar.gz/HEAD'])
  })

  it('con commit fijo baja ese, vuelve a poner lo que tenía otra versión y, si la descarga falla, deja lo que había', async () => {
    const now = Date.parse('2026-12-29T10:00:00Z')
    const uno = 'a'.repeat(40)
    const dos = 'b'.repeat(40)
    const url = (sha: string): string => `https://codeload.github.com/acme/super/tar.gz/${sha}`
    // Un equipo de antes, con lo último que había.
    await seedSkillPack(skillsDir(), [SUPER], now)
    removePackSkill(skillsDir(), 'acme/super', 'writing-plans')
    const hay = (n: string): boolean => existsSync(join(skillsDir(), PACK_FOLDER, sourceFolder('acme/super'), n, 'SKILL.md'))
    const fija: PackSource = { ...SUPER, folder: 'skills', ref: uno }
    calls = []
    expect(await seedSkillPack(skillsDir(), [fija], now)).toEqual([])
    expect(calls).toEqual([url(uno)])
    expect(hay('systematic-debugging')).toBe(true)
    // Al día siguiente ya se puede bajar: sale la vieja, entra la fija y no vuelve la que quitó el usuario.
    web[url(uno)] = tgz({ 'skills/auditar/SKILL.md': SKILL('auditar'), 'skills/writing-plans/SKILL.md': SKILL('writing-plans'), 'bench/copia/SKILL.md': SKILL('auditar') })
    expect(await seedSkillPack(skillsDir(), [fija], now + 25 * 3600_000)).toEqual(['acme/super'])
    expect([hay('auditar'), hay('systematic-debugging'), hay('writing-plans')]).toEqual([true, false, false])
    calls = []
    expect(await seedSkillPack(skillsDir(), [fija], now + 26 * 3600_000)).toEqual([])
    expect(calls).toEqual([])
    web[url(dos)] = tgz({ 'skills/auditar/SKILL.md': SKILL('auditar', 'la nueva') })
    expect(await seedSkillPack(skillsDir(), [{ ...fija, ref: dos }], now + 27 * 3600_000)).toEqual(['acme/super'])
  })

  it('las versiones fijas son commits enteros, y la auditoría de seguridad no coge las copias de laboratorio', () => {
    const fijas = PACK_SOURCES.filter((p) => p.ref)
    expect(fijas.map((p) => p.source)).toEqual(['cloudflare/security-audit-skill', 'Leonxlnx/taste-skill', 'tt-a1i/archify'])
    for (const p of fijas) expect(p.ref).toMatch(/^[0-9a-f]{40}$/)
    expect(PACK_SOURCES.find((p) => p.source === 'cloudflare/security-audit-skill')?.folder).toBe('skills')
  })

  it('«maxFiles» sube el tope de archivos de una habilidad', () => {
    const files: Record<string, string> = { 'SKILL.md': SKILL('grande') }
    for (let i = 0; i < 500; i++) files[`lib/${i}.mjs`] = 'x'
    expect(planSource(SUPER, asMap(files))[0].files.size).toBe(400)
    expect(planSource({ ...SUPER, maxFiles: 1000 }, asMap(files))[0].files.size).toBe(501)
  })

  it('cuenta las que el escáner no llegó a revisar', async () => {
    expect((await installPackSource(skillsDir(), VIDEO)).unscanned).toEqual(['hyperframes'])
  })

  it('cuesta poco en el encargo: una línea por tema y entera solo la que encaja', async () => {
    await seedSkillPack(skillsDir(), [SUPER, VIDEO])
    // No se cuentan como «tuyas» ni salen una a una.
    expect(listSkills().map((s) => s.name)).not.toContain('writing-plans')
    const lines = skillPromptLines(true).join('\n')
    expect(lines).toContain('kywai default skills')
    expect(lines).toContain('- Super (2): planificar y depurar')
    expect(lines).not.toContain('systematic-debugging')
    expect(lines).toContain('«leer_habilidad»')
    // Las de vídeo van al guion de los vídeos, no a las tareas normales.
    expect(lines).not.toContain('Frames')
    expect(relevantSkills('Usa systematic-debugging para este fallo').map((s) => s.name)).toEqual(['systematic-debugging'])
    // Por coincidir palabras sueltas de la descripción no llega entera (serían cientos candidatas).
    expect(relevantSkills('find the root cause of any bug methodically').map((s) => s.name)).toEqual([])
    expect(searchSkills('debug bug').map((s) => s.name)).toContain('systematic-debugging')
    expect(readSkill('writing-plans')?.text).toContain('Pasos de writing-plans')
    expect(packSkills().find((s) => s.name === 'writing-plans')?.pack).toBe('Super')
  })

  it('lo que quitas no vuelve; el paquete entero se quita y se vuelve a poner', async () => {
    await seedSkillPack(skillsDir(), [SUPER])
    let st = removePackSkill(skillsDir(), 'acme/super', 'writing-plans')
    expect(st.removed).toBe(1)
    expect(packSkills().map((s) => s.name)).toEqual(['systematic-debugging'])
    expect(() => removePackSkill(skillsDir(), 'acme/otra', 'x')).toThrow()
    // Al ponerlo al día no vuelve la que quitaste.
    restoreSkillPack(skillsDir(), false, [SUPER])
    await seedSkillPack(skillsDir(), [SUPER])
    expect(packSkills().map((s) => s.name)).toEqual(['systematic-debugging'])
    st = removeSkillPack(skillsDir())
    expect(st.off).toBe(true)
    expect(existsSync(join(skillsDir(), PACK_FOLDER))).toBe(false)
    expect(await seedSkillPack(skillsDir(), [SUPER])).toEqual([])
    expect(packSkills()).toEqual([])
    // «Volver a ponerlo» con todo, también las que quitaste.
    st = restoreSkillPack(skillsDir(), true, [SUPER])
    expect(st.off).toBe(false)
    await seedSkillPack(skillsDir(), [SUPER])
    expect(packSkills().map((s) => s.name).sort()).toEqual(['systematic-debugging', 'writing-plans'])
    expect(skillPackStatus(skillsDir()).sources.map((x) => x.source)).toContain('acme/super')
  })
})
