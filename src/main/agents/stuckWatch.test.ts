// Aviso de atasco del agente local: la misma llamada o el mismo error 3 veces → «cambia de enfoque»; otra vez → para
// y cuenta lo que tiene, sin herramientas. Contra un servidor falso (puerto propio, no el 1234 de LM Studio).
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { StuckWatch } from './stuckWatch'
import { runLmStudio } from './lmstudio'

const PUERTO = vi.hoisted(() => {
  process.env.KYWAI_LMSTUDIO_URL = 'http://127.0.0.1:41239'
  return 41239
})

describe('StuckWatch', () => {
  it('la misma llamada 3 veces avisa; un atasco nuevo para', () => {
    const w = new StuckWatch()
    expect(w.record('read_file', '{"path":"a"}', 'hola')).toBe('ok')
    expect(w.record('read_file', '{ "path": "a" }', 'hola')).toBe('ok')
    expect(w.record('read_file', '{"path":"a"}', 'hola')).toBe('nudge')
    expect(w.record('list_files', '{}', 'x')).toBe('ok')
    expect(w.record('run', '{"c":"npm test"}', 'Error: falla la línea 12')).toBe('ok')
    expect(w.record('run', '{"c":"npm test -- -x"}', 'Error: falla la línea 13')).toBe('ok')
    expect(w.record('run', '{"c":"npm test -- -y"}', 'Error: falla la línea 14')).toBe('stop')
  })

  it('llamadas distintas que avanzan no cuentan', () => {
    const w = new StuckWatch()
    for (let i = 0; i < 10; i++) expect(w.record('read_file', `{"path":"f${i}"}`, 'ok')).toBe('ok')
  })
})

let server: Server
let got: { messages: { role: string; content: string | null }[]; tools?: unknown[] }[] = []
beforeAll(
  () =>
    new Promise<void>((resolve) => {
      server = createServer((req, res) => {
        if (req.url?.startsWith('/v1/models')) return void res.writeHead(200, { 'content-type': 'application/json' }).end('{"data":[{"id":"qwen"}]}')
        let body = ''
        req.on('data', (c) => (body += c))
        req.on('end', () => {
          const b = JSON.parse(body)
          got.push(b)
          // Repite la misma llamada mientras tenga herramientas; sin ellas, contesta.
          const message = b.tools?.length
            ? { role: 'assistant', content: '', tool_calls: [{ id: `c${got.length}`, type: 'function', function: { name: 'read_file', arguments: '{"path":"no-existe.txt"}' } }] }
            : { role: 'assistant', content: 'Me atasqué leyendo no-existe.txt: no existe.' }
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message }], usage: { prompt_tokens: 5, completion_tokens: 5 } }))
        })
      })
      server.listen(PUERTO, '127.0.0.1', () => resolve())
    })
)
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('agente local atascado', () => {
  it('se le avisa, luego se le para y cuenta lo que tiene en vez de gastar los 24 pasos', async () => {
    got = []
    const agent = { id: 'qwen', name: 'Qwen', provider: 'lmstudio', model: 'qwen' } as AgentConfig
    const r = await runLmStudio({ agent, model: 'qwen', prompt: 'lee no-existe.txt', cwd: process.cwd(), mode: 'work', signal: new AbortController().signal })
    expect(r).toMatchObject({ ok: true, text: 'Me atasqué leyendo no-existe.txt: no existe.' })
    expect(got.length).toBe(7)
    const users = got.at(-1)!.messages.filter((m) => m.role === 'user').map((m) => m.content)
    expect(users[1]).toContain('cambia de enfoque')
    expect(users[2]).toContain('No uses más herramientas')
    expect(got.at(-1)!.tools).toBeUndefined()
  })
})
