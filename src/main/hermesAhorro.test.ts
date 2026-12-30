import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HERMES_AHORRO_PLUGIN, HERMES_AHORRO_PY, HERMES_AHORRO_YAML, installHermesAhorro } from './hermesAhorro'

const hasPython = spawnSync('python3', ['--version']).status === 0

describe('plugin de Hermes «kywai-ahorro»', () => {
  it('se deja en la carpeta de plugins de Hermes con su configuración', () => {
    const home = mkdtempSync(join(tmpdir(), 'hermes-'))
    installHermesAhorro('/d/kywai-ahorro.cjs', '/d', { execPath: '/A/kywai', node: '/usr/bin/node' }, home)
    const dir = join(home, 'plugins', HERMES_AHORRO_PLUGIN)
    expect(readFileSync(join(dir, 'plugin.yaml'), 'utf8')).toContain('transform_terminal_output')
    expect(JSON.parse(readFileSync(join(dir, 'kywai.json'), 'utf8'))).toEqual({ exec: '/usr/bin/node', script: '/d/kywai-ahorro.cjs', dir: '/d' })
    expect(existsSync(join(dir, '__init__.py'))).toBe(true)
  })

  it('sin Hermes instalado no escribe nada', () => {
    const home = join(tmpdir(), 'no-existe-hermes-' + Date.now())
    installHermesAhorro('/d/s.cjs', '/d', { execPath: '/A/kywai' }, home)
    expect(existsSync(home)).toBe(false)
  })

  it('declara los tres ganchos que usa', () => {
    for (const h of ['pre_tool_call', 'transform_terminal_output', 'transform_tool_result']) {
      expect(HERMES_AHORRO_YAML).toContain(h)
      expect(HERMES_AHORRO_PY).toContain(`"${h}"`)
    }
  })

  it.runIf(hasPython)('avisa a la tercera llamada igual y luego bloquea; nunca falla', () => {
    const dir = mkdtempSync(join(tmpdir(), 'plug-'))
    writeFileSync(join(dir, 'plug.py'), HERMES_AHORRO_PY)
    const code = [
      'import importlib.util, json, sys',
      `spec = importlib.util.spec_from_file_location("plug", ${JSON.stringify(join(dir, 'plug.py'))})`,
      'm = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
      'out = []',
      'for i in range(7):',
      '    out.append([m._pre_tool_call(tool_name="terminal", args={"command": "ls"}, session_id="s"),',
      '                m._transform_tool_result(tool_name="terminal", args={"command": "ls"}, result="R", session_id="s")])',
      'out.append(m._transform_terminal_output(command="npm test", output="x" * 5000))',
      'out.append(m._pre_tool_call(tool_name=None, args=None))',
      'print(json.dumps(out))'
    ].join('\n')
    const r = spawnSync('python3', ['-I', '-c', code], { encoding: 'utf8' })
    expect(r.stderr).toBe('')
    const out = JSON.parse(r.stdout) as unknown[][]
    expect(out[2][1]).toMatch(/3 veces/)
    expect(out[5][1]).toMatch(/bucle/)
    expect((out[6][0] as { action: string }).action).toBe('block')
    expect(out[0]).toEqual([null, null])
    // Sin la configuración de kywai, el recorte no hace nada (Hermes sigue como siempre).
    expect(out[7]).toBeNull()
    expect(out[8]).toBeNull()
  })
})
