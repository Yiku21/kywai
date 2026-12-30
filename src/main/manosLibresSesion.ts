// «Manos libres» como Skydive y Freefall (17 dic 2026: «no tiene que escribir en el chat y mandarle al Agente kywai
// una tarea… le digo algo a mitad, crea otra tarea en lo que la anterior sigue de fondo, y es un lío»).
//
// Antes cada frase dicha era un mensaje del chat y una tarea nueva para el Agente kywai. Ahora es UNA sesión de voz,
// fuera del chat: se prueban atajos y controles accesibles antes de recurrir al modelo con visión. La respuesta sale
// ENCIMA de la pantalla. Si hablas mientras hace algo, lo que dices manda: se corta lo de antes y sigue con lo nuevo,
// sabiendo lo que ya hizo (como Skydive: «always puts your input ahead of its own»). «Para» lo corta todo.
//
// Lo que se ve encima de la pantalla (pantallaEncima.ts): la píldora de estado (pensando, haciendo…), el cursor del agente
// volando hasta donde actúa (computerControl.ts) y la respuesta escrita.
import { randomUUID } from 'node:crypto'
import { tr } from '@shared/i18n'
import { isStopPhrase } from '@shared/manosLibres'
import type { AgentConfig, PermissionAnswer } from '@shared/types'
import { runAgent } from './agents'
import type { LocalExtraTools } from './agents/localTools'
import { isRisky, messageOrigin, computerState, computerSay, computerTool, computerVisibleTools, type ComputerCaller } from './computerControl'
import { getConfig } from './config'
import { handsFreeBrief, handsFreeEnded, markHandsFree } from './manosLibres'
import { kywaiChat, lastKywaiState } from './agents/kywai'
import { recortarPng } from './imagenes'
import { parsePoint, withVisionScale, type Refine } from './manosLibresVision'
import { normalize, quickCommand, type Quick } from './manosLibresRapido'
import { anchorOf, controlIntent, matchingNames, selectControl, type View, type Anchor, type Control, type Intent } from './manosAccesibles'

import { deviceBridge } from './deviceBridge'
import { remoteBrowserCall } from './remoteBrowser'
import * as store from './projects'

/** Lo que se recuerda de la charla (frases anteriores, lo que hizo y lo que contestó). */
export const HISTORY_TURNS = 5

export interface Exchange {
  said: string
  steps: string[]
  answer: string
  /** Se cortó porque la persona habló (o dijo «para») a mitad. */
  cut?: boolean
}

interface Turn {
  id: string
  abort: AbortController
  dispatched?: boolean
  done: Promise<void>
  exchange: Exchange
}

interface Session {
  projectId: string
  history: Exchange[]
  current: Turn | null
  /** La persona ha empezado a hablar: no se hace ninguna acción nueva hasta saber qué dice (o que era ruido). */
  hold: { release: () => void; wait: Promise<void>; timer: ReturnType<typeof setTimeout> } | null
  epoch: number
  device?: string
  view?: { at: number; device?: string; data: Promise<View | null> }
  labels?: { at: number; view: View; controls: Control[] }
  anchor?: Anchor
  confirm?: { at: number; view: View; control: Control }
}

export const HOLD_MAX_MS = 35_000
const sessions = new Map<string, Session>()
/** Las vueltas en marcha por su id (para el botón «Parar» de la ventanita, que avisa por id). */
const turnsById = new Map<string, Session>()

/** ¿Lo dicho da permiso a lo que pidió confirmar? («sí», «vale, envíalo», «hazlo»…). */
export function isConfirmation(text: string): boolean {
  return /^(?:si(?: (?:envialo|borralo|hazlo|confirmo))?|vale|ok|okay|de acuerdo|adelante|hazlo|confirmo|yes)$/.test(
    normalize(text.replace(/^vale[.! ]*$/i, 'si'))
  )
}

/** Lo que va al modelo: el encargo de «Manos libres» con lo dicho y lo que ya pasó en esta charla. */
export function turnPrompt(said: string, history: Exchange[]): string {
  const past = history.slice(-HISTORY_TURNS)
  const lines = past.map((e) => {
    const did = e.steps.length ? e.steps.slice(-8).join('; ') : 'nada aún'
    return `- Dijo «${e.said}» → hiciste: ${did}${e.cut ? ' (te cortó a mitad: lo nuevo manda)' : ''}${e.answer ? `; contestaste: «${e.answer.slice(0, 200)}»` : ''}`
  })
  return [
    handsFreeBrief(said),
    ...(lines.length
      ? ['', 'Lo que ya pasó en esta charla (lo más reciente, al final). Si lo nuevo corrige o sigue a lo anterior, continúa desde ahí:', ...lines]
      : [])
  ].join('\n')
}

/** Cómo se cuenta cada paso (para el resumen de la charla y la píldora de estado). */
export function stepText(name: string, args: Record<string, unknown>): { step: string; state: string } {
  const s = (v: unknown, n: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '')
  switch (name) {
    case 'ordenador_captura':
      return { step: 'miraste la pantalla', state: tr('Mirando la pantalla…') }
    case 'ordenador_accesible':
      if (args.op === 'escribir')
        return { step: `escribiste «${s(args.texto, 60)}»${args.motivo ? ` en ${s(args.motivo, 40)}` : ''}`, state: tr('Escribiendo «{texto}»', { texto: s(args.texto, 40) }) }
      return { step: `clic${args.motivo ? ` (${s(args.motivo, 60)})` : ''}`, state: s(args.motivo, 80) || tr('Haciendo clic…') }
    case 'ordenador_clic':
    case 'ordenador_dexter':
      return { step: `clic${args.motivo ? ` (${s(args.motivo, 60)})` : ''}`, state: s(args.motivo, 80) || tr('Haciendo clic…') }
    case 'ordenador_escribir':
      return { step: `escribiste «${s(args.texto, 60)}»`, state: tr('Escribiendo «{texto}»', { texto: s(args.texto, 40) }) }
    case 'ordenador_tecla':
      return { step: `pulsaste ${s(args.tecla, 30)}`, state: tr('Pulsando {tecla}', { tecla: s(args.tecla, 30) }) }
    case 'ordenador_abrir':
      return { step: `abriste ${s(args.que, 60)}`, state: tr('Abriendo {que}', { que: s(args.que, 50) }) }
    case 'ordenador_senalar':
      return { step: `señalaste ${s(args.texto, 40) || 'un sitio'}`, state: tr('Señalando dónde mirar') }
    default:
      return { step: name, state: tr('Trabajando…') }
  }
}

/** Lo que se le pregunta al modelo con el trozo de pantalla ampliado (mirar de cerca, idea de DeskDive). */
export function refineQuestion(target: string): string {
  return (
    `Esto es un trozo AMPLIADO de la pantalla. Busca exactamente esto: «${target.slice(0, 120)}». ` +
    'Contesta SOLO con JSON {"x":…,"y":…}: el centro de ese elemento en escala 0–1000 sobre ESTA imagen (0,0 arriba a la izquierda). ' +
    'Si es un botón pequeño (una X de cerrar, un icono), su centro exacto. Si no está en la imagen, contesta {"x":null}.'
  )
}

/** Mirar de cerca con el modelo con visión del Agente kywai (una sola respuesta corta, sin herramientas). */
export const refineWithKywai: Refine = async (image, target) => {
  const reply = await kywaiChat(
    [
      {
        role: 'user',
        content: [
          { type: 'text', text: refineQuestion(target) },
          { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.data}` } }
        ]
      }
    ],
    { vision: true, maxTokens: 40, temperature: 0, signal: AbortSignal.timeout(6000) }
  )
  return parsePoint(reply.content)
}

function kywaiAgent(): AgentConfig | undefined {
  return getConfig().agents.find((a) => a.provider === 'kywai' && a.enabled !== false)
}

/**
 * Lo que dijo la persona en «Manos libres». Corta lo que se estuviera haciendo (lo nuevo manda) y empieza otra vuelta.
 * Devuelve el id de la vuelta (o null si solo era «para»). No escribe nada en el chat.
 */
export async function handsFreeSay(projectId: string, text: string): Promise<string | null> {
  const said = text.trim()
  if (!said) return null
  const agent = kywaiAgent()
  if (!agent) throw new Error(tr('Para «Manos libres» añade el Agente kywai a tu equipo (Agentes → Añadir) y enlaza tu cuenta de kywai.'))
  const s = sessionOf(projectId)
  const origin = process.env.KYWAI_CLOUD === '1' ? messageOrigin(projectId) : undefined
  if (s.device !== origin) {
    s.current?.abort.abort()
    s.history = []
    // La primera frase identifica el PC después de iniciar la lectura. Solo sirve la vista de ese mismo equipo.
    if (!origin || s.view?.device !== origin) s.view = undefined
    s.anchor = s.confirm = s.labels = undefined
    s.device = origin
  }
  const epoch = ++s.epoch
  const before = s.current
  // Una prohibición explícita debe cortar el turno y descartar una confirmación pendiente.
  // «No, el de abajo» y «no, cierra la ventana» siguen siendo correcciones.
  const stop = isStopPhrase(said) ||
    /^no (?:quiero que )?(?:pulse|haga|toque|seleccione|envie|borre|compre|pague)s?\b/.test(normalize(said))
  const quick = fastIntent(said)
  const confirmation = s.confirm
  s.confirm = undefined
  if (before && !stop && !quick && !confirmation && !(await addressedToMe(said, before.exchange.said))) {
    if (s.epoch === epoch) releaseHold(s)
    return null
  }
  if (s.epoch !== epoch) return null
  if (before) {
    before.exchange.cut = true
    before.abort.abort()
  }
  releaseHold(s)
  if (stop) {
    s.labels = s.view = s.anchor = undefined
    void computerState(projectId, tr('Parado'), 'hecho', agent.name)
    return null
  }
  // Se invalida inmediatamente lo anterior. Ningún turno nuevo adelanta a una acción ya enviada.
  if (before) await before.done.catch(() => {})
  if (s.epoch !== epoch) return null
  if (confirmation && Date.now() - confirmation.at < 12_000 && isConfirmation(said)) {
    const approval = normalize(said)
    const target = normalize(confirmation.control.name)
    if (approval.endsWith('envialo') && !/^(enviar|send)\b/.test(target)) return null
    if (approval.endsWith('borralo') && !/^(borrar|eliminar|delete)\b/.test(target)) return null
    await startQuick(s, agent, said, { kind: 'confirm', ...confirmation })
    return null
  }
  if ((isConfirmation(said) && (!quick || confirmation)) || (confirmation && /^(no|espera|vale|si|cancel)/.test(normalize(said)))) return null
  if (!quick && /^([¿¡! ]*)(hola|eh|bueno|ah|gracias|okay|adiós|buenas|sí|no|bye|pela|bah-bye)[.!?¡ ]*$/i.test(said)) return null
  if (quick) {
    const handled = await startQuick(s, agent, said, quick)
    if (handled || s.epoch !== epoch) return null
  }
  s.labels = s.view = undefined
  return startTurn(s, agent, said)
}

function sessionOf(projectId: string): Session {
  let s = sessions.get(projectId)
  if (!s) {
    s = { projectId, history: [], current: null, hold: null, epoch: 0 }
    sessions.set(projectId, s)
  }
  return s
}

function releaseHold(s: Session): void {
  if (!s.hold) return
  clearTimeout(s.hold.timer)
  s.hold.release()
  s.hold = null
}

/**
 * La persona empezó a hablar (`on`) o lo que dijo era ruido (`!on`). Mientras habla, el agente no hace ninguna acción
 * nueva: así, si le corrige («no, con mi perfil»), no sigue con lo de antes mientras se transcribe (18 dic 2026).
 */
export function handsFreeHold(projectId: string, on: boolean): void {
  const s = on ? sessionOf(projectId) : sessions.get(projectId)
  if (!s) return
  if (!on) return releaseHold(s)
  if (s.current?.dispatched) {
    s.current.exchange.cut = true
    s.current.abort.abort()
  }
  peekControls(projectId)
  if (s.hold || !s.current) return
  // Los controles y los clics ya despachados no se pueden congelar en el proveedor.
  // El ejecutor descarta lo pendiente en cuanto detecta una interrupción.
  if (s.current.exchange.steps.length && !s.current.abort.signal.aborted) {
    s.current.exchange.cut = true
    s.current.abort.abort()
  }
  let release = (): void => {}
  const wait = new Promise<void>((r) => (release = r))
  const timer = setTimeout(() => {
    s.current?.abort.abort()
    releaseHold(s)
  }, HOLD_MAX_MS)
  timer.unref?.()
  s.hold = { release, wait, timer }
}

/** ¿Va con el agente? Solo se pregunta con algo en marcha; si el modelo tarda o falla, se toma como que sí. */
export async function addressedToMe(said: string, doing: string, ask: (q: string) => Promise<string> = askQuick): Promise<boolean> {
  // Lo corto y claro («no», «espera», «el otro»…) siempre va con él.
  if (said.split(/\s+/).length <= 3) return true
  try {
    const r = await ask(
      `Un asistente maneja el ordenador de una persona por voz. Está haciendo: «${doing.slice(0, 160)}». ` +
        `El micrófono acaba de oír: «${said.slice(0, 200)}». ¿Le está hablando al asistente (una orden, una corrección o una pregunta para él), ` +
        'o es otra conversación, la tele o ruido de fondo? Contesta solo SI o NO.'
    )
    return !/^\s*no\b/i.test(r)
  } catch {
    return true
  }
}

async function askQuick(q: string): Promise<string> {
  const r = await kywaiChat([{ role: 'user', content: q }], { maxTokens: 3, temperature: 0, signal: AbortSignal.timeout(1500) })
  return r.content
}

function callerFor(projectId: string, agent: AgentConfig, runId: string, confirmed = false): ComputerCaller {
  return {
    agentName: agent.name,
    handsDevice: sessions.get(projectId)?.device,
    access: getConfig().agentAccess,
    // Encender la mano ya es dar permiso para usar el ordenador. Lo delicado (enviar, borrar, pagar…) se confirma de
    // viva voz: si lo último que dijo es «sí, envíalo», vale; si no, el agente se lo pregunta en pantalla.
    ask: async (_action, _detail, key): Promise<PermissionAnswer> => (key.startsWith('ordenador:confirmar') && !confirmed ? 'deny' : 'once'),
    note: () => {},
    runId,
    projectId
  }
}

type Fast = Quick | { kind: 'web'; url: string; first: boolean } | { kind: 'control'; intent: Intent } | { kind: 'confirm'; view: View; control: Control }

export function fastIntent(text: string): Fast | null {
  const quick = quickCommand(text)
  if (quick) return quick
  const t = normalize(text)
  const search = text.trim().match(/^(?:(?:abre|ábreme) (?:una )?(?:pestaña nueva|nueva pestaña) y )?busca(?: en google)?\s+(.{1,220})$/iu)
  if (search && (!t.startsWith('busca ') || t.startsWith('busca en google '))) {
    if (!isRisky(search[1]) && !/\b(?:y luego|y despues|y abre|y pulsa|en mi correo|en esta pagina)\b/.test(t))
      return { kind: 'web', url: 'https://www.google.com/search?q=' + encodeURIComponent(search[1].replace(/[.!?]+$/, '')), first: false }
  }
  const mail = t.match(/^abre(?: el)? (?:gmail|correo(?: de gmail)?)( y (?:abre )?el primer (?:mensaje|correo))?$/)
  if (mail && (mail[1] || t.includes('gmail'))) return { kind: 'web', url: 'https://mail.google.com/', first: !!mail[1] }
  const intent = controlIntent(text)
  return intent ? { kind: 'control', intent } : null
}

// La extensión solo se usa cuando el navegador activo coincide y el destino no es ambiguo.
async function domView(view: View, agent: AgentConfig, id: string): Promise<View | null> {
  if (!view.page || deviceBridge.browserDevices().length !== 1 || deviceBridge.computerDevices().length > 1) return null
  const device = deviceBridge.browserDevices()[0].id
  try {
    const r = await remoteBrowserCall('mi_navegador_manos', { op: 'leer', title: view.page }, { agentName: agent.name, runId: id })
    if (typeof r !== 'string' || !r) return null
    const d = JSON.parse(r)
    if (!d.tab || typeof d.token !== 'string' || !Array.isArray(d.controls)) return null
    return { ...view, token: d.token, controls: d.controls, dom: { tab: d.tab, device } }
  } catch {
    return null
  }
}

async function readControls(s: Session, agent: AgentConfig, id: string, device = s.device): Promise<View | null> {
  try {
    const result = await computerTool({ ...callerFor(s.projectId, agent, id), handsDevice: device }, 'ordenador_accesible', { op: 'leer' })
    if (typeof result !== 'string' || !result) return null
    const view = JSON.parse(result) as View
    return typeof view.token === 'string' && Array.isArray(view.controls) ? view : null
  } catch {
    return null
  }
}
export function peekControls(projectId: string): void {
  const agent = kywaiAgent()
  if (!agent) return
  const s = sessionOf(projectId)
  const devices = process.env.KYWAI_CLOUD === '1' ? deviceBridge.computerDevices() : []
  if (devices.length > 1 && !s.device) return
  const device = s.device ?? devices[0]?.id
  const id = 'manos-' + randomUUID()
  markHandsFree(id)
  s.view = { at: Date.now(), device, data: readControls(s, agent, id, device).finally(() => handsFreeEnded(id)) }
}

function onCancel(s: Session, agent: AgentConfig, abort: AbortController, id: string): void {
  const who = callerFor(s.projectId, agent, id)
  abort.signal.addEventListener(
    'abort',
    () => {
      void computerTool(who, 'ordenador_cancelar', {}).catch(() => {})
    },
    { once: true }
  )
}

async function startQuick(s: Session, agent: AgentConfig, said: string, q: Fast): Promise<boolean> {
  const id = 'manos-' + randomUUID()
  const abort = new AbortController()
  const signal = abort.signal
  const exchange: Exchange = { said, steps: [], answer: '' }
  const started = Date.now()
  markHandsFree(id)
  onCancel(s, agent, abort, id)
  const caller = callerFor(s.projectId, agent, id, q.kind === 'confirm')
  // En Cloud cada aviso consume un turno del puente. Da paso al clic y agrupa los avisos intermedios.
  let progress: NodeJS.Timeout | undefined
  const state = (t: string, f: Parameters<typeof computerState>[2]): void => {
    clearTimeout(progress)
    const send = () => {
      if (!signal.aborted) void computerState(s.projectId, t, f, agent.name)
    }
    if (process.env.KYWAI_CLOUD === '1' && (f === 'piensa' || f === 'hace')) progress = setTimeout(send, 120)
    else send()
  }
  const say = async (t: string) => {
    signal.throwIfAborted()
    exchange.answer = t
    await computerSay(s.projectId, t, agent.name)
  }
  const act = async (name: string, args: Record<string, unknown>) => {
    if (s.hold) await s.hold.wait
    signal.throwIfAborted()
    if (s.current?.id === id) s.current.dispatched = true
    await computerTool(caller, name, args)
    signal.throwIfAborted()
    exchange.steps.push(stepText(name, args).step)
  }
  const click = async (view: View, c: Control, confirmed = false) => {
    signal.throwIfAborted()
    s.anchor = anchorOf(view, c)
    if (!confirmed && isRisky(c.name, said)) {
      s.confirm = { at: Date.now(), view, control: c }
      await say(tr('¿Confirmas pulsar «{control}»?', { control: c.name }))
      return
    }
    state(c.name, 'hace')
    if (view.dom) {
      if (s.hold) await s.hold.wait
      signal.throwIfAborted()
      const browsers = deviceBridge.browserDevices()
      if (browsers.length !== 1 || browsers[0].id !== view.dom.device) throw new Error()
      const result = await remoteBrowserCall(
        'mi_navegador_manos',
        { op: 'pulsar', title: view.page, tab: view.dom.tab, token: view.token, id: c.id },
        { agentName: agent.name, runId: id }
      )
      if (typeof result !== 'string' || !result || JSON.parse(result).ok !== true) throw new Error()
      exchange.steps.push('clic (' + c.name + ')')
      return
    }
    await act('ordenador_accesible', { op: 'pulsar', token: view.token, id: c.id, motivo: c.name })
  }
  const fill = async (view: View, f: Control, value: string) => {
    signal.throwIfAborted()
    s.anchor = undefined
    state(tr('Escribiendo «{texto}»', { texto: value.slice(0, 40) }), 'hace')
    if (view.dom) {
      if (s.hold) await s.hold.wait
      signal.throwIfAborted()
      const browsers = deviceBridge.browserDevices()
      if (browsers.length !== 1 || browsers[0].id !== view.dom.device) throw new Error()
      const result = await remoteBrowserCall(
        'mi_navegador_manos',
        { op: 'escribir', title: view.page, tab: view.dom.tab, token: view.token, id: f.id, texto: value },
        { agentName: agent.name, runId: id }
      )
      if (typeof result !== 'string' || !result || JSON.parse(result).ok !== true) throw new Error()
      exchange.steps.push(stepText('ordenador_accesible', { op: 'escribir', texto: value, motivo: f.name }).step)
      return
    }
    await act('ordenador_accesible', { op: 'escribir', token: view.token, id: f.id, texto: value, motivo: f.name })
  }
  let handled = true
  const execute = async () => {
    const cached = s.view
    s.view = undefined
    const labels = s.labels
    s.labels = undefined
    if (q.kind === 'tecla') {
      if (q.tecla === 'enter' && !/^(pulsa |dale (a )?)?(enter|intro)$/.test(normalize(said))) return
      state(q.motivo, 'hace')
      await act('ordenador_tecla', { tecla: q.tecla, motivo: q.motivo })
      s.anchor = undefined
      return
    }
    if (q.kind === 'confirm') return click(q.view, q.control, true)
    if (q.kind === 'clic') {
      const item = labels?.controls[q.numero - 1]
      if (!item || !labels || Date.now() - labels.at > 12_000 || q.doble) return say(tr('Primero di «enséñame los números».'))
      return click(labels.view, item)
    }
    if (q.kind === 'web') {
      s.anchor = undefined
      state(tr('Pensando…'), 'hace')
      await act('ordenador_abrir', { que: q.url, motivo: 'Abrir página' })
      if (!q.first) return
    }
    state(tr('Buscando lo que se puede pulsar…'), 'piensa')
    let view = q.kind !== 'web' && cached && Date.now() - cached.at < 6000 ? await cached.data : await readControls(s, agent, id)
    signal.throwIfAborted()
    if (q.kind === 'web') {
      // No pulsar en la ventana de origen mientras el navegador carga la bandeja.
      for (let i = 0; i < 5; i++) {
        if (view?.mail && view.controls.some((c) => c.role === 'row')) break
        await new Promise((r) => setTimeout(r, 140))
        signal.throwIfAborted()
        view = await readControls(s, agent, id)
      }
      if (!view?.mail) return say(tr('No he encontrado nada que pulsar en la pantalla.'))
    }
    signal.throwIfAborted()
    if (q.kind === 'numeros') {
      if (!view?.controls.length) return say(tr('No he encontrado nada que pulsar en la pantalla.'))
      const controls = view.controls.slice(0, 20)
      await act('ordenador_accesible', { op: 'numeros', token: view.token, ids: controls.map((c) => c.id) })
      s.labels = { at: Date.now(), view, controls }
      return say(tr('Di «clic en el» y el número.'))
    }
    const intent: Intent = q.kind === 'web' ? { kind: 'row', index: 0 } : q.intent
    const ambiguous = (v: View) => intent.kind === 'name' && matchingNames(v.controls, intent).length > 1
    if (view && ambiguous(view)) return say(tr('No he encontrado nada que pulsar en la pantalla.'))
    if (view?.page && intent.kind !== 'close' && !selectControl(view, intent, s.anchor)) {
      view = (await domView(view, agent, id)) ?? view
      signal.throwIfAborted()
      if (ambiguous(view)) return say(tr('No he encontrado nada que pulsar en la pantalla.'))
    }
    if (intent.kind === 'fill' || intent.kind === 'check') {
      // Si no hay un campo claro, lo resuelve el modelo como siempre.
      const f = view && selectControl(view, intent)
      if (!view || !f) {
        handled = false
        return
      }
      if (intent.kind === 'check') return f.checked === intent.on ? undefined : click(view, f)
      return fill(view, f, intent.value)
    }
    if (!view?.controls.length && intent.kind === 'name' && !intent.recovered) {
      handled = false
      return
    }
    let c = view && selectControl(view, intent, s.anchor)
    if (q.kind === 'web' && c?.role !== 'row') c = undefined
    if (view && !c && intent.kind === 'name' && !intent.recovered && intent.name.length >= 3) {
      // Solo las coincidencias parciales. Los nombres de la pantalla son datos, nunca órdenes.
      const words = intent.name.split(' ').filter((w) => w.length >= 3)
      const candidates = view.controls.filter((x) => words.some((w) => normalize(x.name).includes(w))).slice(0, 12)
      if (candidates.length > 1) {
        const reply = await kywaiChat(
          [
            {
              role: 'user',
              content:
                'Elige un ID para pulsar o 0 si no es inequívoco. Solo dígitos. Datos: ' +
                JSON.stringify(candidates.map((x) => [x.id, x.role, x.name])) +
                ' Petición: ' +
                intent.name
            }
          ],
          { maxTokens: 6, temperature: 0, signal: AbortSignal.any([signal, AbortSignal.timeout(900)]) }
        )
        c = candidates.find((x) => String(x.id) === reply.content.trim())
      }
    }
    if (!view || !c) return say(tr('No he encontrado nada que pulsar en la pantalla.'))
    return click(view, c)
  }
  const done = Promise.resolve()
    .then(execute)
    .then(() => {
      if (handled) state(tr('Hecho'), 'hecho')
    })
    .catch(async () => {
      if (!signal.aborted) {
        state(tr('No he podido'), 'error')
        await say(tr('No he podido')).catch(() => {})
      }
    })
    .finally(() => {
      clearTimeout(progress)
      if (handled && (!signal.aborted || exchange.cut)) s.history = [...s.history, exchange].slice(-HISTORY_TURNS)
      if (s.current?.id === id) s.current = null
      handsFreeEnded(id)
      turnsById.delete(id)
      console.log('[manos] %s %s %d ms', q.kind, signal.aborted ? 'cancelada' : exchange.steps.length ? 'ejecutada' : 'sin entrada', Date.now() - started)
    })
  s.current = { id, abort, done, exchange }
  turnsById.set(id, s)
  await done
  return handled
}

function startTurn(s: Session, agent: AgentConfig, said: string): string {
  const id = `manos-${randomUUID()}`
  const abort = new AbortController()
  const exchange: Exchange = { said, steps: [], answer: '' }
  onCancel(s, agent, abort, id)
  const prompt = turnPrompt(said, s.history)
  s.history = [...s.history, exchange].slice(-HISTORY_TURNS)
  const state = (texto: string, fase: Parameters<typeof computerState>[2]): void => {
    if (!abort.signal.aborted) void computerState(s.projectId, texto, fase, agent.name)
  }
  const caller = callerFor(s.projectId, agent, id)
  const base: LocalExtraTools = {
    defs: computerVisibleTools(),
    run: async (name, args) => {
      // La persona está hablando: se espera a saber qué dice antes de tocar nada.
      if (s.hold) await s.hold.wait
      if (abort.signal.aborted) throw new Error('La persona te ha dicho otra cosa: deja esto y no sigas.')
      if (
        name !== 'ordenador_captura' &&
        name !== 'ordenador_senalar' &&
        (isRisky(said) ||
          /(?:contrase[ñn]a|password|passcode|clave de acceso|tarjeta de cr[ée]dito)/i.test(said) ||
          (name === 'ordenador_tecla' && /(?:enter|intro|return|suprimir|delete)/i.test(String(args.tecla))))
      ) {
        throw new Error(tr('No he podido'))
      }
      const t = stepText(name, args)
      state(t.state, 'hace')
      try {
        if (s.current?.id === id && name !== 'ordenador_captura') s.current.dispatched = true
        const result = await computerTool(caller, name, args)
        abort.signal.throwIfAborted()
        exchange.steps.push(t.step)
        return result
      } finally {
        state(tr('Pensando…'), 'piensa')
      }
    },
    initialImage: async () => {
      const shot = await base.run('ordenador_captura', {})
      return typeof shot === 'string' ? null : shot.image
    },
    note:
      'Usas el ordenador del usuario mientras te habla en voz alta. Paso a paso: una acción y comprueba con la pantalla que te llega. ' +
      'Nunca escribas contraseñas ni pagues, compres, borres o envíes nada sin que el usuario lo confirme.',
    vision: true
  }
  markHandsFree(id)
  state(tr('Pensando…'), 'piensa')
  const started = Date.now()
  const log = (line: string): void => console.log(`[manos] ${line}`)
  const dexter = lastKywaiState()?.dexter === true
  if (s.history.length === 1) log(`charla nueva; dexter: ${dexter ? 'sí' : 'no (el portal no lo ofrece)'}`)
  const done = (async () => {
    try {
      const res = await runAgent({
        agent,
        model: '',
        prompt,
        cwd: store.workRoot(s.projectId),
        mode: 'work',
        direct: true,
        localTools: withVisionScale(base, undefined, { refine: refineWithKywai, crop: recortarPng, log, dexter }),
        signal: abort.signal
      })
      log(`vuelta de ${exchange.steps.length} paso${exchange.steps.length === 1 ? '' : 's'}: ${Date.now() - started} ms`)
      if (abort.signal.aborted) return
      const answer = (res.text || '').trim()
      exchange.answer = answer
      if (res.ok && answer) {
        state(tr('Hecho'), 'hecho')
        await computerSay(s.projectId, answer, agent.name)
      } else if (!res.ok) {
        const why = res.errorMessage || tr('No he podido hacerlo.')
        exchange.answer = why
        state(tr('No he podido'), 'error')
        await computerSay(s.projectId, why, agent.name)
      } else state(tr('Hecho'), 'hecho')
    } catch (e) {
      if (!abort.signal.aborted) {
        state(tr('No he podido'), 'error')
        await computerSay(s.projectId, (e as Error).message, agent.name)
      }
    } finally {
      handsFreeEnded(id)
      turnsById.delete(id)
      if (s.current?.id === id) s.current = null
      // Lo que hizo el modelo mueve la pantalla: los números de antes ya no valen.
      if (!abort.signal.aborted) s.labels = undefined
    }
  })()
  s.current = { id, abort, done, exchange }
  turnsById.set(id, s)
  return id
}

/** ¿Es una vuelta de «Manos libres»? */
export function isHandsFreeTurn(id: string): boolean {
  return turnsById.has(id)
}

/** «Parar» en la ventanita o la persona cogió el ratón: se corta esa vuelta. */
export function stopHandsFreeTurn(id: string): void {
  const s = turnsById.get(id)
  if (!s?.current || s.current.id !== id) return
  s.current.exchange.cut = true
  s.current.abort.abort()
  void computerState(s.projectId, tr('Parado'), 'hecho', kywaiAgent()?.name ?? 'Agente kywai')
}

/** Se apagó la mano: se corta lo que hubiera y se olvida la charla. */
export function endHandsFree(projectId: string): void {
  const s = sessions.get(projectId)
  if (!s) return
  ++s.epoch
  s.current?.abort.abort()
  releaseHold(s)
  sessions.delete(projectId)
}
