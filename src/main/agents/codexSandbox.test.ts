import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CODEX_SANDBOX_BROKEN_RE, codexArgs, codexSandboxLevelNow, createCodexParser, codexWinSandbox, maxCodexSandboxLevel, setCodexSandboxLevel, setWinElevatedBroken } from './codex'

// 14 dic 2026: en kywai Cloud (un contenedor) Codex no podía ni leer el proyecto al revisar:
// «bwrap: No permissions to create a new namespace».
const BWRAP = 'bwrap: No permissions to create a new namespace, likely because the kernel does not allow non-privileged user namespaces.'

describe('caja de arena de Codex', () => {
  afterEach(() => setCodexSandboxLevel(0))

  it('reconoce los errores de bwrap y no confunde un fallo normal', () => {
    expect(CODEX_SANDBOX_BROKEN_RE.test(BWRAP)).toBe(true)
    expect(CODEX_SANDBOX_BROKEN_RE.test('bwrap: setting up uid map: Permission denied')).toBe(true)
    expect(CODEX_SANDBOX_BROKEN_RE.test('cat: artifacts/x.md: No such file or directory')).toBe(false)
    expect(CODEX_SANDBOX_BROKEN_RE.test('FAIL src/a.test.ts > suma')).toBe(false)
  })

  it('el analizador marca la llamada como bloqueada por la herramienta cuando un comando falla por bwrap', () => {
    const p = createCodexParser({})
    p.line({ type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'cat artifacts/desglose-proyecto.md', exit_code: 1, aggregated_output: BWRAP } })
    p.line({ type: 'item.completed', item: { id: 'm1', type: 'agent_message', text: 'VEREDICTO: FALLOS\n- No pude verificar artifacts/desglose-proyecto.md' } })
    p.line({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } })
    const r = p.finish({ code: 0, cancelled: false, timedOut: false, stderrTail: '' })
    expect(r.ok).toBe(true)
    expect(r.toolBlocked).toMatch(/bwrap/)
  })

  it('sin errores de la caja no marca nada (ni por un aviso de arranque si todo salió bien)', () => {
    const p = createCodexParser({})
    p.line({ type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'ls', exit_code: 0, aggregated_output: 'a.md' } })
    p.line({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } })
    expect(p.finish({ code: 0, cancelled: false, timedOut: false, stderrTail: 'warning: using bundled bwrap' }).toolBlocked).toBeUndefined()
  })

  it('baja de caja por pasos: Landlock en un equipo y, solo en kywai Cloud, sin caja', () => {
    expect(maxCodexSandboxLevel('linux', false)).toBe(1)
    expect(maxCodexSandboxLevel('linux', true)).toBe(2)
    expect(maxCodexSandboxLevel('darwin', true)).toBe(0)
    const sandboxOf = (a: string[]): string => a[a.indexOf('--sandbox') + 1]
    const plan0 = codexArgs('', 'plan', [], 'project', undefined, undefined, undefined, false, 0)
    expect(sandboxOf(plan0)).toBe('read-only')
    expect(plan0).not.toContain('features.use_legacy_landlock=true')
    const plan1 = codexArgs('', 'plan', [], 'project', undefined, undefined, undefined, false, 1)
    expect(sandboxOf(plan1)).toBe('read-only')
    expect(plan1).toContain('features.use_legacy_landlock=true')
    const work1 = codexArgs('', 'work', [], 'project', undefined, undefined, undefined, false, 1)
    expect(sandboxOf(work1)).toBe('workspace-write')
    expect(work1).toContain('features.use_legacy_landlock=true')
    const plan2 = codexArgs('', 'plan', [], 'project', undefined, undefined, undefined, false, 2)
    expect(sandboxOf(plan2)).toBe('danger-full-access')
    expect(plan2).not.toContain('features.use_legacy_landlock=true')
  })

  it('en Windows usa «elevated» solo si ya está en la configuración de Codex, y la deja si no arranca', () => {
    const home = mkdtempSync(join(tmpdir(), 'codex-win-'))
    expect(codexWinSandbox(home)).toBe('unelevated')
    writeFileSync(join(home, 'config.toml'), 'model = "x"\r\n[windows]\r\nsandbox = "elevated"\r\n[otra]\r\na = 1\r\n')
    expect(codexWinSandbox(home)).toBe('elevated')
    setWinElevatedBroken(true)
    expect(codexWinSandbox(home)).toBe('unelevated')
    setWinElevatedBroken(false)
    writeFileSync(join(home, 'config.toml'), '[windows]\nsandbox = "unelevated"\n[otra]\nsandbox = "elevated"\n')
    expect(codexWinSandbox(home)).toBe('unelevated')
    expect(CODEX_SANDBOX_BROKEN_RE.test('CreateProcessAsUserW failed: 5')).toBe(true)
  })

  it('en kywai Cloud (Linux) empieza ya sin caja: todos los permisos dentro del espacio', () => {
    expect(codexSandboxLevelNow(false)).toBe(0)
    if (process.platform === 'linux') expect(codexSandboxLevelNow(true)).toBe(2)
  })
})
