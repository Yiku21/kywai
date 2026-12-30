import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { packRoot, sourceFolder } from './skillPack'
import { ATTACKS, SECURITY_SOURCE, attackList, latestSecurityReport, parseSecurityRequest, securityAuditPrompt, securityPaths, securityRefutePrompt, securitySecondPassPrompt, securitySkillFile, securityStamp, securitySurfaces } from './securityAudit'

describe('/seguridad', () => {
  it('reconoce la orden y sus otros nombres', () => {
    expect(parseSecurityRequest('/seguridad')).toEqual({ note: '', quick: false })
    expect(parseSecurityRequest('/auditoria la API de pagos')).toEqual({ note: 'la API de pagos', quick: false })
    expect(parseSecurityRequest('/Security src/main')).toEqual({ note: 'src/main', quick: false })
    expect(parseSecurityRequest('/seguridad rápida')).toEqual({ note: '', quick: true })
    expect(parseSecurityRequest('/seguridad rapida la API')).toEqual({ note: 'la API', quick: true })
    expect(parseSecurityRequest('/seguridad rapidamente')).toEqual({ note: 'rapidamente', quick: false })
    expect(parseSecurityRequest('revisa la seguridad')).toBeNull()
    expect(parseSecurityRequest('/seguridades')).toBeNull()
  })

  it('encuentra la habilidad de Cloudflare en el paquete si está', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seg-'))
    expect(securitySkillFile(dir)).toBeNull()
    const skill = join(packRoot(dir), sourceFolder(SECURITY_SOURCE), 'security-audit')
    mkdirSync(skill, { recursive: true })
    writeFileSync(join(skill, 'SKILL.md'), '# security-audit')
    expect(securitySkillFile(dir)).toBe(join(skill, 'SKILL.md'))
  })

  it('cada auditoría va a sus propios archivos', () => {
    const stamp = securityStamp(new Date(2026, 10, 21, 18, 5))
    expect(stamp).toBe('2026-11-21-1805')
    expect(securityPaths(stamp)).toMatchObject({ findings: 'seguridad/hallazgos-2026-11-21-1805.md', report: 'seguridad/informe-2026-11-21-1805.md' })
  })

  it('el auditor no cambia código y el revisor clasifica en tres grupos', () => {
    const a = securityAuditPrompt({ skillFile: '/h/SKILL.md', note: '', findings: 'seguridad/h.md', lang: '' })
    expect(a).toContain('/h/SKILL.md')
    expect(a).toContain('No cambies el código')
    expect(securityAuditPrompt({ skillFile: null, note: 'pagos', findings: 'seguridad/h.md', lang: '' })).toContain('Reconocimiento')
    const r = securityRefutePrompt({ auditor: 'Claude', findings: 'seguridad/h.md', report: 'seguridad/i.md', lang: '' })
    expect(r).toContain('## Confirmados')
    expect(r).toContain('## Por validar')
    expect(r).toContain('## Descartados')
    expect(r).toContain('No cambies el código')
  })

  it('la lista tiene los ataques de los vídeos, numerados por grupos', () => {
    expect(ATTACKS.filter((a) => a.group === 'colarse')).toHaveLength(15)
    expect(ATTACKS.filter((a) => a.group === 'factura')).toHaveLength(10)
    const list = attackList()
    expect(list).toContain('Para colarse:\n1. Entrar en /admin')
    expect(list).toContain('Para inflar la factura:\n16. Llamar a la IA')
    expect(list).toContain(`${ATTACKS.length}. Registro y aviso`)
    const a = securityAuditPrompt({ skillFile: null, note: '', findings: 'seguridad/h.md', lang: '' })
    expect(a).toContain('## Lista')
    expect(a).toContain('## Zonas revisadas')
    expect(a).toContain('Coste')
    expect(securityRefutePrompt({ auditor: 'Claude', findings: 'h', report: 'i', lang: '' })).toContain('## Lista de ataques')
  })

  it('dos pasadas: la segunda solo donde no llegó la primera, y parte del informe anterior', () => {
    const second = securitySecondPassPrompt({ skillFile: null, note: '', findings: 'seguridad/h.md', lang: '' })
    expect(second).toContain('SEGUNDA')
    expect(second).toContain('Zonas revisadas')
    expect(second).toContain('## Segunda pasada')
    const dir = mkdtempSync(join(tmpdir(), 'seg-'))
    expect(latestSecurityReport(dir)).toBeNull()
    mkdirSync(join(dir, 'seguridad'))
    for (const n of ['informe-2026-11-21-1805.md', 'informe-2026-11-24-0930.md', 'hallazgos-2026-11-25-1000.md', 'informe-viejo.md']) writeFileSync(join(dir, 'seguridad', n), '#')
    expect(latestSecurityReport(dir)).toBe('seguridad/informe-2026-11-24-0930.md')
    expect(securityAuditPrompt({ skillFile: null, note: '', findings: 'h', lang: '', previous: 'seguridad/informe-2026-11-24-0930.md' })).toContain('informe de una auditoría anterior: seguridad/informe-2026-11-24-0930.md')
    const quick = securityAuditPrompt({ skillFile: '/h/SKILL.md', note: '', findings: 'h', lang: '', quick: true })
    expect(quick).toContain('Revisión rápida')
    expect(quick).not.toContain('/h/SKILL.md')
    expect(quick).not.toContain('Zonas revisadas')
  })

  it('reconoce las partes delicadas del código que acaba de hacer el equipo', () => {
    expect(securitySurfaces([{ path: 'README.md', text: 'login con stripe' }])).toEqual([])
    expect(securitySurfaces([{ path: 'node_modules/x/index.js', text: 'stripe' }])).toEqual([])
    expect(
      securitySurfaces([
        { path: 'src/auth.ts', text: "import bcrypt from 'bcrypt'\nexport async function login() {}" },
        { path: 'api/pay.py', text: 'import stripe' },
        { path: 'app/chat.tsx', text: "import OpenAI from 'openai'" }
      ])
    ).toEqual(['login', 'pagos', 'ia'])
    expect(securitySurfaces([{ path: 'db.js', text: "const db = new sqlite3.Database('x')\napp.post('/subir', multer().single('f'))" }])).toEqual(['subidas', 'datos'])
  })

  it('una guía en Word o PDF que habla de pagos o bases de datos no es una app (22 dic 2026)', () => {
    const guide = 'from docx import Document\ntexto = "Inicia session, crea la tabla: SELECT * FROM posts, usa Ollama y revisa el precio"'
    expect(securitySurfaces([{ path: 'fuente/generar.py', text: guide }])).toEqual([])
    const dir = 'artifacts/guia-flujo-marketing/'
    const page = { path: `${dir}diagrama.html`, text: 'login, Stripe y Ollama' }
    expect(securitySurfaces([{ path: `${dir}guia.pdf`, text: '' }, page, { path: `${dir}fuente/pasos.py`, text: 'INSERT INTO posts' }])).toEqual([])
    // Una app con su PDF al lado sí se mira.
    expect(securitySurfaces([{ path: `${dir}guia.pdf`, text: '' }, page, { path: `${dir}server.js`, text: "require('stripe')" }])).toEqual(['login', 'pagos', 'ia'])
  })
})

describe('«/seguridad arreglar» y «/seguridad dependencias»', () => {
  it('entiende los dos modos', async () => {
    const { parseSecurityRequest } = await import('./securityAudit')
    expect(parseSecurityRequest('/seguridad arreglar')).toEqual({ note: '', quick: false, mode: 'fix' })
    expect(parseSecurityRequest('/seguridad arreglar H2 y H3')).toEqual({ note: 'H2 y H3', quick: false, mode: 'fix' })
    expect(parseSecurityRequest('/security deps')).toEqual({ note: '', quick: false, mode: 'deps' })
    expect(parseSecurityRequest('/seguridad dependencias de la web')).toEqual({ note: 'de la web', quick: false, mode: 'deps' })
  })

  it('los encargos piden re-escanear y no saltar versiones mayores', async () => {
    const m = await import('./securityAudit')
    const p = m.securityPaths('2026-12-07-0500')
    expect(p.recheck).toBe('seguridad/verificacion-2026-12-07-0500.md')
    expect(m.securityRecheckPrompt({ fixer: 'Claude', report: 'r.md', fixes: p.fixes, recheck: p.recheck, lang: '' })).toMatch(/Cerrados N · Siguen abiertos N · Fallos nuevos N/)
    expect(m.securityFixPrompt({ report: 'r.md', note: '', fixes: p.fixes, lang: '' })).toContain(p.fixes)
    expect(m.depsUpdatePrompt({ note: '', deps: p.deps, lang: '' })).toMatch(/Nada de saltos de versión mayor/)
    expect(m.depsUpdatePrompt({ note: '', deps: p.deps, lang: '' })).toMatch(/audit fix --force/)
    expect(m.depsCheckPrompt({ updater: 'Codex', deps: p.deps, lang: '' })).toMatch(/Crear PR/)
  })
})

describe('«/seguridad clonar»', () => {
  it('saca la web y lo que quieras mirar', async () => {
    const { parseSecurityRequest } = await import('./securityAudit')
    expect(parseSecurityRequest('/seguridad clonar https://tuapp.com')).toEqual({ note: '', quick: false, mode: 'clone', url: 'https://tuapp.com' })
    expect(parseSecurityRequest('/security clone https://app.test/precios, sobre todo los precios')).toEqual({ note: ', sobre todo los precios', quick: false, mode: 'clone', url: 'https://app.test/precios' })
    expect(parseSecurityRequest('/seguridad clonar')).toEqual({ note: '', quick: false, mode: 'clone', url: '' })
    expect(parseSecurityRequest('/seguridad clonación')).toEqual({ note: 'clonación', quick: false })
  })

  it('el de fuera no lee el código y solo lee; el informe pasa la lista anti-copia', async () => {
    const m = await import('./securityAudit')
    const p = m.securityPaths('2026-12-20-0400')
    expect(p.cloneReport).toBe('seguridad/clon-2026-12-20-0400.md')
    expect(p.cloneNotes.startsWith(p.cloneDir + '/')).toBe(true)
    const attempt = m.cloneAttemptPrompt({ url: 'https://tuapp.com', note: '', dir: p.cloneDir, notes: p.cloneNotes, lang: '' })
    expect(attempt).toContain('https://tuapp.com')
    expect(attempt).toMatch(/NO leas el código/)
    expect(attempt).toMatch(/nada de POST/)
    expect(attempt).toContain(p.cloneNotes)
    const report = m.cloneReportPrompt({ attacker: 'Claude', url: 'https://tuapp.com', notes: p.cloneNotes, dir: p.cloneDir, report: p.cloneReport, lang: '' })
    expect(m.CLONE_CHECKS).toHaveLength(16)
    for (const c of m.CLONE_CHECKS) expect(report).toContain(c)
    expect(report).toContain(p.cloneReport)
    expect(report).toMatch(/Lista: N bien · N faltan · N no aplican/)
  })

  it('un informe de copia no se toma por el de la auditoría', async () => {
    const { latestSecurityReport, securityPaths } = await import('./securityAudit')
    const root = mkdtempSync(join(tmpdir(), 'clon-'))
    mkdirSync(join(root, 'seguridad'), { recursive: true })
    writeFileSync(join(root, securityPaths('2026-12-20-0400').cloneReport), '# copia')
    expect(latestSecurityReport(root)).toBeNull()
  })
})
