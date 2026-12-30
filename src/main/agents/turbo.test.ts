// «Turbo local»: el agente local manda el modelo borrador a LM Studio y, si lo rechaza, sigue sin él.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { isDraftError, runOpenAiLocal, type OpenAiLocalBackend } from './lmstudio'

let server: Server
let url = ''
let got: Record<string, unknown>[] = []
let refuseDraft = false
beforeAll(
  () =>
    new Promise<void>((resolve) => {
      server = createServer((req, res) => {
        let body = ''
        req.on('data', (c) => (body += c))
        req.on('end', () => {
          const j = JSON.parse(body) as Record<string, unknown>
          got.push(j)
          if (refuseDraft && j.draft_model) {
            return void res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'Draft model is not compatible with the main model' } }))
          }
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Hecho.' } }], usage: { prompt_tokens: 5, completion_tokens: 2 } }))
        })
      })
      server.listen(0, '127.0.0.1', () => {
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
        resolve()
      })
    })
)
afterAll(() => new Promise<void>((r) => server.close(() => r())))

const agent = { id: 'local', name: 'Qwen', provider: 'lmstudio', model: 'qwen/qwen3-14b' } as AgentConfig

function backend(refused: string[]): OpenAiLocalBackend {
  return {
    name: 'LM Studio',
    url: () => url,
    ensureServer: async () => true,
    offline: () => 'apagado',
    contextCapacity: () => 32_768,
    draft: async () => (refused.length ? null : 'qwen3-0.6b'),
    onDraftError: (m) => refused.push(m)
  }
}

async function runOnce(b: OpenAiLocalBackend): Promise<{ ok: boolean; text: string; activity: string[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'kywai-turbo-'))
  const activity: string[] = []
  try {
    const r = await runOpenAiLocal({ agent, model: agent.model, prompt: 'Di hecho', cwd: dir, mode: 'work', signal: new AbortController().signal, onActivity: (t) => activity.push(t) }, b)
    return { ok: r.ok, text: r.text, activity }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('turbo local', () => {
  it('manda el modelo borrador en cada petición', async () => {
    got = []
    refuseDraft = false
    const r = await runOnce(backend([]))
    expect(r.ok).toBe(true)
    expect(got[0].draft_model).toBe('qwen3-0.6b')
    expect(r.activity.some((a) => a.includes('qwen3-0.6b'))).toBe(true)
  })

  it('si LM Studio rechaza el borrador, sigue sin él y no lo vuelve a mandar', async () => {
    got = []
    refuseDraft = true
    const refused: string[] = []
    const r = await runOnce(backend(refused))
    expect(r.ok).toBe(true)
    expect(r.text).toContain('Hecho')
    expect(got).toHaveLength(2)
    expect(got[0].draft_model).toBe('qwen3-0.6b')
    expect(got[1].draft_model).toBeUndefined()
    expect(refused).toEqual(['qwen/qwen3-14b'])
  })

  it('reconoce los errores del borrador', () => {
    expect(isDraftError('Draft model is not compatible')).toBe(true)
    expect(isDraftError('Model not found')).toBe(false)
  })
})
