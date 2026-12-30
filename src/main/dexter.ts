// Dexter en «Manos libres» (18 dic 2026, el equipo eligió conectarlo). Dexter-1 (SteelmanLabs, Apache 2.0) es un modelo
// pequeño que mueve el ratón hasta lo que se le describe («Click the "Send" button»): mira la pantalla unas 5 veces por
// segundo mientras mueve el ratón y corrige sobre la marcha, en vez de adivinar unas coordenadas de una sola captura.
// El modelo corre en el servidor (kywai Cloud, nunca en la gráfica del usuario); aquí, en el PC de la persona, va el
// cliente: captura la pantalla, se la manda y mueve el ratón con lo que contesta.
//
// El cliente es el oficial de Dexter (Python, `dexter-client` + el adaptador de Windows o de Mac), en un proceso que se
// queda abierto mientras se usa (como whisperCaliente.ts) con uv, que ya usa kywai para la voz. La primera vez uv baja
// Python 3.13 y los paquetes (un minuto o dos): mientras tanto no se espera, y ese clic va por el camino de siempre.
//
// Protocolo (una línea JSON por mensaje): kywai manda {"id", "urls", "pase", "orden", "segundos"} y el proceso contesta
// {"id", "ok": true, "ms"} o {"id", "error", "tipo"}; al arrancar dice {"ready": true}. Cada orden llega con un pase
// del portal (ya cobrado): la conexión se abre con él y se reutiliza mientras haya órdenes seguidas.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** La herramienta de Dexter: la usa «Manos libres» por dentro (el modelo no la ve). */
export const DEXTER_TOOL_NAME = 'ordenador_dexter'

/** La versión del cliente de Dexter (la misma que sus instaladores oficiales). */
export const DEXTER_VERSION = '0.1.2'
const RELEASE = `https://github.com/Steelman-Labs/dexter/releases/download/v${DEXTER_VERSION}`
/** Sin órdenes en este rato, se apaga el proceso (y se cierra la conexión con Dexter). */
export const IDLE_MS = 5 * 60_000
/** Lo más que se espera a que arranque la primera vez (baja Python y los paquetes). */
export const READY_MS = 5 * 60_000
/** Lo más que dura una orden (Dexter corta antes con su propio tope). */
export const ORDER_MS = 20_000
/** Lo que se le deja a Dexter para llegar y pulsar (segundos). */
export const POINTER_S = 8

/** Por qué no se pudo; el que llama decide si vuelve a probar (ocupado, arrancando) o deja Dexter para esta charla. */
export type DexterFail = 'arrancando' | 'ocupado' | 'persona' | 'permiso' | 'clave' | 'sin-uv' | 'sistema' | 'fallo'
/** Lo que lleva el mensaje de error para que la nube sepa el tipo (el error viaja del PC a la nube como texto). */
export const DEXTER_MARK = 'DEXTER'

export class DexterError extends Error {
  constructor(
    readonly tipo: DexterFail,
    message: string
  ) {
    super(`${DEXTER_MARK}:${tipo}: ${message}`)
  }
}

/** El tipo de un error de Dexter (también si llegó como texto desde el PC). null si no es de Dexter. */
export function dexterFailOf(e: unknown): DexterFail | null {
  const m = String((e as Error)?.message ?? e).match(new RegExp(`${DEXTER_MARK}:([a-z-]+):`))
  return m ? (m[1] as DexterFail) : null
}

/** ¿Hay cliente de Dexter para este equipo? (Windows x64 y Mac; Linux y Windows ARM aún no). */
export function dexterSupported(platform = process.platform, arch = process.arch): boolean {
  return (platform === 'win32' && arch === 'x64') || platform === 'darwin'
}

/** Lo que uv instala: el cliente y el adaptador del sistema, desde la Release oficial de Dexter. */
export function dexterRequirements(platform = process.platform): string[] {
  const wheel = (pkg: string): string => `${pkg} @ ${RELEASE}/${pkg.replace(/-/g, '_')}-${DEXTER_VERSION}-py3-none-any.whl`
  return [wheel('dexter-interfaces'), wheel('dexter-client'), wheel(platform === 'win32' ? 'dexter-adapter-windows' : 'dexter-adapter-mac')]
}

/** De lo que dice kywai («botón Enviar», el texto en pantalla) a una orden para Dexter, que entiende inglés. */
export function pointerOrder(target: string, button: 'izquierdo' | 'derecho' = 'izquierdo', double = false): string {
  const verb = double ? 'Double-click' : button === 'derecho' ? 'Right-click' : 'Click'
  const what = target
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:double[- ]?)?click|right[- ]click|pulsa|haz (?:doble )?clic(?: derecho)? en|clic(?: en)?)\s+/i, '')
    .replace(/[.。]+$/, '')
    .slice(0, 200)
  return `${verb} ${what}`
}

const SCRIPT = `
import sys, json, time, threading
try:
    from dexter_client import connect, ServerAddress, Pointer, BatchStatus, SessionError, KeyRefused, UserTookControl, TakeoverLost, PermissionMissing, ScreenBusy
    if sys.platform == "win32":
        from dexter_adapter_windows import WindowsAdapter as Adapter
    else:
        from dexter_adapter_mac import MacAdapter as Adapter
except Exception as e:
    print(json.dumps({"fatal": str(e)[:300]}), flush=True)
    sys.exit(1)

IDLE = 60
st = {"s": None, "last": 0.0}
lock = threading.Lock()

def close():
    s, st["s"] = st["s"], None
    if s is not None:
        try:
            s.close()
        except Exception:
            pass

def idle():
    while True:
        time.sleep(5)
        with lock:
            if st["s"] is not None and time.time() - st["last"] > IDLE:
                close()

threading.Thread(target=idle, daemon=True).start()

def kind(e):
    if isinstance(e, (UserTookControl, TakeoverLost)):
        return "persona"
    if isinstance(e, KeyRefused):
        return "clave"
    if isinstance(e, PermissionMissing):
        return "permiso"
    if isinstance(e, ScreenBusy):
        return "ocupado"
    return "fallo"

def session(urls, pase):
    s = st["s"]
    if s is not None and s.ended_error() is None:
        return s
    close()
    last = None
    for u in urls:
        try:
            st["s"] = connect(Adapter(), ServerAddress(u, pase))
            return st["s"]
        except (KeyRefused, PermissionMissing, ScreenBusy):
            raise
        except SessionError as e:
            last = e
    raise last or SessionError("no hay plaza libre")

def order(req):
    t0 = time.time()
    with lock:
        st["last"] = time.time()
        s = session(req["urls"], req["pase"])
        view = s.displays()[0]
        r = s.submit([Pointer(req["orden"], view, timeout_s=float(req.get("segundos") or 8))]).wait()
        st["last"] = time.time()
    if r.status is BatchStatus.COMPLETE:
        return {"ok": True, "ms": round((time.time() - t0) * 1000)}
    e = r.error or (r.held.error if r.held is not None else None)
    if r.status is BatchStatus.ENDED:
        with lock:
            close()
    return {"error": str(e or r.status.value)[:300], "tipo": kind(e) if e else "fallo"}

print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    try:
        req = json.loads(line)
    except Exception:
        continue
    try:
        out = order(req)
    except Exception as e:
        out = {"error": str(e)[:300], "tipo": kind(e)}
        with lock:
            close()
    out["id"] = req.get("id")
    print(json.dumps(out, ensure_ascii=False), flush=True)
`

export type DexterReply = { ready: true } | { fatal: string } | { id: number; ok: true; ms: number } | { id: number; error: string; tipo: DexterFail }

const TIPOS: DexterFail[] = ['arrancando', 'ocupado', 'persona', 'permiso', 'clave', 'sin-uv', 'sistema', 'fallo']

/** Lee una línea del proceso. null si no es un mensaje suyo (avisos de Python, barras de descarga de uv…). */
export function parseDexterLine(line: string): DexterReply | null {
  const s = line.trim()
  if (!s.startsWith('{')) return null
  try {
    const o = JSON.parse(s) as Record<string, unknown>
    if (o.ready === true) return { ready: true }
    if (typeof o.fatal === 'string') return { fatal: o.fatal }
    if (typeof o.id !== 'number') return null
    if (o.ok === true) return { id: o.id, ok: true, ms: Number(o.ms) || 0 }
    if (typeof o.error === 'string') return { id: o.id, error: o.error, tipo: TIPOS.includes(o.tipo as DexterFail) ? (o.tipo as DexterFail) : 'fallo' }
    return null
  } catch {
    return null
  }
}

interface Pending {
  ok: (ms: number) => void
  fail: (e: Error) => void
  timer: NodeJS.Timeout
}

let proc: ChildProcessWithoutNullStreams | null = null
let isReady = false
let nextId = 1
const pending = new Map<number, Pending>()
let idle: NodeJS.Timeout | null = null
let lastErr = ''
/** Tras un fallo al arrancar (sin uv, sin red…), no se vuelve a probar hasta pasado este momento. */
let retryAt = 0

function scriptPath(): string {
  const dir = join(tmpdir(), 'kywai-dexter')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'cliente.py')
  writeFileSync(file, SCRIPT)
  return file
}

function failAll(e: Error): void {
  for (const [id, p] of pending) {
    clearTimeout(p.timer)
    pending.delete(id)
    p.fail(e)
  }
}

/** Apaga el proceso (al quedarse sin usar o al cerrar kywai). */
export function stopDexter(): void {
  if (idle) clearTimeout(idle)
  idle = null
  const p = proc
  proc = null
  isReady = false
  failAll(new DexterError('fallo', 'Dexter se apagó'))
  try {
    p?.kill()
  } catch {
    // Ya estaba cerrado.
  }
}

function touch(): void {
  if (idle) clearTimeout(idle)
  idle = setTimeout(stopDexter, IDLE_MS)
  idle.unref?.()
}

/** Arranca el cliente si no está ya (sin esperar). Para tenerlo listo antes de la primera orden. */
export function warmDexter(): void {
  if (!dexterSupported() || proc || Date.now() < retryAt) return
  touch()
  lastErr = ''
  let child: ChildProcessWithoutNullStreams
  try {
    const withs = dexterRequirements().flatMap((r) => ['--with', r])
    child = spawn('uv', ['run', '--no-project', '--python', '3.13', ...withs, 'python', scriptPath()], {
      windowsHide: true,
      env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', UV_PYTHON_PREFERENCE: 'only-managed' }
    })
  } catch (e) {
    retryAt = Date.now() + 10 * 60_000
    lastErr = (e as Error).message
    return
  }
  proc = child
  const startTimer = setTimeout(() => {
    if (proc === child && !isReady) {
      lastErr = 'tardó demasiado en arrancar'
      retryAt = Date.now() + 10 * 60_000
      stopDexter()
    }
  }, READY_MS)
  startTimer.unref?.()
  let buf = ''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => {
    buf += chunk
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const msg = parseDexterLine(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
      if (!msg) continue
      if ('ready' in msg) {
        if (proc === child) isReady = true
        clearTimeout(startTimer)
        continue
      }
      if ('fatal' in msg) {
        lastErr = msg.fatal
        continue
      }
      const p = pending.get(msg.id)
      if (!p) continue
      pending.delete(msg.id)
      clearTimeout(p.timer)
      if ('ok' in msg) p.ok(msg.ms)
      else p.fail(new DexterError(msg.tipo, msg.error))
    }
  })
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (c: string) => {
    lastErr = (lastErr + c).slice(-400)
  })
  const gone = (why: string): void => {
    clearTimeout(startTimer)
    if (proc !== child) return
    // Murió antes de estar listo: falta uv, no hay red o no se instaló. Se vuelve a probar dentro de un rato.
    if (!isReady) retryAt = Date.now() + 10 * 60_000
    proc = null
    isReady = false
    failAll(new DexterError('fallo', `Dexter se cerró (${why}) ${lastErr.trim().slice(-200)}`.trim()))
  }
  child.on('error', (e) => {
    lastErr = (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'falta uv' : e.message
    gone(lastErr)
  })
  child.on('exit', (code) => gone(`código ${code}`))
}

/**
 * Lleva el ratón con Dexter hasta lo que dice `orden` y pulsa (lo que pida la orden). Si el cliente aún no está listo,
 * falla enseguida con «arrancando» (y lo deja arrancando): ese clic va por el camino de siempre.
 */
export function dexterPointer(req: { urls: string[]; pase: string; orden: string; segundos?: number }): Promise<number> {
  if (!dexterSupported()) return Promise.reject(new DexterError('sistema', 'Dexter aún no va en este sistema'))
  if (!proc) warmDexter()
  if (!proc) return Promise.reject(new DexterError(lastErr === 'falta uv' ? 'sin-uv' : 'fallo', lastErr || 'Dexter no arranca'))
  if (!isReady) return Promise.reject(new DexterError('arrancando', 'Dexter se está preparando'))
  touch()
  const id = nextId++
  return new Promise<number>((ok, fail) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      fail(new DexterError('fallo', 'Dexter tardó demasiado'))
      stopDexter()
    }, ORDER_MS)
    pending.set(id, { ok, fail, timer })
    proc!.stdin.write(JSON.stringify({ id, urls: req.urls, pase: req.pase, orden: req.orden, segundos: req.segundos ?? POINTER_S }) + '\n')
  })
}
