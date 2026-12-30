// «Pasar a kywai cloud» desde la self host (Ajustes → General). Enlaza este equipo con la cuenta kywai (como «Usar
// kywai cloud»), junta lo que hay que llevar (mudanza.ts), lo sube cifrado al espacio a trozos y espera el informe
// «Todo llegó». Esta instalación no se toca: si algo falla, sigue como estaba.
// Solo desde la ventana de este equipo (IPC), nunca por el acceso web.
import { appendFileSync, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, hostname } from 'node:os'
import { join } from 'node:path'
import type { MoveCloudProgress, MoveCloudScan } from '@shared/types'
import { CLOUD_PORTAL, CLOUD_SPACE_DOMAIN, cloudProblem, cloudSpaceOrigin } from './clientConfig'
import { defaultWorkspaceRoot, getConfig } from './config'
import { hermesHome } from './hermesModels'
import { systemCipher } from './keys'
import { SELLADOS, collectMove, countWorkspace, markedParts, sealPart, sha256, unsealTree, type ManifestFile, type MoveMode, type MoveScan, type MoveSource, type PackItem, type ResumeMark, listPrefix, resumePoint } from './mudanza'
import * as store from './projects'
import { flushBackground } from './conversations'
import { lang, tr } from '@shared/i18n'
import { app, powerSaveBlocker, shell } from './sistema'
import { NUBE_CLIENTE_FILE, NubeCliente, readSavedKey, readSavedOrigin, type NubeClientePista } from './nubeCliente'
import { NUBE_VUELTA, webMethods } from './webServer'

let progress: MoveCloudProgress = { step: 'idle' }
let run = 0
let lastScan: { source: MoveSource; scan: MoveScan } | null = null

const set = (p: MoveCloudProgress): void => {
  progress = p
}

/**
 * Registro de la mudanza en este equipo (1.31.0): cada corte, con su causa real y en qué fase pasó. Antes no quedaba
 * nada y el aviso final siempre decía «se reinició», aunque la causa fuera otra. Solo datos técnicos: ni nombres de
 * archivos ni contenido. Vive en la carpeta de datos de kywai («mudanza-envio.log») y no pasa de ~1 MB.
 */
export function moveLog(line: string): void {
  try {
    const file = join(app.getPath('userData'), 'mudanza-envio.log')
    try {
      if (statSync(file).size > 1024 * 1024) renameSync(file, `${file}.1`)
    } catch {
      /* aún no existe */
    }
    appendFileSync(file, `${new Date().toISOString()} ${line}\n`, 'utf8')
  } catch {
    /* sin registro no se para la mudanza */
  }
}

function portal(): string {
  return process.env['KYWAI_CLOUD_PORTAL'] || CLOUD_PORTAL
}

function domain(): string {
  return process.env['KYWAI_CLOUD_DOMAIN'] || CLOUD_SPACE_DOMAIN
}

export function moveSource(): MoveSource {
  const hermes = hermesHome()
  return {
    platform: process.platform,
    home: homedir(),
    userData: app.getPath('userData'),
    configDir: defaultWorkspaceRoot(),
    workspace: getConfig().workspaceRoot,
    hermes: existsSync(hermes) ? hermes : null,
    projects: store.listProjects().map((p) => ({ id: p.id, name: p.name, ...(p.workDir ? { workDir: p.workDir } : {}) }))
  }
}

async function scan(): Promise<MoveCloudScan> {
  store.flushAll()
  flushBackground()
  const src = moveSource()
  const s = await collectMove(src)
  lastScan = { source: src, scan: s }
  return { bytes: s.bytes, files: s.files, workDirs: s.workDirs }
}

async function post(url: string, body: unknown, token?: string, timeout = 60_000): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
    cache: 'no-store'
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { status: res.status, data }
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

class Stopped extends Error {}
/** El espacio se reinició a mitad y perdió el paso (410): se vuelve a empezar la subida desde el principio. */
class LostStep extends Error {}
/** La red se cortó o el espacio no contesta (arrancando, actualizándose): se espera y se sigue desde el último trozo. */
class Transient extends Error {}
/** Trozos (del paquete o de la lista) que llegaron al espacio: si sube, el corte no era el mismo de antes (1.31.0). */
let delivered = 0
/** El espacio se está poniendo al día con la versión nueva antes de abrir el paso (1.30.57): se espera sin contar cortes. */
class SpaceUpdating extends Error {
  constructor(readonly version: string) {
    super('updating')
  }
}
/** Cuántas veces (cada ~20 s y lo que tarde en volver) se espera a que el espacio termine de ponerse al día. */
const UPDATE_WAITS = 60
/** Cuántas veces se vuelve a empezar sola la subida si el espacio pierde el paso (1.30.35). */
const LOST_STEP_RETRIES = 2
/**
 * Cuántos cortes seguidos SIN avanzar nada se aguantan (1.30.56). Si entre un corte y otro llegó algún trozo, la cuenta
 * vuelve a cero (1.31.0): antes se sumaban todos los de una subida de horas, y 30 fallos rápidos en el mismo sitio
 * agotaban los intentos en 8 minutos.
 */
const RESUME_RETRIES = 30
/** Lo que se espera entre un corte y el siguiente intento crece con cada corte seguido, hasta 2 minutos. */
const resumeDelay = (tries: number): number => Math.min(120_000, 5000 * tries)
/** Entradas de la lista de archivos por trozo (unos pocos MB cada uno). */
const LIST_CHUNK_BYTES = 8 * 1024 * 1024

/**
 * Un paso abierto en el espacio: con él se sigue desde el último trozo tras un corte, sin volver a subir lo que ya llegó.
 * Se guarda aunque la subida se pare con un error: «Volver a intentarlo» sigue con el mismo paso (1.30.63).
 */
interface OpenStep {
  origin: string
  /** Qué se eligió llevar: si cambia, el plan del espacio ya no vale y se abre otro paso. */
  plan: string
  id: string
  key: Buffer
  partSize: number
  /** Dónde empieza cada trozo mandado (null si a mitad de un archivo) y la huella de la lista de archivos hasta ahí. */
  marks: Array<ResumeMark | null>
  /** Bytes del paquete mandados al acabar cada trozo (para la barra al seguir). */
  ends: number[]
  manifest: ManifestFile[]
  skipped: Set<string>
  /** Ya se mandó el paquete entero (falta «terminar»). */
  complete: boolean
}

/** El paso abierto de la última subida (se olvida al terminar o si el espacio ya no lo conoce). */
let open: OpenStep | null = null
/**
 * Un paso ya subido entero que el espacio está comprobando o colocando (1.31.1). «Volver a intentarlo» sigue esperando a
 * este en vez de abrir otro: abrir otro borraba lo que el espacio estaba comprobando.
 */
let finishing: { origin: string; id: string; lost: number; skipped: number } | null = null
/** Cuánto se espera sin ninguna respuesta del espacio antes de rendirse (mientras conteste que sigue, no hay tope). */
const SILENT_LIMIT = 30 * 60_000

/** Enlaza con la cuenta kywai y devuelve el espacio, su llave y lo que queda libre. */
async function link(me: number): Promise<{ origin: string; token: string; storage?: { used: number; quota: number } }> {
  const name = `${hostname().replace(/\.local$/i, '').slice(0, 40) || 'self host'} → kywai cloud`
  let started = await post(`${portal()}/api/conectar`, { name, kind: 'mudanza', platform: process.platform })
  // Un portal sin el tipo «mudanza» todavía: se enlaza como un equipo más.
  if (started.status === 400) started = await post(`${portal()}/api/conectar`, { name, kind: 'client', platform: process.platform })
  const { code, secret, url } = started.data
  if (started.status !== 200 || typeof code !== 'string' || typeof secret !== 'string' || typeof url !== 'string' || !url.startsWith(`${portal()}/conectar?c=`)) {
    throw new Error(cloudProblem(started.status))
  }
  const linkUrl = `${url}&lang=${lang()}`
  set({ step: 'link', code, link: linkUrl })
  void shell.openExternal(linkUrl)
  const until = Date.now() + 10 * 60_000
  while (Date.now() < until) {
    await wait(3000)
    if (me !== run) throw new Stopped()
    let answer: { status: number; data: Record<string, unknown> }
    try {
      answer = await post(`${portal()}/api/conectar/estado`, { secret })
    } catch {
      continue
    }
    const status = answer.data['status']
    if (status === 'pending' || answer.status === 503) continue
    if (status !== 'ready') throw new Error(cloudProblem(answer.status, typeof status === 'string' ? status : undefined))
    const origin = cloudSpaceOrigin(answer.data['origin'], domain())
    const pass = answer.data['pass']
    if (!origin || typeof pass !== 'string') throw new Error(cloudProblem(502))
    // Si el espacio aún arranca (recién creado, formateado o actualizándose), Caddy contesta 502-504: se espera hasta 3 min.
    let paired = await post(`${origin}/api/mobile/v1/pair`, { pass, deviceName: name, kind: 'client', platform: process.platform }).catch(() => ({ status: 503, data: {} as Record<string, unknown> }))
    for (let i = 0; i < 18 && paired.status >= 502 && paired.status <= 504; i++) {
      await wait(10_000)
      if (me !== run) throw new Stopped()
      paired = await post(`${origin}/api/mobile/v1/pair`, { pass, deviceName: name, kind: 'client', platform: process.platform }).catch(() => ({ status: 503, data: {} as Record<string, unknown> }))
    }
    const token = paired.data['accessToken']
    if (paired.status !== 200 || typeof token !== 'string') throw new Error(cloudProblem(paired.status, typeof paired.data['code'] === 'string' ? paired.data['code'] : undefined))
    const st = answer.data['storage'] as { used?: unknown; quota?: unknown } | undefined
    const storage = st && typeof st.used === 'number' && typeof st.quota === 'number' ? { used: st.used, quota: st.quota } : undefined
    return { origin, token, ...(storage ? { storage } : {}) }
  }
  throw new Error(cloudProblem(410, 'expired'))
}

/** Las claves y secretos de este equipo, descifrados solo en memoria para ir dentro del paquete cifrado. */
export function secretItems(userData: string): { items: PackItem[]; count: number; lost: number } {
  const items: PackItem[] = []
  let count = 0
  let lost = 0
  for (const name of SELLADOS) {
    let data: unknown
    try {
      data = JSON.parse(readFileSync(join(userData, name), 'utf8'))
    } catch {
      continue
    }
    const r = unsealTree(data, systemCipher)
    count += r.count
    lost += r.lost
    items.push({ pack: `secretos/${name}`, data: Buffer.from(JSON.stringify(r.data), 'utf8') })
  }
  return { items, count, lost }
}

/** La causa de un fallo de red tal cual (fetch esconde la de verdad en `cause`: «other side closed», ECONNRESET…). */
function netCause(e: unknown): string {
  const err = e as Error & { cause?: { code?: string; message?: string } }
  const inner = err.cause?.code || err.cause?.message
  return inner && inner !== err.message ? `${err.message} (${inner})` : err.message || String(e)
}

/**
 * Manda unos bytes al espacio y repite si se corta la red o el espacio va lento. `absent` si el espacio no conoce esa
 * dirección (404: un espacio con una versión anterior).
 */
async function putBytes(url: string, token: string, body: Buffer, me: number, what: string, hash?: string): Promise<'ok' | 'absent'> {
  for (let attempt = 0; ; attempt++) {
    if (me !== run) throw new Stopped()
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream', ...(hash ? { 'X-Kywai-Sha256': hash } : {}) },
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(5 * 60_000)
      })
      if (res.ok) {
        delivered++
        return 'ok'
      }
      if (res.status === 410) throw new LostStep()
      const err = ((await res.json().catch(() => ({}))) as { error?: string }).error
      if (res.status === 404 && !hash) return 'absent'
      if (res.status >= 500 || res.status === 429) {
        moveLog(`${what}: el espacio contestó ${res.status}${err ? ` (${err})` : ''}, intento ${attempt + 1}`)
        if (attempt >= 5) throw new Transient(err || cloudProblem(res.status))
      } else throw new Error(err || cloudProblem(res.status))
    } catch (e) {
      if (e instanceof Stopped || e instanceof LostStep || e instanceof Transient) throw e
      const transient = e instanceof TypeError || (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError'
      if (!transient) throw e
      moveLog(`${what}: corte de red (${netCause(e)}), intento ${attempt + 1}`)
      if (attempt >= 5) throw new Transient(netCause(e))
    }
    // Se corta la red o el espacio va lento: se repite ese mismo trozo.
    await wait(Math.min(30_000, 2000 * 2 ** attempt))
  }
}

async function putPart(origin: string, token: string, id: string, n: number, body: Buffer, me: number): Promise<void> {
  await putBytes(`${origin}/api/mudanza/${id}/parte/${n}`, token, body, me, `trozo ${n}`, sha256(body))
}

/**
 * Manda la lista de archivos a trozos de unos MB (1.31.0). Antes iba entera dentro de «terminar» y, con muchísimos
 * archivos, esa petición no llegaba nunca: la subida acababa entera y aun así salía «se reinició». Devuelve cuántos
 * trozos mandó, o null si el espacio aún no sabe recibirla así (va entera, como antes).
 */
async function sendList(space: Space, id: string, manifest: ManifestFile[], me: number): Promise<number | null> {
  let chunk: string[] = []
  let size = 2
  let n = 0
  const flush = async (): Promise<boolean> => {
    const body = Buffer.from(`[${chunk.join(',')}]`, 'utf8')
    const r = await putBytes(`${space.origin}/api/mudanza/${id}/lista/${n}`, space.token, body, me, `lista ${n}`)
    if (r === 'absent') return false
    n++
    chunk = []
    size = 2
    return true
  }
  for (const f of manifest) {
    const one = JSON.stringify(f)
    if (chunk.length && size + one.length + 1 > LIST_CHUNK_BYTES) if (!(await flush())) return null
    chunk.push(one)
    size += one.length + 1
  }
  if (chunk.length || n === 0) if (!(await flush())) return null
  return n
}

type Space = { origin: string; token: string }

/** Espera a que el espacio vuelva a contestar tras reiniciarse o a que vuelva la red (hasta 15 minutos). */
async function waitForSpace(space: Space, me: number): Promise<void> {
  const until = Date.now() + 15 * 60_000
  await wait(5000)
  while (Date.now() < until) {
    if (me !== run) throw new Stopped()
    try {
      const res = await fetch(`${space.origin}/api/mudanza/000000000000000000000000`, { headers: { Authorization: `Bearer ${space.token}` }, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
      // Contesta (aunque sea «No existe»): ya está de vuelta.
      if (res.status < 500) return
    } catch {
      /* aún arrancando */
    }
    await wait(5000)
  }
}

/** Los trozos que ya tiene el paso en el espacio. LostStep si el espacio ya no lo conoce. */
async function receivedParts(space: Space, id: string): Promise<Set<number>> {
  let res: Response
  try {
    res = await fetch(`${space.origin}/api/mudanza/${id}/partes`, { headers: { Authorization: `Bearer ${space.token}` }, signal: AbortSignal.timeout(30_000), cache: 'no-store' })
  } catch (e) {
    throw new Transient(netCause(e))
  }
  if (res.status === 410 || res.status === 404) throw new LostStep()
  // Sin acceso (equipo quitado de la cuenta): esperar no lo arregla, se dice tal cual.
  if (res.status === 401 || res.status === 403) throw new Error(cloudProblem(res.status))
  if (!res.ok) throw new Transient(cloudProblem(res.status))
  const data = (await res.json().catch(() => ({}))) as { parts?: unknown }
  return new Set(Array.isArray(data.parts) ? data.parts.filter((n): n is number => Number.isSafeInteger(n)) : [])
}

/**
 * Sube el paquete cifrado a trozos y pide que se compruebe. Sin paso abierto (holder.step vacío) abre uno; con él, pregunta
 * qué trozos llegaron y sigue desde ahí. Devuelve el id del paso y los secretos que no se pudieron leer, o null si no cabe
 * (ya avisado). LostStep si el espacio perdió el paso; Transient si se cortó (se sigue con el mismo paso).
 */
async function upload(space: Space, src: MoveSource, s: MoveScan, bring: MoveScan['workDirs'], bytes: number, me: number, mode: MoveMode): Promise<{ id: string; lost: number; skipped: number } | null> {
  set({ step: 'upload', sent: 0, total: bytes })
  // Fusionar o reemplazar también es parte del plan: si cambia, se abre otro paso.
  const plan = JSON.stringify({ bring: bring.map((w) => w.projectId).sort(), mode })
  if (open && (open.origin !== space.origin || open.plan !== plan)) open = null
  let have = new Set<number>()
  if (open) have = await receivedParts(space, open.id)
  else {
    let started: { status: number; data: Record<string, unknown> }
    try {
      started = await post(
        `${space.origin}/api/mudanza/empezar`,
        {
          bytes,
          platform: src.platform,
          mode,
          from: { userData: src.userData, configDir: src.configDir, workspace: src.workspace, hermes: src.hermes },
          workDirs: s.workDirs.map((w) => ({ projectId: w.projectId, name: w.name, dir: w.dir, bring: bring.includes(w) }))
        },
        space.token
      )
    } catch (e) {
      throw new Transient((e as Error).message)
    }
    if (started.status === 507) {
      set({ step: 'error', error: tr('No cabe: hace falta más espacio en tu kywai cloud.'), need: Number(started.data['need']) || bytes, free: Number(started.data['free']) || 0 })
      return null
    }
    // El espacio está arrancando (o reiniciándose): Caddy contesta 502-504 hasta que vuelve. Se espera y se repite.
    if (started.status >= 502 && started.status <= 504) throw new Transient(cloudProblem(started.status))
    if (started.status === 503 && typeof started.data['updating'] === 'string') throw new SpaceUpdating(started.data['updating'])
    const id = started.data['id']
    const key = started.data['key']
    const partSize = Number(started.data['partSize'])
    if (started.status !== 200 || typeof id !== 'string' || typeof key !== 'string' || !partSize) {
      throw new Error(typeof started.data['error'] === 'string' ? started.data['error'] : cloudProblem(started.status))
    }
    open = { origin: space.origin, plan, id, key: Buffer.from(key, 'base64'), partSize, marks: [], ends: [], manifest: [], skipped: new Set(), complete: false }
  }
  const step = open
  const secrets = secretItems(src.userData)
  const items: PackItem[] = [...s.entries, ...bring.flatMap((w) => s.workEntries[w.projectId] ?? []), ...secrets.items]
  // Se sigue desde el último trozo que empieza con un archivo entero; los de después se vuelven a mandar (1.30.63).
  // Si ya llegó todo y solo faltaba «terminar», no se vuelve a mandar nada.
  const whole = step.complete && step.marks.every((_, i) => have.has(i))
  let n = whole ? step.marks.length : step.marks.length ? resumePoint(step, have, items) : 0
  step.complete = whole
  const at = n && !whole ? step.marks[n]! : null
  if (!whole) {
    step.marks.length = n
    step.ends.length = n
    step.manifest.length = at ? at.manifest : 0
  }
  let sent = n ? step.ends[n - 1]! : 0
  set({ step: 'upload', sent: Math.min(bytes, sent), total: bytes })
  // Lo que se borró, encogió o no se dejó leer mientras se subía (1.30.61): se salta en vez de parar la subida.
  const skipped: string[] = []
  // La huella de la lista de archivos se lleva a la par que el paquete, para apuntarla en cada trozo.
  const prefixAt = listPrefix(items)
  if (!whole) for await (const { part, mark } of markedParts(items, step.manifest, skipped, at ? at.item : 0, step.partSize)) {
    if (me !== run) throw new Stopped()
    await putPart(space.origin, space.token, step.id, n, sealPart(step.key, part), me)
    sent += part.length
    step.marks[n] = mark ? { ...mark, prefix: prefixAt(mark.item) } : null
    step.ends[n] = sent
    n++
    for (const p of skipped.splice(0)) step.skipped.add(p)
    set({ step: 'upload', sent: Math.min(bytes, sent), total: bytes })
  }
  for (const p of skipped.splice(0)) step.skipped.add(p)
  step.complete = true
  const manifest = step.manifest
  set({ step: 'check' })
  const counts = await countWorkspace(src.workspace, join(src.configDir, 'config.json'))
  const listParts = await sendList(space, step.id, manifest, me)
  moveLog(`terminar: ${n} trozos, ${manifest.length} archivos, lista ${listParts === null ? 'entera (espacio antiguo)' : `en ${listParts} trozos`}`)
  let done: { status: number; data: Record<string, unknown> }
  try {
    // Comprobar que están todos los trozos puede tardar con muchos GB: se le dan 10 minutos.
    done = await post(`${space.origin}/api/mudanza/${step.id}/terminar`, { parts: n, ...(listParts === null ? { manifest } : { listParts }), counts, secrets: secrets.count }, space.token, 10 * 60_000)
  } catch (e) {
    moveLog(`terminar: corte de red (${netCause(e)})`)
    throw new Transient(netCause(e))
  }
  moveLog(`terminar: el espacio contestó ${done.status}${typeof done.data['error'] === 'string' ? ` (${done.data['error']})` : ''}`)
  if (done.status === 410) throw new LostStep()
  if (done.status >= 502 && done.status <= 504) throw new Transient(cloudProblem(done.status))
  if (done.status !== 202) throw new Error(typeof done.data['error'] === 'string' ? done.data['error'] : cloudProblem(done.status))
  open = null
  if (step.skipped.size) console.warn(`[cowork] mudanza: ${step.skipped.size} archivos cambiaron o no se pudieron leer:`, [...step.skipped].slice(0, 20))
  return { id: step.id, lost: secrets.lost, skipped: step.skipped.size }
}

async function go(skip: string[], me: number, mode: MoveMode): Promise<void> {
  set({ step: 'scan' })
  if (!lastScan) await scan()
  const { source: src, scan: s } = lastScan!
  const bring = s.workDirs.filter((w) => !w.blocked && !skip.includes(w.projectId))
  const bytes = s.bytes + bring.reduce((n, w) => n + w.bytes, 0)
  const space = await link(me)
  if (me !== run) throw new Stopped()
  // Solo se para aquí si no cabría ni con el espacio vacío: lo «usado» incluye los trozos de un intento anterior, que el
  // espacio borra al empezar otro (1.30.61). El disco real lo comprueba el propio espacio al empezar (507).
  if (space.storage && bytes > space.storage.quota) {
    set({ step: 'error', error: tr('No cabe: hace falta más espacio en tu kywai cloud.'), need: bytes, free: Math.max(0, space.storage.quota - space.storage.used) })
    return
  }
  // Si el espacio se reinicia a mitad (una actualización, un corte), pierde la clave del paso y contesta 410: se espera a
  // que vuelva y se empieza otra vez la subida, hasta LOST_STEP_RETRIES veces, en vez de dejar a la persona a medias.
  // Si se corta la red o el espacio se reinicia (1.30.56), se espera a que vuelva y se sigue desde el último trozo que llegó.
  let step: { id: string; lost: number; skipped: number } | null = finishing && finishing.origin === space.origin ? finishing : null
  if (step) moveLog(`sigue esperando al paso ${step.id}, que ya estaba subido`)
  let lostTries = 0
  let resumeTries = 0
  let updateWaits = 0
  let seen = delivered
  moveLog(`empieza: ${(bytes / 1e9).toFixed(2)} GB, ${s.files} archivos, modo ${mode}, paso ${open ? 'abierto (sigue)' : 'nuevo'}`)
  while (!step) {
    try {
      step = await upload(space, src, s, bring, bytes, me, mode)
      if (step) finishing = { origin: space.origin, ...step }
      break
    } catch (e) {
      if (e instanceof SpaceUpdating) {
        if (++updateWaits > UPDATE_WAITS) throw new Error(tr('Tu espacio tarda demasiado en ponerse al día. Vuelve a intentarlo en unos minutos.'))
        set({ step: 'upload', sent: 0, total: bytes, waiting: true, updating: e.version })
        await wait(20_000)
        if (me !== run) throw new Stopped()
        await waitForSpace(space, me)
        continue
      }
      // Si llegó algo desde el último corte, este es otro corte: la cuenta vuelve a empezar.
      if (delivered !== seen) {
        seen = delivered
        resumeTries = 0
      }
      if (e instanceof Transient) {
        moveLog(`corte ${resumeTries + 1}/${RESUME_RETRIES}: ${e.message}`)
        if (++resumeTries > RESUME_RETRIES) {
          moveLog('se para: demasiados cortes seguidos sin avanzar')
          throw new Error(tr('La subida se paró: {cause}. Pulsa «Volver a intentarlo» y seguirá desde donde iba.', { cause: e.message || tr('tu espacio no contesta') }))
        }
      } else if (e instanceof LostStep) {
        moveLog(`el espacio ya no conoce el paso (410), vez ${lostTries + 1}`)
        open = null
        if (++lostTries > LOST_STEP_RETRIES) throw new Error(tr('Tu espacio se reinició a mitad de la subida. Vuelve a intentarlo en unos minutos.'))
      } else {
        moveLog(`se para: ${(e as Error).message}`)
        throw e
      }
      set({ ...progress, step: 'upload', waiting: true })
      await wait(resumeDelay(resumeTries))
      if (me !== run) throw new Stopped()
      await waitForSpace(space, me)
    }
  }
  if (!step) return
  const { id, lost, skipped } = step
  // El espacio comprueba, se reinicia y lo coloca: mientras se reinicia no contesta. Con muchos GB tarda horas, así que
  // no hay tope fijo (1.31.1): mientras el espacio conteste que sigue, se espera. Solo se rinde si no contesta nada en
  // SILENT_LIMIT. Antes cortaba a los 15 min + 1 min por GB aunque el espacio siguiera trabajando bien.
  let heard = Date.now()
  set({ step: 'check' })
  while (Date.now() - heard < SILENT_LIMIT) {
    await wait(3000)
    if (me !== run) throw new Stopped()
    let st: Record<string, unknown>
    try {
      const res = await fetch(`${space.origin}/api/mudanza/${id}`, { headers: { Authorization: `Bearer ${space.token}` }, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
      if (res.status === 404) {
        finishing = null
        moveLog(`el espacio ya no conoce el paso ${id} mientras lo comprobaba`)
        throw new Error(tr('Tu espacio ya no tiene esta mudanza. Vuelve a intentarlo.'))
      }
      if (!res.ok) continue
      st = (await res.json()) as Record<string, unknown>
    } catch (e) {
      if (e instanceof Error && !(e instanceof TypeError) && e.name !== 'TimeoutError' && e.name !== 'AbortError' && e.name !== 'SyntaxError') throw e
      continue
    }
    heard = Date.now()
    const state = st['state']
    if (state === 'colocando') set({ step: 'place' })
    const report = st['report'] as MoveCloudProgress['report']
    if (state === 'listo') {
      finishing = null
      moveLog(`listo: el paso ${id} quedó colocado`)
      set({ step: 'done', report, origin: space.origin, ...(lost ? { lost } : {}), ...(skipped ? { skipped } : {}) })
      return
    }
    if (state === 'error') {
      finishing = null
      moveLog(`el espacio dio error al comprobar: ${typeof st['error'] === 'string' ? st['error'] : '?'}`)
      const missing = Array.isArray(st['missing']) ? (st['missing'] as string[]) : undefined
      set({ step: 'error', error: typeof st['error'] === 'string' ? st['error'] : tr('Algo falló en tu espacio.'), ...(report ? { report } : {}), ...(missing ? { missing } : {}) })
      return
    }
  }
  moveLog(`sin respuesta del espacio en ${SILENT_LIMIT / 60_000} min mientras comprobaba`)
  throw new Error(tr('Tu espacio no contesta desde hace 30 minutos. Pulsa «Volver a intentarlo» y seguirá esperando a la misma mudanza.'))
}

let nube: NubeCliente | null = null

/** «Usar kywai Cloud en esta app» (solo la app de escritorio en Tauri): el espacio que abre la ventana. */
function nubeCliente(): NubeCliente {
  const file = (): string => join(app.getPath('userData'), NUBE_CLIENTE_FILE)
  return (nube ??= new NubeCliente({
    portal: portal(),
    domain: domain(),
    fetch: (...a) => fetch(...a),
    deviceName: hostname().replace(/\.local$/i, '').slice(0, 60) || 'kywai',
    platform: process.platform,
    lang: lang(),
    saved: {
      get: () => {
        try {
          return readSavedOrigin(readFileSync(file(), 'utf8'), domain())
        } catch {
          return null
        }
      },
      key: () => {
        try {
          return readSavedKey(readFileSync(file(), 'utf8'))
        } catch {
          return null
        }
      },
      set: (origin, key) => {
        if (origin) writeFileSync(file(), JSON.stringify({ origin, ...(key ? { llave: key } : {}), desde: new Date().toISOString() }), { encoding: 'utf8', mode: 0o600 })
        else rmSync(file(), { force: true })
      }
    },
    openExternal: (url) => void shell.openExternal(url),
    // La app de escritorio (Tauri) escucha en 127.0.0.1 en su puerto fijo: Mi cuenta vuelve ahí al iniciar sesión.
    ...(process.env['KYWAI_TAURI'] === '1' && /^[0-9]{2,5}$/.test(process.env['KYWAI_PUERTO'] ?? '')
      ? { vuelta: `http://127.0.0.1:${process.env['KYWAI_PUERTO']}${NUBE_VUELTA}` }
      : {})
  }))
}

/**
 * Los canales de la ventana de este equipo. La ventana de Tauri ES el acceso web en 127.0.0.1: van por /api/call, y webServer.ts solo los deja pasar con el
 * código de acceso de este equipo (no a móviles ni clientes emparejados, ni por un proxy).
 */
export function registerMoveToCloud(): void {
  const scanIt = (): Promise<MoveCloudScan> => scan()
  const status = (): MoveCloudProgress => progress
  const cancel = (): void => {
    run++
    set({ step: 'idle' })
  }
  const reopen = (): void => {
    if (progress.step === 'link' && progress.link) void shell.openExternal(progress.link)
    // Al terminar, la ventana abre el espacio ella misma («Usar mi espacio en esta app»).
  }
  webMethods.set('moveCloudScan', scanIt)
  webMethods.set('moveCloudStatus', status)
  webMethods.set('moveCloudCancel', cancel)
  webMethods.set('moveCloudOpen', reopen)
  webMethods.set('moveCloudStart', (skip: unknown, how: unknown) => startMove(skip, how))
  webMethods.set('nubeClienteEstado', () => nubeCliente().status())
  webMethods.set('nubeClienteEnlazar', (pista: unknown) => nubeCliente().link(pista as NubeClientePista | undefined))
  // La vuelta de Mi cuenta (webServer.ts, /__kywai/vuelta-nube): solo si es de la petición en curso.
  webMethods.set('nubeClienteVuelta', (code: unknown, token: unknown) => nube?.vuelta(code, token) ?? false)
  webMethods.set('nubeClienteAbrirMiCuenta', (what: unknown, email: unknown) => nubeCliente().openAccount(what, email))
  webMethods.set('nubeClienteEntrarConCorreo', (email: unknown, password: unknown) => nubeCliente().signIn(email, password))
  webMethods.set('nubeClienteEnviarCorreo', (email: unknown) => nubeCliente().sendEmail(email))
  webMethods.set('nubeClienteEntrarConCodigo', (code: unknown) => nubeCliente().signInCode(code))
  webMethods.set('nubeClienteCancelar', () => nubeCliente().cancel())
  webMethods.set('nubeClienteAbrirOtraVez', () => nubeCliente().reopen())
  webMethods.set('nubeClienteUsar', (origin: unknown) => nubeCliente().use(origin))
  webMethods.set('nubeClienteDejar', () => nubeCliente().leave())
  // La ventana de la app (Tauri) entra en el espacio por aquí: /__kywai/entrar-nube en webServer.ts.
  webMethods.set('nubeClienteEntrar', (opening: unknown) => nubeCliente().enter(opening === true))
}

function startMove(skip: unknown, how: unknown): void {
  const me = ++run
  const list = Array.isArray(skip) ? skip.filter((x): x is string => typeof x === 'string') : []
  // Reemplazar solo si se pide así; cualquier otra cosa es fusionar (lo de siempre).
  const mode: MoveMode = how === 'reemplazar' ? 'reemplazar' : 'fusionar'
  // Una mudanza grande tarda horas: el equipo no se duerme mientras dura (la pantalla sí puede apagarse) (1.30.56).
  let blocker: number | null = null
  try {
    blocker = powerSaveBlocker.start('prevent-app-suspension')
  } catch {
    blocker = null
  }
  void go(list, me, mode)
    .catch((e) => {
      if (e instanceof Stopped || me !== run) return
      set({ step: 'error', error: (e as Error).message || tr('Algo falló en tu espacio.') })
    })
    .finally(() => {
      if (blocker !== null && powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker)
    })
}
