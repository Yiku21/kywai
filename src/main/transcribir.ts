// Transcripción palabra a palabra con Whisper en el equipo: la usa ver_video (videoWatch.ts) para que el agente sepa
// qué se dice y cuándo. Antes vivía en footage.ts, con la edición de grabaciones, que se quitó de kywai el 15 dic 2026
// (está en el repo kywai-marketing).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { runJobTold } from './longJob'
import { WHISPER_LOCAL_MODEL, ensureUv } from './voice'

/** Una palabra dicha, con su número (el que usa el agente) y cuándo empieza y acaba (s). */
export interface Word {
  i: number
  s: number
  e: number
  w: string
}

/** Las palabras del JSON de whisper-ctranslate2 (--word_timestamps True --output_format json). */
export function parseWhisperWords(json: string): Word[] {
  const data = JSON.parse(json) as { segments?: { words?: { start: number; end: number; word: string }[] }[] }
  const out: Word[] = []
  for (const seg of data.segments ?? [])
    for (const w of seg.words ?? []) {
      const text = String(w.word ?? '').trim()
      if (!text || !Number.isFinite(w.start) || !Number.isFinite(w.end)) continue
      out.push({ i: out.length, s: Math.max(0, w.start), e: Math.max(w.start, w.end), w: text })
    }
  return out
}

export interface Out {
  code: number | null
  out: string
}

/**
 * Un programa con sus argumentos tal cual (sin shell), con el vigilante común (longJob.ts): al pasarse del tiempo o al
 * detenerlo se corta con todo lo que abrió, no se queda esperando un cierre que no llega y, si se cortó por tiempo, el
 * motivo va al final de la salida (es lo que enseña el mensaje de fallo).
 */
export function exec(cmd: string, args: string[], opts: { timeoutMs: number; signal?: AbortSignal; cwd?: string }): Promise<Out> {
  return runJobTold(cmd, args, { ...opts, keep: 20_000, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } })
}

export const lastLine = (out: string): string =>
  out
    .split('\n')
    .filter((l) => l.trim() && !/symlink|developer mode|^warn/i.test(l))
    .pop()
    ?.slice(0, 200) ?? ''

/**
 * Prepara la grabación para el agente: saca el audio y lo transcribe con Whisper (en el equipo) palabra a palabra.
 * Deja palabras.json en `dir`. Los fotogramas los saca quien llama (videoFrames).
 */
export async function transcribeWords(file: string, dir: string, signal?: AbortSignal, onStep?: (text: string) => void, range?: { from: number; to: number }): Promise<Word[]> {
  mkdirSync(dir, { recursive: true })
  // Con un tramo (ver_video: «desde… hasta…») solo se transcribe ese: los tiempos salen desde el 0 del tramo.
  const saved = join(dir, range ? `palabras-${Math.round(range.from)}-${Math.round(range.to)}.json` : 'palabras.json')
  if (existsSync(saved)) return JSON.parse(readFileSync(saved, 'utf8')) as Word[]
  await ensureUv()
  onStep?.('Sacando el audio de la grabación')
  const audio = join(dir, 'audio.wav')
  const cut = range && range.to > range.from ? ['-ss', range.from.toFixed(2), '-t', (range.to - range.from).toFixed(2)] : []
  const a = await exec('ffmpeg', ['-y', '-v', 'error', ...cut, '-i', file, '-vn', '-ar', '16000', '-ac', '1', audio], { timeoutMs: 20 * 60_000, signal })
  if (!existsSync(audio)) throw new Error(`No se pudo leer el audio del vídeo${lastLine(a.out) ? `: ${lastLine(a.out)}` : ''}`)
  if (signal?.aborted) throw new Error('Cancelada')
  onStep?.('Transcribiendo palabra a palabra con Whisper en este equipo')
  const r = await exec(
    'uvx',
    ['--from', 'whisper-ctranslate2', 'whisper-ctranslate2', audio, '--model', WHISPER_LOCAL_MODEL, '--word_timestamps', 'True', '--output_format', 'json', '--output_dir', dir, '--compute_type', 'int8', '--device', 'cpu'],
    { timeoutMs: 120 * 60_000, signal }
  )
  const json = readdirSync(dir).find((f) => f.startsWith('audio') && f.endsWith('.json'))
  if (!json) throw new Error(`No se pudo transcribir${lastLine(r.out) ? `: ${lastLine(r.out)}` : ''}`)
  const words = parseWhisperWords(readFileSync(join(dir, json), 'utf8'))
  if (words.length < 5) throw new Error('La grabación casi no tiene voz: no hay nada que editar por lo que se dice')
  writeFileSync(saved, JSON.stringify(words))
  rmSync(audio, { force: true })
  return words
}
