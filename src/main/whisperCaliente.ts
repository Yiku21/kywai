// Whisper «caliente» (17 dic 2026: «Manos libres tarda 5 o 6 segundos desde que le pides algo»). Antes, cada
// frase arrancaba un programa nuevo (uvx whisper-ctranslate2) que cargaba el modelo de voz desde el disco: solo eso se
// comía varios segundos por frase. Ahora un solo proceso de Python carga el modelo una vez y se queda esperando audios:
// cada frase tarda lo que tarda en transcribirse (≈1 s para una frase corta). Se apaga solo tras un rato sin usarse.
//
// Protocolo (una línea JSON por mensaje): kywai manda {"id", "path", "lang"} y el proceso contesta {"id", "text", "conf"} o
// {"id", "error"} (conf: lo seguro que está de lo que oyó, de 0 a 1, si lo sabe); al arrancar dice {"ready": true}. Usa faster-whisper, la misma librería y la misma caché de modelos
// que whisper-ctranslate2, así que no descarga nada nuevo si ya se dictó alguna vez.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { usableCpus } from './usableMemory'

/** Sin frases en este rato, se apaga (el modelo ocupa memoria: ≈0,5 GB «small», ≈1,6 GB «large-v3-turbo»). */
export const IDLE_MS = 10 * 60_000
/** Lo más que se espera a que arranque (la primera vez instala faster-whisper y puede bajar el modelo). */
export const READY_MS = 5 * 60_000
/** Lo más que se espera una frase ya con el modelo cargado. */
export const REPLY_MS = 60_000

export const SCRIPT = `
import sys, json, os, wave, re, math
import numpy as np
from faster_whisper import WhisperModel
from faster_whisper.vad import get_speech_timestamps
model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", 
                     # Los del cupo del espacio (los pasa kywai): con más hilos que cupo, el sistema los frena a todos.
                     cpu_threads=min(10, int(sys.argv[2]) if len(sys.argv) > 2 else os.cpu_count() or 4))
hands_es = ("Control del ordenador por voz. ¡Para! ¡Detente! ¡Para ya! ¡Alto! ¡Cancela! "
            "Pulsa el botón de ayuda. Selecciona. Haz clic en el enlace. Pulsa Buscar. Imágenes. "
            "Vista previa. Configuración. Abre el primer mensaje. Pestaña nueva. Pulsa la X. Clic en el cinco.")

def confidence(segs):
    # Media de la seguridad de cada frase, según lo larga que es. None si la librería no la da.
    known = [(len(s.text.strip()), s.avg_logprob) for s in segs if getattr(s, "avg_logprob", None) is not None]
    size = sum(n for n, _ in known)
    return round(sum(n * math.exp(min(0, p)) for n, p in known) / size, 3) if size else None

def decode(audio, lang, fast, draft=False, sure=None, hint=None):
    options = {"temperature": 0.0, "initial_prompt": hands_es if lang == "es" else None} if fast else {}
    # Borrador del dictado en directo: se repite cada poco, así que va a lo más rápido.
    if draft:
        options = {"temperature": 0.0}
    # Los nombres que Whisper no conoce (dictado en directo).
    if hint and not fast:
        options["initial_prompt"] = hint
    segs, _ = model.transcribe(audio, language=lang or None, vad_filter=not fast,
                               condition_on_previous_text=False, beam_size=1 if draft else 3 if fast else 5, **options)
    segs = list(segs)
    if sure is not None:
        sure.append(confidence(segs))
    return " ".join(s.text.strip() for s in segs).strip()

def decode_words(audio, lang):
    # Para las grabaciones: cuándo suena cada palabra, para saber quién la dice.
    segs, _ = model.transcribe(audio, language=lang or None, vad_filter=True, condition_on_previous_text=False,
                               beam_size=5, word_timestamps=True)
    segs = list(segs)
    return confidence(segs), [{"text": s.text.strip(), "words": [[round(w.start, 2), round(w.end, 2), w.word.strip()] for w in s.words or [] if w.word.strip()]}
            for s in segs]

def recover_stop(audio, text):
    # Otra escucha, solo para palabras breves. Nunca sustituir la primera por una acción o un «sí».
    if len(audio) > 20000:  # 1,25 s a 16 kHz
        return text
    word = text.lower().strip(" ¡!¿?.,")
    if not re.fullmatch("[a-záéíóúñ]{4,10}", word) or word in {
        "para", "detente", "cancela", "cancelar", "alto", "basta", "quieto", "stop", "parar", "párate",
        "sube", "baja", "atrás", "adelante", "copia", "pega", "escape", "enter", "intro", "deshaz"
    }:
        return text
    slower = np.interp(np.arange(0, len(audio), 0.8), np.arange(len(audio)), audio).astype(np.float32)
    retry = decode(slower, "es", True).lower().strip(" ¡!¿?.,")
    # Evitar que una palabra de longitud muy distinta (p. ej. «clic» y «cancela») provoque una parada.
    if retry in {"para", "detente", "cancela", "alto"} and abs(len(retry) - len(word)) <= 1:
        return retry
    return text

print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    try:
        req = json.loads(line)
    except Exception:
        continue
    try:
        fast = req.get("hands",False)
        audio = req["path"]
        if req.get("words"):
            conf, parts = decode_words(audio, req.get("lang"))
            reply = {"id": req.get("id"), "text": " ".join(p["text"] for p in parts).strip(), "parts": parts}
            if conf is not None:
                reply["conf"] = conf
            print(json.dumps(reply, ensure_ascii=False), flush=True)
            continue
        if fast:
            with wave.open(audio, "rb") as wav:
                if (wav.getframerate(),wav.getsampwidth(),wav.getnchannels()) != (16000,2,1):
                    raise ValueError("WAV incompatible")
                audio = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32) / 32768
            # Si no hay habla, Whisper puede repetir el ejemplo de la instrucción.
            # Detectar voz sin cortar los extremos de una orden breve como «para».
            if not len(audio) or (req.get("lang") == "es" and not get_speech_timestamps(audio, min_speech_duration_ms=64)):
                print(json.dumps({"id": req.get("id"), "text": ""}), flush=True)
                continue
        sure = []
        text = decode(audio, req.get("lang"), fast, req.get("draft", False), sure, req.get("hint"))
        if fast and req.get("lang") == "es" and sys.argv[1] == "base":
            text = recover_stop(audio, text)
        reply = {"id": req.get("id"), "text": text}
        if sure[0] is not None:
            reply["conf"] = sure[0]
        print(json.dumps(reply, ensure_ascii=False), flush=True)
    except Exception as e:
        print(json.dumps({"id": req.get("id"), "error": str(e)[:300]}), flush=True)
`

/** Una frase con sus palabras: [empieza, acaba, palabra], en segundos. */
export interface WhisperPart {
  text: string
  words: [number, number, string][]
}
/** Lo que oyó y lo seguro que está (0 a 1), si lo dice. */
export interface Oido {
  text: string
  conf?: number
  parts?: WhisperPart[]
}
export type WhisperReply = { ready: true } | ({ id: number } & Oido) | { id: number; error: string }

/** Lee una línea del proceso. null si no es un mensaje suyo (avisos de Python, barras de descarga…). */
export function parseWhisperLine(line: string): WhisperReply | null {
  const s = line.trim()
  if (!s.startsWith('{')) return null
  try {
    const o = JSON.parse(s) as Record<string, unknown>
    if (o.ready === true) return { ready: true }
    if (typeof o.id !== 'number') return null
    if (typeof o.text === 'string')
      return { id: o.id, text: o.text, ...(typeof o.conf === 'number' ? { conf: o.conf } : {}), ...(Array.isArray(o.parts) ? { parts: o.parts as WhisperPart[] } : {}) }
    if (typeof o.error === 'string') return { id: o.id, error: o.error }
    return null
  } catch {
    return null
  }
}

interface Pending {
  ok: (oido: Oido) => void
  fail: (e: Error) => void
  timer: NodeJS.Timeout
}

// Dos procesos: uno para lo inmediato (órdenes breves y borradores del dictado en directo, modelo pequeño) y otro para
// el modelo bueno. Así no se expulsan el uno al otro. En el espacio, el primero puede quedarse siempre cargado.
function worker(resident: boolean, name = '') {
  let proc: ChildProcessWithoutNullStreams | null = null
  let procModel = ''
  let ready: Promise<void> | null = null
  let nextId = 1
  const pending = new Map<number, Pending>()
  let idle: NodeJS.Timeout | null = null
  let lastErr = ''

  function scriptPath(): string {
    const dir = join(tmpdir(), 'kywai-whisper-' + process.pid + name)
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'servidor.py')
    writeFileSync(file, SCRIPT)
    return file
  }

  function failAll(e: Error): void {
    for (const [id, p] of pending) {
      clearTimeout(p.timer)
      pending.delete(id)
      p.fail(e)
    }
  }

  /** Apaga el proceso (al quedarse sin usar, al cambiar de modelo o al cerrar kywai). */
  function stopWhisper(): void {
    if (idle) clearTimeout(idle)
    idle = null
    const p = proc
    proc = null
    ready = null
    failAll(new Error('Whisper se apagó'))
    try {
      p?.kill()
    } catch {
      // Ya estaba cerrado.
    }
  }

  function touch(): void {
    if (idle) clearTimeout(idle)
    if (resident) return
    idle = setTimeout(stopWhisper, IDLE_MS)
    idle.unref?.()
  }

  /** Arranca el proceso (si no está ya) y espera a que tenga el modelo cargado. */
  function warmWhisper(model: string): Promise<void> {
    touch()
    if (proc && ready && procModel === model) return ready
    if (proc) stopWhisper()
    touch()
    procModel = model
    lastErr = ''
    const child = spawn('uv', ['run', '--no-project', '--with', 'faster-whisper==1.2.1', '--with', 'av==16.0.1', 'python', scriptPath(), model, String(usableCpus())], {
      windowsHide: true,
      env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }
    })
    proc = child
    ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Whisper tardó demasiado en arrancar'))
        if (proc === child) stopWhisper()
      }, READY_MS)
      let buf = ''
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => {
        buf += chunk
        let nl: number
        while ((nl = buf.indexOf('\n')) >= 0) {
          const msg = parseWhisperLine(buf.slice(0, nl))
          buf = buf.slice(nl + 1)
          if (!msg) continue
          if ('ready' in msg) {
            clearTimeout(timer)
            resolve()
            continue
          }
          const p = pending.get(msg.id)
          if (!p) continue
          pending.delete(msg.id)
          clearTimeout(p.timer)
          if ('error' in msg) p.fail(new Error(msg.error))
          else p.ok({ text: msg.text, ...(msg.conf === undefined ? {} : { conf: msg.conf }), ...(msg.parts ? { parts: msg.parts } : {}) })
        }
      })
      child.stderr.setEncoding('utf8')
      child.stderr.on('data', (chunk: string) => {
        const line = chunk.split('\n').map((l) => l.trim()).filter((l) => l && !/warn|symlink|developer mode|%\|/i.test(l)).pop()
        if (line) lastErr = line.slice(0, 200)
      })
      const gone = (why: string): void => {
        clearTimeout(timer)
        reject(new Error(`Whisper no arrancó${why ? `: ${why}` : ''}`))
        if (proc === child) {
          proc = null
          ready = null
          failAll(new Error(`Whisper se cerró${lastErr ? `: ${lastErr}` : ''}`))
        }
      }
      child.on('error', (e) => gone(e.message))
      child.on('exit', () => gone(lastErr))
    })
    // Que un fallo al arrancar sin nadie esperando no salga como error sin atender.
    ready.catch(() => {})
    return ready
  }

  async function ask(model: string, msg: Record<string, unknown>, replyMs = REPLY_MS): Promise<Oido> {
    await warmWhisper(model)
    const child = proc
    if (!child) throw new Error('Whisper no está en marcha')
    touch()
    const id = nextId++
    return new Promise<Oido>((ok, fail) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        fail(new Error('Whisper no contestó a tiempo'))
      }, replyMs)
      pending.set(id, { ok, fail, timer })
      child.stdin.write(`${JSON.stringify({ id, ...msg })}\n`)
    })
  }
  /** Transcribe un audio con el proceso caliente (lo arranca si hace falta). Devuelve el texto tal cual. */
  const transcribeWarm = async (path: string, lang: string, model: string, hands = false, draft = false, hint = ''): Promise<Oido> =>
    ask(model, { path, lang, hands, draft, ...(hint ? { hint } : {}) })
  /** Igual, con los tiempos de cada palabra. Tarda algo más. */
  const transcribeWarmWords = async (path: string, lang: string, model: string): Promise<Oido> =>
    ask(model, { path, lang, words: true }, 3 * REPLY_MS)
  return { warmWhisper, transcribeWarm, transcribeWarmWords, stopWhisper }
}

const normal = worker(false)
export const residentHands = process.env.KYWAI_CLOUD === '1' && process.env.KYWAI_WHISPER_RESIDENTE === '1'
const handsWorker = worker(residentHands, '-manos')

// El borrador del dictado, cuando usa un modelo mejor que el de «Manos libres»: aparte, para no echarlo de la memoria.
const draftWorker = worker(false, '-borrador')
let draftReady = ''
let draftLoad: Promise<void> | null = null
let draftFailedAt = 0

/** Carga el modelo del borrador sin esperar; dice si ya está listo. */
export function draftIsReady(model: string): boolean {
  if (Date.now() - draftFailedAt < 60_000) return false
  const load = draftWorker.warmWhisper(model)
  // Otra carga (se había apagado sin usarse): hasta que acabe, los borradores van con el rápido.
  if (load !== draftLoad) {
    draftLoad = load
    draftReady = ''
    load.then(
      () => draftLoad === load && (draftReady = model),
      () => draftLoad === load && (draftFailedAt = Date.now())
    )
  }
  return draftReady === model
}

export function transcribeDraft(path: string, lang: string, model: string, hint: string): Promise<Oido> {
  return (draftReady === model ? draftWorker : handsWorker).transcribeWarm(path, lang, model, false, true, hint)
}

export function warmWhisper(model: string): Promise<void> {
  return handsWorker.warmWhisper(model)
}

/** Deja listo el modelo bueno (el que repasa cada trozo del dictado). Si falla, no se reintenta en un minuto. */
let warmFailedAt = 0
export function warmFinal(model: string): void {
  if (Date.now() - warmFailedAt < 60_000) return
  normal.warmWhisper(model).catch(() => (warmFailedAt = Date.now()))
}

export function transcribeWarm(path: string, lang: string, model: string, hands = false, hint = ''): Promise<Oido> {
  return (hands ? handsWorker : normal).transcribeWarm(path, lang, model, hands, false, hint)
}

export function transcribeWarmWords(path: string, lang: string, model: string): Promise<Oido> {
  return normal.transcribeWarmWords(path, lang, model)
}

export function stopWhisper(): void {
  normal.stopWhisper()
  handsWorker.stopWhisper()
  draftWorker.stopWhisper()
}
