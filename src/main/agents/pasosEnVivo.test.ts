// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AgentConfig, CliAgentSpec } from '@shared/types'
import { catalogEntry } from '@shared/agentCatalog'
import { freshCliSpec } from '../config'
import { createGenericParser, runGeneric } from './generic'
import type { TraceUpdate } from './types'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kywai-pasos-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

type Live = NonNullable<CliAgentSpec['live']>

async function run(live: Live, script: string, spec: Partial<CliAgentSpec> = {}, effort?: 'low') {
  writeFileSync(join(dir, 'agente.cjs'), script)
  const trace: TraceUpdate[] = []
  const activity: string[] = []
  const files: string[] = []
  const agent = {
    id: 'falso', name: 'Falso', provider: 'cli', model: '', modelLabel: 'Auto', color: '#fff', stationId: 's', role: '', strengths: [], enabled: true,
    cli: { command: 'node', versionArgs: [], promptVia: 'stdin', args: ['agente.cjs'], live, ...spec }
  } as AgentConfig
  const res = await runGeneric({
    agent, model: '', prompt: 'Haz algo', cwd: dir, mode: 'work', access: 'project', signal: new AbortController().signal, effort,
    onTrace: (u) => trace.push(u), onActivity: (t) => activity.push(t), onFile: (f) => files.push(f)
  })
  return { res, trace, activity, files }
}
const emit = (...events: unknown[]): string => events.map((e) => `console.log(${JSON.stringify(JSON.stringify(e))})`).join('\n')

describe('Antigravity (agy --output-format stream-json)', () => {
  const live = catalogEntry('antigravity')!.cli!.live!
  const step = (step_index: number, o: Record<string, unknown>): unknown => ({ event: 'step_update', step_update: { conversation_id: 'c', step_index, ...o } })

  it('cuenta lo que ejecuta, lo que escribe y lo que dice, y la respuesta es solo la final', async () => {
    const { res, trace, files, activity } = await run(live, emit(
      { event: 'init', conversation_id: 'c', init: { cwd: '/p', tools: ['run_command'], permission_mode: 'request-review' } },
      step(0, { step_type: 'user_input', state: 'DONE' }),
      step(1, { step_type: 'agent_response', state: 'ACTIVE', text_delta: 'Voy a ' }),
      step(1, { step_type: 'agent_response', state: 'ACTIVE', text_delta: 'mirar.' }),
      step(1, { step_type: 'agent_response', state: 'DONE' }),
      step(2, { step_type: 'tool', state: 'ACTIVE', tool_name: 'run_command' }),
      step(2, { step_type: 'tool', state: 'DONE', tool_name: 'run_command', tool_info: { name: 'run_command', parameters: { CommandLine: 'npm test' }, output: 'ok 6\r\n' } }),
      step(3, { step_type: 'tool', state: 'DONE', tool_info: { name: 'write_to_file', parameters: { TargetFile: 'a.md', CodeContent: '# Hola' }, output: '' } }),
      step(4, { step_type: 'tool', state: 'DONE', tool_info: { name: 'view_file', parameters: { AbsolutePath: '/p/no.md' }, error: { type: 'NOT_FOUND', message: 'no existe' } } }),
      step(5, { step_type: 'agent_response', state: 'DONE', text_delta: 'Listo.' }),
      { event: 'result', result: { conversation_id: 'c', status: 'SUCCESS', response: 'Listo.', num_turns: 1 } }
    ))
    expect(res).toMatchObject({ ok: true, text: 'Listo.' })
    expect(trace).toContainEqual({ type: 'text', id: 'agy:c:1', text: 'Voy a mirar.' })
    expect(trace).toContainEqual(expect.objectContaining({ type: 'tool', id: 'agy:c:2', tool: 'command', body: 'npm test' }))
    expect(trace).toContainEqual({ type: 'result', id: 'agy:c:2', ok: true, output: 'ok 6\r\n' })
    expect(trace).toContainEqual(expect.objectContaining({ type: 'tool', tool: 'write', body: 'a.md\n\n# Hola' }))
    expect(trace).toContainEqual({ type: 'result', id: 'agy:c:4', ok: false, output: 'NOT_FOUND: no existe' })
    expect(trace.filter((u) => u.type === 'text' && u.text === 'Listo.')).toHaveLength(1)
    expect(files).toEqual(['a.md'])
    expect(activity.some((x) => x.startsWith('{'))).toBe(false)
    expect(res.timing?.startupMs).toBeGreaterThanOrEqual(0)
  })

  it('si acaba con error, lo dice (también el límite de uso)', async () => {
    const fail = (error: string): string => emit({ event: 'result', result: { status: 'ERROR', response: '', error } }) + '\nprocess.exitCode=1'
    expect((await run(live, fail('algo raro pasó'))).res).toMatchObject({ ok: false, errorKind: 'failed', errorMessage: 'Falso: algo raro pasó' })
    expect((await run(live, fail('429 rate limit'))).res).toMatchObject({ ok: false, errorKind: 'quota' })
  })

  it('una versión antigua que no conoce la opción se lanza como antes', async () => {
    const script = "const a=process.argv.join(' ');if(/output-format|effort/.test(a)){console.error('flags provided but not defined: -output-format');process.exit(2)}console.log('Respuesta de siempre')"
    const { res, trace } = await run(live, script, { effortArgs: ['--effort', '{effort}'] }, 'low')
    expect(res).toMatchObject({ ok: true, text: 'Respuesta de siempre' })
    expect(trace[0]).toMatchObject({ type: 'note' })
  })

  it('sin sesión lo sigue diciendo', async () => {
    const { res } = await run(live, "console.error('Error: authentication required');process.exit(1)")
    expect(res).toMatchObject({ ok: false, errorKind: 'auth' })
  })
})

describe('OpenCode, Claude Code con otro modelo y Qwen Code', () => {
  it('OpenCode: sus herramientas y su texto (eventos de OpenCode 1.19.6)', async () => {
    const { res, trace } = await run(catalogEntry('opencode')!.cli!.live!, emit(
      { type: 'step_start', part: { type: 'step-start' } },
      { type: 'text', part: { type: 'text', text: 'Voy a leer el archivo.' } },
      { type: 'tool_use', part: { type: 'tool', tool: 'bash', callID: 'c2', state: { status: 'completed', input: { command: 'echo prueba' }, output: 'prueba\n' } } },
      { type: 'step_finish', part: {} },
      { type: 'text', part: { type: 'text', text: 'Listo.' } }
    ))
    expect(res).toMatchObject({ ok: true, text: 'Voy a leer el archivo.\n\nListo.' })
    expect(trace).toContainEqual(expect.objectContaining({ type: 'tool', id: 'c2', tool: 'command', body: 'echo prueba' }))
    expect(trace).toContainEqual({ type: 'result', id: 'c2', ok: true, output: 'prueba\n' })
  })

  it('Claude Code: herramientas en directo y la respuesta del final', async () => {
    const live = catalogEntry('claude-glm')!.cli!.live!
    const { res, trace } = await run(live, emit(
      { type: 'system', subtype: 'init', model: 'glm' },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'x', name: 'Bash', input: { command: 'ls' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'x', content: 'a.md' }] } },
      { type: 'result', subtype: 'success', is_error: false, result: 'Hecho.' }
    ))
    expect(res).toMatchObject({ ok: true, text: 'Hecho.' })
    expect(trace).toContainEqual(expect.objectContaining({ type: 'tool', id: 'x', tool: 'command', body: 'ls' }))
    const bad = await run(live, emit({ type: 'result', subtype: 'success', is_error: true, result: 'API Error: 401 invalid api key' }) + '\nprocess.exitCode=1')
    expect(bad.res).toMatchObject({ ok: false, errorKind: 'auth' })
  })
})

describe('los demás agentes de catálogo', () => {
  it('su texto se ve según lo escriben, y los pasos de ACP van aparte', () => {
    const trace: TraceUpdate[] = []
    const p = createGenericParser({ command: 'x', args: [], versionArgs: [], promptVia: 'stdin' }, 'X', { onTrace: (u) => trace.push(u) })
    p.chunk!('Miro ')
    p.chunk!('el archivo.')
    expect(trace.at(-1)).toEqual({ type: 'text', id: 'salida-0', text: 'Miro el archivo.' })
    p.step!({ type: 'tool_use', tool_id: 't', tool_name: 'read_file', parameters: { file_path: 'a.md' } })
    expect(trace.at(-1)).toMatchObject({ type: 'tool', id: 't', tool: 'read' })
    p.chunk!('Listo.')
    expect(trace.at(-1)).toEqual({ type: 'text', id: 'salida-1', text: 'Listo.' })
    expect(p.finish({ code: 0, stderrTail: '', cancelled: false })).toMatchObject({ ok: true, text: 'Miro el archivo.Listo.' })
  })

  it('quien ya tenía Antigravity recibe el cambio al actualizar kywai', () => {
    const now = catalogEntry('antigravity')!.cli!
    const old = { ...now, presetId: 'antigravity', live: undefined, effortArgs: undefined }
    expect(freshCliSpec(old)).toMatchObject({ live: { format: 'agy' }, effortArgs: ['--effort', '{effort}'] })
  })
})

describe('Alter Zero (alter-zero -p --output-format stream-json)', () => {
  const call = { id: 'item_1', type: 'tool_call', name: 'bash', arguments: { command: 'npm test' } }

  it('cuenta los pasos, el gasto y la conversación que se puede retomar', async () => {
    const { res, trace } = await run({ args: [], format: 'alter-zero' }, emit(
      { type: 'session.started', session_id: '18f5d77d753da1dd-6903' },
      { type: 'item.started', item: call },
      { type: 'item.completed', item: { ...call, status: 'completed', output: '3 passed' } },
      { type: 'item.completed', item: { id: 'item_2', type: 'agent_message', text: 'Listo' } },
      { type: 'result', is_error: false, result: 'Listo', session_id: '18f5d77d753da1dd-6903', usage: { input_tokens: 900, output_tokens: 40 } }
    ))
    expect(res).toMatchObject({ ok: true, text: 'Listo', sessionId: '18f5d77d753da1dd-6903', usage: { input: 900, output: 40 } })
    expect(trace.map((t) => t.type)).toEqual(['tool', 'result', 'text'])
    expect(trace[0]).toMatchObject({ tool: 'command', body: 'npm test' })
    expect(trace[1]).toMatchObject({ ok: true, output: '3 passed' })
  })

  it('un error suyo no pasa por respuesta', async () => {
    const { res } = await run({ args: [], format: 'alter-zero' }, emit({ type: 'result', is_error: true, subtype: 'error', error: 'sin conexión', result: '' }))
    expect(res.ok).toBe(false)
    expect(res.errorMessage).toContain('sin conexión')
  })
})
