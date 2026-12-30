// Agente kywai (1.68.0): el modelo propio de kywai, pagado con créditos kywai.
// El modelo corre en un equipo de kywai (llama-server, API de OpenAI) y se llega a él por el portal de Mi cuenta:
// `<portal>/api/modelo/v1/chat/completions`. En kywai Cloud, con el mismo secreto que la voz incluida (KYWAI_VOZ_URL y
// KYWAI_VOZ_SECRETO); en la app instalada en el equipo de la persona (1.73.0), con el token de la cuenta kywai que
// enlazó en Ajustes → Conectores (kyl_…). El portal comprueba la cuenta, cobra (1 crédito cada N respuestas) y pone el
// tope por minuto; la clave del modelo nunca sale del portal. Las herramientas
// (leer, buscar y escribir archivos del proyecto) corren aquí, como con LM Studio o Colibri: al modelo solo viaja el texto.
import type { IncomingMessage } from 'node:http'
import { request } from 'node:https'
import { Readable } from 'node:stream'
import { tr } from '@shared/i18n'
import { contextOverflow, runOpenAiLocal, type OpenAiLocalBackend, type PostResult } from './lmstudio'
import { commandExists, num, obj, str } from './spawn'
import { runGeneric } from './generic'
import { kywaiClaudeSpec } from './kywaiClaude'
import { kywaiAlterZeroSpec, writeAlterZeroFiles } from './kywaiAlterZero'
import { imagesToText, rememberImages, SEE_PROMPT } from './kywaiImagenes'
import { withBridgeRelay, type BridgeFetch } from './localAlterZero'
import type { KywaiAgentInfo } from '@shared/types'
import type { RunAgentOptions, RunAgentResult } from './types'

export const KYWAI_AGENT_NAME = 'Agente kywai'
/** Modelo que sirve hoy el portal (lo confirma /api/modelo/estado). */
export const KYWAI_MODEL = 'ornith'
/** El modelo con visión que sirve el portal por `/api/modelo/vision` (lo confirma /api/modelo/estado). */
export const KYWAI_VISION_MODEL = 'qwen4'
/**
 * El modelo experto (19 dic 2026): más listo y más lento que Ornith (Muse Glimmer 1.5, 30B denso). Solo para lo
 * difícil: el orquestador se lo da como «modelo potente» del Agente kywai (kywaiStrongModel) cuando el portal lo tiene
 * encendido; lo simple sigue con Ornith. Va por `/api/modelo/experto`, con la misma cuenta, precio y tope.
 */
export const KYWAI_EXPERT_MODEL = 'glimmer'
export const KYWAI_EXPERT_LABEL = 'Muse Glimmer 1.5'
export const KYWAI_NO_VISION = 'El agente de kywai aún no puede ver la pantalla: su modelo con visión no está disponible ahora mismo'
export const KYWAI_NEEDS_ACCOUNT = 'El agente de kywai necesita tu cuenta kywai: enlázala en ⚙ → Ajustes → Conectores'
export const KYWAI_NOT_YET = 'El agente de kywai aún no está disponible en tu cuenta'
export const KYWAI_OFFLINE = 'El agente de kywai no está disponible ahora mismo: prueba en unos minutos o usa otro agente'
export const KYWAI_NO_CREDITS = 'El agente de kywai cuesta 1 crédito kywai cada {n} respuestas y no te quedan créditos: recarga en Mi cuenta → Créditos kywai'
// El «(429)» hace que se trate como pasajero en cualquier idioma (isTransientError del orquestador): se repite al rato.
export const KYWAI_TOO_BIG = 'La tarea no cabe en la memoria del agente de kywai ni recortándola: divídela en partes más pequeñas o dásela a otro agente'
export const KYWAI_TOO_FAST = 'Has llegado al tope de respuestas por minuto del agente de kywai: inténtalo de nuevo más tarde (429)'
// Lo que se le dice siempre: quién es (sin esto se presenta como el modelo del que parte, «Qwen, de Alibaba Cloud») y
// en qué idioma contesta (a un «hola» suelto respondía en el que le parecía).
export const KYWAI_SYSTEM =
  'Eres el Agente kywai, el agente propio de kywai, y funcionas con el modelo Ornith. Si te preguntan quién eres o qué modelo eres, di eso. Responde siempre en el idioma en que te escribe el usuario.'
export const KYWAI_EXPERT_SYSTEM =
  'Eres el Agente kywai, el agente propio de kywai, y para esta tarea difícil funcionas con el modelo Muse Glimmer. Si te preguntan quién eres o qué modelo eres, di eso. Responde siempre en el idioma en que te escribe el usuario.'
/** Contexto por conversación si el portal no lo dice (8 a la vez en el equipo de kywai). */
const DEFAULT_CONTEXT = 16_384
const STATE_TTL_MS = 20_000

export interface KywaiPortal {
  /** Dirección del portal de Mi cuenta, sin barra final. */
  base: string
  token: string
}

/** La cuenta kywai enlazada con este equipo (Ajustes → Conectores): la lee index.ts de la extensión «Apps conectadas». */
type LinkedAccount = () => { base: string; headers: Record<string, string> } | null
let linkedAccount: LinkedAccount = () => null

export function setKywaiLinkedAccount(reader: LinkedAccount | null): void {
  linkedAccount = reader ?? (() => null)
}

/** El portal de la cuenta enlazada, solo si su token es de enlace (kyl_…) y va por https. */
export function linkedKywaiPortal(account: ReturnType<LinkedAccount>): KywaiPortal | null {
  const auth = Object.entries(account?.headers ?? {}).find(([k]) => k.toLowerCase() === 'authorization')?.[1] ?? ''
  const token = /^Bearer (kyl_\S+)$/.exec(auth.trim())?.[1]
  if (!account || !token || !/^https:\/\//.test(account.base)) return null
  return { base: account.base.replace(/\/+$/, ''), token }
}

/**
 * Por dónde se llega al modelo: en kywai Cloud, el portal y el secreto del espacio; en la app instalada en el equipo,
 * el portal de la cuenta kywai enlazada. null si no hay ninguno de los dos.
 */
export function kywaiPortal(env: NodeJS.ProcessEnv = process.env, linked: LinkedAccount = linkedAccount): KywaiPortal | null {
  if (env.KYWAI_CLOUD !== '1') return linkedKywaiPortal(linked())
  const url = env.KYWAI_VOZ_URL?.trim()
  const token = env.KYWAI_VOZ_SECRETO?.trim()
  if (!url || !token || !/^https:\/\//.test(url)) return null
  return { base: url.replace(/\/+$/, '').replace(/\/api\/voz$/, ''), token }
}

/** Lo que dice el portal del agente (`GET /api/modelo/estado`). */
export interface KywaiModelState {
  /** unavailable: el portal no tiene el modelo configurado; old: un portal sin la ruta; down: no contesta. */
  status: 'ok' | 'unavailable' | 'old' | 'auth' | 'down'
  online: boolean
  model: string
  /** Respuestas por crédito. */
  perCredit: number
  perMinute: number
  credits: number
  /** Respuestas que quedan del crédito ya cobrado. */
  leftInBlock: number
  context: number
  /** El portal deja pasar la API de Anthropic (`/v1/messages`): el agente puede trabajar con terminal (Claude Code). */
  messages: boolean
  /** El modelo con visión (16 dic 2026): para ver la pantalla y usar el ordenador. null si el portal no lo tiene. */
  vision: { online: boolean; model: string; context: number } | null
  /** Dexter (18 dic 2026): el modelo que mueve el ratón en Manos libres, con pase por orden. */
  dexter?: boolean
  /** El modelo experto (19 dic 2026): para las tareas difíciles. null si el portal no lo tiene. */
  expert?: { online: boolean; model: string; context: number } | null
}

type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

const blank = (status: KywaiModelState['status']): KywaiModelState => ({ status, online: false, model: KYWAI_MODEL, perCredit: 20, perMinute: 30, credits: 0, leftInBlock: 0, context: DEFAULT_CONTEXT, messages: false, vision: null })

export async function kywaiModelState(portal: KywaiPortal, fetchFn: Fetch = fetch as unknown as Fetch): Promise<KywaiModelState> {
  try {
    const res = await fetchFn(`${portal.base}/api/modelo/estado`, { headers: { Authorization: `Bearer ${portal.token}` }, signal: AbortSignal.timeout(8000) })
    if (res.status === 401 || res.status === 403) return blank('auth')
    if (!res.ok) return blank(res.status === 404 ? 'old' : 'down')
    const j = obj(await res.json()) ?? {}
    if (j.enabled !== true) return blank('unavailable')
    return {
      status: 'ok',
      online: j.online === true,
      model: str(j.model) || KYWAI_MODEL,
      perCredit: Math.max(1, Math.round(num(j.perCredit)) || 20),
      perMinute: Math.max(1, Math.round(num(j.perMinute)) || 30),
      credits: Math.max(0, Math.round(num(j.credits))),
      leftInBlock: Math.max(0, Math.round(num(j.leftInBlock))),
      context: Math.round(num(j.context)) >= 4096 ? Math.round(num(j.context)) : DEFAULT_CONTEXT,
      messages: j.messages === true,
      vision: visionOf(obj(j.vision)),
      dexter: obj(j.dexter)?.enabled === true,
      expert: expertOf(obj(j.expert))
    }
  } catch {
    return blank('down')
  }
}

/** Un pase para abrir Dexter: vale unos minutos y ya está cobrado. `urls`: las plazas, por orden de preferencia. */
export interface DexterPass {
  pase: string
  urls: string[]
}

/** Pide al portal un pase de Dexter (cobra una orden). null si el portal no lo tiene; error si no quedan créditos. */
export async function dexterPass(portal: KywaiPortal | null = kywaiPortal(), signal: AbortSignal = AbortSignal.timeout(8000)): Promise<DexterPass | null> {
  if (!portal) return null
  const res = await postPortal(portal, '/dexter/pase', '{}', signal)
  if (res.status === 404 || res.status === 503) return null
  if (!res.ok) {
    let msg = res.text
    try {
      msg = str(obj(obj(JSON.parse(res.text))?.error)?.message) || res.text
    } catch {
      /* texto plano */
    }
    throw new Error(explainKywaiError(res.status, msg, lastKywaiState()?.perCredit)?.errorMessage ?? `${KYWAI_AGENT_NAME}: ${(msg || res.statusText).slice(0, 200)}`)
  }
  const j = obj(JSON.parse(res.text)) ?? {}
  const pase = str(j.pase)
  const ws = portal.base.replace(/^http/, 'ws')
  const urls = (Array.isArray(j.plazas) ? j.plazas : []).map(str).filter((p) => p.startsWith('/api/modelo/dexter/')).map((p) => ws + p)
  return pase && urls.length ? { pase, urls } : null
}

function visionOf(v: Record<string, unknown> | null): KywaiModelState['vision'] {
  if (!v || v.enabled !== true) return null
  const context = Math.round(num(v.context))
  return { online: v.online === true, model: str(v.model) || KYWAI_VISION_MODEL, context: context >= 4096 ? context : DEFAULT_CONTEXT }
}

function expertOf(v: Record<string, unknown> | null): KywaiModelState['expert'] {
  if (!v || v.enabled !== true) return null
  const context = Math.round(num(v.context))
  return { online: v.online === true, model: str(v.model) || KYWAI_EXPERT_MODEL, context: context >= 4096 ? context : DEFAULT_CONTEXT }
}

/**
 * El «modelo potente» del Agente kywai para las tareas difíciles: el experto del portal si está encendido y responde
 * (según lo último que dijo el portal); null si no, y entonces lo difícil va con Ornith como siempre.
 */
export function kywaiStrongModel(state: KywaiModelState | null = lastKywaiState()): string | null {
  return state?.status === 'ok' && state.expert?.online ? state.expert.model : null
}

let cached: { at: number; base: string; token: string; state: KywaiModelState } | null = null

/** El estado, sin preguntar al portal más de una vez cada 20 s (salvo `fresh` o si cambió la cuenta enlazada). */
async function stateOf(portal: KywaiPortal, fresh = false): Promise<KywaiModelState> {
  if (!fresh && cached && cached.base === portal.base && cached.token === portal.token && Date.now() - cached.at < STATE_TTL_MS) return cached.state
  const state = await kywaiModelState(portal)
  cached = { at: Date.now(), base: portal.base, token: portal.token, state }
  return state
}

/** Lo último que dijo el portal (aunque ya tenga un rato), sin preguntar: para el indicador de cuota. */
export function lastKywaiState(): KywaiModelState | null {
  return cached?.state ?? null
}

/** Qué programas con terminal hay en este equipo para el Agente kywai (se mira con cada comprobación). */
let programs: { alterZero: boolean; claude: boolean } | null = null

async function lookForPrograms(find: (name: string) => Promise<boolean> = commandExists): Promise<void> {
  const [alterZero, claude] = await Promise.all([find('alter-zero'), find('claude')])
  programs = { alterZero, claude }
}

/**
 * ¿Trabaja ahora con terminal? Lo mismo que decide `withTerminal`, sin esperar: para la ficha que lee quien coordina y para
 * el encargo (29 dic 2026: Hermes decía «no tiene terminal» porque estaba escrito fijo). Sin haberlo mirado todavía, que no.
 */
export function kywaiHasTerminal(state: KywaiModelState | null = lastKywaiState(), found = programs): boolean {
  if (!found || state?.status !== 'ok') return false
  return found.alterZero || (found.claude && state.messages)
}

/** ¿Trabaja ahora con Alter Zero? Con él lleva las herramientas de kywai y puede retomar su conversación; con Claude Code, no. */
export function kywaiUsesAlterZero(state: KywaiModelState | null = lastKywaiState(), found = programs): boolean {
  return state?.status === 'ok' && !!found?.alterZero
}

/** ¿Puede abrir capturas mientras trabaja? Con Alter Zero y el modelo con visión del portal encendido (kywaiImagenes.ts). */
export function kywaiReadsImages(state: KywaiModelState | null = lastKywaiState(), found = programs): boolean {
  return kywaiUsesAlterZero(state, found) && !!state?.vision?.online
}

/** Solo para las pruebas: olvida el estado guardado (o pone uno). */
export function __forgetKywaiState(state?: KywaiModelState, found?: { alterZero: boolean; claude: boolean }): void {
  cached = state ? { at: Date.now(), base: '', token: '', state } : null
  programs = found ?? null
}

/** Por qué no puede trabajar ahora (ya traducido); null si puede. */
export function kywaiProblem(state: KywaiModelState, cloud = process.env.KYWAI_CLOUD === '1'): string | null {
  if (state.status === 'old' || state.status === 'unavailable') return tr(KYWAI_NOT_YET)
  // En la app del equipo, un «no» a la cuenta es que el enlace ya no vale (se quitó desde Mi cuenta): se enlaza otra vez.
  if (state.status === 'auth' && !cloud) return tr(KYWAI_NEEDS_ACCOUNT)
  if (state.status !== 'ok' || !state.online) return tr(KYWAI_OFFLINE)
  return null
}

/** ¿Disponible? (sin generar nada ni gastar créditos). */
export async function checkKywai(fresh = false, portal: KywaiPortal | null = kywaiPortal()): Promise<{ ok: boolean; reason?: string }> {
  if (!portal) return { ok: false, reason: tr(KYWAI_NEEDS_ACCOUNT) }
  const [state] = await Promise.all([stateOf(portal, fresh), lookForPrograms()])
  const reason = kywaiProblem(state)
  return reason ? { ok: false, reason } : { ok: true }
}

/**
 * Para «Añadir un agente» y «Configura Agente kywai»: si aquí se puede usar, si responde y cuánto cuesta. En la app
 * del equipo sin cuenta enlazada, `needsLink`: se enseña igual, con el botón de enlazar la cuenta.
 */
export async function kywaiAgentInfo(portal: KywaiPortal | null = kywaiPortal(), cloud = process.env.KYWAI_CLOUD === '1', fresh = false): Promise<KywaiAgentInfo> {
  if (!portal) return { available: false, online: false, perCredit: 20, perMinute: 30, credits: 0, leftInBlock: 0, cloud, needsLink: !cloud }
  const st = await stateOf(portal, fresh)
  // Una cuenta enlazada que el portal ya no acepta (desenlazada desde Mi cuenta): hay que enlazarla otra vez.
  const needsLink = !cloud && st.status === 'auth'
  return { available: st.status === 'ok', online: st.online, perCredit: st.perCredit, perMinute: st.perMinute, credits: st.credits, leftInBlock: st.leftInBlock, cloud, needsLink }
}

/** POST al portal sin límite de tiempo (una respuesta larga tarda más que los 5 minutos de `fetch`). */
function postPortal(portal: KywaiPortal, path: string, body: string, signal: AbortSignal): Promise<PostResult> {
  return new Promise((resolve, reject) => {
    const headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), authorization: `Bearer ${portal.token}` }
    const req = request(`${portal.base}/api/modelo${path}`, { method: 'POST', headers, signal }, (res) => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (c: string) => (text += c))
      res.on('end', () => {
        const status = res.statusCode ?? 0
        resolve({ ok: status >= 200 && status < 300, status, statusText: res.statusMessage ?? '', text })
      })
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(body)
  })
}

/**
 * Lo que significa cada «no» del portal: sin créditos (402) aparta al agente como sin cuota y la tarea pasa a otro;
 * el tope por minuto (429) es pasajero y se repite al rato; sin túnel o con el equipo apagado (502, 503, 504), fuera
 * de línea. Los textos son los de aquí (en el idioma de la persona), no los del portal.
 */
export function explainKywaiError(status: number, message: string, perCredit = 20): { errorKind: 'quota' | 'failed' | 'offline' | 'auth'; errorMessage: string } | null {
  if (status === 402) return { errorKind: 'quota', errorMessage: tr(KYWAI_NO_CREDITS, { n: perCredit }) }
  if (status === 429) return { errorKind: 'failed', errorMessage: tr(KYWAI_TOO_FAST) }
  if (contextOverflow(message)) return { errorKind: 'failed', errorMessage: tr(KYWAI_TOO_BIG) }
  if (status === 401 || status === 403) return { errorKind: 'offline', errorMessage: tr(KYWAI_NOT_YET) }
  if (status === 404 || status === 502 || status === 503 || status === 504) return { errorKind: 'offline', errorMessage: tr(KYWAI_OFFLINE) }
  return null
}

/** Para las pruebas: otra forma de mandar la petición y de leer el estado. */
export interface KywaiDeps {
  post?: (path: string, body: string, signal: AbortSignal) => Promise<PostResult>
  state?: (fresh: boolean) => Promise<KywaiModelState>
  /** ¿Está el programa `claude`? (por defecto, se busca en el PATH). */
  hasClaude?: () => Promise<boolean>
  /** ¿Está el programa `alter-zero`? (por defecto, se busca en el PATH). */
  hasAlterZero?: () => Promise<boolean>
  /** Cómo llega Alter Zero al portal (por defecto, portalFetch). */
  relay?: BridgeFetch
  /** Cómo se lanza Claude Code (por defecto, runGeneric). */
  runCli?: (opts: RunAgentOptions) => Promise<RunAgentResult>
}

/** Por qué no puede ver la pantalla ahora (ya traducido); null si puede. */
export function kywaiVisionProblem(state: KywaiModelState): string | null {
  const base = kywaiProblem({ ...state, online: true })
  if (base) return base
  if (!state.vision || !state.vision.online) return tr(KYWAI_NO_VISION)
  return null
}

/** Por qué el experto no puede trabajar ahora (ya traducido); null si puede. */
export function kywaiExpertProblem(state: KywaiModelState): string | null {
  return kywaiProblem(state) ?? (state.expert?.online ? null : tr(KYWAI_OFFLINE))
}

/**
 * `vision`: la tarea usa el ordenador (herramientas «ordenador_…» que devuelven capturas). Va al modelo con visión del
 * portal (`/api/modelo/vision`), con la misma cuenta, precio y tope; Ornith solo lee texto.
 */
export function kywaiBackend(portal: KywaiPortal, deps: KywaiDeps = {}, vision = false, expert = false): OpenAiLocalBackend {
  const state = deps.state ?? ((fresh: boolean) => stateOf(portal, fresh))
  const problem = vision ? kywaiVisionProblem : expert ? kywaiExpertProblem : (st: KywaiModelState) => kywaiProblem(st)
  const context = () => (vision ? last?.vision?.context : expert ? last?.expert?.context : last?.context) ?? DEFAULT_CONTEXT
  let last: KywaiModelState | null = null
  const post = deps.post ?? ((path: string, body: string, signal: AbortSignal) => postPortal(portal, path, body, signal))
  return {
    name: KYWAI_AGENT_NAME,
    url: () => portal.base,
    ensureServer: async () => {
      last = await state(false)
      // Si el estado guardado decía que no, se vuelve a preguntar: puede haber vuelto.
      if (problem(last)) last = await state(true)
      return !problem(last)
    },
    offline: () => (last ? problem(last) : null) ?? tr(vision ? KYWAI_NO_VISION : KYWAI_OFFLINE),
    resolveModel: async () => (vision ? last?.vision?.model || KYWAI_VISION_MODEL : expert ? last?.expert?.model || KYWAI_EXPERT_MODEL : last?.model || KYWAI_MODEL),
    contextCapacity: context,
    // Unos 4 caracteres por token: la mitad del contexto para la conversación; el resto, herramientas y respuesta.
    historyChars: () => Math.round((context() / 2) * 4),
    // 16 k por conversación (8 a la vez en el equipo de kywai): una tarea con archivos no cabe sin recortar.
    fitContext: true,
    alwaysSystem: expert ? KYWAI_EXPERT_SYSTEM : KYWAI_SYSTEM,
    // El triaje ⚡ (la respuesta rápida) es una sola respuesta: sin herramientas, para que cueste una y no varias.
    quickWithoutTools: true,
    explain: (status, message) => explainKywaiError(status, message, last?.perCredit),
    post: vision ? (path, body, signal) => post(`/vision${path}`, body, signal) : expert ? (path, body, signal) => post(`/experto${path}`, body, signal) : post
  }
}

// Notas que Ornith a veces se escribe a sí mismo y deja en la respuesta: «<human_state> El usuario solo saludó…
// </human_state>» (16 dic 2026). No son para la persona. Solo etiquetas sueltas en su propia línea con nombre de
// nota interna (…_state, scratchpad, reflection…), para no tocar HTML ni XML que el agente escriba a propósito.
const INTERNAL_TAG = '(?:[a-z]+_state|think|thinking|reasoning|reflection|scratchpad|internal(?:_[a-z]+)?|inner_monologue|self_check)'
const INTERNAL_BLOCK_RE = new RegExp(`(^|\\n)[ \\t]*<(${INTERNAL_TAG})>[\\s\\S]*?<\\/\\2>[ \\t]*(?=\\n|$)`, 'gi')
// Una que se abre al final y no se cierra (la respuesta se cortó dentro de la nota).
const INTERNAL_OPEN_RE = new RegExp(`(^|\\n)[ \\t]*<${INTERNAL_TAG}>(?![\\s\\S]*<\\/)[\\s\\S]*$`, 'i')

/** La respuesta del Agente kywai sin sus notas internas. */
export function stripKywaiNotes(text: string): string {
  if (!text.includes('<')) return text
  // Lo que va entre ``` es código que la persona pidió: no se toca.
  const out = text
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part, i) => (i % 2 ? part : part.replace(INTERNAL_BLOCK_RE, '$1').replace(INTERNAL_OPEN_RE, '$1')))
    .join('')
  return out === text ? text : out.replace(/\n{3,}/g, '\n\n').trim()
}

export async function runKywai(opts: RunAgentOptions, portal: KywaiPortal | null = kywaiPortal(), deps: KywaiDeps = {}): Promise<RunAgentResult> {
  if (!portal) return { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'offline', errorMessage: tr(KYWAI_NEEDS_ACCOUNT) }
  const vision = !!opts.localTools?.vision
  // Lo difícil llega con el modelo experto (kywaiStrongModel). Si ya no responde, la hace Ornith: la tarea no se
  // queda parada esperando al experto.
  const expert = !vision && !opts.quick && !!opts.model && (await wantsExpert(opts.model, portal, deps))
  const run = expert ? opts : { ...opts, model: isExpertName(opts.model) ? '' : opts.model }
  const r = (await withTerminal(run, portal, deps, expert)) ?? (await runOpenAiLocal({ ...run, model: run.model || KYWAI_MODEL }, kywaiBackend(portal, deps, vision, expert)))
  return r.text ? { ...r, text: stripKywaiNotes(r.text) } : r
}

function isExpertName(model: string): boolean {
  return !!model && (model === KYWAI_EXPERT_MODEL || model === lastKywaiState()?.expert?.model)
}

/** ¿Pide el experto y el portal lo tiene encendido? */
async function wantsExpert(model: string, portal: KywaiPortal, deps: KywaiDeps): Promise<boolean> {
  if (!isExpertName(model)) return false
  try {
    const st = await (deps.state ?? ((fresh: boolean) => stateOf(portal, fresh)))(false)
    return st.expert?.model === model && kywaiExpertProblem(st) === null
  } catch {
    return false
  }
}

/** Lo que puede pesar una petición de Alter Zero con capturas (hacia el portal salen ya como texto). */
const MAX_WITH_IMAGES = 32 * 1024 * 1024

/** Una petición de Alter Zero al portal, con la clave de la cuenta puesta aquí. La respuesta va llegando según se escribe. */
export function portalFetch(portal: KywaiPortal): BridgeFetch {
  return (path, init) =>
    new Promise((resolve, reject) => {
      const headers = { authorization: `Bearer ${portal.token}`, ...(init.body !== undefined ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(init.body) } : {}) }
      const req = request(`${portal.base}/api/modelo${path}`, { method: init.method, headers, signal: init.signal }, (res: IncomingMessage) => {
        const status = res.statusCode ?? 502
        resolve(new Response(status === 204 || status === 304 ? null : (Readable.toWeb(res) as unknown as ReadableStream), { status: status >= 200 && status < 600 ? status : 502 }))
      })
      req.on('error', reject)
      req.end(init.body)
    })
}

/** Las peticiones de Alter Zero: solo el chat y la lista de modelos, al modelo que toca y con las imágenes ya descritas. */
function alterZeroFetch(portal: KywaiPortal, st: KywaiModelState, deps: KywaiDeps, expert: boolean): BridgeFetch {
  const send = deps.relay ?? portalFetch(portal)
  const see = rememberImages(async (url) => {
    if (!st.vision?.online) return ''
    const ask: KywaiVisionMessage = { role: 'user', content: [{ type: 'text', text: SEE_PROMPT }, { type: 'image_url', image_url: { url } }] }
    return (await kywaiChat([ask], { vision: true, portal, post: deps.post, maxTokens: 900, temperature: 0.1, signal: AbortSignal.timeout(90_000) })).content
  })
  return async (path, init) => {
    if (path !== '/v1/chat/completions' && path !== '/v1/models') throw new Error('Ruta no permitida')
    const body = init.body === undefined ? undefined : await imagesToText(init.body, see)
    return send(`${expert ? '/experto' : ''}${path}`, { ...init, ...(body !== undefined ? { body } : {}) })
  }
}

/**
 * Con terminal (1.174.0): una tarea de verdad (no la respuesta rápida ⚡, que es una sola respuesta sin herramientas)
 * va a Alter Zero (`alter-zero`, 18 dic 2026) con el modelo de kywai detrás, por la API de OpenAI; si no está, a Claude
 * Code, si el portal lo deja (`messages`) y `claude` está instalado. null: ninguno, y sigue el bucle de siempre (sin terminal).
 */
async function withTerminal(opts: RunAgentOptions, portal: KywaiPortal, deps: KywaiDeps, expert = false): Promise<RunAgentResult | null> {
  if (opts.quick) return null
  // Con la pizarra (colab_*): el bucle de siempre, que las lleva. Claude Code va aquí sin servidores MCP (--strict-mcp-config,
  // para caber en el contexto) y sin ellas decía «no puedo acceder a la pizarra» y mandaba a Miro (2 dic 2026).
  if (opts.localTools?.defs.length) return null
  let st: KywaiModelState
  try {
    st = await (deps.state ?? ((fresh: boolean) => stateOf(portal, fresh)))(false)
  } catch {
    return null
  }
  if (st.status !== 'ok' || !st.online) return null
  const model = opts.model || st.model || KYWAI_MODEL
  const run = deps.runCli ?? runGeneric
  // Primero Alter Zero (18 dic 2026: «por defecto»): manda menos al modelo (unos 4.000 tokens antes de empezar,
  // frente a los 6.000 de Claude Code) y va por la misma ruta que el bucle, sin el permiso `messages` del portal.
  if (await (deps.hasAlterZero ?? (() => commandExists('alter-zero')))()) {
    const context = expert ? (st.expert?.context ?? st.context) : st.context
    const res = await withBridgeRelay(
      alterZeroFetch(portal, st, deps, expert),
      async (base) => {
        const files = writeAlterZeroFiles(base, opts.alterZeroMcp)
        try {
          const spec = kywaiAlterZeroSpec({ model, context, files, expert, resume: opts.resume })
          return await run({ ...opts, model, agent: { ...opts.agent, cli: spec } })
        } finally {
          files.drop()
        }
      },
      MAX_WITH_IMAGES
    ).catch((e: Error): RunAgentResult => ({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: e.message }))
    return kywaiCliResult(res, st.perCredit)
  }
  // Sin Alter Zero: Claude Code, si el portal deja pasar la API de Anthropic (`messages`).
  if (st.messages && (await (deps.hasClaude ?? (() => commandExists('claude')))())) {
    return kywaiCliResult(await run({ ...opts, model, agent: { ...opts.agent, cli: kywaiClaudeSpec(portal, model, expert) } }), st.perCredit)
  }
  return null
}

/**
 * Lo que sale de Claude Code o de Alter Zero, con los textos del Agente kywai para cada «no» del portal: sin créditos
 * (402) aparta al agente como sin cuota y la tarea pasa a otro; el tope por minuto (429) es pasajero y se repite al rato.
 */
export function kywaiCliResult(r: RunAgentResult, perCredit = 20): RunAgentResult {
  if (r.ok || r.errorKind === 'cancelled' || r.errorKind === 'missing') return r
  if (r.errorKind === 'quota') return { ...r, errorMessage: tr(KYWAI_NO_CREDITS, { n: perCredit }) }
  if (r.errorKind === 'auth') return { ...r, errorKind: 'offline', errorMessage: tr(KYWAI_NOT_YET) }
  const status = Number(/(?:HTTP|API Error:) (\d{3})\b/.exec(`${r.errorMessage ?? ''}\n${r.text}`)?.[1] ?? 0)
  const why = status ? explainKywaiError(status, r.errorMessage ?? '', perCredit) : null
  return why ? { ...r, ...why } : r
}

/** Un mensaje para `kywaiChat` (la API de OpenAI). */
export interface KywaiChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
  tool_call_id?: string
}

/** Lo que contesta el modelo en una vuelta: texto y, si quiere usar herramientas, cuáles. */
/** Un mensaje con imagen para el modelo con visión (`kywaiChat` con `vision`), como en la API de OpenAI. */
export interface KywaiVisionMessage {
  role: 'user'
  content: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>
}

export interface KywaiChatReply {
  content: string
  calls: { id: string; name: string; args: Record<string, unknown> }[]
}

/**
 * Una sola respuesta del Agente kywai, sin el bucle de agente (2.0, kywai pocket): para el asistente personal, que
 * trae sus propias herramientas (hora, tiempo, notas…). Sin razonar, para que conteste rápido. Lanza un Error con el
 * motivo ya explicado (sin créditos, apagado…) si el portal dice que no.
 */
export async function kywaiChat(
  messages: Array<KywaiChatMessage | KywaiVisionMessage>,
  opts: { tools?: unknown[]; signal?: AbortSignal; maxTokens?: number; portal?: KywaiPortal | null; post?: KywaiDeps['post']; vision?: boolean; temperature?: number } = {}
): Promise<KywaiChatReply> {
  const portal = opts.portal === undefined ? kywaiPortal() : opts.portal
  if (!portal) throw new Error(tr(KYWAI_NEEDS_ACCOUNT))
  // `vision`: el modelo con visión del portal (mira una imagen), por `/api/modelo/vision`.
  const model = opts.vision ? lastKywaiState()?.vision?.model || KYWAI_VISION_MODEL : lastKywaiState()?.model || KYWAI_MODEL
  const payload = JSON.stringify({
    model,
    messages,
    ...(opts.tools?.length ? { tools: opts.tools, tool_choice: 'auto' } : {}),
    chat_template_kwargs: { enable_thinking: false },
    enable_thinking: false,
    temperature: opts.temperature ?? 0.4,
    max_tokens: opts.maxTokens ?? 400,
    stream: false
  })
  const signal = opts.signal ?? AbortSignal.timeout(30_000)
  const res = await (opts.post ?? ((path: string, body: string, s: AbortSignal) => postPortal(portal, path, body, s)))(opts.vision ? '/vision/v1/chat/completions' : '/v1/chat/completions', payload, signal)
  if (!res.ok) {
    let msg = res.text
    try {
      msg = str(obj(obj(JSON.parse(res.text))?.error)?.message) || res.text
    } catch {
      /* texto plano */
    }
    throw new Error(explainKywaiError(res.status, msg, lastKywaiState()?.perCredit)?.errorMessage ?? `${KYWAI_AGENT_NAME}: ${(msg || res.statusText).slice(0, 200)}`)
  }
  const data = obj(JSON.parse(res.text)) ?? {}
  const msg = obj(obj((Array.isArray(data.choices) ? data.choices : [])[0])?.message) ?? {}
  // Lo que piense antes de contestar (<think>…</think>) no se dice en voz alta.
  const content = stripKywaiNotes(str(msg.content).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*?<\/think>/, '').trim())
  const calls = (Array.isArray(msg.tool_calls) ? msg.tool_calls : []).flatMap((c, i) => {
    const call = obj(c)
    const fn = obj(call?.function)
    const name = str(fn?.name)
    if (!name) return []
    let args: Record<string, unknown> = {}
    try {
      args = obj(JSON.parse(str(fn?.arguments) || '{}')) ?? {}
    } catch {
      /* argumentos rotos: van vacíos */
    }
    return [{ id: str(call?.id) || `llamada-${i}`, name, args }]
  })
  return { content, calls }
}
