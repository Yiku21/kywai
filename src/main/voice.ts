// Dictado: convierte notas de voz en texto en el propio equipo con Whisper (faster-whisper, ejecutado con
// uv). El audio se procesa en el núcleo local o en el espacio y se borra al terminar. La primera vez se
// instala lo que falte (uv con su instalador oficial y el modelo de voz: ~480 MB «small» o ~1,6 GB «large-v3-turbo»).
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { dropWhisperPhantoms } from '@shared/whisperPhantoms'
import { pickDraftModel, pickWhisperModel } from '@shared/whisperModel'
import { plataforma } from './plataforma'
import { refreshPath, sh } from './setup'
import { crearTinyAsr } from './tinyasr'
import { usableCpus, usableMemory } from './usableMemory'
import { draftIsReady, transcribeDraft, transcribeWarm, transcribeWarmWords, warmFinal, warmWhisper } from './whisperCaliente'

/**
 * «large-v3-turbo» en equipos con memoria de sobra (mejor español, ≈8 s para una nota de 10 s en CPU) y «small» en
 * los demás (≈4,5 s). Cuenta el límite del contenedor (los espacios de kywai cloud tienen 2 GB: «small»). Ver
 * shared/whisperModel.ts; KYWAI_WHISPER lo fuerza.
 */
export const WHISPER_LOCAL_MODEL = pickWhisperModel(usableMemory(), process.env.KYWAI_WHISPER)
const PASTE_ROOT = resolve(join(tmpdir(), 'ai-cowork-pegados'))
const IS_WIN = process.platform === 'win32'

async function hasUv(): Promise<boolean> {
  return (await sh('uvx --version', 15_000)).code === 0
}

/** Instala uv (sin permisos de administrador) si no está; lo usa también Hermes. */
export async function ensureUv(): Promise<void> {
  if (await hasUv()) return
  await refreshPath()
  if (await hasUv()) return
  const cmd = IS_WIN
    ? 'powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"'
    : 'curl -LsSf https://astral.sh/uv/install.sh | sh'
  const r = await sh(cmd, 10 * 60_000)
  await refreshPath()
  if (!(await hasUv())) throw new Error(`No se pudo preparar el dictado (instalación de uv): ${r.out.split('\n').filter(Boolean).pop() ?? ''}`)
}

/**
 * Deja Whisper cargado para que la primera frase no espere a la carga del modelo («Manos libres» lo pide al encender).
 * No falla: si no se puede, la frase irá por el camino de siempre.
 */
// La ruta de voz usa un modelo multilingüe pequeño en el núcleo del espacio, configurable por el operador.
export const HANDS_MODEL = pickWhisperModel(0, process.env.KYWAI_WHISPER_MANOS || process.env.KYWAI_WHISPER || 'base')

/** El del borrador del dictado en directo: mejor que el de «Manos libres» donde el equipo puede. */
const DRAFT_MODEL = pickDraftModel(usableMemory(), usableCpus(), HANDS_MODEL)
/** Si el borrador bueno tarda más que esto dos veces seguidas, este equipo no puede con él: se vuelve al rápido. */
const SLOW_DRAFT_MS = 3000
let slowDrafts = 0
/** Un borrador con menos seguridad que esto no se enseña: mejor esperar al repaso que ver palabras inventadas. */
const DRAFT_MIN_CONF = 0.45
/** Nombres que Whisper no conoce, para el dictado (los mismos de «Hablar con kywai»). */
export const DICTATION_HINT = 'kywai, Claude, Codex, Hermes, Gemini, GitHub, API key, token, plugin, deploy, pull request, OpenAI.'

/** Con un audio dudoso, Whisper puede devolver la pista como si alguien la hubiera dicho. */
export function dropHintEcho(text: string, hint = DICTATION_HINT): string {
  const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const said = words(text)
  return said.length >= 3 && ` ${words(hint).join(' ')} `.includes(` ${said.join(' ')} `) ? '' : text
}

const tiny = crearTinyAsr(() => join(plataforma().rutaDe('userData'), 'modelos-dictado'))

/** Pasa a texto lo que se va diciendo. '' si no se entiende lo bastante. */
async function draftText(path: string, lang: string): Promise<string> {
  // En español, TinyASR: más rápido y con menos fallos. Si no puede, Whisper.
  const said = await tiny.borrador(path, lang)
  if (said !== null) return said
  const better = DRAFT_MODEL !== HANDS_MODEL && slowDrafts < 2 && draftIsReady(DRAFT_MODEL)
  const started = Date.now()
  const { text, conf } = await transcribeDraft(path, lang, better ? DRAFT_MODEL : HANDS_MODEL, DICTATION_HINT)
  if (better) slowDrafts = Date.now() - started > SLOW_DRAFT_MS ? slowDrafts + 1 : 0
  return conf !== undefined && conf < DRAFT_MIN_CONF ? '' : dropHintEcho(dropWhisperPhantoms(text))
}
let uvReady:Promise<void>|undefined
function voiceRuntime():Promise<void>{
  return uvReady ??= ensureUv().catch(e=>{uvReady=undefined;throw e})
}
export async function prepareTranscription(): Promise<void> {
  try {
    await voiceRuntime()
    await warmWhisper(HANDS_MODEL)
  } catch {
    // Sin Whisper caliente: transcribeAudio usa el programa de siempre.
  }
}

/** Transcribe un audio guardado con savePastedFile (WAV 16 kHz que prepara la interfaz). */
export async function transcribeAudio(path: unknown, language: unknown = 'es'): Promise<string> {
  return (await oirAudio(path, language)).texto
}

/** Lo mismo, con lo seguro que está Whisper de lo que oyó (0 a 1); sin ese dato si lo hizo el programa de siempre. */
export async function oirAudio(path: unknown, language: unknown = 'es'): Promise<{ texto: string; confianza?: number }> {
  if (typeof path !== 'string') throw new Error('Audio no válido')
  const abs = resolve(path)
  // Solo audios que la propia app acaba de guardar (nunca una ruta cualquiera del equipo).
  if (!abs.startsWith(PASTE_ROOT + sep) || !/\.(wav|webm|ogg|mp3|m4a)$/i.test(abs) || !existsSync(abs)) {
    throw new Error('Audio no válido')
  }
  const lang = typeof language === 'string' && /^[a-z]{2}$/.test(language) ? language : 'es'
  const hands = /^manos-libres-\d{6}\.wav$/i.test(basename(abs))
  // Dictado en directo: los borradores van con el modelo rápido mientras la persona habla.
  const draft = /^dictado-borrador-\d{6}\.wav$/i.test(basename(abs))
  const live = /^dictado-frase-\d{6}\.wav$/i.test(basename(abs))
  await voiceRuntime()
  // Python con UTF-8: los acentos y la ñ llegan bien también en Windows.
  process.env.PYTHONUTF8 = '1'
  process.env.PYTHONIOENCODING = 'utf-8'
  const dir = dirname(abs)
  if (draft) {
    // Mientras tanto se carga el modelo bueno, que repasa cada trozo al terminar. Un borrador que falla no merece el
    // programa lento de abajo: para cuando acabara, ya habría texto definitivo.
    warmFinal(WHISPER_LOCAL_MODEL)
    try {
      return { texto: await draftText(abs, lang) }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  // Primero con Whisper caliente (whisperCaliente.ts): el modelo ya está cargado y una frase corta tarda ≈1 s, en vez
  // de arrancar un programa y cargar el modelo para cada frase. Si no va (Python o la librería no se instalan), el de antes.
  try {
    const started=Date.now()
    const { text, conf } = await transcribeWarm(abs, lang, hands ? HANDS_MODEL : WHISPER_LOCAL_MODEL, hands, live ? DICTATION_HINT : '')
    if(hands)console.log('[manos] voz %s %d ms',HANDS_MODEL,Date.now()-started)
    rmSync(dir, { recursive: true, force: true })
    const said = dropWhisperPhantoms(text)
    return { texto: live ? dropHintEcho(said) : said, ...(conf === undefined ? {} : { confianza: conf }) }
  } catch {
    if(hands)console.warn('[manos] fallo de voz en caliente, se usa el transcriptor alternativo')
    // Sigue con el programa de siempre.
  }
  // Con silencio, un zumbido o un audio muy corto, Whisper se inventa créditos de subtítulos («Subtítulos por la
  // comunidad de Amara.org»). El filtro de voz (VAD) le pasa solo los trozos con habla, y sin arrastrar el texto
  // anterior una frase inventada no contagia a las siguientes. Lo que aun así se cuele lo quita dropWhisperPhantoms.
  const cmd =
    `uvx --from whisper-ctranslate2 whisper-ctranslate2 "${abs}" --model ${WHISPER_LOCAL_MODEL} --language ${lang}` +
    ` --output_format txt --output_dir "${dir}" --compute_type int8 --device cpu` +
    ` --vad_filter True --condition_on_previous_text False`
  try {
    const r = await sh(cmd, 15 * 60_000)
    const txt = join(dir, `${basename(abs, extname(abs))}.txt`)
    if (!existsSync(txt)) {
      const why = r.out.split('\n').filter((l) => l.trim() && !/symlink|developer mode|warn/i.test(l)).pop()
      throw new Error(`No se pudo transcribir la nota de voz${why ? `: ${why.slice(0, 200)}` : ''}`)
    }
    return { texto: dropWhisperPhantoms(readFileSync(txt, 'utf8')) }
  } finally {
    // El audio y su texto no se quedan en el disco.
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Para las grabaciones: el texto y cuándo suena cada palabra (con eso se sabe quién la dice). Sin Whisper caliente, solo
 * el texto, como siempre.
 */
export async function transcribeWithTimes(path: string, lang: string): Promise<{ texto: string; confianza?: number; palabras: [number, number, string][] }> {
  try {
    await voiceRuntime()
    const { parts, conf } = await transcribeWarmWords(path, lang, WHISPER_LOCAL_MODEL)
    const partes = (parts ?? []).filter((p) => dropWhisperPhantoms(p.text))
    rmSync(dirname(path), { recursive: true, force: true })
    return { texto: partes.map((p) => p.text).join(' '), palabras: partes.flatMap((p) => p.words), ...(conf === undefined ? {} : { confianza: conf }) }
  } catch (e) {
    console.warn('[grabaciones] sin tiempos por palabra:', (e as Error)?.message ?? e)
    return { ...(await oirAudio(path, lang)), palabras: [] }
  }
}
