import { beforeAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { __setReglasForChecks, claimTaskFiles, claimsFileName, commandRulesHook, installCommandRules, rustHooks, reglasCandidates, releaseTaskFiles, takeRuleNotices } from './reglasComandos'
import { claudeSqueezeSettingsFile, installSqueeze, takeSqueezeTotals } from './outputSqueeze'

describe('reglasComandos', () => {
  it('busca el motor por variable, junto a la app y en el repo', () => {
    const c = reglasCandidates({ KYWAI_REGLAS_BIN: '/x/kywai-reglas' }, '/res', '/app')
    expect(c[0]).toBe('/x/kywai-reglas')
    expect(c[1]).toContain('res')
    expect(c[2]).toContain(join('rust', 'reglas-comandos', 'target', 'release'))
  })

  it('escribe las reglas guardadas y las borra para volver a las de fábrica', () => {
    const root = mkdtempSync(join(tmpdir(), 'reglas-'))
    installCommandRules(root, [{ programa: 'terraform', contiene: ['destroy'], accion: 'bloquear' }])
    const file = join(root, 'reglas', 'reglas.json')
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ reglas: [{ programa: 'terraform', contiene: ['destroy'], accion: 'bloquear' }] })
    installCommandRules(root, undefined)
    expect(existsSync(file)).toBe(false)
  })

  it('reparte los archivos de cada tarea mientras trabaja y los suelta al acabar', () => {
    const root = mkdtempSync(join(tmpdir(), 'reglas-'))
    installCommandRules(root, undefined)
    __setReglasForChecks(null, join(root, 'reglas'))
    const file = join(root, 'reglas', 'reparto', claimsFileName('proj/1'))
    claimTaskFiles('proj/1', '/p', { id: 't0', files: [] }, 'Nadie')
    expect(existsSync(file)).toBe(false)
    claimTaskFiles('proj/1', '/p', { id: 't1', seq: 1, files: [' src/ui/ ', ''] }, 'Claude')
    claimTaskFiles('proj/1', '/p', { id: 't2', seq: 2, files: ['server/**'] }, 'Codex')
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      carpeta: '/p',
      tareas: [
        { tarea: 't1', numero: 1, agente: 'Claude', archivos: ['src/ui/'] },
        { tarea: 't2', numero: 2, agente: 'Codex', archivos: ['server/**'] }
      ]
    })
    releaseTaskFiles('proj/1', 't1')
    expect(JSON.parse(readFileSync(file, 'utf8')).tareas).toHaveLength(1)
    releaseTaskFiles('proj/1', 't2')
    expect(existsSync(file)).toBe(false)
    expect(claimsFileName('proj/1')).toBe('proj1.json')
  })

  it('el gancho solo mira Bash y PowerShell y lleva rutas con barras normales', () => {
    const h = commandRulesHook('C:\\kywai\\kywai-reglas.exe', 'C:\\w\\reglas') as { matcher: string; hooks: { command: string }[] }
    expect(h.matcher).toBe('Bash|PowerShell|Write|Edit|MultiEdit|NotebookEdit')
    expect(h.hooks[0].command).toContain('--reparto-dir')
    expect(h.hooks[0].command).toContain('"C:/kywai/kywai-reglas.exe" --reglas')
    expect(h.hooks[0].command).toContain('--avisos-dir')
    expect(commandRulesHook(null, '/w')).toBeNull()
    expect(commandRulesHook('/bin/"raro"', '/w')).toBeNull()
  })

  it('lee y borra los avisos de una llamada', () => {
    const root = mkdtempSync(join(tmpdir(), 'reglas-'))
    installCommandRules(root, undefined)
    __setReglasForChecks(null, join(root, 'reglas'))
    const f = join(root, 'reglas', 'avisos', 'abc123.jsonl')
    writeFileSync(f, JSON.stringify({ accion: 'avisar', comando: 'git push', nota: 'Subir cambios' }) + '\n', 'utf8')
    expect(takeRuleNotices('abc123')).toContain('git push')
    expect(existsSync(f)).toBe(false)
    expect(takeRuleNotices('abc123')).toBe('')
    expect(takeRuleNotices('../fuera')).toBe('')
  })
})

// El motor de verdad con todos los ganchos (solo donde está compilado: npm run reglas).
const motor = reglasCandidates({}, undefined, process.cwd()).find((p) => existsSync(p)) ?? null
describe.skipIf(!motor)('los ganchos de Claude Code en el motor en Rust', () => {
  type Ajustes = { hooks: Record<string, { hooks: { command: string; args: string[] }[] }[]> }
  let ajustes: Ajustes
  beforeAll(() => {
    const raiz = mkdtempSync(join(tmpdir(), 'kywai-ganchos-'))
    __setReglasForChecks(motor, join(raiz, 'reglas'))
    mkdirSync(join(raiz, 'reglas', 'avisos'), { recursive: true })
    installSqueeze(raiz, { execPath: process.execPath, node: process.execPath }, commandRulesHook(), rustHooks())
    ajustes = JSON.parse(readFileSync(claudeSqueezeSettingsFile('2.1.332', false), 'utf8')) as Ajustes
  })
  const gancho = (evento: string, entrada: Record<string, unknown>): { hookSpecificOutput: Record<string, unknown> } | null => {
    const h = ajustes.hooks[evento][0].hooks[0]
    const r = spawnSync(h.command, h.args, { input: JSON.stringify({ hook_event_name: evento, session_id: 's', ...entrada }), encoding: 'utf8', env: { ...process.env, KYWAI_LLAMADA: 'll' } })
    expect(r.status).toBe(0)
    return r.stdout ? JSON.parse(r.stdout) : null
  }

  it('hay un solo gancho por evento, sin consola, y las versiones antiguas siguen con los de siempre', () => {
    for (const e of ['PreToolUse', 'PostToolUse', 'PostToolUseFailure']) expect(ajustes.hooks[e]).toHaveLength(1)
    const antiguos = JSON.parse(readFileSync(claudeSqueezeSettingsFile('2.1.331', false), 'utf8'))
    expect(antiguos.hooks.PreToolUse).toHaveLength(2)
    expect(JSON.stringify(antiguos)).not.toContain('"args"')
  })

  it('aplica las reglas, para los bucles y recorta las salidas largas', () => {
    expect(gancho('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'rm -rf /' } })?.hookSpecificOutput.permissionDecision).toBe('deny')
    expect(takeRuleNotices('ll')).not.toBe('')
    const leer = { tool_name: 'Read', tool_input: { file_path: '/x' } }
    const avisos = Array.from({ length: 6 }, () => gancho('PostToolUse', leer)?.hookSpecificOutput.additionalContext)
    expect(avisos[2]).toMatch(/3 veces/)
    expect(avisos[5]).toMatch(/bucle/)
    expect(gancho('PreToolUse', leer)?.hookSpecificOutput.permissionDecision).toBe('deny')
    const stdout = Array.from({ length: 400 }, (_, i) => `Downloading paquete-${i} ${i % 100}%`).join('\n') + '\nerror: falta caja'
    const corto = gancho('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm ci' }, tool_response: { stdout, stderr: '' } })
    expect((corto?.hookSpecificOutput.updatedToolOutput as { stdout: string }).stdout).toMatch(/error: falta caja[\s\S]*salida recortada/)
    expect(takeSqueezeTotals('ll')).toMatchObject({ trims: 1, loops: 3 })
  })
})
