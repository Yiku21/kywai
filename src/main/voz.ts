// El motor de voz de kywai: leer en voz alta las respuestas del chat (el altavoz junto al micrófono), las notas de voz
// de Telegram y WhatsApp y la voz del asistente. Motores: KittenTTS, Piper y Kokoro en el propio equipo (sin internet),
// las voces de Edge (gratis, con internet), la del sistema (macOS), Gemini y ElevenLabs con tu clave, y Voicebox,
// VoiceStudio, Chatterbox y Ming si están en el equipo. El catálogo de voces está en @shared/voces.
// Salió del antiguo estudio de vídeo (15 dic 2026): sigue usando su carpeta «estudio-video» para no perder las voces que
// ya están instaladas en cada equipo.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { recordHealth } from './healthLog'
import { runJob, type JobOut } from './longJob'
import { voiceboxProfiles, voiceboxSpeak, voiceboxUrl, type VoiceboxVoice } from './voicebox'
import type { VideoVoiceInfo } from '@shared/types'
import { EDGE_VOICES, GEMINI_VOICES, KOKORO_VOICE_LIST, MAC_VOICES, LANG_VOICES, PIPER_VOICES, READ_EXTRA_VOICES, KITTEN_HEAVY_LANGS, KITTEN_VOICES, kittenVoice, parseVoiceId, defaultVoiceFor, defaultReadVoiceFor, type VoiceEngine } from '@shared/voces'
import { tr } from '@shared/i18n'
import { VOICESTUDIO_DEFAULT_VOICE, voicestudioSpeak, voicestudioVoices } from './voicestudio'
import { elevenKey, elevenLine, elevenSpeak, elevenVoices } from './elevenlabs'
import { lightStudio, sharedStudioDir, useSharedStudio } from './videoCloud'
import { KOKORO_LANGS, VOICE_SAMPLES, voiceSampleFile } from '@shared/voiceSamples'

/** HyperFrames, que trae la voz Kokoro (`hyperframes tts`). Lo lee también nube/docker/instalar-estudio-video.sh. */
export const HYPERFRAMES_VERSION = '0.9.26'

const IS_WIN = process.platform === 'win32'

const IS_MAC = process.platform === 'darwin'

/** Voz de Gemini (la misma clave que las imágenes): se prueba en orden por si alguno deja de existir. */
// Primero Pro (actúa mejor: emoción y diálogos más naturales); si no está o se agota la cuota, Flash.
const GEMINI_TTS_MODELS = ['gemini-2.5-pro-preview-tts', 'gemini-2.5-flash-preview-tts']

let root = ''

export function initVoz(workspaceRoot: string): void {
  root = join(workspaceRoot, 'estudio-video')
  // En kywai cloud, si la imagen trae el estudio ya instalado, se usa ese (videoCloud.ts).
  useSharedStudio(root)
}

const bin = (name: string): string => join(root, 'node_modules', '.bin', IS_WIN ? `${name}.cmd` : name)

const venvPython = (): string => join(root, '.venv', IS_WIN ? 'Scripts\\python.exe' : 'bin/python')

type RunOut = JobOut

/**
 * Lanza un programa del estudio con el vigilante común (longJob.ts): tiempo máximo, tiempo máximo sin avanzar, corte
 * con todo lo que abrió y la promesa que se resuelve siempre. Nació aquí (un render colgado casi 4 horas) y ahora lo
 * usan también los recortes, las demos, /aprender y las instalaciones.
 */
export const run = runJob

async function has(cmd: string, args: string[] = ['-version']): Promise<boolean> {
  return (await run(cmd, args, { timeoutMs: 15_000 })).code === 0
}

/** Clave de API de Gemini: la del entorno o la que guarda Gemini CLI (~/.gemini/.env), donde la escribe el asistente. */
export function geminiApiKey(): string | null {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim()
  for (const f of [join(homedir(), '.gemini', '.env'), join(homedir(), '.env')]) {
    try {
      const m = /^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*["']?([^"'\r\n]+)/m.exec(readFileSync(f, 'utf8'))
      if (m?.[1]?.trim()) return m[1].trim()
    } catch {
      /* no está */
    }
  }
  return null
}

async function systemVoice(): Promise<boolean> {
  if (IS_MAC) return has('say', ['-v', '?'])
  if (IS_WIN) return true // System.Speech viene con Windows.
  return has('espeak-ng', ['--version'])
}

/** Kokoro y Manim piden Python 3.10 o más nuevo (el python3 que trae macOS es el 3.9). */
const MIN_PY: [number, number] = [3, 10]

async function pyVersion(cmd: string): Promise<[number, number] | null> {
  const r = await run(cmd, ['-c', 'import sys; print(sys.version_info[0], sys.version_info[1])'], { timeoutMs: 20_000 })
  const m = r.code === 0 ? r.out.trim().match(/^(\d+) (\d+)/) : null
  return m ? [Number(m[1]), Number(m[2])] : null
}

const newEnough = (v: [number, number] | null): boolean => !!v && (v[0] > MIN_PY[0] || (v[0] === MIN_PY[0] && v[1] >= MIN_PY[1]))

/** El Python más nuevo del equipo que sirva (3.10+): primero los de versión concreta y los de Homebrew. */
async function findPython(): Promise<string | null> {
  const minors = [13, 12, 11, 10]
  const cands = IS_WIN
    ? ['python', 'python3']
    : [
        ...minors.flatMap((m) => [`/opt/homebrew/bin/python3.${m}`, `/usr/local/bin/python3.${m}`]),
        ...minors.map((m) => `python3.${m}`),
        '/opt/homebrew/bin/python3',
        '/usr/local/bin/python3',
        'python3'
      ]
  for (const c of cands) {
    if (c.startsWith('/') && !existsSync(c)) continue
    if (newEnough(await pyVersion(c))) return c
  }
  return null
}

/** uv (de Astral): crea el entorno con un Python nuevo descargado aparte, sin administrador. */
async function findUv(): Promise<string | null> {
  const home = homedir()
  for (const c of ['uv', join(home, '.local', 'bin', IS_WIN ? 'uv.exe' : 'uv'), join(home, '.cargo', 'bin', IS_WIN ? 'uv.exe' : 'uv')]) {
    if ((c === 'uv' || existsSync(c)) && (await has(c, ['--version']))) return c
  }
  return null
}

/** uv, instalándolo con el instalador oficial si no está (para el usuario, sin administrador). */
async function ensureUv(onLine: (l: string) => void): Promise<string | null> {
  const uv = await findUv()
  if (uv) return uv
  onLine('Instalando uv para tener un Python nuevo (sin tocar el del sistema)…')
  await (IS_WIN
    ? run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://astral.sh/uv/install.ps1 | iex'], { timeoutMs: 10 * 60_000, onLine })
    : run('sh', ['-c', 'curl -LsSf https://astral.sh/uv/install.sh | sh'], { timeoutMs: 10 * 60_000, onLine }))
  return findUv()
}

/**
 * El entorno de Python del estudio con un Python 3.10 o más nuevo. Si había uno viejo (p. ej. con el 3.9 de macOS),
 * se rehace. Sin un Python que sirva, lo trae uv (se instala con el instalador oficial si no está).
 */
export async function ensureVenv(onLine: (l: string) => void = () => undefined): Promise<boolean> {
  const venv = join(root, '.venv')
  if (existsSync(venvPython())) {
    if (newEnough(await pyVersion(venvPython()))) return true
    onLine('El entorno de Python del estudio es de una versión vieja: se rehace con una nueva…')
    rmSync(venv, { recursive: true, force: true })
  }
  const py = await findPython()
  if (py) {
    await run(py, ['-m', 'venv', venv], { timeoutMs: 5 * 60_000, onLine })
    if (existsSync(venvPython())) return true
  }
  const uv = await ensureUv(onLine)
  if (!uv) return false
  onLine('Creando el entorno de Python del estudio con Python 3.12…')
  await run(uv, ['venv', '--seed', '--python', '3.12', venv], { timeoutMs: 15 * 60_000, onLine })
  return existsSync(venvPython())
}

export async function kokoroReady(): Promise<boolean> {
  if (!existsSync(venvPython())) return false
  return (await run(venvPython(), ['-c', 'import kokoro_onnx, soundfile'], { timeoutMs: 30_000 })).code === 0
}

/** edge-tts (las voces neuronales de Microsoft Edge: gratis, con internet) en el entorno de Python del estudio. */
export async function edgeReady(): Promise<boolean> {
  if (!existsSync(venvPython())) return false
  return (await run(venvPython(), ['-c', 'import edge_tts'], { timeoutMs: 30_000 })).code === 0
}

/** Instala edge-tts si falta (pesa poco: se hace la primera vez que se usa). */
async function ensureEdge(onLine: (l: string) => void = () => undefined): Promise<boolean> {
  if (await edgeReady()) return true
  if (!(await ensureVenv(onLine))) return false
  await run(venvPython(), ['-m', 'pip', 'install', '--disable-pip-version-check', 'edge-tts'], { timeoutMs: 10 * 60_000, onLine })
  return edgeReady()
}

/** Pasa un WAV a OGG con Opus, lo que Telegram muestra como nota de voz (waitingCall.ts). */
export async function wavToVoiceNote(wav: string, ogg: string): Promise<boolean> {
  const c = await run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-ac', '1', '-c:a', 'libopus', '-b:a', '48k', ogg], { timeoutMs: 60_000 })
  return c.code === 0 && existsSync(ogg) && statSync(ogg).size > 500
}

/** Pasa un audio a WAV mono (lo que espera el montaje) y borra el de origen. */
async function toWav(src: string, out: string, signal?: AbortSignal): Promise<boolean> {
  const c = await run('ffmpeg', ['-y', '-v', 'error', '-i', src, '-ac', '1', '-ar', '24000', out], { timeoutMs: 120_000, signal })
  rmSync(src, { force: true })
  return c.code === 0 && existsSync(out) && statSync(out).size > 1000
}

/** Una frase con una voz de Edge. edge-tts deja un archivo vacío si falla (sin internet), así que se mira el tamaño. */
async function edgeSpeak(voice: string, text: string, out: string, signal?: AbortSignal): Promise<boolean> {
  const mp3 = `${out}.edge.mp3`
  const r = await run(venvPython(), ['-m', 'edge_tts', '--voice', voice, '--text', text, '--write-media', mp3], { timeoutMs: 3 * 60_000, signal })
  if (r.code !== 0 || !existsSync(mp3) || statSync(mp3).size < 1000) {
    rmSync(mp3, { force: true })
    return false
  }
  return toWav(mp3, out, signal)
}

// Las voces de Siri no salen con «say»: hace falta AVSpeechSynthesizer. Un programa pequeño en Swift (se compila una
// vez con swiftc, que viene con las herramientas de línea de órdenes de Xcode) escribe el audio en un archivo.
const MAC_SPEAK_SWIFT = `import AVFoundation
import Foundation
let a = CommandLine.arguments
// voz-mac <identificador> <nombre> <idioma> <archivo con el texto> <salida .caf>
guard a.count >= 6 else { exit(1) }
let ident = a[1], name = a[2], lang = a[3], out = a[5]
let text = (try? String(contentsOfFile: a[4], encoding: .utf8)) ?? ""
var voice = AVSpeechSynthesisVoice(identifier: ident)
if voice == nil { voice = AVSpeechSynthesisVoice.speechVoices().first { $0.name.contains(name) && $0.language == lang } }
guard let v = voice else { FileHandle.standardError.write("No está la voz \\(ident)\\n".data(using: .utf8)!); exit(2) }
let u = AVSpeechUtterance(string: text)
u.voice = v
let synth = AVSpeechSynthesizer()
var file: AVAudioFile?
var done = false
var failed = false
synth.write(u) { buffer in
  guard let pcm = buffer as? AVAudioPCMBuffer else { return }
  if pcm.frameLength == 0 { done = true; return }
  do {
    if file == nil { file = try AVAudioFile(forWriting: URL(fileURLWithPath: out), settings: pcm.format.settings, commonFormat: pcm.format.commonFormat, interleaved: pcm.format.isInterleaved) }
    try file?.write(from: pcm)
  } catch { failed = true; done = true }
}
let limit = Date().addingTimeInterval(300)
while !done && Date() < limit { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
file = nil
exit(done && !failed ? 0 : 3)
`

/** El programa de Swift ya compilado (o null si en este equipo no se puede). */
async function macSpeaker(): Promise<string[] | null> {
  if (!IS_MAC || !root) return null
  const dir = join(root, 'voz-mac')
  const src = join(dir, 'voz.swift')
  const exe = join(dir, 'voz-mac')
  let same = false
  try {
    same = readFileSync(src, 'utf8') === MAC_SPEAK_SWIFT
  } catch {
    /* primera vez */
  }
  if (same && existsSync(exe)) return [exe]
  mkdirSync(dir, { recursive: true })
  writeFileSync(src, MAC_SPEAK_SWIFT)
  rmSync(exe, { force: true })
  const c = await run('swiftc', ['-O', src, '-o', exe], { timeoutMs: 5 * 60_000 })
  if (c.code === 0 && existsSync(exe)) return [exe]
  return (await has('swift', ['--version'])) ? ['swift', src] : null
}

/** Una frase con una voz de macOS (p. ej. Carmen, de Siri). */
async function macSpeak(key: string, text: string, out: string, signal?: AbortSignal): Promise<boolean> {
  const v = MAC_VOICES.find((x) => x.key === key)
  const cmd = v ? await macSpeaker() : null
  if (!v || !cmd) return false
  const caf = `${out}.mac.caf`
  // El texto va en un archivo (los argumentos no llevan bien las comillas y los saltos de línea).
  writeFileSync(`${caf}.txt`, text)
  // Las voces de Siri (Carmen) no las ve un programa compilado con swiftc: macOS solo se las da a `swift` (firmado por
  // Apple). Con ellas va el programa interpretado (tarda unos segundos más en arrancar).
  const prog = v.identifier.includes('.siri.') ? ['swift', join(root, 'voz-mac', 'voz.swift')] : cmd
  const r = await run(prog[0], [...prog.slice(1), v.identifier, v.name, v.lang, `${caf}.txt`, caf], { timeoutMs: 5 * 60_000, signal })
  rmSync(`${caf}.txt`, { force: true })
  if (r.code !== 0 || !existsSync(caf)) {
    rmSync(caf, { force: true })
    return false
  }
  return toWav(caf, out, signal)
}

/** piper-tts en el entorno de Python del estudio. */
export async function piperReady(): Promise<boolean> {
  if (!existsSync(venvPython())) return false
  return (await run(venvPython(), ['-c', 'import piper'], { timeoutMs: 30_000 })).code === 0
}

/** Instala piper-tts si falta (se hace la primera vez que se usa una de sus voces). */
async function ensurePiper(): Promise<boolean> {
  if (await piperReady()) return true
  if (!(await ensureVenv())) return false
  await run(venvPython(), ['-m', 'pip', 'install', '--disable-pip-version-check', 'piper-tts'], { timeoutMs: 10 * 60_000 })
  return piperReady()
}

const PIPER_REPO = 'https://huggingface.co/rhasspy/piper-voices/resolve/main'

const piperDownloads = new Map<string, Promise<string | null>>()

/** El modelo de una voz de Piper en <estudio>/piper/ (se baja la primera vez: .onnx y su .onnx.json). null si no se pudo. */
function piperModel(model: string): Promise<string | null> {
  const name = model.split('/').pop()!
  // En kywai cloud la imagen trae las voces de Piper ya bajadas (solo lectura, compartidas por todas las cuentas).
  const shared = sharedStudioDir()
  if (shared && existsSync(join(shared, 'piper', `${name}.onnx`)) && existsSync(join(shared, 'piper', `${name}.onnx.json`))) return Promise.resolve(join(shared, 'piper', `${name}.onnx`))
  const dir = join(root, 'piper')
  const onnx = join(dir, `${name}.onnx`)
  if (existsSync(onnx) && existsSync(`${onnx}.json`)) return Promise.resolve(onnx)
  let job = piperDownloads.get(name)
  if (!job) {
    job = (async () => {
      mkdirSync(dir, { recursive: true })
      for (const ext of ['.onnx.json', '.onnx']) {
        const res = await fetch(`${PIPER_REPO}/${model}${ext}`, { signal: AbortSignal.timeout(15 * 60_000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const tmp = join(dir, `${name}${ext}.descarga`)
        writeFileSync(tmp, Buffer.from(await res.arrayBuffer()))
        renameSync(tmp, join(dir, `${name}${ext}`))
      }
      return onnx
    })()
      .catch((e) => {
        console.warn('[cowork] no se pudo bajar la voz de Piper', name, (e as Error).message)
        return null
      })
      .finally(() => piperDownloads.delete(name))
    piperDownloads.set(name, job)
  }
  return job
}

/** Una frase con una voz de Piper. Lanza un error que se puede enseñar si no se pudo preparar. */
async function piperSpeak(key: string, text: string, out: string, signal?: AbortSignal): Promise<boolean> {
  const v = PIPER_VOICES.find((x) => x.key === key)
  if (!v) return false
  if (!(await ensurePiper())) throw new Error(tr('No se pudo instalar Piper (las voces que funcionan sin internet)'))
  const onnx = await piperModel(v.model)
  if (!onnx) throw new Error(tr('No se pudo descargar esa voz (solo hace falta internet la primera vez)'))
  const txt = `${out}.txt`
  writeFileSync(txt, text, 'utf8')
  const tmp = `${out}.piper.wav`
  const r = await run(venvPython(), ['-m', 'piper', '-m', onnx, '-i', txt, '-f', tmp, ...(v.speaker !== undefined ? ['-s', String(v.speaker)] : [])], { timeoutMs: 5 * 60_000, signal })
  rmSync(txt, { force: true })
  if (r.code !== 0 || !existsSync(tmp)) {
    rmSync(tmp, { force: true })
    return false
  }
  return toWav(tmp, out, signal)
}

/** La versión de kittenml que se instala (solo su código: lo pesado, torch, no hace falta para el modelo mini). */
export const KITTEN_PIP = 'kittenml==0.9.8'

/** El modelo: KittenML/kitten-tts-2-mini (Apache 2.0) en una revisión fija, para que no cambie sin querer. */
export const KITTEN_REPO = 'KittenML/kitten-tts-2-mini'

export const KITTEN_REVISION = '8e89ae2a718ee4bb893c67d67657e520e6112faf'

/** Habla con el modelo mini por ONNX (sin torch): carpeta del modelo, voz, idioma, archivo de texto y WAV de salida. */
const KITTEN_SAY = [
  'import sys',
  'from kittenml.kittentts2_tiny.model import KittenTTS2Tiny',
  'import soundfile as sf',
  'd, voice, lang, txt, out = sys.argv[1:6]',
  'm = KittenTTS2Tiny(d)',
  "a = m.generate(open(txt, encoding='utf-8').read(), voice=voice, language=lang)",
  'sf.write(out, a, m.sample_rate)'
].join('\n')

/** kittenml (y lo que pide el modelo mini) en el entorno de Python del estudio. */
export async function kittenReady(): Promise<boolean> {
  if (!existsSync(venvPython())) return false
  return (await run(venvPython(), ['-c', 'import kittenml.kittentts2_tiny.model, soundfile, onnxruntime'], { timeoutMs: 30_000 })).code === 0
}

/**
 * Instala kittenml si falta (la primera vez que se usa una de sus voces): sin sus dependencias pesadas (torch,
 * transformers, que solo pide el modelo grande), con las ligeras que usa el mini. Kokoro ya trae onnxruntime,
 * phonemizer y espeak-ng; si no está, se ponen aquí.
 */
async function ensureKitten(): Promise<boolean> {
  if (await kittenReady()) return true
  if (!(await ensureVenv())) return false
  const pip = (args: string[]): Promise<unknown> => run(venvPython(), ['-m', 'pip', 'install', '--disable-pip-version-check', ...args], { timeoutMs: 15 * 60_000 })
  await pip(['--no-deps', KITTEN_PIP])
  const hasPhonemizer = (await run(venvPython(), ['-c', 'import phonemizer, espeakng_loader'], { timeoutMs: 30_000 })).code === 0
  await pip(['huggingface_hub', 'num2words', 'soundfile', 'numpy', 'onnxruntime', ...(hasPhonemizer ? [] : ['phonemizer', 'espeakng-loader'])])
  return kittenReady()
}

/** Lo que KittenTTS necesita para pasar el inglés a sonidos (diccionario y un modelo pequeño para palabras raras). */
const KITTEN_EN_G2P = [
  'g2p/cmu_misaki_us.json',
  'g2p/g2p_bart_en_us/config.json',
  'g2p/g2p_bart_en_us/generation_config.json',
  'g2p/g2p_bart_en_us/model.safetensors'
]

/**
 * El inglés de KittenTTS (solo en la app de escritorio): misaki, spaCy con su modelo pequeño de inglés y torch, en un
 * entorno de Python aparte con Python 3.12 (misaki no va en el 3.13), para no tocar el del estudio. Entre 1 y 1,5 GB.
 */
export const KITTEN_EN_PIP = ['misaki[en]==0.9.4', 'spacy==3.8.18', 'transformers==5.24.0', 'torch==2.15.0', 'onnxruntime', 'soundfile', 'numpy', 'num2words', 'huggingface_hub']

export const KITTEN_EN_SPACY = 'https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl'

const kittenEnPython = (): string => join(root, 'kitten', 'en-venv', IS_WIN ? 'Scripts\\python.exe' : 'bin/python')

async function kittenEnReady(): Promise<boolean> {
  if (!existsSync(kittenEnPython())) return false
  return (await run(kittenEnPython(), ['-c', 'import kittenml.kittentts2_tiny.model, misaki.en, spacy, torch, en_core_web_sm, soundfile, onnxruntime'], { timeoutMs: 120_000 })).code === 0
}

let kittenEnJob: Promise<string | null> | null = null

/** El Python del inglés de KittenTTS, instalándolo la primera vez (con uv). null si no se pudo. */
function ensureKittenEn(): Promise<string | null> {
  kittenEnJob ??= (async () => {
    if (await kittenEnReady()) return kittenEnPython()
    const uv = await ensureUv(() => undefined)
    if (!uv) return null
    const venv = join(root, 'kitten', 'en-venv')
    mkdirSync(dirname(venv), { recursive: true })
    if (!existsSync(kittenEnPython())) await run(uv, ['venv', '--python', '3.12', venv], { timeoutMs: 15 * 60_000 })
    if (!existsSync(kittenEnPython())) return null
    const pip = (args: string[]): Promise<unknown> => run(uv, ['pip', 'install', '--python', kittenEnPython(), ...args], { timeoutMs: 30 * 60_000 })
    // torch solo para CPU (el de serie trae CUDA y pesa varios GB más); en Mac el normal ya es solo CPU.
    await pip([...KITTEN_EN_PIP, KITTEN_EN_SPACY, ...(process.platform === 'darwin' ? [] : ['--index-strategy', 'unsafe-best-match', '--extra-index-url', 'https://download.pytorch.org/whl/cpu'])])
    await pip(['--no-deps', KITTEN_PIP])
    return (await kittenEnReady()) ? kittenEnPython() : null
  })().finally(() => {
    kittenEnJob = null
  })
  return kittenEnJob
}

const kittenDownloads = new Map<string, Promise<string | null>>()

/**
 * La carpeta del modelo mini con lo que necesita un idioma (config, vocabulario, el modelo int8 de ~83 MB y las voces
 * del idioma, ~7 MB). En kywai cloud la trae la imagen (solo lectura); si no, se baja a <estudio>/kitten/ la primera
 * vez. null si no se pudo.
 */
function kittenModel(lang: string): Promise<string | null> {
  const shared = sharedStudioDir()
  const sharedDir = shared ? join(shared, 'kitten', 'kitten-tts-2-mini') : ''
  if (sharedDir && existsSync(join(sharedDir, `voices_${lang}.npz`))) return Promise.resolve(sharedDir)
  const dir = join(root, 'kitten', 'kitten-tts-2-mini')
  const files = ['config.json', 'vocab.json', 'kitten_tts_2_mini.onnx', `voices_${lang}.npz`, ...(lang === 'en' ? KITTEN_EN_G2P : [])]
  if (files.every((f) => existsSync(join(dir, f)))) return Promise.resolve(dir)
  let job = kittenDownloads.get(lang)
  if (!job) {
    job = (async () => {
      mkdirSync(dir, { recursive: true })
      for (const f of files) {
        if (existsSync(join(dir, f))) continue
        const res = await fetch(`https://huggingface.co/${KITTEN_REPO}/resolve/${KITTEN_REVISION}/${f}`, { signal: AbortSignal.timeout(15 * 60_000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const tmp = join(dir, `${f}.descarga`)
        mkdirSync(dirname(tmp), { recursive: true })
        writeFileSync(tmp, Buffer.from(await res.arrayBuffer()))
        renameSync(tmp, join(dir, f))
      }
      return dir
    })()
      .catch((e) => {
        console.warn('[cowork] no se pudo bajar el modelo de KittenTTS', lang, (e as Error).message)
        return null
      })
      .finally(() => kittenDownloads.delete(lang))
    kittenDownloads.set(lang, job)
  }
  return job
}

/** Una frase con una voz de KittenTTS («es-lucia»). Lanza un error que se puede enseñar si no se pudo preparar. */
async function kittenSpeak(id: string, text: string, out: string, signal?: AbortSignal): Promise<boolean> {
  const v = kittenVoice(id)
  if (!v) return false
  const heavy = KITTEN_HEAVY_LANGS.includes(v.lang)
  if (heavy && lightStudio()) throw new Error(tr('Las voces de KittenTTS en inglés solo están en la app de escritorio'))
  const python = heavy ? await ensureKittenEn() : (await ensureKitten()) ? venvPython() : null
  if (!python) throw new Error(tr('No se pudo instalar KittenTTS (las voces ligeras que funcionan sin internet)'))
  const dir = await kittenModel(v.lang)
  if (!dir) throw new Error(tr('No se pudo descargar esa voz (solo hace falta internet la primera vez)'))
  const txt = `${out}.txt`
  writeFileSync(txt, text, 'utf8')
  const tmp = `${out}.kitten.wav`
  const r = await run(python, ['-c', KITTEN_SAY, dir, v.key, v.lang, txt, tmp], {
    timeoutMs: 5 * 60_000,
    signal,
    env: { ...process.env, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1' }
  })
  rmSync(txt, { force: true })
  if (r.code !== 0 || !existsSync(tmp)) {
    rmSync(tmp, { force: true })
    return false
  }
  return toWav(tmp, out, signal)
}

async function duration(file: string): Promise<number> {
  const r = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { timeoutMs: 30_000 })
  const d = parseFloat(r.out.trim())
  if (!Number.isFinite(d) || d <= 0) throw new Error(`No se pudo medir ${file}`)
  return d
}

const KOKORO_VOICES: Record<string, string> = { es: 'ef_dora', en: 'af_heart', fr: 'ff_siwis', it: 'if_sara', pt: 'pf_dora', ja: 'jf_alpha', zh: 'zf_xiaobei', hi: 'hf_alpha' }

/** Voz del sistema que habla ese idioma (macOS: «say -v ?» lista «Nombre  es_ES  # …»). */
async function macVoice(lang: string): Promise<string | null> {
  const r = await run('say', ['-v', '?'], { timeoutMs: 15_000 })
  const lines = r.out.split('\n').filter((l) => new RegExp(`\\s${lang}[_-]`, 'i').test(l))
  const prefer = ['Mónica', 'Monica', 'Paulina', 'Marisol', 'Jorge', 'Samantha', 'Thomas', 'Luciana']
  for (const p of prefer) {
    const l = lines.find((x) => x.startsWith(p))
    if (l) return p
  }
  const first = lines[0]?.match(/^(.+?)\s{2,}/)?.[1]
  return first?.trim() || null
}

/** Voz con Kokoro (la del idioma, o `kokoroVoice` si se eligió una) o, si no, la del sistema. */
async function speak(text: string, lang: string, out: string, useKokoro: boolean, signal?: AbortSignal, kokoroVoice?: string): Promise<void> {
  const kv = kokoroVoice ? KOKORO_VOICE_LIST.find((v) => v.id === kokoroVoice) : undefined
  const kVoice = kv?.id ?? KOKORO_VOICES[lang]
  const kLang = KOKORO_LANGS[kv?.lang ?? lang]
  if (useKokoro && kVoice && kLang) {
    const r = await run(bin('hyperframes'), ['tts', text, '-v', kVoice, '-l', kLang, '-o', out, '--json'], {
      cwd: root,
      env: { ...process.env, HYPERFRAMES_PYTHON: venvPython(), HYPERFRAMES_NO_TELEMETRY: '1' },
      timeoutMs: 10 * 60_000,
      signal
    })
    if (r.code === 0 && existsSync(out)) return
  }
  const tmp = `${out}.sys${IS_MAC ? '.aiff' : '.wav'}`
  let r: RunOut
  if (IS_MAC) {
    const v = await macVoice(lang)
    r = await run('say', [...(v ? ['-v', v] : []), '-o', tmp, text], { timeoutMs: 5 * 60_000, signal })
  } else if (IS_WIN) {
    const ps = [
      'Add-Type -AssemblyName System.Speech',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
      `$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like '${lang}*' } | Select-Object -First 1`,
      'if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }',
      `$s.SetOutputToWaveFile('${tmp.replace(/'/g, "''")}')`,
      `$s.Speak([Console]::In.ReadToEnd())`,
      '$s.Dispose()'
    ].join('; ')
    // Por el vigilante de trabajos largos como las otras voces: antes no tenía tiempo máximo ni atendía a «Detener».
    r = await run('powershell', ['-NoProfile', '-Command', ps], { timeoutMs: 5 * 60_000, signal, input: text, label: 'Voz del sistema' })
  } else {
    r = await run('espeak-ng', ['-v', lang, '-w', tmp, text], { timeoutMs: 5 * 60_000, signal })
  }
  if (r.code !== 0 || !existsSync(tmp)) throw new Error(`No se pudo generar la voz: ${r.out.trim().slice(-300) || 'sin voz en este equipo'}`)
  const c = await run('ffmpeg', ['-y', '-v', 'error', '-i', tmp, '-ar', '48000', '-ac', '1', out], { timeoutMs: 60_000, signal })
  if (c.code !== 0) throw new Error(`No se pudo convertir la voz: ${c.out.trim().slice(-300)}`)
}

/**
 * Voz de Gemini: mucho más humana que Kokoro y con el tono que se le pide (con humor, con energía). Devuelve false si no
 * sale (sin red, cuota, modelo retirado): entonces todo el vídeo va con Kokoro, para que no mezcle voces.
 */
async function geminiSpeak(text: string, tone: string, voiceName: string, out: string, key: string, signal?: AbortSignal, speakers?: { speaker: string; voiceName: string }[]): Promise<boolean> {
  // En un diálogo, cada personaje con su voz (el texto va como «Nombre: frase», una por línea).
  const speechConfig = speakers?.length === 2
    ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers.map((x) => ({ speaker: x.speaker, voiceConfig: { prebuiltVoiceConfig: { voiceName: x.voiceName } } })) } }
    : { voiceConfig: { prebuiltVoiceConfig: { voiceName } } }
  for (const model of GEMINI_TTS_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) return false
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${tone}: ${text}` }] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig }
          }),
          signal: signal ?? AbortSignal.timeout(120_000)
        })
        if (res.status === 404) break
        if (!res.ok) {
          // Cuota por minuto: espera un poco y reintenta.
          if (res.status === 429) await new Promise((r) => setTimeout(r, 8000))
          continue
        }
        const json = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] }
        const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
        if (!part?.inlineData?.data) continue
        const rate = /rate=(\d+)/.exec(part.inlineData.mimeType ?? '')?.[1] ?? '24000'
        const pcm = `${out}.pcm`
        writeFileSync(pcm, Buffer.from(part.inlineData.data, 'base64'))
        const c = await run('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', rate, '-ac', '1', '-i', pcm, '-ar', '48000', '-ac', '1', out], { timeoutMs: 60_000, signal })
        if (c.code === 0 && existsSync(out)) return true
      } catch {
        /* reintenta */
      }
    }
  }
  return false
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|avi)$/i

export const isVideoFile = (name: string): boolean => VIDEO_EXT.test(name)

/**
 * Fotogramas de un vídeo del usuario (los usa «/aprende» para ver un vídeo de un vistazo): `n` repartidos
 * por el vídeo (lejos del principio y del final, donde suele haber títulos), en JPG de 768 px de ancho.
 */
export async function videoFrames(video: string, outDir: string, n = 4, signal?: AbortSignal): Promise<string[]> {
  const secs = await duration(video).catch(() => 0)
  if (!secs) return []
  mkdirSync(outDir, { recursive: true })
  const out: string[] = []
  for (let i = 0; i < n && !signal?.aborted; i++) {
    const at = secs * (0.15 + (0.7 * i) / Math.max(1, n - 1))
    const file = join(outDir, `fotograma-${i + 1}.jpg`)
    const r = await run('ffmpeg', ['-y', '-v', 'error', '-ss', at.toFixed(2), '-i', video, '-frames:v', '1', '-vf', 'scale=768:-2', '-q:v', '3', file], { timeoutMs: 60_000, signal }).catch(() => null)
    if (r && r.code === 0 && existsSync(file)) out.push(file)
  }
  return out
}

/** Un perfil concreto de Voicebox (el elegido en el selector), si Voicebox está abierto y lo tiene. */
async function voiceboxById(id: string): Promise<VoiceboxVoice | null> {
  const url = voiceboxUrl()
  const p = (await voiceboxProfiles(url))?.find((x) => x.id === id)
  return p ? { url, profileId: p.id, profileName: p.name } : null
}

/** Las voces de KittenTTS (pequeñas, sin internet) para la lista de los vídeos; las del inglés piden un añadido pesado que en kywai cloud no cabe. */
function kittenVoices(): VideoVoiceInfo[] {
  return KITTEN_VOICES.filter((k) => !(lightStudio() && KITTEN_HEAVY_LANGS.includes(k.lang))).map(
    (k): VideoVoiceInfo => ({ id: `kitten-${k.lang}-${k.key}`, engine: 'kitten', name: k.name, line: 'KittenTTS · sin internet', lang: k.lang, gender: k.gender })
  )
}

/**
 * Las voces que se pueden elegir en este equipo: las de Voicebox (si está abierto), las de Gemini (con clave), las de
 * Kokoro (si está instalado; primero las del idioma) y la del sistema. `missing` dice qué motores faltan.
 */
export async function listVoices(lang: string): Promise<{ voices: VideoVoiceInfo[]; missing: VoiceEngine[] }> {
  // Con la app en español o en inglés, solo las elegidas de los dos idiomas (primero las del de la app): el vídeo
  // puede ser en el otro. Sin elegir, el vídeo va con la primera de su idioma.
  if (LANG_VOICES[lang]) {
    // Carmen es una voz de Siri: solo existe en macOS, no se ofrece ni en la nube ni en Windows.
    const picked = [...LANG_VOICES[lang], ...Object.entries(LANG_VOICES).flatMap(([l, ids]) => (l === lang ? [] : ids))].filter((id) => IS_MAC || !id.startsWith('mac-'))
    const base = {
      voices: picked.map((id): VideoVoiceInfo => {
        const v = parseVoiceId(id)!
        if (v.engine === 'edge') {
          const e = EDGE_VOICES.find((x) => x.id === v.id)!
          return { id, engine: 'edge', name: e.name, line: e.region, lang: e.lang, gender: e.gender }
        }
        if (v.engine === 'kokoro') {
          const k = KOKORO_VOICE_LIST.find((x) => x.id === v.id)!
          const region = k.lang !== 'en' ? 'Kokoro' : k.id.startsWith('b') ? 'Reino Unido' : 'Estados Unidos'
          return { id, engine: 'kokoro', name: k.name, line: region, lang: k.lang, gender: k.gender }
        }
        const m = MAC_VOICES.find((x) => x.key === v.id)!
        return { id, engine: 'mac', name: m.name, line: m.region, lang: m.lang.split('-')[0], gender: m.gender }
      }),
      missing: []
    }
    // Y las de pago, para compararlas de oído con el mismo guion: ElevenLabs v3 y Gemini (cada una con su clave).
    const [cloud, studio] = await Promise.all([cloudVoices(), studioVoices()])
    return { voices: [...base.voices, ...kittenVoices(), ...studio.voices, ...cloud.voices], missing: [...studio.missing, ...cloud.missing] }
  }
  const [vbox, kokoro, sys] = await Promise.all([voiceboxProfiles(), kokoroReady(), systemVoice()])
  const key = !!geminiApiKey()
  const base = (l: string): string => l.toLowerCase().split(/[-_]/)[0]
  const voices: VideoVoiceInfo[] = [
    ...kittenVoices(),
    ...(vbox ?? []).map((p) => ({ id: `voicebox-${p.id}`, engine: 'voicebox' as const, name: p.name, line: p.voice_type === 'cloned' ? 'Tu voz clonada' : 'Voicebox', lang: base(p.language) })),
    ...(key ? GEMINI_VOICES.map((g) => ({ id: `gemini-${g.id.toLowerCase()}`, engine: 'gemini' as const, name: g.id, line: g.line, gender: g.gender })) : []),
    ...(kokoro
      ? [...KOKORO_VOICE_LIST]
          .sort((a, b) => Number(b.lang === lang) - Number(a.lang === lang))
          .map((k) => ({ id: `kokoro-${k.id}`, engine: 'kokoro' as const, name: k.name, line: 'Kokoro', lang: k.lang, gender: k.gender }))
      : []),
    ...(sys ? [{ id: 'sistema', engine: 'sistema' as const, name: 'Voz del sistema', line: 'La del sistema operativo' }] : [])
  ]
  const studio = await studioVoices()
  voices.unshift(...studio.voices)
  const eleven = await elevenVoices(elevenKey(), lang)
  voices.unshift(...eleven.map((v): VideoVoiceInfo => ({ id: `eleven-${v.id}`, engine: 'eleven', name: v.name, line: v.accent ? `ElevenLabs · ${v.accent}` : 'ElevenLabs', ...(v.gender ? { gender: v.gender } : {}) })))
  const missing: VoiceEngine[] = [...(vbox ? [] : ['voicebox' as const]), ...(key ? [] : ['gemini' as const]), ...(kokoro ? [] : ['kokoro' as const]), ...(elevenKey() ? [] : ['eleven' as const]), ...studio.missing]
  return { voices, missing }
}

/**
 * Las voces para leer las respuestas del chat: las de los vídeos y, detrás de las de su idioma, las que funcionan en
 * el propio equipo sin internet (KittenTTS, Piper y Kokoro), que no están en la lista corta de los vídeos.
 */
export async function listReadVoices(lang: string): Promise<{ voices: VideoVoiceInfo[]; missing: VoiceEngine[] }> {
  const base = await listVoices(lang)
  const have = new Set(base.voices.map((v) => v.id))
  // En kywai cloud no van las voces de KittenTTS que piden el añadido pesado (el inglés): solo en la app de escritorio.
  const extra = (READ_EXTRA_VOICES[lang] ?? [])
    .filter((id) => !have.has(id))
    .filter((id) => !(lightStudio() && id.startsWith('kitten-') && KITTEN_HEAVY_LANGS.includes(kittenVoice(id.slice(7))?.lang ?? '')))
    .flatMap((id): VideoVoiceInfo[] => {
      const v = parseVoiceId(id)
      if (v?.engine === 'piper') {
        const p = PIPER_VOICES.find((x) => x.key === v.id)!
        return [{ id, engine: 'piper', name: p.name, line: p.region, lang: p.lang, gender: p.gender }]
      }
      if (v?.engine === 'kokoro') {
        const k = KOKORO_VOICE_LIST.find((x) => x.id === v.id)!
        return [{ id, engine: 'kokoro', name: k.name, line: 'En tu equipo', lang: k.lang, gender: k.gender }]
      }
      if (v?.engine === 'kitten') {
        const k = kittenVoice(v.id)!
        return [{ id, engine: 'kitten', name: k.name, line: 'En tu equipo', lang: k.lang, gender: k.gender }]
      }
      return []
    })
  // Detrás de la última voz de ese idioma, para que salgan en su grupo.
  let at = -1
  base.voices.forEach((v, i) => {
    if (v.lang === lang) at = i
  })
  const voices = at < 0 ? [...extra, ...base.voices] : [...base.voices.slice(0, at + 1), ...extra, ...base.voices.slice(at + 1)]
  return { voices, missing: base.missing }
}

/** Las voces de VoiceStudio si está abierto en el equipo; si no, `missing` lo dice. */
async function studioVoices(): Promise<{ voices: VideoVoiceInfo[]; missing: VoiceEngine[] }> {
  const list = await voicestudioVoices()
  if (!list) return { voices: [], missing: ['voicestudio'] }
  return {
    voices: list.map((v): VideoVoiceInfo => ({
      id: `voicestudio-${v.id}`,
      engine: 'voicestudio',
      name: v.name,
      // Sin idioma: en el selector van juntas en su grupo.
      line: v.id === VOICESTUDIO_DEFAULT_VOICE ? 'La voz por defecto de VoiceStudio (habla cualquier idioma)' : 'Tu voz de VoiceStudio'
    })),
    missing: []
  }
}

/** Las voces de ElevenLabs (las de la cuenta) y de Gemini, si hay clave; `missing`, las que no. */
async function cloudVoices(): Promise<{ voices: VideoVoiceInfo[]; missing: VoiceEngine[] }> {
  const eleven = elevenKey() ? await elevenVoices(elevenKey(), 'es') : []
  const gemini = !!geminiApiKey()
  return {
    voices: [
      ...eleven.map((v): VideoVoiceInfo => ({ id: `eleven-${v.id}`, engine: 'eleven', name: v.name, line: v.accent ? `ElevenLabs · ${v.accent}` : 'ElevenLabs', ...(v.gender ? { gender: v.gender } : {}) })),
      ...(gemini ? GEMINI_VOICES.map((g): VideoVoiceInfo => ({ id: `gemini-${g.id.toLowerCase()}`, engine: 'gemini', name: g.id, line: g.line, gender: g.gender })) : [])
    ],
    missing: [...(elevenKey() ? [] : ['eleven' as const]), ...(gemini ? [] : ['gemini' as const])]
  }
}

/**
 * La muestra de una voz que trae hecha la imagen de kywai cloud (`muestras/` del estudio compartido, solo lectura), como
 * MP3 en data: URL; null si no la hay (en el equipo, o una voz sin muestra): entonces se genera, una vez, en la cuenta.
 */
function premadeVoiceSample(voice: string): string | null {
  const shared = sharedStudioDir()
  const file = shared ? voiceSampleFile(voice) : null
  if (!file) return null
  try {
    const mp3 = join(shared, 'muestras', file)
    return existsSync(mp3) ? `data:audio/mpeg;base64,${readFileSync(mp3).toString('base64')}` : null
  } catch {
    return null
  }
}

/**
 * Una muestra corta de una voz (`sentence`, en el idioma de la app), en MP3 como data: URL. Se guarda en el estudio
 * (muestras-voz/) para no repetirla. Lanza un error si esa voz no está en este equipo.
 */
export async function previewVoice(id: unknown, lang: string, sentence: string): Promise<string> {
  const v = typeof id === 'string' ? parseVoiceId(id) : null
  if (!v || !root) throw new Error(tr('Esa voz no existe'))
  const premade = premadeVoiceSample(id as string)
  if (premade) return premade
  const dir = join(root, 'muestras-voz')
  mkdirSync(dir, { recursive: true })
  const safe = `${id as string}-${lang}`.replace(/[^a-zA-Z0-9_-]/g, '_')
  const mp3 = join(dir, `${safe}.mp3`)
  const wav = join(dir, `${safe}.wav`)
  if (!existsSync(mp3)) {
    await oneVoiceAtATime(() => voiceLine(v, sentence, lang, wav, { sample: true }))
    const c = await run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-ac', '1', '-b:a', '64k', mp3], { timeoutMs: 60_000 })
    if (c.code !== 0 || !existsSync(mp3)) return `data:audio/wav;base64,${readFileSync(wav).toString('base64')}`
  }
  return `data:audio/mpeg;base64,${readFileSync(mp3).toString('base64')}`
}

/** Cuántos trozos leídos se guardan (los más viejos se borran): repetir una respuesta no la vuelve a generar. */
const READ_ALOUD_KEEP = 80

/**
 * Un trozo de una respuesta del chat leído en voz alta (el altavoz junto al micrófono), en MP3 como data: URL. Con la
 * voz elegida en Ajustes o, sin elegir, la de leer del idioma de la app (en español, Lucía de KittenTTS); si esa no sale (sin
 * internet, sin la voz), con la de reserva (Kokoro o la del sistema). Con `strict` (la muestra ▶ y la lectura de la app,
 * que avisa ella), en vez de la de reserva da el error de esa voz. Lo leído con la de reserva no se guarda: si no, la
 * voz elegida sonaría a otra para siempre. El texto llega ya limpio (sin código ni Markdown).
 */
export function readAloudClip(
  text: unknown,
  voice: unknown,
  lang: string,
  opts: { strict?: boolean; reserve?: boolean; sample?: boolean } = {}
): Promise<string> {
  // La muestra ▶ de una voz gratis ya viene grabada en la imagen de la nube: solo se reproduce, sin cola ni generar nada.
  const premade = opts.sample && typeof voice === 'string' ? premadeVoiceSample(voice) : null
  if (premade) return Promise.resolve(premade)
  return oneVoiceAtATime(() => readAloudClipNow(text, voice, lang, opts))
}

/**
 * En kywai cloud (2 GB por cuenta) las voces se generan de una en una: probar varias a la vez (Kokoro, Piper y Kitten
 * cargan su modelo cada una) agotaba la memoria y dejaba un Python colgado 5 minutos. En el escritorio no hay cola.
 */
let voiceTail: Promise<unknown> = Promise.resolve()

function oneVoiceAtATime<T>(job: () => Promise<T>): Promise<T> {
  if (!lightStudio()) return job()
  const next = voiceTail.then(job, job)
  voiceTail = next.catch(() => undefined)
  return next
}

async function readAloudClipNow(
  text: unknown,
  voice: unknown,
  lang: string,
  opts: { strict?: boolean; reserve?: boolean; sample?: boolean }
): Promise<string> {
  // Al registro de salud solo va lo que se leyó de verdad: las muestras ▶ son pruebas de quien elige voz, y una voz que
  // no existe en este equipo (Carmen, de Siri, fuera de macOS) no es una avería.
  const health = (engine: string, ok: boolean, extra: { how: string; ms: number; why?: string }): void => {
    if (!opts.sample && !(engine === 'mac' && !IS_MAC)) recordHealth('voice', ok, extra)
  }
  const line = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 600) : ''
  if (!line || !root) throw new Error(tr('No hay nada que leer'))
  const chosen = typeof voice === 'string' && parseVoiceId(voice) ? voice : null
  const dir = join(root, 'lectura')
  mkdirSync(dir, { recursive: true })
  // «v2»: lo guardado antes podía ser la voz de reserva con el nombre de la elegida (se descarta).
  const key = createHash('sha1').update(`v2\n${chosen ?? ''}\n${lang}\n${line}`).digest('hex').slice(0, 24)
  const mp3 = join(dir, `${key}.mp3`)
  if (!existsSync(mp3)) {
    const wav = join(dir, `${key}.wav`)
    const want = parseVoiceId(chosen) ?? parseVoiceId(defaultReadVoiceFor(lang))
    let reserve = false
    try {
      rmSync(wav, { force: true })
      // «reserve»: esa voz ya falló en esta sesión, va directa la de reserva (sin repetir instalaciones ni esperas).
      // Cómo sale cada voz queda en el registro de salud: la elegida que falla cuenta aunque la de reserva lo salve.
      const t0 = Date.now()
      if (want && !opts.reserve) {
        try {
          await voiceLine(want, line, lang, wav)
          health(want.engine, true, { how: want.engine, ms: Date.now() - t0 })
        } catch (e) {
          rmSync(wav, { force: true })
          health(want.engine, false, { how: want.engine, ms: Date.now() - t0, why: (e as Error).message })
          if (opts.strict) throw e
          console.warn('[cowork] la voz elegida no salió; va la de reserva', (e as Error).message)
        }
      }
      if (!existsSync(wav)) {
        reserve = true
        const t1 = Date.now()
        await speak(line, lang, wav, await kokoroReady()).catch((e: Error) => {
          health('reserva', false, { how: 'reserva', ms: Date.now() - t1, why: e.message })
          throw e
        })
        health('reserva', existsSync(wav), { how: 'reserva', ms: Date.now() - t1, why: 'la voz de reserva no dejó ningún audio' })
      }
      const c = await run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-ac', '1', '-b:a', '64k', mp3], { timeoutMs: 60_000 })
      if (c.code !== 0 || !existsSync(mp3)) {
        if (!existsSync(wav)) throw new Error(tr('No se pudo generar la voz'))
        return `data:audio/wav;base64,${readFileSync(wav).toString('base64')}`
      }
    } finally {
      rmSync(wav, { force: true })
    }
    if (reserve) {
      const data = `data:audio/mpeg;base64,${readFileSync(mp3).toString('base64')}`
      rmSync(mp3, { force: true })
      return data
    }
    try {
      const old = readdirSync(dir)
        .filter((f) => f.endsWith('.mp3'))
        .map((f) => ({ f, at: statSync(join(dir, f)).mtimeMs }))
        .sort((a, b) => b.at - a.at)
        .slice(READ_ALOUD_KEEP)
      for (const o of old) rmSync(join(dir, o.f), { force: true })
    } catch {
      /* la limpieza no es importante */
    }
  }
  return `data:audio/mpeg;base64,${readFileSync(mp3).toString('base64')}`
}

/**
 * Una frase con una voz concreta, en un WAV. Lanza un error que se puede enseñar si esa voz no sale. Con `sample`
 * (la muestra del selector), una voz de otro idioma lee una frase de su idioma.
 */
async function voiceLine(v: { engine: VoiceEngine; id: string }, sentence: string, lang: string, wav: string, opts: { sample?: boolean; signal?: AbortSignal } = {}): Promise<void> {
  const { signal, sample } = opts
  let ok = false
  if (v.engine === 'voicebox') {
    const vb = await voiceboxById(v.id)
    if (!vb) throw new Error(tr('Voicebox no está abierto o ya no tiene esa voz'))
    ok = await voiceboxSpeak(vb, sentence, wav, { timeoutMs: 120_000 })
  } else if (v.engine === 'voicestudio') {
    if (!(await voicestudioVoices())?.some((x) => x.id === v.id)) throw new Error(tr('VoiceStudio no está abierto o ya no tiene esa voz'))
    ok = await voicestudioSpeak(v.id, sentence, wav, { language: lang, instructions: 'Friendly and natural', timeoutMs: 120_000 })
    if (!ok) throw new Error(tr('VoiceStudio no devolvió la muestra: mira que tenga un motor de voz cargado'))
  } else if (v.engine === 'eleven') {
    if (!elevenKey()) throw new Error(tr('Falta la clave de ElevenLabs: pégala en Ajustes → Sonido y voz → ElevenLabs'))
    const tmp = `${wav}.mp3`
    ok = (await elevenSpeak(v.id, elevenLine(sentence, 'alegre'), tmp)) && (await toWav(tmp, wav))
    if (!ok) throw new Error(tr('ElevenLabs no devolvió la muestra: mira la clave y los caracteres que te quedan'))
  } else if (v.engine === 'gemini') {
    const key = geminiApiKey()
    if (!key) throw new Error(tr('Falta la clave de API de Gemini'))
    ok = await geminiSpeak(sentence, 'Say this in a friendly, natural way', v.id, wav, key, signal)
  } else if (v.engine === 'edge') {
    if (!(await ensureEdge())) throw new Error(tr('No se pudieron instalar las voces de Edge'))
    const e = EDGE_VOICES.find((x) => x.id === v.id)!
    ok = await edgeSpeak(v.id, !sample || e.lang === lang ? sentence : (VOICE_SAMPLES[e.lang] ?? VOICE_SAMPLES.en), wav, signal)
    if (!ok) throw new Error(tr('La voz de Edge necesita internet: no se pudo conectar'))
  } else if (v.engine === 'piper') {
    ok = await piperSpeak(v.id, sentence, wav, signal)
  } else if (v.engine === 'kitten') {
    ok = await kittenSpeak(v.id, sentence, wav, signal)
  } else if (v.engine === 'mac') {
    if (!IS_MAC) throw new Error(tr('Carmen es una voz de Siri: solo está en macOS'))
    ok = await macSpeak(v.id, sentence, wav, signal)
    if (!ok) throw new Error(tr('Descarga la voz Carmen en Ajustes del Sistema → Accesibilidad → Contenido leído → Voz del sistema'))
  } else if (v.engine === 'kokoro') {
    if (!(await kokoroReady())) throw new Error(tr('Kokoro no está instalado en este equipo: elige otra voz'))
    // Sin caer en la voz del sistema: la muestra tiene que ser de esa voz. Una voz de otro idioma lee una frase suya.
    const kv = KOKORO_VOICE_LIST.find((x) => x.id === v.id)!
    const text = !sample || kv.lang === lang ? sentence : (VOICE_SAMPLES[kv.lang] ?? VOICE_SAMPLES.en)
    const r = await run(bin('hyperframes'), ['tts', text, '-v', kv.id, '-l', KOKORO_LANGS[kv.lang] ?? 'en-us', '-o', wav, '--json'], {
      cwd: root,
      env: { ...process.env, HYPERFRAMES_PYTHON: venvPython(), HYPERFRAMES_NO_TELEMETRY: '1' },
      timeoutMs: 5 * 60_000,
      signal
    })
    ok = r.code === 0 && existsSync(wav)
  } else {
    await speak(sentence, lang, wav, false, signal)
    ok = existsSync(wav)
  }
  if (!ok || !existsSync(wav)) throw new Error(tr('No se pudo generar la muestra de esa voz'))
}

/**
 * La voz de un presentador («/demo» con presentador): la frase con la voz elegida («voz:<id>») o, sin elegir, con la
 * del idioma (Álvaro en español, Bella en inglés). Si esa no sale (sin internet, sin la voz), con la del sistema.
 * Devuelve lo que dura en segundos.
 */
export async function speakLine(text: string, lang: string, wav: string, voice?: string | null, signal?: AbortSignal): Promise<number> {
  const chosen = parseVoiceId(voice) ?? parseVoiceId(defaultVoiceFor(lang))
  rmSync(wav, { force: true })
  if (chosen) {
    try {
      await voiceLine(chosen, text, lang, wav, { signal })
    } catch (e) {
      console.warn('[cowork] la voz elegida no salió; va la del sistema', (e as Error).message)
    }
  }
  if (!existsSync(wav)) await speak(text, lang, wav, await kokoroReady(), signal)
  return duration(wav)
}

/** Con qué voz se lee ahora (la tabla «/puedo» la enseña): Voicebox, Gemini, Kokoro, la del sistema o ninguna. */
export async function voiceStatus(): Promise<'voicebox' | 'gemini' | 'kokoro' | 'system' | null> {
  const [vbox, kokoro, sys] = await Promise.all([voiceboxProfiles().catch(() => null), kokoroReady().catch(() => false), systemVoice().catch(() => false)])
  return vbox?.length ? 'voicebox' : geminiApiKey() ? 'gemini' : kokoro ? 'kokoro' : sys ? 'system' : null
}
