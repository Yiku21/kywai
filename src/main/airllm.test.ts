import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AIRLLM_DEFAULT_MODEL, AIRLLM_SERVER_PY, airllmInstallCommand } from './airllm'
import { identifyServer, KNOWN_LOCAL_SERVERS } from './localServers'
import { AIRLLM_PORT } from '@shared/localEngines'

const hasPython = spawnSync('python3', ['--version']).status === 0

// Un AirLLM y un PyTorch de mentira: el tokenizador cuenta palabras y el modelo «contesta» repitiendo la última.
const FAKE_AIRLLM = `
class Ids:
    def __init__(self, n): self.n = n; self.shape = (1, n)
    def to(self, dev): return self
    def numpy(self): return [list(range(self.n))]
class Tok:
    def apply_chat_template(self, msgs, tokenize=False, add_generation_prompt=True):
        return ' '.join(m['content'] for m in msgs)
    def __call__(self, text, **kw):
        self.last = text.split()[-1]
        return {'input_ids': Ids(len(text.split()))}
    def decode(self, seq, skip_special_tokens=True):
        return ' '.join(seq)
class Out:
    def __init__(self, seqs): self.sequences = seqs
class Model:
    tokenizer = Tok()
    def generate(self, ids, max_new_tokens=1, **kw):
        return Out([['x'] * ids.shape[1] + ['eco:', self.tokenizer.last]])
class AutoModel:
    @staticmethod
    def from_pretrained(name): return Model()
`
const FAKE_TORCH = `
class cuda:
    @staticmethod
    def is_available(): return False
`

describe('AirLLM', () => {
  it('su servidor se reconoce como AirLLM en su puerto', () => {
    expect(KNOWN_LOCAL_SERVERS.some((s) => s.port === AIRLLM_PORT && s.name === 'AirLLM')).toBe(true)
    expect(identifyServer(AIRLLM_PORT, [{ id: AIRLLM_DEFAULT_MODEL, owned_by: 'airllm' }])).toBe('AirLLM')
  })

  it('la instalación usa su propio entorno de Python, MLX en Mac, y enciende el servidor si no responde', () => {
    const mac = airllmInstallCommand('darwin')
    expect(mac).toContain('python3 -m venv .venv')
    expect(mac).toContain('pip install -U pip airllm mlx')
    expect(mac).toContain(`127.0.0.1:${AIRLLM_PORT}`)
    expect(airllmInstallCommand('linux')).not.toContain(' mlx')
    expect(airllmInstallCommand('win32')).toContain('pythonw.exe')
  })

  it.skipIf(!hasPython || process.platform === 'darwin')('el servidor contesta como OpenAI (con un AirLLM de mentira)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'airllm-'))
    const fakes = join(dir, 'fakes')
    mkdirSync(join(fakes, 'airllm'), { recursive: true })
    mkdirSync(join(fakes, 'torch'), { recursive: true })
    writeFileSync(join(fakes, 'airllm', '__init__.py'), FAKE_AIRLLM)
    writeFileSync(join(fakes, 'torch', '__init__.py'), FAKE_TORCH)
    writeFileSync(join(dir, 'server.py'), AIRLLM_SERVER_PY)
    const port = 18000 + Math.floor(Math.random() * 1000)
    const proc = spawn('python3', [join(dir, 'server.py')], { env: { ...process.env, PYTHONPATH: fakes, AIRLLM_PORT: String(port), AIRLLM_MODEL: 'prueba/modelo' }, stdio: 'ignore' })
    try {
      const base = `http://127.0.0.1:${port}`
      let models: { data: unknown[] } | null = null
      for (let i = 0; i < 50 && !models; i++) {
        models = (await fetch(`${base}/v1/models`).then((r) => r.json()).catch(() => null)) as { data: unknown[] } | null
        if (!models) await new Promise((r) => setTimeout(r, 100))
      }
      expect(models?.data).toEqual([{ id: 'prueba/modelo', object: 'model', owned_by: 'airllm' }])
      const res = await fetch(`${base}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'prueba/modelo', messages: [{ role: 'user', content: 'di hola' }], tools: [{ type: 'function' }], stream: false })
      })
      const j = (await res.json()) as { choices: { message: { role: string; content: string } }[] }
      expect(res.status).toBe(200)
      expect(j.choices[0].message).toEqual({ role: 'assistant', content: 'eco: hola' })
    } finally {
      proc.kill()
    }
  }, 20_000)
})
