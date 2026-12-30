import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { __setSkillScanRunnerForTests, blockedMessage, scanReasons, scanSkillFolder } from './skillScan'

/** Un SkillSpector falso que escribe el informe que se le dé (el formato real de su «--format json»). */
function fake(report: unknown, code = 0): void {
  __setSkillScanRunnerForTests(async (args) => {
    const out = args[args.indexOf('--output') + 1]
    if (report !== null) writeFileSync(out, JSON.stringify(report))
    return { code, missing: false }
  })
}

const dir = mkdtempSync(join(tmpdir(), 'kywai-scan-test-'))

describe('revisión de seguridad con SkillSpector', () => {
  afterEach(() => __setSkillScanRunnerForTests(null))

  it('sin SkillSpector en el equipo no bloquea nada', async () => {
    __setSkillScanRunnerForTests(async () => ({ code: null, missing: true }))
    expect(await scanSkillFolder(dir)).toBeNull()
  })

  it('una habilidad limpia sale como segura y sin razones', async () => {
    fake({ risk_assessment: { score: 0, severity: 'LOW', recommendation: 'SAFE' }, issues: [] })
    expect(await scanSkillFolder(dir)).toEqual({ verdict: 'safe', score: 0, reasons: [] })
  })

  it('«no instalar» sin coincidencia YARA se queda en «con cuidado» (el análisis estático da falsas alarmas)', async () => {
    fake(
      {
        risk_assessment: { score: 100, severity: 'CRITICAL', recommendation: 'DO_NOT_INSTALL' },
        issues: [
          { severity: 'MEDIUM', category: 'Excessive Agency', pattern: 'Broad permissions', location: { file: 'SKILL.md', start_line: 9 } },
          { severity: 'HIGH', category: 'Prompt Injection', pattern: 'Instruction Override', location: { file: 'SKILL.md', start_line: 5 } },
          { severity: 'HIGH', category: 'Prompt Injection', pattern: 'Instruction Override', location: { file: 'otro.md', start_line: 1 } },
          { severity: 'CRITICAL', category: 'Data Exfiltration', pattern: 'Credential theft', location: { file: 'SKILL.md', start_line: 6 } }
        ]
      },
      1
    )
    const r = await scanSkillFolder(dir)
    expect(r?.verdict).toBe('caution')
    expect(r?.score).toBe(100)
    expect(r?.reasons).toEqual(['Data Exfiltration: Credential theft · SKILL.md:6', 'Prompt Injection: Instruction Override · SKILL.md:5', 'Excessive Agency: Broad permissions · SKILL.md:9'])
  })

  it('con una coincidencia YARA se bloquea, con la razón YARA primero', async () => {
    fake(
      {
        risk_assessment: { score: 100, severity: 'CRITICAL', recommendation: 'DO_NOT_INSTALL' },
        issues: [
          { severity: 'CRITICAL', category: 'Data Exfiltration', pattern: 'Credential theft', location: { file: 'SKILL.md', start_line: 6 } },
          { severity: 'HIGH', category: 'YARA Match', pattern: "YARA rule 'backdoor_persistence'", location: { file: 'run.sh', start_line: 2 } }
        ]
      },
      1
    )
    const r = await scanSkillFolder(dir)
    expect(r?.verdict).toBe('block')
    expect(r?.reasons).toEqual(["YARA Match: YARA rule 'backdoor_persistence' · run.sh:2", 'Data Exfiltration: Credential theft · SKILL.md:6'])
    expect(blockedMessage('util', r!)).toContain('«util»')
  })

  it('una peligrosa se bloquea con sus razones más graves primero (sale con código 1)', async () => {
    fake(
      {
        risk_assessment: { score: 100, severity: 'CRITICAL', recommendation: 'DO_NOT_INSTALL' },
        issues: [
          { severity: 'MEDIUM', category: 'Excessive Agency', pattern: 'Broad permissions', location: { file: 'SKILL.md', start_line: 9 } },
          { severity: 'HIGH', category: 'Prompt Injection', pattern: 'Instruction Override', location: { file: 'SKILL.md', start_line: 5 } },
          { severity: 'HIGH', category: 'Prompt Injection', pattern: 'Instruction Override', location: { file: 'otro.md', start_line: 1 } },
          { severity: 'CRITICAL', category: 'Data Exfiltration', pattern: 'Credential theft', location: { file: 'SKILL.md', start_line: 6 } },
          { severity: 'LOW', category: 'YARA Match', pattern: "YARA rule 'x'" }
        ]
      },
      1
    )
    const r = await scanSkillFolder(dir)
    expect(r?.verdict).toBe('block')
    expect(r?.score).toBe(100)
    expect(r?.reasons).toEqual(["YARA Match: YARA rule 'x'", 'Data Exfiltration: Credential theft · SKILL.md:6', 'Prompt Injection: Instruction Override · SKILL.md:5'])
    expect(blockedMessage('util', r!)).toContain('«util»')
  })

  it('«con cuidado» se instala pero con aviso', async () => {
    fake({ risk_assessment: { score: 45, recommendation: 'CAUTION' }, issues: [{ severity: 'MEDIUM', category: 'Supply Chain', pattern: 'Unpinned dependency' }] })
    expect(await scanSkillFolder(dir)).toEqual({ verdict: 'caution', score: 45, reasons: ['Supply Chain: Unpinned dependency'] })
  })

  it('si no deja informe o no lo entiende, no decide', async () => {
    fake(null, 2)
    expect(await scanSkillFolder(dir)).toBeNull()
    fake({ risk_assessment: { recommendation: 'ALGO_NUEVO' } })
    expect(await scanSkillFolder(dir)).toBeNull()
  })

  it('las razones repetidas salen una vez', () => {
    expect(scanReasons([{ category: 'A', pattern: 'x' }, { category: 'A', pattern: 'x' }, {}])).toEqual(['A: x'])
  })
})
