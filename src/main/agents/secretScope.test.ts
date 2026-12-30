import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { runAgent } from './index'
import { secretScope, setSecretRedactor } from './secretScope'
import { ProjectSecrets } from '../projectSecrets'
import type { KeyCipher } from '../secrets'
import type { TraceUpdate } from './types'

const PIT = 'pit-1a2b3c4d-5e6f-7a8b-9c0d-112233445566'
let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cowork-secreto-'))
  setSecretRedactor((text) => text.split(PIT).join('[secreto GHL_PIT]'))
})
afterEach(() => {
  setSecretRedactor((text) => text)
  rmSync(dir, { recursive: true, force: true })
})

const agent: AgentConfig = {
  id: 'falso',
  name: 'Falso',
  provider: 'cli',
  model: '',
  modelLabel: 'Auto',
  color: '#fff',
  stationId: 'st-falso',
  role: '',
  strengths: [],
  enabled: true,
  cli: { command: 'node', versionArgs: ['--version'], promptVia: 'stdin', args: ['agente.cjs'] }
}

describe('secretos en una tarea', () => {
  it('el programa recibe la variable y lo que imprime sale tapado', async () => {
    // Un agente «descuidado»: usa la variable y además la imprime.
    writeFileSync(join(dir, 'agente.cjs'), `process.stdin.resume();process.stdin.on('end',()=>{console.log('Usé el token ' + process.env.GHL_PIT + ' y funcionó')});`)
    const traces: TraceUpdate[] = []
    const res = await runAgent({
      agent,
      model: '',
      prompt: 'Haz algo',
      cwd: dir,
      mode: 'work',
      access: 'project',
      secrets: { GHL_PIT: PIT },
      signal: new AbortController().signal,
      onTrace: (u) => traces.push(u)
    })
    expect(res.ok).toBe(true)
    expect(res.text).toContain('Usé el token [secreto GHL_PIT] y funcionó')
    expect(res.text).not.toContain(PIT)
    expect(JSON.stringify(traces)).not.toContain(PIT)
  })

  it('sin secretos, el programa no ve ninguna variable de otro encargo', async () => {
    writeFileSync(join(dir, 'agente.cjs'), `process.stdin.resume();process.stdin.on('end',()=>{console.log('valor:' + (process.env.GHL_PIT ?? 'ninguno'))});`)
    const res = await runAgent({ agent, model: '', prompt: 'Haz algo', cwd: dir, mode: 'work', access: 'project', signal: new AbortController().signal })
    expect(res.text).toContain('valor:ninguno')
  })

  it('un runAgent sin secretos dentro de otro secretScope no hereda las claves del encargo padre', async () => {
    writeFileSync(join(dir, 'agente.cjs'), `process.stdin.resume();process.stdin.on('end',()=>{console.log('heredado:' + (process.env.GHL_PIT ?? 'ninguno'))});`)
    const res = await secretScope.run({ GHL_PIT: PIT }, () =>
      runAgent({ agent, model: '', prompt: 'Solo revisa', cwd: dir, mode: 'plan', access: 'project', signal: new AbortController().signal })
    )
    expect(res.text).toContain('heredado:ninguno')
    expect(res.text).not.toContain(PIT)
  })

  it('un agente sin esa clave en secrets tampoco la hereda de process.env', async () => {
    const prevOpenAi = process.env.OPENAI_API_KEY
    const prevAws = process.env.AWS_SESSION_TOKEN
    process.env.OPENAI_API_KEY = 'sk-entorno-ajeno-123456'
    process.env.AWS_SESSION_TOKEN = 'aws-token-ajeno-123456'
    try {
      writeFileSync(
        join(dir, 'agente.cjs'),
        `process.stdin.resume();process.stdin.on('end',()=>{console.log('openai=' + (process.env.OPENAI_API_KEY ?? 'no') + '|aws=' + (process.env.AWS_SESSION_TOKEN ?? 'no'))});`
      )
      const res = await runAgent({ agent, model: '', prompt: 'Haz algo', cwd: dir, mode: 'work', access: 'project', signal: new AbortController().signal })
      expect(res.text).toContain('openai=no|aws=no')
    } finally {
      if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY
      else process.env.OPENAI_API_KEY = prevOpenAi
      if (prevAws === undefined) delete process.env.AWS_SESSION_TOKEN
      else process.env.AWS_SESSION_TOKEN = prevAws
    }
  })

  it('tapa secretos en streaming (onDraft, onText, onTrace) incluso partidos entre trozos', async () => {
    const reverse = (s: string): string => [...s].reverse().join('')
    const cipher: KeyCipher = { available: () => true, encrypt: (p) => `enc:${reverse(p)}`, decrypt: (s) => (s.startsWith('enc:') ? reverse(s.slice(4)) : null) }
    const ps = new ProjectSecrets(join(dir, 'secretos.json'), cipher)
    ps.set('p1', { name: 'GHL_PIT', value: PIT })
    setSecretRedactor((text) => ps.redact(text))

    // Simula un CLI que emite eventos stream-json de Claude (text_delta en onDraft y bloques en onTrace/onText) con el secreto partido en 3 trozos.
    const part1 = PIT.slice(0, 10)
    const part2 = PIT.slice(10, 22)
    const part3 = PIT.slice(22)
    writeFileSync(
      join(dir, 'stream.cjs'),
      `process.stdin.resume();process.stdin.on('end', () => {
        const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
        send({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hola ' + ${JSON.stringify(part1)} } } });
        send({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: ${JSON.stringify(part2)} } } });
        send({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: ${JSON.stringify(part3)} + ' listo' } } });
        send({ type: 'result', subtype: 'success', result: 'Hola ' + ${JSON.stringify(PIT)} + ' listo' });
      });`
    )
    const claudeLike: AgentConfig = {
      ...agent,
      cli: { command: 'node', versionArgs: ['--version'], promptVia: 'stdin', args: ['stream.cjs'], live: { format: 'claude', args: [] } }
    }
    const drafts: string[] = []
    const traces: TraceUpdate[] = []
    const res = await runAgent({
      agent: claudeLike,
      model: '',
      prompt: 'Haz algo',
      cwd: dir,
      mode: 'plan',
      access: 'project',
      secrets: { GHL_PIT: PIT },
      signal: new AbortController().signal,
      onDraft: (d) => drafts.push(d),
      onTrace: (u) => traces.push(u)
    })
    expect(res.ok).toBe(true)
    const joinedDraft = drafts.join('')
    expect(joinedDraft).toContain('[secreto GHL_PIT]')
    expect(joinedDraft).not.toContain(PIT)
    expect(joinedDraft).not.toContain(part1)
    expect(drafts.some((d) => d.includes(part1) || d.includes(part2))).toBe(false)
    expect(res.text).toContain('[secreto GHL_PIT]')
    expect(res.text).not.toContain(PIT)
    expect(JSON.stringify(traces)).not.toContain(PIT)
  })
})
