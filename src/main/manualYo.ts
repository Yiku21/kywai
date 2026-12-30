// «/manual yo»: el manual lo haces TÚ en el navegador de kywai y kywai solo graba (18 dic 2026; idea de Mimik,
// westpoint-io/mimik, MIT; nada de su código está copiado). Cada clic tuyo es un paso con su captura de JUSTO ANTES
// (recuadro en lo que pulsas); si después escribes en ese campo, el paso pasa a ser «Escribe … en …» (las contraseñas
// y tarjetas salen como ••••). Abrir una dirección con la barra también es un paso. Lo que escribas en el chat mientras
// grabas se añade como explicación del último paso (como narrarlo). Los datos personales de las capturas se
// difuminan (manualPrivado.ts). Al terminar sale lo mismo que con «/manual» y, como hay localizadores de cada
// elemento, también la prueba que lo repite (manualExport.ts).
import type { BrowserModifier } from '@shared/browser'
import * as kywaiBrowser from './browser'
import type { MarkedShot } from './browser'
import { addStep, recordShot, saveManual, shotCaption, type ManualAction, type ManualSession, type ManualStep } from './manual'
import { setUserInputTap, userInputTap, type UserInputTap } from './tapUsuario'

/** Lo que kywai dice del paso al grabarlo (para el chat): el paso y la ruta de su captura marcada (o null). */
export type OnYoStep = (step: ManualStep, rel: string | null) => void

type Shot = MarkedShot & { editable: boolean; secret: boolean }

/** Un clic en un campo: espera a ver si escribes en él antes de guardarse. */
interface Pending {
  shot: Shot
  text: string
  keys: string[]
}

interface Recorder {
  session: ManualSession
  onStep: OnYoStep
  pending: Pending | null
  /** Lo que se escribió sin pulsar antes en un campo (el cursor ya estaba ahí). */
  loose: string
  /** Los pasos se guardan en orden, uno detrás de otro (las capturas marcadas tardan un poco). */
  queue: Promise<void>
  tap: UserInputTap
}

let rec: Recorder | null = null

/** Las teclas, como en el manual («Intro», «Tab»…). */
const KEY_ORDER: Record<string, string> = { Enter: 'Enter', Tab: 'Tab', Escape: 'Escape', Backspace: 'Backspace', Delete: 'Delete' }

/** Empieza (o sigue, tras reiniciar o al pasar a «yo») a grabar lo que haces en el navegador de kywai. */
export function startYo(session: ManualSession, onStep: OnYoStep): void {
  if (rec && rec.session.id === session.id && userInputTap() === rec.tap) {
    rec.onStep = onStep
    return
  }
  stopYo()
  const r: Recorder = {
    session,
    onStep,
    pending: null,
    loose: '',
    queue: Promise.resolve(),
    tap: {
      pointer: (x, y) => pointer(r, x, y),
      text: (t) => typed(r, t),
      key: (k, mods) => key(r, k, mods),
      navigated: (url) => navigated(r, url)
    }
  }
  rec = r
  setUserInputTap(r.tap)
}

/** ¿Se está grabando lo que haces para este manual? */
export function yoActive(session: ManualSession | null): boolean {
  return !!session && !!rec && rec.session.id === session.id && userInputTap() === rec.tap
}

/** Deja de grabar (sin guardar lo pendiente: para eso, antes flushYo). */
export function stopYo(): void {
  if (rec && userInputTap() === rec.tap) setUserInputTap(null)
  rec = null
}

/** Guarda lo que esté a medias (el último campo en el que escribiste) y espera a que todo esté guardado. */
export async function flushYo(): Promise<void> {
  const r = rec
  if (!r) return
  flushPending(r)
  await r.queue
}

/** Lo que escribes en el chat mientras grabas: explicación del último paso. false si aún no hay pasos. */
export function narrate(session: ManualSession, text: string): ManualStep | null {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, 1500)
  const last = session.steps[session.steps.length - 1]
  if (!t || !last) return null
  last.note = last.note ? `${last.note} ${t}`.slice(0, 1500) : t
  last.narrated = true
  saveManual(session)
  return last
}

function enqueue(r: Recorder, job: () => Promise<void>): void {
  r.queue = r.queue.then(job).catch(() => undefined)
}

async function pointer(r: Recorder, x: number, y: number): Promise<void> {
  flushPending(r)
  const shot = await kywaiBrowser.markAtForUser(x, y).catch(() => null)
  if (!shot || rec !== r) return
  if (shot.editable) {
    r.pending = { shot, text: '', keys: [] }
    return
  }
  save(r, shot, 'clic')
}

function typed(r: Recorder, t: string): void {
  if (r.pending) r.pending.text = (r.pending.text + t).slice(0, 2000)
  else r.loose = (r.loose + t).slice(0, 2000)
}

function key(r: Recorder, k: string, mods: BrowserModifier[]): void {
  if (mods.some((m) => m === 'control' || m === 'meta' || m === 'alt')) return
  if (r.pending) {
    if (k === 'Backspace' || k === 'Delete') {
      r.pending.text = r.pending.text.slice(0, -1)
      return
    }
    r.pending.keys.push(k)
    if (k === 'Enter' || k === 'Tab') flushPending(r)
    return
  }
  if (r.loose && (k === 'Backspace' || k === 'Delete')) {
    r.loose = r.loose.slice(0, -1)
    return
  }
  if (!KEY_ORDER[k] || k === 'Backspace' || k === 'Delete') return
  const loose = r.loose
  r.loose = ''
  // Una tecla suelta (o lo escrito sin pulsar antes en el campo, y la tecla): paso sin captura nueva.
  enqueue(r, async () => {
    const step = addStep(r.session, loose ? shotCaption({ action: 'escribir', text: loose, url: '' }) : shotCaption({ action: 'tecla', key: k, url: '' }))
    step.note = loose ? `${shotCaption({ action: 'escribir', text: loose, url: '' })}. ${shotCaption({ action: 'tecla', key: k, url: '' })}.` : `${shotCaption({ action: 'tecla', key: k, url: '' })}.`
    step.keys = [k]
    if (loose) step.typed = loose
    saveManual(r.session)
    r.onStep(step, null)
  })
}

function navigated(r: Recorder, url: string): void {
  flushPending(r)
  enqueue(r, async () => {
    if (rec !== r) return
    const shot = await kywaiBrowser.markForAgent().catch(() => null)
    if (!shot) return
    await saveNow(r, { ...shot, url: shot.url || url, editable: false, secret: false }, 'abrir')
  })
}

function flushPending(r: Recorder): void {
  const p = r.pending
  r.pending = null
  if (!p) return
  if (!p.text) {
    save(r, p.shot, 'clic', p.keys)
    return
  }
  save(r, p.shot, 'escribir', p.keys, p.shot.secret ? '••••' : p.text)
}

function save(r: Recorder, shot: Shot, action: ManualAction, keys: string[] = [], text?: string): void {
  enqueue(r, () => saveNow(r, shot, action, keys, text))
}

async function saveNow(r: Recorder, shot: Shot, action: ManualAction, keys: string[] = [], text?: string): Promise<void> {
  const safeText = shot.secret && text !== undefined ? '••••' : text
  const what = { action, ...(safeText !== undefined ? { text: safeText } : {}) }
  const caption = shotCaption({ action, label: shot.label, text: safeText, url: shot.url })
  const step = addStep(r.session, caption)
  const k = keys.filter((x) => KEY_ORDER[x])
  step.note = `${caption}.${k.map((x) => ` ${shotCaption({ action: 'tecla', key: x, url: '' })}.`).join('')}`
  if (k.length) step.keys = k
  if (safeText !== undefined) {
    step.typed = safeText
    if (shot.secret) step.secret = true
  }
  const rel = await recordShot(r.session, step, shot, what).catch(() => null)
  saveManual(r.session)
  r.onStep(step, rel)
}
