import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { parseWhisperLine, SCRIPT } from './whisperCaliente'

const python = process.platform === 'win32' ? 'python' : 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0

describe('Whisper caliente', () => {
  it.runIf(hasPython)('la segunda escucha solo puede parar, nunca confirmar ni modificar el dictado', () => {
    // Ejecutar el trabajador real sin descargar modelos ni necesitar numpy en CI.
    const code = `
import io, json, sys, wave
from types import SimpleNamespace as NS
from unittest.mock import MagicMock
source = sys.stdin.read()
samples = MagicMock()
samples.__len__.return_value = 8000
samples.astype.return_value = samples
samples.__truediv__.return_value = samples
sys.modules['numpy'] = NS(frombuffer=lambda *a, **k: samples, float32=float, interp=lambda *a: samples, arange=lambda *a: [])
wave.open = MagicMock()
wav = wave.open.return_value.__enter__.return_value
wav.getframerate.return_value, wav.getsampwidth.return_value, wav.getnchannels.return_value = 16000, 2, 1
voice = iter([[], [1], [1], [1]])
sys.modules['faster_whisper.vad'] = NS(get_speech_timestamps=lambda *a, **k: next(voice))
answers = iter(['Tazena', '¡Cancela!', 'Duda', 'Sí', 'Pista', 'Pulsa Buscar', 'Dictado', 'English'])
def transcribe(audio, **kwargs):
    return [NS(text=next(answers))], None
sys.modules['faster_whisper'] = NS(WhisperModel=lambda *a, **k: NS(transcribe=transcribe))
sys.stdin = [json.dumps(dict(id=i, path='voz.wav', hands=i!=4, lang='en' if i==5 else 'es')) for i in range(6)]
exec(source)
`
    const r = spawnSync(python, ['-I', '-X', 'utf8', '-c', code, 'base'], { input: SCRIPT, encoding: 'utf8' })
    expect(r.status, r.stderr).toBe(0)
    const replies = r.stdout.trim().split(/\r?\n/).slice(1).map(line => JSON.parse(line).text ?? JSON.parse(line).error)
    expect(replies).toEqual(['', 'cancela', 'Duda', 'Pista', 'Dictado', 'English'])
  })

  it.runIf(hasPython)('dice lo seguro que está de lo que oyó, según lo larga que es cada frase', () => {
    const code = `
import json, sys
from types import SimpleNamespace as NS
source = sys.stdin.read()
sys.modules['numpy'] = NS()
sys.modules['faster_whisper.vad'] = NS(get_speech_timestamps=None)
segs = [NS(text=' aaaaaaaaa', avg_logprob=-0.1), NS(text='b', avg_logprob=-3.0)]
sys.modules['faster_whisper'] = NS(WhisperModel=lambda *a, **k: NS(transcribe=lambda *a, **k: (iter(segs), None)))
sys.stdin = [json.dumps(dict(id=1, path='voz.wav', lang='es'))]
exec(source)
`
    const r = spawnSync(python, ['-I', '-X', 'utf8', '-c', code, 'small'], { input: SCRIPT, encoding: 'utf8' })
    expect(r.status, r.stderr).toBe(0)
    expect(JSON.parse(r.stdout.trim().split(/\r?\n/)[1]!)).toEqual({ id: 1, text: 'aaaaaaaaa b', conf: 0.819 })
  })

  it('los borradores del dictado van a lo más rápido, sin las órdenes de «Manos libres»', () => {
    expect(SCRIPT).toContain('beam_size=1 if draft')
    expect(SCRIPT).toMatch(/if draft:\n\s+options = \{"temperature": 0\.0\}/)
  })

  it.runIf(hasPython)('usa los hilos que se le dicen, y la pista solo en el dictado', () => {
    const code = `
import json, sys
from types import SimpleNamespace as NS
source = sys.stdin.read()
sys.modules['numpy'] = NS()
sys.modules['faster_whisper.vad'] = NS(get_speech_timestamps=None)
seen = []
def model(*a, **k):
    seen.append(k['cpu_threads'])
    return NS(transcribe=lambda audio, **o: (seen.append(o.get('initial_prompt')), (iter([]), None))[1])
sys.modules['faster_whisper'] = NS(WhisperModel=model)
sys.stdin = [json.dumps(dict(id=1, path='v.wav', lang='es', draft=True, hint='kywai')), json.dumps(dict(id=2, path='v.wav', lang='es'))]
exec(source)
print(json.dumps(seen))
`
    const r = spawnSync(python, ['-I', '-X', 'utf8', '-c', code, 'small', '2'], { input: SCRIPT, encoding: 'utf8' })
    expect(r.status, r.stderr).toBe(0)
    expect(JSON.parse(r.stdout.trim().split(/\r?\n/).pop()!)).toEqual([2, 'kywai', null])
  })

  it('entiende los mensajes del proceso y descarta el resto', () => {
    expect(parseWhisperLine('{"ready": true}')).toEqual({ ready: true })
    expect(parseWhisperLine('{"id": 3, "text": "abre una pestaña"}\r')).toEqual({ id: 3, text: 'abre una pestaña' })
    expect(parseWhisperLine('{"id": 3, "text": "hola", "conf": 0.42}')).toEqual({ id: 3, text: 'hola', conf: 0.42 })
    expect(parseWhisperLine('{"id": 4, "error": "archivo roto"}')).toEqual({ id: 4, error: 'archivo roto' })
    expect(parseWhisperLine('{"id": 5, "text": "hola", "parts": [{"text": "hola", "words": [[0, 0.4, "hola"]]}]}')).toEqual({ id: 5, text: 'hola', parts: [{ text: 'hola', words: [[0, 0.4, 'hola']] }] })
    expect(parseWhisperLine('Downloading model 45%|████')).toBeNull()
    expect(parseWhisperLine('{"id": "x", "text": "a"}')).toBeNull()
    expect(parseWhisperLine('{roto')).toBeNull()
  })
})
