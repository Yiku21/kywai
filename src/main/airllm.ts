import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AIRLLM_PORT } from '@shared/localEngines'

// AirLLM (github.com/lyogavin/airllm, Apache-2.0) corre modelos grandes con poca memoria de la tarjeta gráfica cargando
// el modelo capa a capa desde el disco. Es una librería de Python sin servidor: kywai le pone uno pequeño, compatible
// con OpenAI, en 127.0.0.1 (solo este equipo), y el agente local lo usa como «otro servidor» por la dirección de
// Colibri (config.colibriUrl). Es MUY lento (segundos o minutos por respuesta) y no sabe usar herramientas: se ofrece
// porque lo pidió el equipo (23 nov 2026), con ese aviso. Necesita una tarjeta NVIDIA o un Mac con chip Apple.

/** Carpeta de AirLLM: su entorno de Python, el servidor de kywai y el modelo elegido (model.txt). */
export const AIRLLM_DIR = join(homedir(), 'airllm')
/** El modelo de fábrica: pequeño para lo que es AirLLM (unos 15 GB), para que la primera prueba no tarde horas. */
export const AIRLLM_DEFAULT_MODEL = 'Qwen/Qwen2.5-7B-Instruct'

/** ¿Ya se instaló aquí? (el servidor de kywai y su entorno de Python). */
export function airllmInstalled(): boolean {
  return existsSync(join(AIRLLM_DIR, 'server.py')) && (existsSync(join(AIRLLM_DIR, '.venv', 'bin', 'python')) || existsSync(join(AIRLLM_DIR, '.venv', 'Scripts', 'python.exe')))
}

/**
 * El servidor: /v1/models y /v1/chat/completions (sin streaming, que es como los pide kywai). Carga el modelo al
 * arrancar, en segundo plano (la primera vez lo descarga y lo parte en capas, que tarda); las peticiones esperan a que
 * esté. Una respuesta a la vez. Las herramientas que mande kywai se ignoran: contesta solo con texto.
 */
export const AIRLLM_SERVER_PY = `# Servidor de kywai para AirLLM (lo escribe la app; se vuelve a escribir al reinstalar).
import json, os, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('AIRLLM_PORT', '${AIRLLM_PORT}'))
MODEL_FILE = os.path.join(HERE, 'model.txt')
MODEL = os.environ.get('AIRLLM_MODEL') or (open(MODEL_FILE, encoding='utf-8').read().strip() if os.path.exists(MODEL_FILE) else '') or '${AIRLLM_DEFAULT_MODEL}'
MAX_TOKENS = 512
state = {'model': None, 'error': None}
ready = threading.Event()
busy = threading.Lock()


def load():
    try:
        from airllm import AutoModel
        state['model'] = AutoModel.from_pretrained(MODEL)
    except Exception as e:  # noqa: BLE001
        state['error'] = str(e) or e.__class__.__name__
    ready.set()


def text_of(content):
    if isinstance(content, list):
        return ''.join(p.get('text', '') for p in content if isinstance(p, dict))
    return content if isinstance(content, str) else ''


def prompt_of(tok, messages):
    msgs = []
    for m in messages:
        role = m.get('role')
        msgs.append({'role': role if role in ('system', 'user', 'assistant') else 'user', 'content': text_of(m.get('content'))})
    try:
        return tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    except Exception:  # noqa: BLE001
        return '\\n'.join(m['role'] + ': ' + m['content'] for m in msgs) + '\\nassistant:'


def generate(messages, max_tokens):
    model = state['model']
    tok = model.tokenizer
    ids = tok(prompt_of(tok, messages), return_tensors='pt', return_attention_mask=False, truncation=True, max_length=8192, padding=False)['input_ids']
    if sys.platform == 'darwin':
        import mlx.core as mx
        out = model.generate(mx.array(ids.numpy()), max_new_tokens=max_tokens, use_cache=True, return_dict_in_generate=True)
        if isinstance(out, str):
            return out
        seq = out.sequences[0] if hasattr(out, 'sequences') else out[0]
        return tok.decode(list(seq)[ids.shape[1]:], skip_special_tokens=True)
    import torch
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    out = model.generate(ids.to(dev), max_new_tokens=max_tokens, use_cache=True, return_dict_in_generate=True)
    return tok.decode(out.sequences[0][ids.shape[1]:], skip_special_tokens=True)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, body):
        data = json.dumps(body).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.rstrip('/') in ('/v1/models', '/models'):
            return self.reply(200, {'object': 'list', 'data': [{'id': MODEL, 'object': 'model', 'owned_by': 'airllm'}]})
        self.reply(404, {'error': {'message': 'not found'}})

    def do_POST(self):
        if self.path.rstrip('/') not in ('/v1/chat/completions', '/chat/completions'):
            return self.reply(404, {'error': {'message': 'not found'}})
        try:
            req = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        except Exception:  # noqa: BLE001
            return self.reply(400, {'error': {'message': 'JSON no valido'}})
        ready.wait()
        if state['error']:
            return self.reply(500, {'error': {'message': 'AirLLM no pudo cargar ' + MODEL + ': ' + state['error']}})
        max_tokens = max(1, min(int(req.get('max_tokens') or MAX_TOKENS), 4096))
        with busy:
            try:
                text = generate(req.get('messages') or [], max_tokens)
            except Exception as e:  # noqa: BLE001
                return self.reply(500, {'error': {'message': str(e) or e.__class__.__name__}})
        self.reply(200, {
            'id': 'airllm-' + str(int(time.time() * 1000)), 'object': 'chat.completion', 'created': int(time.time()), 'model': MODEL,
            'choices': [{'index': 0, 'message': {'role': 'assistant', 'content': text.strip()}, 'finish_reason': 'stop'}]
        })


if __name__ == '__main__':
    threading.Thread(target=load, daemon=True).start()
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
`

/** Escribe el servidor (y el modelo de fábrica si aún no hay uno elegido) en ~/airllm. */
export function writeAirllmServer(): void {
  mkdirSync(AIRLLM_DIR, { recursive: true })
  writeFileSync(join(AIRLLM_DIR, 'server.py'), AIRLLM_SERVER_PY)
  const model = join(AIRLLM_DIR, 'model.txt')
  if (!existsSync(model)) writeFileSync(model, `${AIRLLM_DEFAULT_MODEL}\n`)
}

/**
 * Instala AirLLM en su entorno de Python (~/airllm/.venv) y enciende el servidor en segundo plano. Se puede repetir:
 * si ya está instalado solo lo actualiza y vuelve a encenderlo (es también el «Encender» de AirLLM).
 */
export function airllmInstallCommand(platform: NodeJS.Platform = process.platform): string {
  const url = `http://127.0.0.1:${AIRLLM_PORT}/v1/models`
  if (platform === 'win32') {
    const script = [
      "$ErrorActionPreference='Stop'",
      "$d=Join-Path $env:USERPROFILE 'airllm'",
      "$py=Join-Path $d '.venv\\Scripts\\python.exe'",
      "if (!(Test-Path $py)) { python -m venv (Join-Path $d '.venv') }",
      '& $py -m pip install -U pip airllm',
      `try { Invoke-WebRequest '${url}' -UseBasicParsing -TimeoutSec 2 | Out-Null } catch { Start-Process -WindowStyle Hidden -FilePath (Join-Path $d '.venv\\Scripts\\pythonw.exe') -ArgumentList (Join-Path $d 'server.py') -WorkingDirectory $d }`,
      `for ($i=0; $i -lt 30; $i++) { try { Invoke-WebRequest '${url}' -UseBasicParsing -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep 2 } }`
    ].join('; ')
    return `powershell -NoProfile -ExecutionPolicy Bypass -Command "${script}"`
  }
  // En Mac, AirLLM usa MLX (el chip Apple) en vez de CUDA.
  const extra = platform === 'darwin' ? ' mlx' : ''
  return (
    'cd "$HOME/airllm" && { [ -x .venv/bin/python ] || python3 -m venv .venv; } && ' +
    `.venv/bin/python -m pip install -U pip airllm${extra} && ` +
    `{ curl -fsS --max-time 2 ${url} >/dev/null 2>&1 || nohup .venv/bin/python server.py >server.log 2>&1 & } && ` +
    `for i in $(seq 30); do curl -fsS --max-time 2 ${url} >/dev/null 2>&1 && break; sleep 2; done`
  )
}
