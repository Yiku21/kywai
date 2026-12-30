import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SQUEEZE_SCRIPT, claudeSkillSettings, claudeSqueezeSettings, claudeSqueezeSettingsFile, installSqueeze, squeezeCommand, takeSqueezeTotals, totalsOf } from './outputSqueeze'

const dir = mkdtempSync(join(tmpdir(), 'kywai-ahorro-'))
const scriptFile = join(dir, 'kywai-ahorro.cjs')
writeFileSync(scriptFile, SQUEEZE_SCRIPT)
const k = createRequire(import.meta.url)(scriptFile) as {
  trim: (t: string) => string | null
  worthTrimming: (c: string) => boolean
}

function run(mode: string, input: string, extra: string[] = [], env: Record<string, string> = {}): string {
  const r = spawnSync(process.execPath, [scriptFile, mode, dir, ...extra], { input, encoding: 'utf8', env: { ...process.env, ...env } })
  expect(r.status).toBe(0)
  return r.stdout
}

function testRun(passing: number): string {
  const lines: string[] = []
  for (let i = 0; i < passing; i++) lines.push(`  ✓ src/modulo${i}.test.ts > hace la cosa ${i} (${i % 9}ms)`)
  lines.splice(Math.floor(passing / 2), 0, '  ✗ src/caja.test.ts > suma bien', '    AssertionError: expected 3 to be 4', '    at src/caja.test.ts:12:5')
  for (let i = 0; i < 40; i++) lines.push(`Downloading paquete-${i} ${i * 2}%`)
  lines.push(`Tests  ${passing} passed, 1 failed`)
  return lines.join('\n')
}

describe('qué comandos se recortan', () => {
  it('lo ruidoso sí; lo que el agente necesita tal cual, no', () => {
    expect(k.worthTrimming('npm test')).toBe(true)
    expect(k.worthTrimming('cd web && npm run build')).toBe(true)
    expect(k.worthTrimming('python -m pytest -q')).toBe(true)
    expect(k.worthTrimming('git log --oneline')).toBe(true)
    expect(k.worthTrimming('CI=1 npx vitest run')).toBe(true)
    expect(k.worthTrimming('git diff')).toBe(false)
    expect(k.worthTrimming('npm view react versions')).toBe(false)
    expect(k.worthTrimming('docker ps')).toBe(false)
    expect(k.worthTrimming('npm test | tail -20')).toBe(false)
    expect(k.worthTrimming('cat package.json')).toBe(false)
    expect(k.worthTrimming('npm test # kywai-entero')).toBe(false)
    expect(k.worthTrimming('ls -la')).toBe(false)
  })
})

describe('recortar una salida', () => {
  it('deja los errores y cuenta lo que pasa bien', () => {
    const text = testRun(400)
    const out = k.trim(text)!
    expect(out.length).toBeLessThan(text.length / 10)
    expect(out).toContain('AssertionError: expected 3 to be 4')
    expect(out).toContain('src/caja.test.ts:12:5')
    expect(out).toMatch(/líneas correctas/)
    expect(out).not.toContain('Downloading')
    expect(out).toContain('Tests  400 passed, 1 failed')
  })

  it('lo corto o lo que no gana nada pasa entero', () => {
    expect(k.trim('poca cosa')).toBeNull()
    const varied = Array.from({ length: 200 }, (_, i) => `palabra${'x'.repeat(i % 13)} ${String.fromCharCode(97 + (i % 26))}`).join('\n')
    expect(k.trim(varied.slice(0, 2500))).toBeNull()
  })

  it('una salida enorme se queda en principio, final y lo importante', () => {
    const lines = Array.from({ length: 2000 }, (_, i) => `paso ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + ((i * 7) % 26))} ${'z'.repeat(i % 5)} hecho`)
    lines[1000] = 'error: no se encuentra el módulo «caja»'
    const out = k.trim(lines.join('\n'))!
    expect(out.split('\n').length).toBeLessThan(200)
    expect(out).toContain('error: no se encuentra el módulo «caja»')
    expect(out).toContain(lines[0])
    expect(out).toContain(lines[1999])
  })
})

describe('gancho de Claude Code', () => {
  it('cambia la salida de un comando ruidoso que acabó bien y apunta lo ahorrado', () => {
    const stdout = testRun(300)
    const input = JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: { stdout, stderr: '', interrupted: false, isImage: false } })
    const out = JSON.parse(run('claude-post', input, [], { KYWAI_LLAMADA: 'prueba1' }))
    const upd = out.hookSpecificOutput.updatedToolOutput
    expect(out.hookSpecificOutput.hookEventName).toBe('PostToolUse')
    expect(upd.interrupted).toBe(false)
    expect(upd.stdout).toContain('AssertionError')
    expect(upd.stdout).toMatch(/kywai: salida recortada/)
    const t = takeSqueezeTotals('prueba1', dir)!
    expect(t.trims).toBe(1)
    expect(t.trimmedTokens).toBeGreaterThan(1000)
    expect(takeSqueezeTotals('prueba1', dir)).toBeNull()
  })

  it('no toca lo que no es ruido ni lo que falló', () => {
    const big = testRun(300)
    const exact = JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 's2', tool_name: 'Bash', tool_input: { command: 'cat registro.txt' }, tool_response: { stdout: big, stderr: '' } })
    expect(run('claude-post', exact)).toBe('')
    const failed = JSON.stringify({ hook_event_name: 'PostToolUseFailure', session_id: 's3', tool_name: 'Bash', tool_input: { command: 'npm test' }, error: big })
    expect(run('claude-post', failed)).toBe('')
    expect(run('claude-post', 'esto no es JSON')).toBe('')
  })

  it('avisa a la tercera llamada igual y después bloquea esa repetición', () => {
    const call = (n: number) => JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 'bucle', tool_name: 'Read', tool_input: { file_path: '/x.ts' }, tool_response: { n } })
    const pre = JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'bucle', tool_name: 'Read', tool_input: { file_path: '/x.ts' } })
    expect(run('claude-post', call(1))).toBe('')
    expect(run('claude-post', call(2))).toBe('')
    expect(JSON.parse(run('claude-post', call(3))).hookSpecificOutput.additionalContext).toMatch(/3 veces/)
    expect(run('claude-pre', pre)).toBe('')
    run('claude-post', call(4))
    run('claude-post', call(5))
    expect(JSON.parse(run('claude-post', call(6))).hookSpecificOutput.additionalContext).toMatch(/bucle/)
    const denied = JSON.parse(run('claude-pre', pre)).hookSpecificOutput
    expect(denied.permissionDecision).toBe('deny')
    // Otra llamada distinta sigue pasando.
    expect(run('claude-pre', JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'bucle', tool_name: 'Read', tool_input: { file_path: '/y.ts' } }))).toBe('')
  })
})

describe('Hermes y ajustes', () => {
  it('filtrar devuelve el texto recortado o nada', () => {
    const b64 = (s: string) => Buffer.from(s).toString('base64')
    expect(run('filtrar', testRun(300), [b64('pytest -q')])).toMatch(/AssertionError[\s\S]*kywai: salida recortada/)
    expect(run('filtrar', testRun(300), [b64('cat x')])).toBe('')
  })

  it('la orden del gancho usa Node si lo hay y, si no, el programa que corre el núcleo', () => {
    expect(squeezeCommand({ execPath: '/A/kywai', node: '/usr/bin/node' }, '/d/s.cjs', 'claude-post', '/d')).toBe('"/usr/bin/node" "/d/s.cjs" claude-post "/d"')
    expect(squeezeCommand({ execPath: 'C:\\Programas\\kywai.exe' }, 'C:\\d\\s.cjs', 'claude-pre', 'C:\\d')).toBe('"C:/Programas/kywai.exe" "C:/d/s.cjs" claude-pre "C:/d"')
    expect(squeezeCommand({ execPath: '/A/ky"wai' }, '/d/s.cjs', 'claude-pre', '/d')).toBeNull()
    const s = claudeSqueezeSettings({ execPath: '/A/kywai' }, '/d/s.cjs', '/d') as { hooks: Record<string, unknown[]> }
    expect(Object.keys(s.hooks).sort()).toEqual(['PostToolUse', 'PostToolUseFailure', 'PreToolUse'])
  })

  it('suma lo apuntado', () => {
    expect(totalsOf('{"k":"recorte","antes":4000,"despues":400}\n{"k":"bucle"}\nroto\n{"k":"parada"}\n')).toEqual({ trimmedTokens: 900, trims: 1, loops: 2 })
    expect(existsSync(join(dir, 'llamadas'))).toBe(true)
    expect(readFileSync(scriptFile, 'utf8')).toContain('kywai-entero')
  })
})

describe('habilidades que lanzan órdenes al cargarse (Claude Code 2.1.332)', () => {
  const skill = (source: string) => spawnSync(process.execPath, [scriptFile, 'claude-skill', dir], {
    input: JSON.stringify({ hook_event_name: 'PreSkillShellCommand', tool_name: 'Bash', tool_input: { command: 'touch x' }, command_name: 'demo', command_source: source }),
    encoding: 'utf8'
  })

  it('para las de un servidor MCP o del proyecto y deja las tuyas y las de plugins', () => {
    for (const source of ['mcp', 'projectSettings']) {
      const r = skill(source)
      expect(r.status).toBe(2)
      expect(r.stderr).toMatch(/kywai no deja/)
    }
    for (const source of ['userSettings', 'plugin', 'bundled']) expect(skill(source).status).toBe(0)
    expect(spawnSync(process.execPath, [scriptFile, 'claude-skill', dir], { input: 'roto', encoding: 'utf8' }).status).toBe(0)
  })

  it('el gancho solo va a Claude Code 2.1.332 o posterior (los anteriores abren un aviso)', () => {
    const s = claudeSkillSettings({ execPath: '/A/kywai' }, '/d/s.cjs', '/d') as { hooks: Record<string, { hooks: { command: string }[] }[]> }
    expect(Object.keys(s.hooks).sort()).toEqual(['PostToolUse', 'PostToolUseFailure', 'PreSkillShellCommand', 'PreToolUse'])
    expect(s.hooks.PreSkillShellCommand[0].hooks[0].command).toContain('claude-skill')
    const root = mkdtempSync(join(tmpdir(), 'kywai-ajustes-'))
    installSqueeze(root, { execPath: '/A/kywai' })
    // Sin aislar (la caja de arena viene encendida de fábrica: entonces son los «-aislado»).
    expect(claudeSqueezeSettingsFile(null, false)).toMatch(/claude-ajustes\.json$/)
    expect(claudeSqueezeSettingsFile('2.1.331', false)).toMatch(/claude-ajustes\.json$/)
    expect(claudeSqueezeSettingsFile('2.1.332', false)).toMatch(/claude-ajustes-habilidades\.json$/)
    expect(claudeSqueezeSettingsFile('2.2.0', false)).toMatch(/claude-ajustes-habilidades\.json$/)
    expect(claudeSqueezeSettingsFile('2.2.0', true)).toMatch(/claude-ajustes-habilidades-aislado\.json$/)
  })
})
