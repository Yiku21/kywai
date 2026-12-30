// Los modelos locales con terminal por Alter Zero. El programa es de mentira; el relevo del puente, de verdad.
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import type { AgentConfig } from '@shared/types'
import { isTextOnly } from './index'
import { __setLocalAlterZero, localHasAlterZero, localProvidersToml, runLocalAlterZero, usesLocalAlterZero, withBridgeRelay } from './localAlterZero'
import type { RunAgentOptions, RunAgentResult } from './types'

const opts = (over: Partial<RunAgentOptions> = {}): RunAgentOptions => ({
  agent: { id: 'local', name: 'Local', provider: 'lmstudio', model: 'qwen' } as AgentConfig,
  model: 'qwen', prompt: 'haz', cwd: process.cwd(), mode: 'work', access: 'full', signal: new AbortController().signal, ...over
})
const target = { engine: 'lmstudio' as const, model: 'qwen', context: 32_768, base: 'http://127.0.0.1:1234' }
const bien: RunAgentResult = { ok: true, text: 'listo', usage: { input: 0, output: 0 } }
afterEach(() => __setLocalAlterZero(false))

describe('cuándo va por Alter Zero', () => {
  it('sin el programa, nunca; con él, solo trabajando y con acceso completo', () => {
    expect(usesLocalAlterZero('lmstudio', opts())).toBe(false)
    __setLocalAlterZero(true)
    expect(usesLocalAlterZero('lmstudio', opts())).toBe(true)
    expect(usesLocalAlterZero('colibri', opts({ access: 'project' }))).toBe(false)
    expect(usesLocalAlterZero('ollama', opts({ access: 'project' }))).toBe(true)
    for (const o of [{ mode: 'plan' as const }, { direct: true }, { quick: true }]) expect(usesLocalAlterZero('lmstudio', opts(o))).toBe(false)
  })
  it('Ollama deja de ser «solo texto» si su modelo sabe usar herramientas', () => {
    expect(isTextOnly('ollama')).toBe(true)
    __setLocalAlterZero(true, { 'qwen3:14b': true })
    expect(isTextOnly('ollama')).toBe(false)
    __setLocalAlterZero(true, { 'gemma:2b': false })
    expect(isTextOnly('ollama')).toBe(true)
    expect(usesLocalAlterZero('ollama', opts({ model: 'gemma:2b' }))).toBe(false)
  })
})

describe('cómo se lanza', () => {
  it('con su propio archivo de proveedores, que se borra al terminar', async () => {
    let file = ''
    const r = await runLocalAlterZero(opts(), target, async (o) => {
      file = o.agent.cli!.env!.ALTER_ZERO_PROVIDERS_FILE
      expect(readFileSync(file, 'utf8')).toBe(localProvidersToml('lmstudio', target.base))
      expect(readFileSync(file, 'utf8')).toContain('api_base = "http://127.0.0.1:1234/v1"')
      return bien
    })
    expect(r).toMatchObject({ ok: true, text: 'listo', model: 'qwen' })
    expect(existsSync(file)).toBe(false)
  })
  it('sin el programa, sin herramientas o con poco contexto, sigue el camino de siempre', async () => {
    __setLocalAlterZero(true)
    expect(await runLocalAlterZero(opts(), { ...target, context: 8192 }, async () => bien)).toBeNull()
    expect(localHasAlterZero('lmstudio')).toBe(false)
    expect(await runLocalAlterZero(opts(), target, async () => bien)).toMatchObject({ ok: true })
    expect(localHasAlterZero('lmstudio')).toBe(true)
    const sin = { ...bien, ok: false, errorKind: 'failed' as const, errorMessage: 'qwen does not support tools' }
    expect(await runLocalAlterZero(opts(), { ...target, engine: 'ollama' }, async () => sin)).toBeNull()
    expect(localHasAlterZero('ollama')).toBe(false)
    expect(await runLocalAlterZero(opts(), target, async () => ({ ...bien, ok: false, errorKind: 'missing' }))).toBeNull()
    expect(localHasAlterZero('lmstudio')).toBe(false)
  })
})

it('el relevo pasa por el puente solo lo que lleva su clave', async () => {
  const seen: string[] = []
  await withBridgeRelay(
    async (path, init) => {
      seen.push(`${init.method} ${path} ${init.body ?? ''}`)
      return new Response('{"ok":1}', { status: 200 })
    },
    async (base) => {
      expect(await (await fetch(`${base}/v1/chat/completions`, { method: 'POST', body: '{"a":1}' })).json()).toEqual({ ok: 1 })
      expect((await fetch(`${new URL(base).origin}/v1/models`)).status).toBe(404)
    }
  )
  expect(seen).toEqual(['POST /v1/chat/completions {"a":1}'])
})
