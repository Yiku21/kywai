// MinerU (https://github.com/opendatalab/MinerU): convierte PDF, escaneos, Word, Excel y PowerPoint en texto ordenado, con sus
// tablas, en el propio equipo y sin cuota. Es el lector por defecto de los documentos de «Investigación» (31 dic 2026).
//   · Se instala solo la primera vez que hace falta (no va en el instalador: pesa más de 500 MB), en su carpeta y en versión
//     fija. En kywai Cloud viene ya puesto en la imagen (KYWAI_MINERU, nube/docker/instalar-mineru.sh).
//   · Corre sin las claves del entorno y sin enviar datos de uso. Solo sale a internet a bajar sus modelos (de Hugging Face).
//   · Su licencia (Apache 2.0 con condiciones) obliga a decir a la vista que se usa cuando se ofrece en línea: la guía lo dice
//     («Leído con MinerU») y está en THIRD-PARTY-NOTICES.md. No quitar ninguna de las dos.
import { existsSync, mkdirSync, promises as fsp, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { runJob, type JobOut } from '../longJob'
import { obscuraEnv } from '../obscura'
import { usableMemory } from '../usableMemory'
import { ensureUv } from '../voice'
import GUION from './documento.py?raw'

/** La versión probada con kywai. La lee también nube/docker/instalar-mineru.sh. */
export const MINERU_VERSION = '4.5.8'
/** Sus piezas, tal como estaban ese día: una librería publicada después no entra sin probar. */
export const MINERU_FECHA = '2026-12-31'

const IS_WIN = process.platform === 'win32'
const GB = 1024 ** 3
/** Con menos memoria, los escaneos van con los modelos ligeros (un espacio de la nube tiene 2 GB para todo). */
const MEMORIA_PARA_TODO = 6 * GB
const DISCO_QUE_PIDE = 4 * GB
export const MAX_PAGINAS = 600
export const MAX_ESCANEADAS = 120

export type Fase = 'preparar' | 'bajar' | 'leer' | 'escaneo'
export interface Avance {
  fase: Fase
  hecho?: number
  total?: number
}
export interface PaginaLeida {
  n: number
  texto: string
}
export interface LeidoConMineru {
  paginas: PaginaLeida[]
  total: number
  /** Páginas que no se pudieron leer. */
  sinLeer: number[]
  motivo?: string
}

const deLaNube = (): string => process.env['KYWAI_MINERU'] ?? ''
const casa = (): string => join(homedir(), '.local', 'share', 'kywai', 'mineru')
const python = (dir: string): string => join(dir, 'venv', ...(IS_WIN ? ['Scripts', 'python.exe'] : ['bin', 'python']))

/** Su entorno: solo lo que necesita un programa, nada de claves. */
export function entornoMineru(enLaNube = !!deLaNube()): NodeJS.ProcessEnv {
  return {
    ...obscuraEnv(),
    PYTHONUTF8: '1',
    PYTHONIOENCODING: 'utf-8',
    MINERU_HOME: join(casa(), 'datos'),
    MINERU_MODEL_BASE_DIR: join(casa(), enLaNube ? 'modelos-nube' : 'modelos'),
    MINERU_MODEL_SOURCE: enLaNube ? 'local' : 'huggingface',
    MINERU_TELEMETRY_DISABLED: '1',
    MINERU_MAX_CONCURRENT_WINDOWS: '1',
    HF_HOME: join(casa(), 'hf'),
    HF_HUB_DISABLE_TELEMETRY: '1',
    DO_NOT_TRACK: '1'
  }
}

/** En la nube los modelos son de solo lectura y MinerU escribe al lado de ellos: carpeta propia, con enlaces a los de todos. */
async function enlazarModelos(dir: string): Promise<void> {
  const mios = join(casa(), 'modelos-nube')
  mkdirSync(mios, { recursive: true })
  for (const x of await fsp.readdir(join(dir, 'modelos'))) {
    await fsp.symlink(join(dir, 'modelos', x), join(mios, x)).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'EEXIST') throw e
    })
  }
}

/** Lo último que dijo, sin los avisos nuestros: el motivo de un fallo. */
const ultima = (r: JobOut): string => r.out.split('\n').filter((l) => l.trim() && !l.startsWith('KYWAI ')).pop()?.trim().slice(0, 300) ?? ''

let instalando: Promise<string> | null = null

/** La carpeta de MinerU, instalándolo si falta. */
async function preparar(alEmpezar: () => void): Promise<string> {
  const nube = deLaNube()
  if (nube) {
    await enlazarModelos(nube)
    return nube
  }
  const dir = join(casa(), MINERU_VERSION)
  if (existsSync(join(dir, 'listo'))) return dir
  alEmpezar()
  // Dos guías a la vez comparten la misma instalación; por eso parar una no la corta.
  instalando ??= instalar(dir).finally(() => (instalando = null))
  return instalando
}

async function instalar(dir: string): Promise<string> {
  // Para el Mac con Intel ya no se publican las piezas que necesita.
  if (process.platform === 'darwin' && process.arch === 'x64') throw new Error('MinerU no funciona en Mac con Intel')
  mkdirSync(casa(), { recursive: true })
  const { bavail, bsize } = await fsp.statfs(casa())
  if (bavail * bsize < DISCO_QUE_PIDE) throw new Error('MinerU necesita 4 GB libres en el disco')
  await ensureUv()
  await fsp.rm(dir, { recursive: true, force: true, maxRetries: 3 })
  const uv = async (args: string[], minutos: number): Promise<void> => {
    const r = await runJob('uv', args, { env: obscuraEnv(), timeoutMs: minutos * 60_000, label: 'MinerU: instalar' })
    if (r.code !== 0) throw new Error(`No se pudo instalar MinerU: ${ultima(r) || r.cut || r.code}`)
  }
  await uv(['venv', '--quiet', '--python', '3.12', join(dir, 'venv')], 10)
  await uv(['pip', 'install', '--quiet', '--python', python(dir), '--exclude-newer', MINERU_FECHA, `mineru==${MINERU_VERSION}`], 40)
  writeFileSync(join(dir, 'listo'), '')
  // Las versiones de antes ya no sirven; los modelos se quedan.
  for (const x of await fsp.readdir(casa())) if (/^\d+\.\d+\.\d+$/.test(x) && x !== MINERU_VERSION) await fsp.rm(join(casa(), x), { recursive: true, force: true }).catch(() => undefined)
  return dir
}

/** De uno en uno: cada lectura puede ocupar un par de gigas de memoria. */
let turno: Promise<unknown> = Promise.resolve()

/** Lee el documento por páginas. `trabajo`: una carpeta suya, para el guion y el resultado. */
export async function leerConMineru(archivo: string, trabajo: string, signal: AbortSignal, avance: (a: Avance) => void): Promise<LeidoConMineru> {
  // «Parar» no corta la instalación (puede servir a otra guía), pero deja de esperarla.
  const parado = new Promise<never>((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }))
  parado.catch(() => undefined)
  const dir = await Promise.race([preparar(() => avance({ fase: 'preparar' })), parado])
  const mio = turno.then(() => leer(dir, archivo, trabajo, signal, avance))
  turno = mio.catch(() => undefined)
  return mio
}

async function leer(dir: string, archivo: string, trabajo: string, signal: AbortSignal, avance: (a: Avance) => void): Promise<LeidoConMineru> {
  signal.throwIfAborted()
  mkdirSync(trabajo, { recursive: true })
  const guion = join(trabajo, 'documento.py')
  const salida = join(trabajo, 'documento.json')
  writeFileSync(guion, GUION, 'utf8')
  await fsp.rm(salida, { force: true })
  const modo = usableMemory() < MEMORIA_PARA_TODO ? 'flash' : 'basic'
  const r = await runJob(python(dir), ['-I', guion, archivo, salida, modo, String(MAX_PAGINAS), String(MAX_ESCANEADAS)], {
    env: entornoMineru(),
    signal,
    timeoutMs: 60 * 60_000,
    // La primera vez con un escaneo baja los modelos (unos 430 MB) y puede estar un rato sin decir nada.
    idleMs: 20 * 60_000,
    label: 'MinerU: leer un documento',
    onLine: (l) => {
      const a = leerAviso(l)
      if (a) avance(a)
    }
  })
  signal.throwIfAborted()
  if (r.code !== 0 || !existsSync(salida)) throw new Error(ultima(r) || r.cut || 'MinerU no pudo leer el documento')
  return JSON.parse(await fsp.readFile(salida, 'utf8')) as LeidoConMineru
}

/** Una línea «KYWAI {…}» del guion. */
export function leerAviso(linea: string): Avance | null {
  if (!linea.startsWith('KYWAI ')) return null
  try {
    const x = JSON.parse(linea.slice(6)) as Avance
    return x.fase === 'leer' || x.fase === 'escaneo' ? x : null
  } catch {
    return null
  }
}
