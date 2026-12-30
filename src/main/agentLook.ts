// «Crea tu agente»: Meshy dibuja el aspecto del agente en el estilo «líquido» de kywai y sus 8 expresiones, y si se
// pide, el modelo 3D. Lo que se elige y los encargos están en shared/agentLook.ts. Las imágenes se guardan en la
// carpeta de datos (aspecto-agentes/<agente>/) y se sirven por cowork://look/… en la app y /api/agent-look/… en la web.
//
// Meshy (meshy.ai, de pago): image-to-image con Nano Banana 2 y la imagen de estilo de kywai como referencia; las
// expresiones se piden a partir de la tarea del personaje (input_task_id) para que sea siempre el mismo. El 3D es
// image-to-3d con la imagen de reposo.
//
// Quién paga: si el usuario pegó su clave de Meshy en el editor, va directo a Meshy con ella y sin límite. Si no, en
// kywai Cloud va por el portal de Mi cuenta, que pone la clave de kywai y lleva el cupo gratis:
// por agente, el primer aspecto, 1 reintento y 1 modelo 3D; como mucho 20 agentes por cuenta. Las 7 expresiones no
// gastan cupo. El portal se reconoce con el mismo secreto que la voz incluida (KYWAI_VOZ_URL y KYWAI_VOZ_SECRETO).
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  expressionPrompt,
  LOOK_HISTORY,
  LOOK_MODEL_FILE,
  LOOK_PREVIOUS_DIR,
  LOOK_STATES,
  lookFile,
  lookPrompt,
  cleanChoices,
  type AgentLookSaved,
  type CommunityGallery,
  type CommunityLook,
  type LookChoices,
  type LookJob,
  type LookPrevious,
  type LookState
} from '@shared/agentLook'

/** Dónde se guarda la clave de Meshy (junto a las de los agentes, cifrada). */
export const MESHY_KEY_ID = 'meshy'
export const MESHY_API = 'https://api.meshy.ai/openapi/v1'
/** Modelo de imagen de Meshy: el que mejor copia el estilo de la referencia. */
export const MESHY_IMAGE_MODEL = 'nano-banana-2'

export interface LookDeps {
  /** Carpeta de las imágenes de un agente. */
  dir(agentId: string): string
  /** La clave de Meshy propia del usuario (null si no hay). */
  key(): string | null
  /** El portal de kywai Cloud que paga Meshy con cupo gratis (null fuera de la nube). */
  portal?(): { url: string; token: string } | null
  /** La imagen de estilo de kywai (ruta en disco). */
  styleImage: string
  /** Guarda el aspecto en la configuración del agente (null lo quita). */
  save(agentId: string, look: AgentLookSaved | null): void
  /** El aspecto guardado ahora. */
  current(agentId: string): AgentLookSaved | undefined
  /** Achica una imagen PNG para guardarla (la de Meshy es de 1024 px). Si no se puede, la devuelve igual. */
  shrink?(png: Buffer): Promise<Buffer>
  fetch?: typeof fetch
  /** Espera entre consultas (ms). */
  pollMs?: number
  now?(): number
}

let deps: LookDeps | null = null
const jobs = new Map<string, LookJob>()

export function setLookDeps(d: LookDeps | null): void {
  deps = d
  jobs.clear()
}

function need(): LookDeps {
  if (!deps) throw new Error('El editor de aspecto no está listo')
  return deps
}

export class MissingMeshyKey extends Error {
  constructor() {
    super('Falta la clave de Meshy')
  }
}

/** Por dónde se habla con Meshy: con la clave propia o por el portal de kywai Cloud. */
type Route = { kind: 'own'; key: string } | { kind: 'kywai'; url: string; token: string }

function route(): Route {
  const d = need()
  const key = d.key()
  if (key) return { kind: 'own', key }
  const p = d.portal?.()
  if (p) return { kind: 'kywai', url: p.url.replace(/\/+$/, ''), token: p.token }
  throw new MissingMeshyKey()
}

async function call<T>(r: Route, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const d = need()
  const f = d.fetch ?? fetch
  const base = r.kind === 'own' ? MESHY_API : r.url
  const res = await f(`${base}/${path}`, {
    method: init?.method ?? 'GET',
    headers: { Authorization: `Bearer ${r.kind === 'own' ? r.key : r.token}`, 'Content-Type': 'application/json' },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(60_000)
  })
  const text = await res.text()
  if (!res.ok) {
    // Solo se enseña el texto si es un mensaje: una página de error (HTML) nunca llega tal cual al usuario.
    let msg = /^\s*</.test(text) ? '' : text.slice(0, 300)
    try {
      const j = JSON.parse(text) as { message?: string; error?: string }
      msg = j.error ?? j.message ?? msg
    } catch {
      /* texto tal cual */
    }
    if (res.status === 413) throw new Error('La imagen es demasiado grande para enviarla. No se ha gastado nada.')
    // El portal ya explica qué pasa (cupo gastado, no activado…) en el idioma de kywai.
    if (r.kind === 'kywai') throw new Error(msg || 'kywai Cloud no respondió bien. Vuelve a intentarlo en un momento.')
    if (res.status === 401 || res.status === 403) throw new Error(`Meshy no acepta la clave (${res.status})`)
    if (res.status === 402) throw new Error('No quedan créditos en tu cuenta de Meshy')
    throw new Error(msg ? `Meshy respondió ${res.status}: ${msg}` : `Meshy respondió ${res.status}`)
  }
  return JSON.parse(text) as T
}

interface MeshyTask {
  id: string
  status: 'PENDING' | 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'EXPIRED'
  image_urls?: string[]
  model_urls?: { glb?: string }
  task_error?: { message?: string }
}

type Kind = 'image' | '3d'
const PATH: Record<Route['kind'], Record<Kind, string>> = {
  own: { image: 'image-to-image', '3d': 'image-to-3d' },
  kywai: { image: 'imagen', '3d': '3d' }
}

/** Espera a que termine una tarea de Meshy (como mucho `maxMs`). */
async function waitTask(r: Route, kind: Kind, id: string, maxMs: number): Promise<MeshyTask> {
  const d = need()
  const pollMs = d.pollMs ?? 3000
  const until = Date.now() + maxMs
  for (;;) {
    const task = await call<MeshyTask>(r, `${PATH[r.kind][kind]}/${encodeURIComponent(id)}`)
    if (task.status === 'SUCCEEDED') return task
    if (task.status === 'FAILED' || task.status === 'CANCELED' || task.status === 'EXPIRED')
      throw new Error(`Meshy no pudo hacerlo: ${task.task_error?.message || task.status}`)
    if (Date.now() > until) throw new Error('Meshy tarda demasiado; prueba otra vez en un rato')
    await new Promise((res) => setTimeout(res, pollMs))
  }
}

async function download(url: string): Promise<Buffer> {
  const f = need().fetch ?? fetch
  const res = await f(url, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`No se pudo bajar el resultado de Meshy (${res.status})`)
  return Buffer.from(await res.arrayBuffer())
}

const dataUri = (buf: Buffer, mime: string): string => `data:${mime};base64,${buf.toString('base64')}`

/** Pide una imagen: el personaje (con la referencia) o una expresión (a partir de su tarea). */
async function image(r: Route, agentId: string, prompt: string, from: { ref: string } | { task: string }): Promise<{ task: string; png: Buffer }> {
  const body =
    r.kind === 'own'
      ? {
          ai_model: MESHY_IMAGE_MODEL,
          remove_background: true,
          prompt,
          ...('ref' in from ? { reference_image_urls: [from.ref] } : { input_task_id: from.task })
        }
      : { agente: agentId, prompt, ...('ref' in from ? { referencia: from.ref } : { tarea: from.task }) }
  const { result } = await call<{ result: string }>(r, PATH[r.kind].image, { method: 'POST', body })
  const done = await waitTask(r, 'image', result, 4 * 60_000)
  const url = done.image_urls?.[0]
  if (!url) throw new Error('Meshy no devolvió la imagen')
  return { task: result, png: await download(url) }
}

/** El nombre del agente para el cupo del portal (solo letras, números, - y _). */
const portalAgent = (agentId: string): string => agentId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'agente'

/** Lo que queda gratis de un agente en kywai Cloud (null con la clave propia o fuera de la nube). */
export interface LookAllowance {
  looksLeft: number
  modelsLeft: number
  looksFree: number
  modelsFree: number
  credits?: number
  lookPrice?: number
  modelPrice?: number
}

export async function lookAllowance(agentId: string): Promise<LookAllowance | null> {
  let r: Route
  try {
    r = route()
  } catch {
    return null
  }
  if (r.kind !== 'kywai') return null
  try {
    const st = await call<LookAllowance & { enabled?: boolean }>(r, `estado?agente=${encodeURIComponent(portalAgent(agentId))}`)
    if (st.enabled === false) return null
    const { looksLeft, modelsLeft, looksFree, modelsFree, credits, lookPrice, modelPrice } = st
    return { looksLeft, modelsLeft, looksFree, modelsFree, credits, lookPrice, modelPrice }
  } catch {
    return null
  }
}

/** Carpeta de los diseños anteriores de un agente. */
const previousDir = (d: LookDeps, agentId: string): string => `${d.dir(agentId)}.${LOOK_PREVIOUS_DIR}`

/**
 * Guarda el diseño de ahora entre los anteriores (si tiene imágenes) y devuelve la lista que queda, como mucho
 * LOOK_HISTORY. Así hacer uno nuevo o volver al de siempre nunca pierde el que había.
 */
function archive(d: LookDeps, agentId: string, list?: LookPrevious[]): LookPrevious[] {
  const cur = d.current(agentId)
  const rest = list ?? cur?.previous ?? []
  const dir = d.dir(agentId)
  if (!cur?.states?.length || !existsSync(dir)) return rest
  const { previous: _previous, ...shown } = cur
  const keep = previousDir(d, agentId)
  mkdirSync(keep, { recursive: true })
  const target = join(keep, String(cur.version))
  rmSync(target, { recursive: true, force: true })
  renameSync(dir, target)
  const next = [shown, ...rest.filter((p) => p.version !== cur.version)]
  for (const old of next.slice(LOOK_HISTORY)) rmSync(join(keep, String(old.version)), { recursive: true, force: true })
  return next.slice(0, LOOK_HISTORY)
}

const withPrevious = (previous: LookPrevious[]): { previous?: LookPrevious[] } => (previous.length ? { previous } : {})

function writeAtomic(path: string, data: Buffer): void {
  writeFileSync(`${path}.tmp`, data)
  renameSync(`${path}.tmp`, path)
}

/** Cómo va el trabajo de un agente (o null si no hay ninguno). */
export function lookJob(agentId: string): LookJob | null {
  return jobs.get(agentId) ?? null
}

/** Se puede usar el editor: con la clave propia o con kywai Cloud. */
export function hasMeshyKey(): boolean {
  return !!deps?.key() || !!deps?.portal?.()
}

/** Se pueden compartir diseños con la comunidad (solo desde kywai Cloud). */
export function canShareLooks(): boolean {
  return !!deps?.portal?.()
}

/** Quién paga ahora: la clave propia, kywai Cloud o nadie. */
export function lookPayer(): 'own' | 'kywai' | null {
  if (deps?.key()) return 'own'
  return deps?.portal?.() ? 'kywai' : null
}

function running(agentId: string): boolean {
  const j = jobs.get(agentId)
  return !!j && j.step !== 'hecho' && j.step !== 'error'
}

/**
 * Empieza a hacer el aspecto: el personaje y después sus 7 expresiones a la vez. Vuelve enseguida; se sigue con
 * lookJob(). Lo que había antes se sustituye solo cuando el personaje nuevo ya está hecho.
 */
export function startAgentLook(agentId: string, choices: LookChoices): LookJob {
  const d = need()
  const r = route()
  if (running(agentId)) throw new Error('Ya se está haciendo el aspecto de este agente')
  const job: LookJob = { agentId, kind: 'image', step: 'personaje', done: 0, total: LOOK_STATES.length, startedAt: (d.now ?? Date.now)() }
  jobs.set(agentId, job)
  void (async () => {
    const dir = d.dir(agentId)
    const tmp = `${dir}.nuevo`
    try {
      rmSync(tmp, { recursive: true, force: true })
      mkdirSync(tmp, { recursive: true })
      const shrink = async (b: Buffer): Promise<Buffer> => {
        try {
          return d.shrink ? await d.shrink(b) : b
        } catch {
          return b
        }
      }
      const ref = dataUri(readFileSync(d.styleImage), d.styleImage.endsWith('.png') ? 'image/png' : 'image/jpeg')
      const base = await image(r, portalAgent(agentId), lookPrompt(choices), { ref })
      writeAtomic(join(tmp, lookFile('reposo')), await shrink(base.png))
      job.done = 1
      job.step = 'expresiones'
      const made: LookState[] = ['reposo']
      // Las expresiones salen de la tarea del personaje: si una falla, el agente usa la de reposo para ella.
      await Promise.all(
        LOOK_STATES.filter((s): s is Exclude<LookState, 'reposo'> => s !== 'reposo').map(async (state) => {
          try {
            const out = await image(r, portalAgent(agentId), expressionPrompt(state), { task: base.task })
            writeAtomic(join(tmp, lookFile(state)), await shrink(out.png))
            made.push(state)
          } catch (e) {
            if (e instanceof MissingMeshyKey) throw e
            console.warn(`[aspecto] ${agentId} sin «${state}»:`, (e as Error).message)
          } finally {
            job.done++
          }
        })
      )
      const previous = archive(d, agentId)
      rmSync(dir, { recursive: true, force: true })
      renameSync(tmp, dir)
      d.save(agentId, { choices, version: (d.now ?? Date.now)(), states: LOOK_STATES.filter((s) => made.includes(s)), ...withPrevious(previous) })
      job.step = 'hecho'
    } catch (e) {
      rmSync(tmp, { recursive: true, force: true })
      job.step = 'error'
      job.error = (e as Error).message
    }
  })()
  return job
}

/** Hace el modelo 3D a partir de la imagen de reposo (tarda unos minutos). */
export function startAgentLook3d(agentId: string): LookJob {
  const d = need()
  const r = route()
  if (running(agentId)) throw new Error('Ya se está haciendo el aspecto de este agente')
  const look = d.current(agentId)
  const png = join(d.dir(agentId), lookFile('reposo'))
  if (!look || !existsSync(png)) throw new Error('Primero crea el aspecto del agente')
  const job: LookJob = { agentId, kind: '3d', step: 'modelo', done: 0, total: 1, startedAt: (d.now ?? Date.now)() }
  jobs.set(agentId, job)
  void (async () => {
    try {
      const image64 = dataUri(readFileSync(png), 'image/png')
      const body =
        r.kind === 'own'
          ? { image_url: image64, should_texture: true, enable_pbr: true, should_remesh: true, target_polycount: 30000 }
          : { agente: portalAgent(agentId), imagen: image64 }
      const { result } = await call<{ result: string }>(r, PATH[r.kind]['3d'], { method: 'POST', body })
      const done = await waitTask(r, '3d', result, 12 * 60_000)
      const url = done.model_urls?.glb
      if (!url) throw new Error('Meshy no devolvió el modelo')
      writeAtomic(join(d.dir(agentId), LOOK_MODEL_FILE), await download(url))
      const now = d.current(agentId) ?? look
      d.save(agentId, { ...now, model3d: true, version: (d.now ?? Date.now)() })
      job.done = 1
      job.step = 'hecho'
    } catch (e) {
      job.step = 'error'
      job.error = (e as Error).message
    }
  })()
  return job
}

/** Vuelve al aspecto de siempre. El diseño que tenía queda entre los anteriores, por si quiere volver a él. */
export function clearAgentLook(agentId: string): void {
  const d = need()
  if (running(agentId)) throw new Error('Espera a que termine el aspecto que se está haciendo')
  const cur = d.current(agentId)
  const previous = archive(d, agentId)
  rmSync(d.dir(agentId), { recursive: true, force: true })
  jobs.delete(agentId)
  d.save(agentId, cur && previous.length ? { choices: cur.choices, version: (d.now ?? Date.now)(), states: [], previous } : null)
}

/** La galería de la comunidad es solo de kywai Cloud: la self host no la tiene (decisión del equipo, 19 nov 2026). */
export class CommunityCloudOnly extends Error {
  constructor() {
    super('La galería de la comunidad es de kywai Cloud')
  }
}

/** La galería de la comunidad (solo los diseños aprobados). Pide el secreto del espacio de kywai Cloud. */
export async function communityLooks(): Promise<CommunityGallery> {
  const d = need()
  const p = d.portal?.()
  if (!p) throw new CommunityCloudOnly()
  const base = `${p.url.replace(/\/+$/, '')}/comunidad`
  const res = await (d.fetch ?? fetch)(base, {
    headers: { Authorization: `Bearer ${p.token}` },
    signal: AbortSignal.timeout(20_000)
  })
  if (!res.ok) throw new Error('No se pudo abrir la galería de la comunidad')
  const data = (await res.json()) as { disenos?: CommunityLook[] }
  const designs = (data.disenos ?? []).filter(
    (x) => Number.isSafeInteger(x?.id) && typeof x.nombre === 'string' && Array.isArray(x.estados) && x.estados.includes('reposo')
  )
  return { base, designs }
}

/** Pone a un agente un diseño de la comunidad: baja sus expresiones, no gasta Meshy. El de ahora pasa a anteriores. */
export async function applyCommunityLook(agentId: string, id: number): Promise<AgentLookSaved> {
  const d = need()
  if (running(agentId)) throw new Error('Espera a que termine el aspecto que se está haciendo')
  const { base, designs } = await communityLooks()
  const design = designs.find((x) => x.id === id)
  if (!design) throw new Error('Ese diseño ya no está en la galería')
  const dir = d.dir(agentId)
  const tmp = `${dir}.nuevo`
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  try {
    const states = LOOK_STATES.filter((s) => design.estados.includes(s))
    const sign = design.firma ? `?f=${encodeURIComponent(design.firma)}` : ''
    for (const state of states) writeAtomic(join(tmp, lookFile(state)), await download(`${base}/${id}/${state}.png${sign}`))
    const current = d.current(agentId)
    const previous = archive(d, agentId)
    rmSync(dir, { recursive: true, force: true })
    renameSync(tmp, dir)
    const choices = cleanChoices(design.piezas) ?? current?.choices
    if (!choices) throw new Error('Ese diseño ya no está en la galería')
    const look: AgentLookSaved = { choices, version: (d.now ?? Date.now)(), states, ...withPrevious(previous) }
    d.save(agentId, look)
    return look
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/** Comparte el diseño de ahora con la comunidad (necesita kywai Cloud). Queda pendiente hasta que lo revisan. */
export async function shareAgentLook(agentId: string, nombre: string): Promise<number> {
  const d = need()
  const p = d.portal?.()
  if (!p) throw new Error('Compartir diseños con la comunidad necesita kywai Cloud')
  const look = d.current(agentId)
  if (!look?.states?.length) throw new Error('Primero crea el aspecto del agente')
  const imagenes: Record<string, string> = {}
  for (const state of look.states) {
    const file = join(d.dir(agentId), lookFile(state))
    if (existsSync(file)) imagenes[state] = readFileSync(file).toString('base64')
  }
  const r: Route = { kind: 'kywai', url: p.url.replace(/\/+$/, ''), token: p.token }
  const out = await call<{ id: number }>(r, 'comunidad', {
    method: 'POST',
    body: { nombre: nombre.trim().slice(0, 40) || 'kywai', piezas: look.choices, imagenes }
  })
  d.save(agentId, { ...look, shared: out.id })
  return out.id
}

/** Vuelve a un diseño anterior (sin gastar nada): el de ahora pasa a la lista de anteriores. */
export function restoreAgentLook(agentId: string, version: number): AgentLookSaved {
  const d = need()
  if (running(agentId)) throw new Error('Espera a que termine el aspecto que se está haciendo')
  const cur = d.current(agentId)
  const prev = cur?.previous?.find((p) => p.version === version)
  const src = join(previousDir(d, agentId), String(version))
  if (!cur || !prev || !existsSync(src)) throw new Error('Ese diseño ya no está guardado')
  const hold = `${d.dir(agentId)}.volver`
  rmSync(hold, { recursive: true, force: true })
  renameSync(src, hold)
  const previous = archive(d, agentId, cur.previous!.filter((p) => p.version !== version))
  rmSync(d.dir(agentId), { recursive: true, force: true })
  renameSync(hold, d.dir(agentId))
  const look: AgentLookSaved = { ...prev, version: (d.now ?? Date.now)(), ...withPrevious(previous) }
  jobs.delete(agentId)
  d.save(agentId, look)
  return look
}
