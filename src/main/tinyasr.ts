// El texto que se ve mientras dictas en español (31 dic 2026): TinyASR, de Telegram. Con la voz del equipo falló menos que el
// Whisper que hacía ese borrador (21 palabras mal de 142 frente a 33, y 43 frente a 49) y tardó 0,3 s por frase en vez de 1,7.
// El texto definitivo sigue siendo de Whisper, que acierta más los nombres. Mediciones: scripts/prueba-tinyasr.
//
// Va en WebAssembly dentro de un hilo de Node: ni Python ni programas que instalar. El programa y el modelo (≈35 MB, Apache
// 2.0) se bajan una vez de su repositorio, de una versión fija, y se comprueba su suma. Mientras no estén, o si algo
// falla, contesta null y el borrador lo hace Whisper como siempre (voice.ts).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'

const BASE = 'https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/'
/** nombre en disco (con la versión: otra suma, otro nombre), ruta en el repositorio y SHA-256. */
export const PIEZAS = [
  // La versión «relaxed SIMD»: hasta 1,8 veces más rápida. Un Node sin ella no la carga y sigue Whisper.
  ['tinyasr-relaxed-c2e03f2.wasm', 'web/tinyasr-relaxed.wasm', '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d'],
  ['en-es-it-pt-c2e03f2.tzf.gz', 'models/en-es-it-pt.tzf.gz', '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20'],
  ['silero-vad-c2e03f2.onnx.gz', 'models/silero_vad.onnx.gz', '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13']
] as const
/** El modelo también sabe inglés, italiano y portugués, pero solo se ha medido en español. */
const IDIOMAS = new Set(['es'])
const IDLE_MS = 10 * 60_000
const REPLY_MS = 15_000
/** Tras un fallo, este rato va Whisper antes de volver a intentarlo. */
const RETRY_MS = 10 * 60_000

/** Lo que hace el hilo. API de C: include/tinyasr.h de su repositorio. */
const HILO = String.raw`
const { parentPort, workerData } = require('node:worker_threads')
const { readFileSync } = require('node:fs')
const { gunzipSync } = require('node:zlib')
const [wasm, tzf, vad] = workerData.map((r) => readFileSync(r))
const x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { now: () => performance.now() / 1000 } }).exports
const mem = () => new Uint8Array(x.memory.buffer)
const put = (b) => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length] }
const texto = (p) => { const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)) }
function crear(hacer) {
  const err = x.tinyasr_alloc(512)
  mem()[err] = 0
  const p = hacer(err, 512), e = texto(err)
  x.tinyasr_dealloc(err, 512)
  if (!p) throw new Error(e || 'TinyASR no arrancó')
  return p
}
const a = put(gunzipSync(tzf)), v = put(gunzipSync(vad))
const modelo = crear((e, n) => x.tinyasr_load(a[0], a[1], v[0], v[1], e, n))
x.tinyasr_dealloc(...a); x.tinyasr_dealloc(...v)

function oir(ruta, idioma) {
  const b = readFileSync(ruta)
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.readUInt16LE(22) !== 1 || b.readUInt32LE(24) !== 16000 || b.readUInt16LE(34) !== 16)
    throw new Error('WAV incompatible')
  const n = (b.length - 44) >> 1
  const l = put(new TextEncoder().encode(idioma + '\0'))
  const f = crear((e, k) => x.tinyasr_file_new(modelo, l[0], 0, e, k))
  x.tinyasr_dealloc(...l)
  let dicho = ''
  const sacar = () => {
    for (let r; (r = x.tinyasr_file_next(f)); )
      for (const w of JSON.parse(texto(r))) dicho += (w.join || !dicho ? '' : ' ') + w.text
  }
  try {
    for (let i = 0; i < n; i += 80000) {
      const k = Math.min(80000, n - i), p = x.tinyasr_alloc(k * 4)
      const pcm = new Float32Array(x.memory.buffer, p, k)
      for (let j = 0; j < k; j++) pcm[j] = b.readInt16LE(44 + (i + j) * 2) / 32768
      x.tinyasr_file_push(f, p, k)
      x.tinyasr_dealloc(p, k * 4)
      sacar()
    }
    x.tinyasr_file_finish(f)
    sacar()
  } finally { x.tinyasr_file_free(f) }
  return dicho.trim()
}
parentPort.on('message', ({ id, ruta, idioma }) => {
  try { parentPort.postMessage({ id, texto: oir(ruta, idioma) }) }
  catch (e) { parentPort.postMessage({ id, error: String(e && e.message || e) }) }
})
`

type Bajar = (url: string) => Promise<Uint8Array>
const bajarDeInternet: Bajar = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(5 * 60_000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return new Uint8Array(await r.arrayBuffer())
}

export function crearTinyAsr(carpeta: () => string, bajar: Bajar = bajarDeInternet, piezas: readonly (readonly [string, string, string])[] = PIEZAS) {
  let hilo: Worker | null = null
  let ocioso: NodeJS.Timeout | undefined
  let bajando = false
  let falloEn = -Infinity
  let siguiente = 1
  const espera = new Map<number, { ok(t: string): void; no(e: Error): void }>()
  const rutas = (): string[] => piezas.map(([nombre]) => join(carpeta(), nombre))

  function parar(e = new Error('TinyASR se apagó')): void {
    clearTimeout(ocioso)
    const h = hilo
    hilo = null
    for (const p of espera.values()) p.no(e)
    espera.clear()
    void h?.terminate()
  }

  async function preparar(): Promise<void> {
    if (bajando) return
    bajando = true
    try {
      mkdirSync(carpeta(), { recursive: true })
      for (const [nombre, ruta, suma] of piezas) {
        const destino = join(carpeta(), nombre)
        if (existsSync(destino)) continue
        const datos = await bajar(BASE + ruta)
        if (createHash('sha256').update(datos).digest('hex') !== suma) throw new Error(`${ruta} no llegó bien`)
        writeFileSync(`${destino}.nuevo`, datos)
        renameSync(`${destino}.nuevo`, destino)
      }
    } catch (e) {
      falloEn = Date.now()
      console.warn('[dictado] TinyASR no se pudo descargar:', (e as Error)?.message ?? e)
    } finally {
      bajando = false
    }
  }

  function arrancar(): Worker {
    if (hilo) return hilo
    const h = new Worker(HILO, { eval: true, workerData: rutas() })
    h.unref()
    h.on('message', (m: { id: number; texto?: string; error?: string }) => {
      const p = espera.get(m.id)
      espera.delete(m.id)
      if (m.error === undefined) p?.ok(m.texto ?? '')
      else p?.no(new Error(m.error))
    })
    h.on('error', (e) => hilo === h && parar(e instanceof Error ? e : new Error(String(e))))
    h.on('exit', () => hilo === h && parar())
    return (hilo = h)
  }

  /** Lo que se oye en un WAV de 16 kHz. null: que lo haga Whisper (otro idioma, aún sin descargar, un
   * fallo o que no oyó nada: una frase clara del equipo salió vacía, y el borrador solo se pide cuando hay voz). */
  async function borrador(ruta: string, idioma: string): Promise<string | null> {
    if (!IDIOMAS.has(idioma) || process.env.KYWAI_TINYASR === '0' || Date.now() - falloEn < RETRY_MS) return null
    if (!rutas().every((r) => existsSync(r))) {
      void preparar()
      return null
    }
    let plazo: NodeJS.Timeout | undefined
    try {
      const h = arrancar()
      clearTimeout(ocioso)
      ocioso = setTimeout(() => parar(), IDLE_MS)
      ocioso.unref()
      const id = siguiente++
      const oido = await new Promise<string>((ok, no) => {
        espera.set(id, { ok, no })
        plazo = setTimeout(() => no(new Error('no contestó a tiempo')), REPLY_MS)
        h.postMessage({ id, ruta, idioma })
      })
      return oido || null
    } catch (e) {
      falloEn = Date.now()
      parar()
      console.warn('[dictado] TinyASR falló, sigue Whisper:', (e as Error)?.message ?? e)
      return null
    } finally {
      clearTimeout(plazo)
    }
  }
  return { borrador, preparar, parar }
}
