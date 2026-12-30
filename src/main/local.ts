import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import type { AgentId, LocalEngine, LocalEngineStatus, LocalModel, LocalPullState } from '@shared/types'
import { OLLAMA_URL } from './agents/ollama'
import { lmsListModels, lmsPath, lmsServerRunning, lmsStartServer } from './agents/lmstudio'
import { colibriOwnUrl, colibriStatus, ensureColibriServer } from './agents/colibri'
import { detectLocalServers } from './localServers'
import { commandExists, num, obj, str } from './agents/spawn'
import { emit } from './events'
import { tr } from '@shared/i18n'
import { bridgeActive, deviceBridge } from './deviceBridge'
import { isAdvisorModel, type HardwareInfo } from '@shared/modelAdvisor'
import type { ModelSpeed } from '@shared/modelSpeed'
import { detectHardware, freeRamGB } from './hardware'
import { BRIDGE_OFF } from './agents/bridged'
import { readJobLines } from './jobLines'
import { app } from './sistema'

// ---------- Estado de los motores locales ----------

async function ollamaStatus(): Promise<LocalEngineStatus> {
  const installed = await commandExists('ollama').catch(() => false)
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2500) })
    if (!res.ok) throw new Error('down')
    const j = (await res.json()) as { models?: unknown[] }
    const models: LocalModel[] = (j.models ?? [])
      .map((m) => obj(m))
      .filter((m): m is Record<string, unknown> => !!m)
      .map((m) => {
        const details = obj(m.details)
        return {
          id: str(m.name) || str(m.model),
          label: str(m.name) || str(m.model),
          sizeBytes: num(m.size) || undefined,
          params: str(details?.parameter_size) || undefined,
          quantization: str(details?.quantization_level) || undefined
        }
      })
      .filter((m) => !!m.id)
    return { engine: 'ollama', installed: true, running: true, models, canStart: false, canPull: true }
  } catch {
    return { engine: 'ollama', installed, running: false, models: [], canStart: false, canPull: false }
  }
}

async function lmStudioStatus(): Promise<LocalEngineStatus> {
  const installed = !!lmsPath()
  if (!installed) return { engine: 'lmstudio', installed, running: false, models: [], canStart: false, canPull: false }
  const [running, models] = await Promise.all([lmsServerRunning(), lmsListModels().catch(() => [] as LocalModel[])])
  return { engine: 'lmstudio', installed, running, models, canStart: !running, canPull: false }
}

async function colibriEngineStatus(): Promise<LocalEngineStatus> {
  // A la vez: el estado de Colibri y los otros servidores que respondan en este equipo (para «Usar» uno de ellos).
  const own = colibriOwnUrl()
  const [st, found] = await Promise.all([colibriStatus(), detectLocalServers({ skip: own ? [own] : [] }).catch(() => [])])
  return { engine: 'colibri', ...st, canPull: false, found }
}

/** En kywai cloud: lo que dice de cada motor el equipo que presta sus modelos (nada se instala ni se enciende aquí). */
function bridgedStatus(engine: LocalEngine): LocalEngineStatus {
  const st = deviceBridge.engine(engine)
  const running = !!st?.running
  // Descargar sí se puede (solo los modelos recomendados): lo hace el Ollama del equipo.
  return { engine, installed: running || !!st?.installed, running, models: st?.models ?? [], canStart: false, canPull: engine === 'ollama' && running, bridge: true, ...(st ? { device: st.device } : {}) }
}

export async function listLocalEngines(): Promise<LocalEngineStatus[]> {
  if (bridgeActive()) return (['lmstudio', 'ollama', 'colibri'] as const).map(bridgedStatus)
  return Promise.all([lmStudioStatus(), ollamaStatus(), colibriEngineStatus()])
}

/**
 * Memoria, tarjeta gráfica y disco del equipo donde corre el modelo: este mismo o, en kywai cloud, el que presta sus
 * modelos (null si no hay ninguno conectado). Con esto la interfaz recomienda un modelo (modelAdvisor.ts).
 */
export async function localHardware(): Promise<{ hardware: HardwareInfo; device?: string; freeRamGB?: number; speeds?: Record<string, ModelSpeed> } | null> {
  if (!bridgeActive()) {
    const [hardware, free] = await Promise.all([detectHardware(), freeRamGB()])
    return { hardware, ...(free !== undefined && free <= hardware.ramGB ? { freeRamGB: free } : {}), speeds: speedsOf('') }
  }
  const d = deviceBridge.device()
  return d?.hardware ? { hardware: d.hardware, device: d.name, speeds: speedsOf(d.id) } : null
}

/**
 * En kywai cloud: deja encendido Ollama o LM Studio en el ordenador que presta sus modelos (allí lo instala si falta,
 * motorLocal.ts) y espera a que el espacio lo vea.
 */
export async function prepareLocalDevice(engine: unknown): Promise<void> {
  if (!bridgeActive() || (engine !== 'ollama' && engine !== 'lmstudio')) throw new Error(tr('Motor no válido'))
  const d = deviceBridge.device()
  if (!d?.engines.length) throw new Error(tr(BRIDGE_OFF))
  let end: { ok: boolean; message: string } | undefined
  let failed = ''
  const res = await deviceBridge.install(engine, d.id)
  await readJobLines(res.body, (l) => {
    if (l.step) emit({ kind: 'setup.log', toolId: engine, line: String(l.step).slice(0, 400) })
    if (l.result) end = l.result as { ok: boolean; message: string }
    if (l.error) failed = l.error
  })
  if (!end?.ok) throw new Error(end?.message || failed || tr('Se perdió la conexión con tu equipo'))
  for (let i = 0; i < 20; i++) {
    if (deviceBridge.engine(engine)?.running) return
    await new Promise((r) => setTimeout(r, 1500))
  }
}

// ---------- Velocidad medida ----------

/** Lo medido por equipo ('' es este) y modelo. Se guarda para no repetirlo cada vez que se abre la ventana. */
type Speeds = Record<string, Record<string, ModelSpeed>>
const speedsFile = (): string => join(app.getPath('userData'), 'velocidad-modelos.json')

function readSpeeds(): Speeds {
  try {
    const v = JSON.parse(readFileSync(speedsFile(), 'utf8')) as Speeds
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

function speedsOf(device: string): Record<string, ModelSpeed> {
  return readSpeeds()[device] ?? {}
}

/** Las velocidades de la última línea de Ollama (los tiempos vienen en nanosegundos), o null si no las trae. */
export function speedFromOllama(o: Record<string, unknown>): ModelSpeed | null {
  const rate = (tokens: unknown, ns: unknown): number => (num(tokens) > 0 && num(ns) > 0 ? num(tokens) / (num(ns) / 1e9) : 0)
  const write = rate(o.eval_count, o.eval_duration)
  const read = rate(o.prompt_eval_count, o.prompt_eval_duration)
  return write && read ? { write: Math.round(write * 10) / 10, read: Math.round(read) } : null
}

/** Un texto de unas 1500 palabras que empieza distinto cada vez: si no, Ollama reutiliza lo ya leído y no mide nada. */
function measurePrompt(): string {
  const lines = Array.from({ length: 150 }, (_, i) => `${i + 1}. El pedido número ${i * 37 + 11} salió del almacén y llegó a su destino.`)
  return `Prueba ${randomUUID()}.\n${lines.join('\n')}\n\nCuenta en un párrafo qué dice esta lista.`
}

const MEASURE_MS = 5 * 60_000

/**
 * Mide un modelo con una petición de verdad en el equipo donde corre. Solo con Ollama, que dice cuánto tardó en leer y en
 * escribir sin contar lo que tarda en cargar el modelo.
 */
export async function measureLocalModel(engine: unknown, model: unknown): Promise<ModelSpeed> {
  if (engine !== 'ollama' || typeof model !== 'string' || !MODEL_RE.test(model)) throw new Error(tr('Modelo no válido'))
  const bridged = bridgeActive()
  const device = bridged ? (deviceBridge.device()?.id ?? '') : ''
  const body = JSON.stringify({ model, messages: [{ role: 'user', content: measurePrompt() }], stream: false, options: { num_predict: 128, num_ctx: 8192 } })
  const signal = AbortSignal.timeout(MEASURE_MS)
  const res = bridged
    ? await deviceBridge.fetch('ollama', '/api/chat', { method: 'POST', body, signal })
    : await fetch(`${OLLAMA_URL}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal })
  const text = await res.text()
  let data: Record<string, unknown> = {}
  try {
    data = JSON.parse(text) as Record<string, unknown>
  } catch {
    /* abajo se dice que no contestó bien */
  }
  const speed = res.ok ? speedFromOllama(data) : null
  if (!speed) throw new Error(str(data.error).slice(0, 200) || tr('Ollama respondió {status}', { status: res.status }))
  const all = readSpeeds()
  all[device] = { ...all[device], [model]: speed }
  writeFileSync(speedsFile(), JSON.stringify(all), 'utf8')
  return speed
}

/** En kywai cloud los motores se manejan en el equipo de la persona, no aquí. */
function notHere(): void {
  if (bridgeActive()) throw new Error(tr('Esto se hace en tu equipo: abre el motor allí y kywai lo verá solo'))
}

export async function startLocalServer(engine: LocalEngine): Promise<void> {
  notHere()
  if (engine === 'colibri') {
    // Espera a que cargue el modelo (de segundos a minutos): así la lista de modelos sale ya con el que sirve.
    if (!(await ensureColibriServer())) throw new Error(tr('Colibri no arrancó: mira «coli logs -n 50» en su carpeta'))
    return
  }
  if (engine !== 'lmstudio') throw new Error(tr('Este motor se inicia desde su propia aplicación'))
  await lmsStartServer()
}

// ---------- Descarga de modelos (Ollama) ----------

const MODEL_RE = /^[\w.:\-\/]+$/
let pullCtl: AbortController | null = null

function pullEvent(p: LocalPullState): void {
  emit({ kind: 'local.pull', pull: p })
}

/**
 * Descarga un modelo con Ollama. El progreso llega a la interfaz con eventos local.pull.
 * `onDone` se llama al terminar con éxito (p. ej. para asignarlo a un agente).
 */
export function pullOllamaModel(model: string, onDone: (model: string, agentId?: AgentId) => Promise<void>, agentId?: AgentId): void {
  if (typeof model !== 'string' || !MODEL_RE.test(model)) throw new Error(tr('Nombre de modelo no válido'))
  // En kywai cloud lo descarga el Ollama del equipo que presta sus modelos, y solo uno de los recomendados.
  const bridged = bridgeActive()
  if (bridged && !isAdvisorModel(model)) throw new Error(tr('Desde kywai cloud solo se descargan los modelos recomendados; los demás, con «ollama pull» en tu equipo'))
  if (pullCtl) throw new Error(tr('Ya hay una descarga en curso'))
  const ctl = new AbortController()
  pullCtl = ctl
  pullEvent({ model, status: 'starting' })

  void (async () => {
    const layers = new Map<string, { total: number; completed: number }>()
    let lastEmit = 0
    try {
      const body = JSON.stringify({ model, stream: true })
      const res = bridged
        ? await deviceBridge.fetch('ollama', '/api/pull', { method: 'POST', body, signal: ctl.signal })
        : await fetch(`${OLLAMA_URL}/api/pull`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: ctl.signal })
      if (!res.ok || !res.body) throw new Error((await res.text().catch(() => '')) || tr('Ollama respondió {status}', { status: res.status }))
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      let success = false
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        let nl: number
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim()
          buf = buf.slice(nl + 1)
          if (!line.startsWith('{')) continue
          const o = JSON.parse(line) as Record<string, unknown>
          if (str(o.error)) throw new Error(str(o.error))
          const status = str(o.status)
          const digest = str(o.digest)
          if (digest && num(o.total)) layers.set(digest, { total: num(o.total), completed: num(o.completed) })
          if (status === 'success') success = true
          const now = Date.now()
          if (now - lastEmit > 250 || status === 'success') {
            lastEmit = now
            let total = 0
            let completed = 0
            for (const l of layers.values()) {
              total += l.total
              completed += l.completed
            }
            pullEvent({
              model,
              status: /verif|writing|success/i.test(status) ? 'verifying' : 'downloading',
              total: total || undefined,
              completed: total ? completed : undefined,
              message: status
            })
          }
        }
      }
      if (!success) throw new Error(tr('La descarga terminó sin confirmar'))
      await onDone(model, agentId)
      pullEvent({ model, status: 'done' })
    } catch (e) {
      if (ctl.signal.aborted) pullEvent({ model, status: 'cancelled' })
      else {
        const msg = (e as Error).message || tr('Error desconocido')
        const off = /fetch failed|ECONNREFUSED/i.test(msg) || (e as { code?: string }).code === 'ECONNREFUSED'
        pullEvent({ model, status: 'error', message: off ? (bridged ? tr('Ollama no está encendido en tu equipo') : tr('Ollama no está en ejecución')) : msg.slice(0, 200) })
      }
    } finally {
      if (pullCtl === ctl) pullCtl = null
    }
  })()
}

export function cancelLocalPull(): void {
  pullCtl?.abort()
}

// ---------- Archivos pegados (Ctrl+V) ----------

const MAX_PASTE = 25 * 1024 * 1024
/** Donde se dejan los archivos pegados o subidos desde un cliente hasta que el mensaje los copia al proyecto. */
export const PASTE_ROOT = join(tmpdir(), 'ai-cowork-pegados')

export function savePastedFile(name: unknown, data: unknown): string {
  if (!(data instanceof Uint8Array)) throw new Error(tr('Datos no válidos'))
  if (data.byteLength === 0 || data.byteLength > MAX_PASTE) throw new Error(tr('El archivo pegado es demasiado grande (máx. 25 MB)'))
  const raw = typeof name === 'string' && name.trim() ? name.trim() : 'pegado.png'
  const ext = extname(raw).toLowerCase().replace(/[^.\w]/g, '').slice(0, 8) || '.png'
  const base = raw
    .slice(0, raw.length - extname(raw).length)
    .normalize('NFKD')
    .replace(/[^\w\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'pegado'
  const dir = join(PASTE_ROOT, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${base}${ext}`)
  writeFileSync(file, data)
  return file
}
