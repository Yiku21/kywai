// «/manual»: un manual paso a paso con capturas, hecho mientras tú le dices a kywai lo que hay que hacer.
//
// Cómo va:
//   1. «/manual abre midominio.com» (escrito o por voz) empieza a grabar en ESTE chat. El primer paso, si es abrir una
//      dirección, lo hace kywai al momento en su navegador (la pestaña «Navegador», al lado del chat).
//   2. Cada mensaje que mandas después en ese chat es el paso siguiente («entra en Ajustes», «pulsa Nuevo contacto»…).
//      Un agente con el navegador de kywai (Claude, Codex o Gemini) lo hace con las herramientas navegador_*, sin
//      pedirte permiso (eres tú quien dicta), y contesta con el texto del paso para el manual.
//   3. kywai hace solo las capturas: al abrir una página, y JUSTO ANTES de cada clic o de escribir, con el recuadro y
//      el número de dónde se pulsa. En el chat sale cada captura ya marcada.
//   4. «/manual fin [título]» monta el documento: un HTML con diseño (todas las imágenes dentro, se comparte tal cual)
//      y su PDF, en manuales/<carpeta>/ del proyecto. «/manual cancelar» lo deja sin documento.
//
// Las capturas sin marcar y el estado van en la carpeta oculta .capturas/ (no salen como entregables en cada paso);
// las marcadas en capturas/. Nunca se escriben contraseñas, códigos ni tarjetas: eso lo rellena la persona.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MarkedShot, ShotBox, ShotTarget } from './browser'
import { lang, locale, tr } from '@shared/i18n'
import { htmlFileToPdf, htmlToPng } from './htmlShot'
import { manualMarkdown, manualSpec } from './manualExport'
import { blurredShotHtml } from './manualPrivado'

export const MANUAL_DIR = 'manuales'
/** Lo que dura como mucho una grabación sin pasos nuevos (luego se da por abandonada y no captura más). */
export const MANUAL_IDLE_MS = 6 * 60 * 60 * 1000
const MAX_STEPS = 80
const MAX_SHOTS_PER_STEP = 8

/** «pantalla»: una captura del PC del usuario (el manual hecho con el control del PC, sin el navegador de kywai). */
export type ManualAction = 'abrir' | 'clic' | 'escribir' | 'tecla' | 'resultado' | 'pantalla'

export interface ManualShot {
  /** Captura tal cual (relativa a la carpeta del manual), en .capturas/. */
  raw: string
  /** La misma con el recuadro y el número (en capturas/), si se pudo dibujar. */
  marked?: string
  action: ManualAction
  /** Qué se pulsó o dónde se escribió («Guardar»). */
  label?: string
  /** Lo que se escribió (los secretos salen como ••••). */
  text?: string
  key?: string
  box?: ShotBox
  view: { w: number; h: number }
  url: string
  title: string
  at: number
  /** Cómo volver a encontrar el elemento (para la prueba que repite el manual). */
  target?: ShotTarget
  /** Cuántos datos personales se difuminaron en la imagen. */
  blurred?: number
}

export interface ManualStep {
  n: number
  /** Lo que dijiste («entra en Ajustes»). */
  ask: string
  /** El texto del paso para el lector, escrito por el agente al hacerlo. */
  note?: string
  /** El agente no pudo hacerlo (su motivo va en note). */
  failed?: boolean
  shots: ManualShot[]
  runId?: string
  /** «/manual yo»: lo que escribiste en el campo (•••• si era secreto) y las teclas que pulsaste después. */
  typed?: string
  keys?: string[]
  secret?: boolean
  /** La explicación lleva lo que escribiste en el chat mientras grababas. */
  narrated?: boolean
}

export interface ManualSession {
  id: string
  projectId: string
  conversationId: string
  /** Carpeta del manual, relativa a la carpeta de trabajo del proyecto (manuales/manual-20261118-2350). */
  dir: string
  title?: string
  agentId?: string
  steps: ManualStep[]
  startedAt: number
  updatedAt: number
  lang: string
  /**
   * Dónde se hacen los pasos: en el navegador de kywai (lo normal) o manejando el PC del usuario, cuando los agentes
   * trabajan donde no hay ventana de kywai (kywai Cloud) y el PC está conectado con «Ratón y teclado».
   */
  mode?: 'navegador' | 'pc'
  /** Quién hace los pasos: un agente (lo normal) o tú («/manual yo»: kywai solo graba lo que haces). */
  quien?: 'agente' | 'yo'
}

// ---------- Lo que se escribe en el chat ----------

export type ManualRequest = { kind: 'start'; rest: string; yo?: boolean } | { kind: 'finish'; title: string } | { kind: 'cancel' } | { kind: 'status' }

const CMD = /^\/(manual|manuales|tutorial|paso-a-paso|guia-paso-a-paso|guía-paso-a-paso)(?=\s|$)\s*([\s\S]*)$/i
const FINISH =
  /^(fin|final|finaliza|finalizar|termina|terminar|terminado|listo|lista|acaba|acabar|genera|generar|crea|crear|hecho|ya|documento|stop|end|done|finish)\b[\s:,.-]*([\s\S]*)$/i
const CANCEL = /^(cancela|cancelar|cancel|descarta|descartar|borra|salir|sal|para|parar|abort)\b/i
const STATUS = /^(estado|status|pasos|cómo va|como va)$/i

/**
 * Pedirlo con palabras, sin la orden (quien usa kywai no tiene por qué saber «/manual»): «guía paso a paso de cómo…»,
 * «hazme un manual paso a paso para…», «graba un tutorial de…». Tiene que decir «paso a paso» o «graba(r)» para no
 * confundirse con pedir que le expliquen algo por escrito.
 */
const NATURAL =
  /^(?:por favor[,\s]+)?(?:(?:h[aá]z(?:me)?|crea(?:me)?|cr[eé]ame|prepara(?:me)?|quiero|necesito)\s+)?(?:un[ao]?\s+)?(?:manual|gu[ií]a|tutorial)\s+paso\s+a\s+paso\b[\s:,.-]*(?:(?:de|para|sobre|del?)\s+)?([\s\S]*)$/i
const NATURAL_REC =
  /^(?:por favor[,\s]+)?(?:graba(?:me)?|gr[aá]bame|empieza a grabar|quiero grabar)\s+(?:un[ao]?\s+)?(?:manual|gu[ií]a|tutorial)\b[\s:,.-]*(?:(?:paso\s+a\s+paso)\s*)?(?:(?:de|para|sobre|del?)\s+)?([\s\S]*)$/i

/** «/manual yo …», «/manual lo hago yo …»: lo haces tú y kywai solo graba. */
const YO = /^(?:yo|lo hago yo|lo haré yo|lo hare yo|grabo yo|myself|i do it|i'll do it|eu|moi|मैं|我)(?=[\s:,.-]|$)[\s:,.-]*([\s\S]*)$/iu
/** Pedirlo con palabras: «graba lo que hago», «grábame mientras lo hago», «record what I do». */
const NATURAL_YO =
  /^(?:por favor[,\s]+)?(?:graba(?:me)?|gr[aá]bame|record)\s+(?:lo que hago|mientras lo hago|lo que yo hago|what i do|me doing it)\b[\s:,.-]*(?:(?:en|in|para|de)\s+)?([\s\S]*)$/i

/** «/manual …» o pedirlo con palabras: empezar (o un paso, si ya graba), terminar, cancelar o ver cómo va. null si no lo es. */
export function parseManualRequest(text: string): ManualRequest | null {
  const t = text.trim()
  const y = t.length <= 2000 ? NATURAL_YO.exec(t) : null
  if (y) return { kind: 'start', rest: y[1].trim(), yo: true }
  const n = t.length <= 2000 ? (NATURAL.exec(t) ?? NATURAL_REC.exec(t)) : null
  if (n) return yoOf(n[1].trim())
  const m = CMD.exec(t)
  if (!m) return null
  const rest = m[2].trim()
  if (STATUS.test(rest)) return { kind: 'status' }
  if (CANCEL.test(rest)) return { kind: 'cancel' }
  const f = FINISH.exec(rest)
  if (f) return { kind: 'finish', title: cleanTitle(f[2]) }
  return yoOf(rest)
}

function yoOf(rest: string): ManualRequest {
  const y = YO.exec(rest)
  return y ? { kind: 'start', rest: y[1].trim(), yo: true } : { kind: 'start', rest }
}

/**
 * Mientras se graba, frases sueltas que también terminan (sobre todo por voz): «ya está, genera el manual», «fin del
 * manual», «termina el manual». Deben nombrar el manual o el documento para no confundirse con un paso («listo» a secas
 * puede ser un botón).
 */
export function isFinishPhrase(text: string): { title: string } | null {
  const t = text.trim()
  if (t.length > 200) return null
  const m =
    /^(?:ya est[aá][,.\s]*)?(?:fin(?:al)? del|termina(?:r)?(?: ya)?(?: el)?|acaba(?:r)?(?: el)?|genera(?:r)?(?: ya)?(?: el)?|crea(?:r)?(?: ya)?(?: el)?|haz(?: ya)?(?: el)?|cierra(?: el)?)\s+(?:manual|documento|tutorial)\b[\s:,.-]*(?:(?:con el )?t[ií]tulo\s*)?([\s\S]*)$/i.exec(
      t
    )
  if (m) return { title: cleanTitle(m[1]) }
  // Lo que se le dice que escriba en los otros idiomas de kywai («finish the manual», «termina o manual»…).
  const o = /^(?:(?:finish|end|close|create|make)(?: the)? (?:manual|guide|tutorial)|termina o manual|termine le manuel|结束手册|मैनुअल खत्म करो)(?=[\s:,.-]|$)[\s:,.-]*(?:(?:with )?(?:the )?title\s*)?([\s\S]*)$/iu.exec(t)
  return o ? { title: cleanTitle(o[1]) } : null
}

function cleanTitle(raw: string | undefined): string {
  return (raw ?? '')
    .replace(/^[«"'“]+|[»"'”.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

/**
 * «abre midominio.com», «ve a https://…», «entra en web.com/precios», «open site.com»: abrir una dirección. Eso lo hace
 * kywai solo, al momento (sin agente). Devuelve la dirección (con https:// si no la lleva) o null.
 */
export function directOpen(text: string): string | null {
  const m =
    /^(?:por favor[,\s]+)?(?:abre|abrir|ábreme|abreme|ve a|vete a|ir a|navega a|entra en|entra a|carga|open|go to|visit)\s+(?:la (?:página|pagina|web)\s+(?:de\s+)?)?(\S+)\s*(?:en el navegador(?: de kywai| integrado)?)?[.!]?$/i.exec(
      text.trim()
    )
  if (!m) return null
  const raw = m[1].replace(/[),.;!]+$/, '')
  if (/^https?:\/\//i.test(raw)) return safeHttp(raw)
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(raw)) return null
  return safeHttp(`https://${raw}`)
}

function safeHttp(raw: string): string | null {
  try {
    const u = new URL(raw)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}

// ---------- Las grabaciones ----------

const sessions = new Map<string, ManualSession>()
/** Ejecución de un paso → la grabación (para las capturas que piden las herramientas del navegador). */
const runToKey = new Map<string, string>()
const keyOf = (projectId: string, conversationId: string): string => `${projectId}:${conversationId}`
const stateFile = (root: string, s: Pick<ManualSession, 'dir'>): string => join(root, s.dir, '.capturas', 'manual.json')
const indexFile = (root: string): string => join(root, MANUAL_DIR, '.activos.json')
const roots = new Map<string, string>()

function readIndex(root: string): Record<string, string> {
  try {
    const v = JSON.parse(readFileSync(indexFile(root), 'utf8')) as unknown
    return v && typeof v === 'object' ? (v as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function writeIndex(root: string, idx: Record<string, string>): void {
  mkdirSync(join(root, MANUAL_DIR), { recursive: true })
  writeFileSync(indexFile(root), JSON.stringify(idx, null, 2))
}

/** Guarda el estado de la grabación (en .capturas/manual.json). */
export function saveManual(s: ManualSession): void {
  save(s)
}

function save(s: ManualSession): void {
  const root = roots.get(s.projectId)
  if (!root) return
  s.updatedAt = Date.now()
  mkdirSync(join(root, s.dir, '.capturas'), { recursive: true })
  writeFileSync(stateFile(root, s), JSON.stringify(s, null, 2))
}

/** La grabación en curso de ese chat (también tras reiniciar kywai: se lee de su carpeta). null si no hay. */
export function activeManual(projectId: string, conversationId: string, root: string): ManualSession | null {
  roots.set(projectId, root)
  const key = keyOf(projectId, conversationId)
  let s = sessions.get(key) ?? null
  if (!s) {
    const rel = readIndex(root)[conversationId]
    if (rel) {
      try {
        s = JSON.parse(readFileSync(stateFile(root, { dir: rel }), 'utf8')) as ManualSession
        sessions.set(key, s)
      } catch {
        s = null
      }
    }
  }
  if (s && Date.now() - s.updatedAt > MANUAL_IDLE_MS) {
    endManual(s)
    return null
  }
  return s
}

function stamp(at: number): string {
  const d = new Date(at)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** Empieza a grabar en ese chat. */
export function startManual(o: { projectId: string; conversationId: string; root: string; lang: string; now?: number }): ManualSession {
  roots.set(o.projectId, o.root)
  const at = o.now ?? Date.now()
  let dir = `${MANUAL_DIR}/manual-${stamp(at)}`
  for (let i = 2; existsSync(join(o.root, dir)); i++) dir = `${MANUAL_DIR}/manual-${stamp(at)}-${i}`
  const s: ManualSession = {
    id: `${o.projectId}:${at}`,
    projectId: o.projectId,
    conversationId: o.conversationId,
    dir,
    steps: [],
    startedAt: at,
    updatedAt: at,
    lang: o.lang
  }
  mkdirSync(join(o.root, dir, 'capturas'), { recursive: true })
  sessions.set(keyOf(o.projectId, o.conversationId), s)
  writeIndex(o.root, { ...readIndex(o.root), [o.conversationId]: dir })
  save(s)
  return s
}

/** Deja de grabar (al terminar el documento o al cancelar). */
export function endManual(s: ManualSession): void {
  sessions.delete(keyOf(s.projectId, s.conversationId))
  for (const [run, key] of runToKey) if (key === keyOf(s.projectId, s.conversationId)) runToKey.delete(run)
  const root = roots.get(s.projectId)
  if (!root) return
  const idx = readIndex(root)
  if (idx[s.conversationId] === s.dir) {
    delete idx[s.conversationId]
    writeIndex(root, idx)
  }
}

/** Un paso nuevo («entra en Ajustes»). Con `runId`, lo que haga esa ejecución en el navegador se captura en él. */
export function addStep(s: ManualSession, ask: string, runId?: string): ManualStep {
  if (s.steps.length >= MAX_STEPS) throw new Error(`Un manual llega como mucho a ${MAX_STEPS} pasos: termínalo con «/manual fin» y empieza otro.`)
  const step: ManualStep = {
    n: s.steps.length + 1,
    ask: ask.replace(/\s+/g, ' ').trim().slice(0, 600),
    shots: [],
    ...(runId ? { runId } : {})
  }
  s.steps.push(step)
  if (runId) runToKey.set(runId, keyOf(s.projectId, s.conversationId))
  save(s)
  return step
}

/**
 * Quita un paso que no llegó a hacerse porque el agente no podía (sin cuota, sin sesión): solo si es el último, para
 * que otro agente lo repita con el mismo número. false si no se pudo quitar.
 */
export function dropStep(s: ManualSession, step: ManualStep): boolean {
  if (s.steps[s.steps.length - 1] !== step || step.shots.length) return false
  s.steps.pop()
  if (step.runId) runToKey.delete(step.runId)
  save(s)
  return true
}

/** La grabación de la ejecución de un paso (la usan las herramientas del navegador: sin permiso y con capturas). */
export function manualOfRun(runId: string | undefined): ManualSession | null {
  if (!runId) return null
  const key = runToKey.get(runId)
  return key ? (sessions.get(key) ?? null) : null
}

function stepOfRun(s: ManualSession, runId: string): ManualStep | undefined {
  return [...s.steps].reverse().find((st) => st.runId === runId)
}

/** El agente terminó el paso: su texto queda como explicación del paso. */
export function stepFinished(runId: string, text: string, ok: boolean): { session: ManualSession; step: ManualStep } | null {
  const s = manualOfRun(runId)
  if (!s) return null
  const step = stepOfRun(s, runId)
  runToKey.delete(runId)
  if (!step) return null
  const clean = text.replace(/^BLOQUEADA\s*:\s*/i, '').trim()
  const failed = !ok || /^NO PUDE\s*:/i.test(clean)
  step.note = clean.replace(/^NO PUDE\s*:\s*/i, '').slice(0, 1500) || undefined
  if (failed) step.failed = true
  save(s)
  return { session: s, step }
}

/**
 * Guarda una captura del paso: la de verdad en .capturas/ y la marcada (recuadro, número y rótulo) en capturas/.
 * Devuelve la ruta de la marcada relativa a la carpeta de trabajo del proyecto.
 */
export async function recordShot(
  s: ManualSession,
  step: ManualStep,
  shot: MarkedShot,
  what: { action: ManualAction; text?: string; key?: string }
): Promise<string | null> {
  const root = roots.get(s.projectId)
  if (!root || step.shots.length >= MAX_SHOTS_PER_STEP) return null
  const name = `paso-${String(step.n).padStart(2, '0')}-${step.shots.length + 1}.png`
  const rawRel = `.capturas/${name}`
  mkdirSync(join(root, s.dir, '.capturas'), { recursive: true })
  mkdirSync(join(root, s.dir, 'capturas'), { recursive: true })
  const size = pngSize(shot.png) ?? jpegSize(shot.png) ?? {
    w: Math.round(shot.view.w),
    h: Math.round(shot.view.h)
  }
  // Los datos personales se queman en la imagen ANTES de guardarla. Si no se puede, la captura no se guarda.
  let png = shot.png
  let mime = shot.mime ?? 'image/png'
  if (shot.blur?.length) {
    const html = blurredShotHtml(`data:${mime};base64,${shot.png.toString('base64')}`, shot.blur, shot.view, size)
    const ok = await htmlToPng(html, size, join(root, s.dir, rawRel)).catch(() => false)
    if (!ok) return null
    png = readFileSync(join(root, s.dir, rawRel))
    mime = 'image/png'
  } else writeFileSync(join(root, s.dir, rawRel), shot.png)
  const entry: ManualShot = {
    raw: rawRel,
    action: what.action,
    ...(shot.label ? { label: shot.label } : {}),
    ...(what.text !== undefined ? { text: what.text } : {}),
    ...(what.key ? { key: what.key } : {}),
    ...(shot.box ? { box: shot.box } : {}),
    view: shot.view,
    url: shot.url,
    title: shot.title,
    at: Date.now(),
    ...(shot.target ? { target: shot.target } : {}),
    ...(shot.blur?.length ? { blurred: shot.blur.length } : {})
  }
  const markedRel = `capturas/${name}`
  const html = markedShotHtml(`data:${mime};base64,${png.toString('base64')}`, entry, step.n, size)
  const drawn = await htmlToPng(html, size, join(root, s.dir, markedRel)).catch(() => false)
  if (!drawn) copyFileSync(join(root, s.dir, rawRel), join(root, s.dir, markedRel))
  entry.marked = markedRel
  step.shots.push(entry)
  save(s)
  return `${s.dir}/${markedRel}`
}

/** Ancho y alto de un PNG (de su cabecera). */
export function pngSize(png: Buffer): { w: number; h: number } | null {
  if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) return null
  return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) }
}

/** Ancho y alto de un JPEG (de su marca SOF), o null. */
export function jpegSize(img: Buffer): { w: number; h: number } | null {
  if (img.length < 4 || img[0] !== 0xff || img[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < img.length) {
    if (img[i] !== 0xff) return null
    const marker = img[i + 1]
    const len = img.readUInt16BE(i + 2)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { h: img.readUInt16BE(i + 5), w: img.readUInt16BE(i + 7) }
    i += 2 + len
  }
  return null
}

/** El paso que está en marcha (el último) para una ejecución, o null. */
export function currentStepOfRun(runId: string | undefined): { session: ManualSession; step: ManualStep } | null {
  const s = manualOfRun(runId)
  if (!s || !runId) return null
  const step = stepOfRun(s, runId)
  return step ? { session: s, step } : null
}

/** Para las pruebas: olvida las grabaciones en memoria (como al reiniciar kywai). */
export function __forgetManualsForChecks(): void {
  sessions.clear()
  runToKey.clear()
}

// ---------- Lo que se le pide al agente en cada paso ----------

export function stepPrompt(o: { n: number; ask: string; lang: string; previous: string[]; url: string; pc?: boolean }): string {
  if (o.pc) return pcStepPrompt(o)
  return [
    `Estás grabando con el usuario un manual paso a paso en el navegador de kywai (tus herramientas navegador_*). El usuario te dicta los pasos uno a uno. kywai hace solo las capturas cada vez que abres una página, haces clic, escribes o pulsas una tecla, y marca en ellas dónde fue: tú no hagas capturas.`,
    '',
    `## Paso ${o.n}`,
    `«${o.ask}»`,
    '',
    o.url ? `Ahora el navegador de kywai está en: ${o.url}` : 'Ahora el navegador de kywai está en una página en blanco.',
    o.previous.length ? `Pasos anteriores:\n${o.previous.map((p) => `- ${p}`).join('\n')}` : '',
    '',
    '## Cómo hacerlo',
    '- Haz SOLO este paso, en el navegador de kywai: navegador_leer para encontrar el elemento y después navegador_clic, navegador_escribir, navegador_tecla o navegador_ir. Nada de pasos de más, ni otro navegador, ni la terminal.',
    '- Aquí no se te pedirá permiso para hacer clic o escribir: es el propio usuario quien te lo dicta.',
    '- Si hay varias opciones que encajan, elige la más evidente para alguien que lo hace por primera vez.',
    '- Nunca escribas contraseñas, códigos ni datos de tarjetas. Si el paso los pide, no lo hagas: contesta «NO PUDE:» y pide al usuario que los rellene él en la pestaña «Navegador» y te diga el siguiente paso.',
    '',
    '## Qué contestar',
    `Solo el texto de este paso para el manual, en ${o.lang}: de 1 a 3 frases en segunda persona, para alguien que lo hará por su cuenta. Di exactamente qué pulsar o escribir y dónde está en la pantalla, y qué se ve después (por ejemplo: «Pulsa «Configuración», el engranaje de arriba a la derecha. Se abre el panel de ajustes con tus datos.»). Sin saludos, sin Markdown, sin hablar de herramientas ni de referencias como e12.`,
    'Si no pudiste hacerlo, empieza por «NO PUDE:» y di en una frase por qué y qué necesitas.'
  ]
    .filter((l) => l !== null)
    .join('\n')
}

/**
 * El mismo encargo, manejando el PC del usuario (herramientas ordenador_*): los agentes trabajan donde no hay ventana
 * de kywai (kywai Cloud), pero el PC está conectado con «Ratón y teclado». kywai guarda en el manual cada captura de
 * la pantalla que el agente mira.
 */
function pcStepPrompt(o: { n: number; ask: string; lang: string; previous: string[] }): string {
  return [
    'Estás grabando con el usuario un manual paso a paso en SU PC (tus herramientas ordenador_*: el navegador de kywai no está disponible aquí). El usuario te dicta los pasos uno a uno. kywai guarda en el manual cada captura de la pantalla que miras.',
    '',
    `## Paso ${o.n}`,
    `«${o.ask}»`,
    '',
    o.previous.length ? `Pasos anteriores:\n${o.previous.map((p) => `- ${p}`).join('\n')}` : '',
    '',
    '## Cómo hacerlo',
    '- Haz SOLO este paso, en el programa que toque (por ejemplo, Microsoft Teams si el usuario lo nombra; ábrelo con ordenador_usar launch_app o ordenador_abrir si no está abierto). Nada de pasos de más ni la terminal.',
    '- Antes de pulsar, mira la ventana (get_window_state, o ordenador_captura en el modo sencillo) con lo que hay que pulsar a la vista: esa captura va al manual. Al acabar, mírala otra vez para que el manual enseñe cómo queda.',
    '- Si el usuario adjuntó capturas, síguelas: enseñan lo que quiere documentar.',
    '- Si hay varias opciones que encajan, elige la más evidente para alguien que lo hace por primera vez.',
    '- Nunca escribas contraseñas, códigos ni datos de tarjetas. Si el paso los pide, no lo hagas: contesta «NO PUDE:» y pide al usuario que los rellene él y te diga el siguiente paso.',
    '',
    '## Qué contestar',
    `Solo el texto de este paso para el manual, en ${o.lang}: de 1 a 3 frases en segunda persona, para alguien que lo hará por su cuenta. Di exactamente qué pulsar o escribir y dónde está en la pantalla, y qué se ve después. Sin saludos, sin Markdown, sin hablar de herramientas ni de referencias como s0001:12.`,
    'Si no pudiste hacerlo, empieza por «NO PUDE:» y di en una frase por qué y qué necesitas.'
  ]
    .filter((l) => l !== null)
    .join('\n')
}

// ---------- Las imágenes y el documento ----------

const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Lo que se hace en una captura, en una línea («Haz clic en «Guardar»»). */
export function shotCaption(sh: Pick<ManualShot, 'action' | 'label' | 'text' | 'key' | 'url'>): string {
  const label = sh.label ? `«${sh.label}»` : ''
  switch (sh.action) {
    case 'abrir':
      return tr('Abre {url}', { url: prettyUrl(sh.url) })
    case 'clic':
      return label ? tr('Haz clic en {label}', { label }) : tr('Haz clic donde está marcado')
    case 'escribir':
      return label ? tr('Escribe «{text}» en {label}', { text: sh.text ?? '', label }) : tr('Escribe «{text}»', { text: sh.text ?? '' })
    case 'tecla':
      return tr('Pulsa la tecla {key}', { key: keyName(sh.key ?? '') })
    case 'pantalla':
      return tr('Así se ve en tu pantalla')
    default:
      return tr('Así queda')
  }
}

function keyName(k: string): string {
  const names: Record<string, string> = {
    Enter: tr('Intro'),
    Escape: 'Esc',
    Tab: 'Tab',
    Backspace: tr('Borrar'),
    Delete: tr('Supr'),
    Space: tr('Espacio')
  }
  return names[k] ?? k
}

export function prettyUrl(url: string): string {
  try {
    const u = new URL(url)
    const path = u.pathname === '/' ? '' : u.pathname
    return `${u.hostname.replace(/^www\./, '')}${path}`.slice(0, 80)
  } catch {
    return url.slice(0, 80)
  }
}

const ACCENT = '#ff6a1a'

/** La marca encima de la captura (en % del tamaño visible): recuadro, número y rótulo. Vale para el PNG y el documento. */
function markHtml(sh: ManualShot, n: number): string {
  if (!sh.box) return ''
  const W = sh.view.w || 1
  const H = sh.view.h || 1
  const pad = 6
  const x = Math.max(0, sh.box.x - pad)
  const y = Math.max(0, sh.box.y - pad)
  const w = Math.min(W - x, sh.box.w + pad * 2)
  const h = Math.min(H - y, sh.box.h + pad * 2)
  const pct = (v: number, of: number): string => `${((v / of) * 100).toFixed(3)}%`
  // El rótulo va debajo del recuadro; si no cabe (abajo del todo), encima.
  const below = y + h < H * 0.82
  const right = x > W * 0.62
  return [
    `<div class="mk-ring" style="left:${pct(x, W)};top:${pct(y, H)};width:${pct(w, W)};height:${pct(h, H)}"></div>`,
    `<div class="mk-pin" style="left:${pct(x, W)};top:${pct(y, H)}">${n}</div>`,
    `<div class="mk-tag ${below ? 'below' : 'above'} ${right ? 'right' : ''}" style="${right ? `right:${pct(W - x - w, W)}` : `left:${pct(x, W)}`};${below ? `top:${pct(y + h, H)}` : `bottom:${pct(H - y, H)}`}">${esc(shotCaption(sh))}</div>`
  ].join('')
}

const MARK_CSS = `
.shot{position:relative;display:block;line-height:0}
.shot img{width:100%;height:auto;display:block}
.mk-ring{position:absolute;border:3px solid ${ACCENT};border-radius:10px;box-shadow:0 0 0 4px rgba(255,106,26,.28),0 0 0 9999px rgba(12,18,34,.30);pointer-events:none}
.mk-pin{position:absolute;transform:translate(-55%,-55%);width:30px;height:30px;border-radius:50%;background:${ACCENT};color:#fff;font:700 15px/30px system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.35);border:2px solid #fff}
.mk-tag{position:absolute;max-width:46%;padding:7px 11px;border-radius:9px;background:${ACCENT};color:#fff;font:600 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3);white-space:normal}
.mk-tag.below{margin-top:10px}.mk-tag.above{margin-bottom:10px}
`

/** La captura con su marca, para hacer el PNG (del tamaño exacto de la imagen). */
export function markedShotHtml(src: string, sh: ManualShot, n: number, size: { w: number; h: number }): string {
  // La marca se dibuja en px CSS de la página; la imagen puede ser más grande (pantallas retina): se escala todo junto.
  const scale = Math.max(1, size.w / Math.max(1, sh.view.w))
  return (
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}${MARK_CSS}.mk-ring{border-width:${3 * scale}px}.mk-pin{width:${30 * scale}px;height:${30 * scale}px;font-size:${15 * scale}px;line-height:${30 * scale}px}.mk-tag{font-size:${14 * scale}px;padding:${7 * scale}px ${11 * scale}px}</style></head><body><div class="shot" style="width:${size.w}px">` +
    `<img src="${src}" width="${size.w}" height="${size.h}">${markHtml(sh, n)}</div></body></html>`
  )
}

/** El título del manual: el que diste, o el de la primera página que se abrió. */
export function manualTitle(s: ManualSession): string {
  if (s.title) return s.title
  const first = s.steps.flatMap((st) => st.shots).find((sh) => sh.title || sh.url)
  if (first?.title)
    return tr('Cómo usar {site}', {
      site: first.title.split(/\s[|–—·:-]\s/)[0].slice(0, 70)
    })
  if (first?.url) return tr('Manual de {site}', { site: prettyUrl(first.url).split('/')[0] })
  return tr('Manual paso a paso')
}

/**
 * El documento: portada, índice y una tarjeta por paso con lo que dijiste, la explicación y sus capturas marcadas.
 * `img(rel)` da la imagen (data: URI) de una captura sin marcar: la marca se dibuja encima con CSS (nítida al ampliar
 * y en el PDF).
 */
export function manualHtml(s: ManualSession, img: (rel: string) => string | null, opts: { now?: number } = {}): string {
  const title = manualTitle(s)
  const steps = s.steps.filter((st) => st.shots.length || (st.note && !st.failed))
  const date = new Date(opts.now ?? Date.now()).toLocaleDateString(locale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
  const sites = [...new Set(s.steps.flatMap((st) => st.shots.map((sh) => prettyUrl(sh.url).split('/')[0])).filter(Boolean))].slice(0, 3)
  const total = steps.reduce((n, st) => n + st.shots.length, 0)
  const toc = steps.map((st, i) => `<li><a href="#paso-${i + 1}"><span class="toc-n">${i + 1}</span>${esc(headline(st))}</a></li>`).join('')
  const cards = steps
    .map((st, i) => {
      const n = i + 1
      const shots = st.shots
        .map((sh, k) => {
          const src = img(sh.raw)
          if (!src) return ''
          const sub = st.shots.length > 1 ? `${n}.${k + 1}` : `${n}`
          return `<figure><div class="frame"><div class="bar"><span class="dots"><i></i><i></i><i></i></span><span class="addr">${esc(sh.url ? prettyUrl(sh.url) : sh.action === 'pantalla' ? tr('Tu PC') : '')}</span></div><div class="shot"><img src="${src}" alt="${esc(shotCaption(sh))}">${markHtml(sh, n)}</div></div><figcaption><span class="cap-n">${sub}</span>${esc(shotCaption(sh))}</figcaption></figure>`
        })
        .join('')
      return `<section class="step${st.failed ? ' failed' : ''}" id="paso-${n}"><header><div class="num">${n}</div><div><p class="kicker">${esc(tr('Paso {n} de {total}', { n, total: steps.length }))}</p><h2>${esc(headline(st))}</h2></div></header>${st.note ? `<p class="note">${esc(st.note)}</p>` : ''}${st.failed ? `<p class="warn">${esc(tr('Este paso no se pudo completar al grabar el manual: revísalo a mano.'))}</p>` : ''}${shots}</section>`
    })
    .join('')
  return `<!doctype html>
<html lang="${lang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{--fg:#0c1222;--muted:#4f5a75;--bg:#f3f5fa;--surface:#fff;--line:#d6dcea;--blue:#0f62d9;--accent:${ACCENT}}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wrap{max-width:920px;margin:0 auto;padding:0 20px 64px}
.cover{background:linear-gradient(135deg,#0c1222 0%,#16224a 60%,#0f62d9 140%);color:#fff;padding:56px 0 48px;margin-bottom:32px}
.cover .wrap{padding-bottom:0}
.brand{display:inline-flex;align-items:center;gap:8px;font-weight:700;letter-spacing:.02em;opacity:.9;font-size:14px}
.brand b{display:inline-block;width:22px;height:22px;border-radius:7px;background:var(--accent)}
.cover h1{font-size:40px;line-height:1.12;margin:18px 0 12px;letter-spacing:-.01em}
.meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.chip{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);padding:5px 12px;border-radius:999px;font-size:13px}
.toc{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:20px 24px;margin-bottom:28px}
.toc h3{margin:0 0 10px;font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.toc ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:6px 28px}
.toc li{margin:0}
.toc a{color:var(--fg);text-decoration:none;display:flex;gap:10px;align-items:baseline}
.toc-n{flex:none;width:22px;height:22px;border-radius:50%;background:var(--bg);border:1px solid var(--line);font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}
.step{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:24px;margin-bottom:22px;box-shadow:0 1px 2px rgba(12,18,34,.04)}
.step header{display:flex;gap:16px;align-items:center;margin-bottom:10px}
.num{flex:none;width:44px;height:44px;border-radius:14px;background:var(--accent);color:#fff;font-weight:800;font-size:20px;display:flex;align-items:center;justify-content:center}
.kicker{margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:600}
.step h2{margin:2px 0 0;font-size:21px;line-height:1.25}
.note{margin:6px 0 16px;font-size:16.5px}
.warn{margin:0 0 14px;padding:10px 14px;border-radius:10px;background:#fff4e5;color:#8a4b00;font-size:14px}
figure{margin:14px 0 0}
.frame{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff}
.bar{display:flex;align-items:center;gap:10px;padding:7px 12px;background:#eef1f7;border-bottom:1px solid var(--line);font-size:12.5px;color:var(--muted)}
.dots{display:inline-flex;gap:5px}.dots i{width:9px;height:9px;border-radius:50%;background:#cfd5e3;display:block}
.addr{background:#fff;border:1px solid var(--line);border-radius:999px;padding:2px 12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:80%}
figcaption{display:flex;gap:10px;align-items:center;margin-top:10px;font-weight:600;font-size:15px}
.cap-n{flex:none;min-width:30px;height:24px;padding:0 7px;border-radius:999px;background:#ffe9dc;color:#b34100;font-size:12.5px;display:inline-flex;align-items:center;justify-content:center;font-weight:700}
.step.failed .num{background:#b8bfd0}
footer{color:var(--muted);font-size:13px;text-align:center;margin-top:28px}
${MARK_CSS}
.mk-ring{box-shadow:0 0 0 4px rgba(255,106,26,.28)}
@media (max-width:640px){.cover h1{font-size:30px}.toc ol{grid-template-columns:1fr}.step{padding:18px}.mk-tag{font-size:12px;max-width:60%}}
@media print{@page{size:A4;margin:12mm}html,body{background:#fff}.wrap{padding:0}.cover{margin:0 0 20px;padding:32px 28px;border-radius:18px}.cover .wrap{padding:0}.step{break-inside:avoid-page;box-shadow:none}figure{break-inside:avoid}}
</style></head>
<body>
<div class="cover"><div class="wrap"><span class="brand"><b></b>kywai · manual</span><h1>${esc(title)}</h1><p style="margin:0;opacity:.85;max-width:620px">${esc(tr('Sigue los pasos en orden. En cada captura, el recuadro naranja y su número te señalan dónde hacer clic o qué escribir.'))}</p><div class="meta"><span class="chip">${esc(steps.length === 1 ? tr('1 paso') : tr('{n} pasos', { n: steps.length }))}</span><span class="chip">${esc(total === 1 ? tr('1 captura') : tr('{n} capturas', { n: total }))}</span>${sites.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}<span class="chip">${esc(date)}</span></div></div></div>
<div class="wrap">
${steps.length > 1 ? `<nav class="toc"><h3>${esc(tr('Pasos'))}</h3><ol>${toc}</ol></nav>` : ''}
${cards || `<p>${esc(tr('Este manual no tiene pasos.'))}</p>`}
<footer>${esc(tr('Hecho con kywai mientras alguien lo hacía de verdad'))} · ${esc(date)}</footer>
</div>
</body></html>`
}

/** El titular de un paso: lo que dijiste, con mayúscula y sin «/manual». */
export function headline(st: ManualStep): string {
  const t =
    st.ask
      .replace(CMD, '$2')
      .replace(/^(y|luego|después|despues|ahora|vale|ok|bien)[,\s]+/i, '')
      .trim() || tr('Paso {n}', { n: st.n })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Monta el documento (HTML con todo dentro y su PDF) en la carpeta del manual. Rutas relativas a la carpeta de trabajo. */
export async function buildManual(s: ManualSession, title?: string): Promise<{ html: string; pdf: string | null; md: string; spec: string | null; steps: number; shots: number }> {
  const root = roots.get(s.projectId)
  if (!root) throw new Error('No encuentro la carpeta del manual')
  if (title) s.title = title
  const base = join(root, s.dir)
  const html = manualHtml(s, (rel) => {
    try {
      return `data:image/png;base64,${readFileSync(join(base, rel)).toString('base64')}`
    } catch {
      return null
    }
  })
  const slug = slugOf(manualTitle(s))
  const htmlRel = `${s.dir}/${slug}.html`
  writeFileSync(join(root, htmlRel), html)
  const pdfRel = `${s.dir}/${slug}.pdf`
  const pdfOk = await htmlFileToPdf(join(root, htmlRel), join(root, pdfRel)).catch(() => false)
  // Markdown (para el repositorio, una issue o la wiki) y, si hay con qué, la prueba de Playwright que lo repite.
  const mdRel = `${s.dir}/${slug}.md`
  writeFileSync(join(root, mdRel), manualMarkdown(s, { title: manualTitle(s), headline, caption: shotCaption }))
  const spec = manualSpec(s, { title: manualTitle(s) })
  const specRel = spec ? `${s.dir}/${slug}.spec.ts` : null
  if (spec && specRel) writeFileSync(join(root, specRel), spec)
  save(s)
  const done = s.steps.filter((st) => st.shots.length || (st.note && !st.failed))
  return {
    html: htmlRel,
    pdf: pdfOk ? pdfRel : null,
    md: mdRel,
    spec: specRel,
    steps: done.length,
    shots: done.reduce((n, st) => n + st.shots.length, 0)
  }
}

export function slugOf(title: string): string {
  return (
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'manual'
  )
}
