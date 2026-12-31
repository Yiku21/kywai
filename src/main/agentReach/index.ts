// Agent Reach (https://github.com/Panniantong/Agent-Reach, MIT): que los agentes busquen y lean en 14 sitios (Reddit, YouTube,
// GitHub, X, LinkedIn…) con una sola orden, «kywai-reach», que siempre contesta en JSON (31 dic 2026, pedido por el equipo).
//   · Se instala solo, en segundo plano y en su carpeta, en versión fija y comprobando su huella. No toca un Agent Reach que
//     tenga la persona. Se apaga con KYWAI_NO_AGENT_REACH=1.
//   · Los agentes nunca llaman al programa directamente: pasan por kywai_reach.py, que quita lo que choca con las reglas de
//     kywai (el navegador disfrazado, copiar la sesión del Chrome de la persona, instalar por su cuenta). Ahí está explicado.
//   · Las webs con cuenta las activa la persona en Ajustes → Conectores → Fuentes de internet: entra ella, en una ventana aparte.
//   · No hay que usar nunca el paquete «agent-reach» de PyPI: es de otra gente.
// Para subir de versión: REACH_VERSION, REACH_SHA256 y REACH_FECHA a la vez, y repasar que lo que cambia kywai_reach.py sigue ahí.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, promises as fsp, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { canalReach, type AccionReach, type EstadoCanal, type EstadoReach } from '@shared/agentReach'
import { tr } from '@shared/i18n'
import { runJob } from '../longJob'
import { obscuraEnv } from '../obscura'
import { refreshPath } from '../setup'
import { ensureUv } from '../voice'
import LANZADOR from './kywai_reach.py?raw'

export const REACH_VERSION = '1.6.3'
export const REACH_SHA256 = '6a6753a511f53756d61d197d93e77b385d49979e9dbca44f2c76257754ccf12f'
/** Sus piezas, tal como estaban ese día: una librería publicada después no entra sin probar. */
export const REACH_FECHA = '2026-12-30'
const URL_ZIP = `https://github.com/Panniantong/Agent-Reach/releases/download/v${REACH_VERSION}/agent-reach.zip`

const IS_WIN = process.platform === 'win32'
const DIA = 24 * 60 * 60_000
const enLaNube = (): boolean => process.env['KYWAI_CLOUD'] === '1'
export const casaReach = (home = homedir()): string => join(home, '.local', 'share', 'kywai', 'agent-reach')
const python = (): string => join(casaReach(), REACH_VERSION, ...(IS_WIN ? ['Scripts', 'python.exe'] : ['bin', 'python']))
const lanzador = (): string => join(casaReach(), 'kywai_reach.py')
export const reachInstalado = (): boolean => existsSync(join(casaReach(), REACH_VERSION, 'listo'))

/** Además de lo básico, lo que hace falta para encontrar Chrome y abrir una ventana. Ninguna clave. */
const DE_VENTANA = ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMDATA', 'COMSPEC', 'PATHEXT', 'SYSTEMDRIVE', 'USER', 'USERNAME', 'LOGNAME', 'DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS']
export function entornoReach(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return { ...obscuraEnv(env), ...Object.fromEntries(Object.entries(env).filter(([k]) => DE_VENTANA.includes(k.toUpperCase()))), KYWAI_AGENT_REACH: '1' }
}

/** La orden «kywai-reach» en ~/.local/bin. Con la ruta relativa: un nombre de usuario con acentos o espacios no la rompe. */
export function ordenes(windows = IS_WIN): Array<[string, string]> {
  const sh = `#!/bin/sh\nd="$(dirname "$0")/../share/kywai/agent-reach"\nexec "$d/${REACH_VERSION}/${windows ? 'Scripts/python.exe' : 'bin/python'}" -I "$d/kywai_reach.py" "$@"\n`
  const cmd = `@"%~dp0..\\share\\kywai\\agent-reach\\${REACH_VERSION}\\Scripts\\python.exe" -I "%~dp0..\\share\\kywai\\agent-reach\\kywai_reach.py" %*\r\n`
  return windows ? [['kywai-reach', sh], ['kywai-reach.cmd', cmd]] : [['kywai-reach', sh]]
}

const alDia = (ruta: string, texto: string): void => {
  let antes = ''
  try {
    antes = readFileSync(ruta, 'utf8')
  } catch {
    // No estaba.
  }
  if (antes !== texto) writeFileSync(ruta, texto, 'utf8')
}

/** El lanzador y la orden, por si esta versión de kywai los cambió. */
function ponerOrdenes(): void {
  alDia(lanzador(), LANZADOR)
  const bin = join(homedir(), '.local', 'bin')
  mkdirSync(bin, { recursive: true })
  for (const [nombre, texto] of ordenes()) {
    alDia(join(bin, nombre), texto)
    if (!IS_WIN) chmodSync(join(bin, nombre), 0o755)
  }
}

async function instalar(): Promise<void> {
  const dir = join(casaReach(), REACH_VERSION)
  mkdirSync(casaReach(), { recursive: true })
  const r = await fetch(URL_ZIP, { signal: AbortSignal.timeout(5 * 60_000) })
  if (!r.ok) throw new Error(`Agent Reach: HTTP ${r.status}`)
  const datos = Buffer.from(await r.arrayBuffer())
  if (createHash('sha256').update(datos).digest('hex') !== REACH_SHA256) throw new Error(tr('La descarga de Agent Reach no coincide con su huella'))
  await ensureUv()
  const zip = join(casaReach(), 'agent-reach.zip')
  await fsp.writeFile(zip, datos)
  try {
    await fsp.rm(dir, { recursive: true, force: true, maxRetries: 3 })
    for (const args of [
      ['venv', '--quiet', '--python', '3.12', dir],
      ['pip', 'install', '--quiet', '--python', python(), '--exclude-newer', REACH_FECHA, zip]
    ]) {
      const paso = await runJob('uv', args, { env: obscuraEnv(), timeoutMs: 10 * 60_000, label: 'Agent Reach: instalar' })
      if (paso.code !== 0) throw new Error(paso.out.trim().split('\n').pop()?.slice(0, 300) || paso.cut || String(paso.code))
    }
  } finally {
    await fsp.rm(zip, { force: true })
  }
  ponerOrdenes()
  writeFileSync(join(dir, 'listo'), '')
  // Las versiones de antes ya no sirven; «datos» (los canales activados y sus sesiones) se queda.
  for (const x of await fsp.readdir(casaReach())) if (/^\d+\.\d+\.\d+$/.test(x) && x !== REACH_VERSION) await fsp.rm(join(casaReach(), x), { recursive: true, force: true }).catch(() => undefined)
  await refreshPath()
}

interface Fallo {
  code: string
  message: string
}
interface Respuesta {
  ok: boolean
  result?: { channels?: Array<{ channel: string; status: string }> } | null
  /** Solo «check»: una por cada cosa probada. */
  results?: Array<{ error?: Fallo | null }>
  error?: Fallo | null
}

/** Una orden de kywai_reach.py con los permisos de la persona. `entrada`: por ahí va la clave, nunca como argumento. */
function pedir(args: string[], minutos: number, entrada?: string): Promise<Respuesta> {
  return new Promise((resolve, reject) => {
    const hijo = execFile(python(), ['-I', lanzador(), ...args], { env: entornoReach(), timeout: minutos * 60_000, maxBuffer: 8_000_000, windowsHide: true, encoding: 'utf8' }, (err, out) => {
      const linea = out.trim().split('\n').pop() ?? ''
      try {
        resolve(JSON.parse(linea) as Respuesta)
      } catch {
        reject(err ?? new Error(linea.slice(0, 300)))
      }
    })
    hijo.stdin?.on('error', () => undefined)
    hijo.stdin?.end(entrada ?? '')
  })
}

const ESTADOS: Record<string, EstadoCanal> = {
  not_added: 'apagada',
  unverified: 'activada',
  search_ready: 'funciona',
  ready: 'funciona',
  needs_login: 'entrar',
  cooldown: 'espera',
  needs_setup: 'falta'
}
export const estadoDe = (status: string): EstadoCanal => ESTADOS[status] ?? 'falla'

/** El motivo, en palabras de la persona (los del programa están en inglés). */
export function motivo(e: Fallo | null | undefined): string {
  if (e && /Chrome is not installed/.test(e.message)) return tr('Hace falta Google Chrome en este equipo. Instálalo y vuelve a intentarlo.')
  if (e && /waiting for the OpenCLI extension/.test(e.message)) return tr('Falta pulsar «Añadir a Chrome» en la ventana que se abrió. Hazlo y vuelve a intentarlo.')
  switch (e?.code) {
    case 'NEED_LOGIN':
      return tr('Aún no has entrado en esa web. Pulsa «Entrar» y termina en la ventana que se abre.')
    case 'PLATFORM_BLOCKED':
      return tr('La web pide una comprobación o ha bloqueado el acceso. Resuélvelo tú en su ventana; kywai no lo salta.')
    case 'RATE_LIMITED':
      return tr('La web pide ir más despacio. Prueba dentro de una hora.')
    case 'TIMEOUT':
      return tr('La web tardó demasiado en contestar. Prueba otra vez en un rato.')
  }
  return tr('No se pudo: {motivo}', { motivo: (e?.message ?? '—').slice(0, 200) })
}

let trabajo: EstadoReach['trabajo'] = null
let error: string | undefined
let canales: Record<string, EstadoCanal> = {}
let instalando: Promise<void> | null = null

async function leerCanales(): Promise<void> {
  const r = await pedir(['doctor'], 1)
  canales = Object.fromEntries((r.result?.channels ?? []).filter((c) => canalReach(c.channel)).map((c) => [c.channel, estadoDe(c.status)]))
}

const hayClave = (): boolean => {
  try {
    return /^groq_api_key:\s*\S/m.test(readFileSync(join(casaReach(), 'datos', '.agent-reach', 'config.yaml'), 'utf8'))
  } catch {
    return false
  }
}

/** Mientras se hace algo no se vuelve a preguntar al programa: la pantalla mira cada dos segundos. */
export async function reachEstado(): Promise<EstadoReach> {
  if (!trabajo && reachInstalado()) await leerCanales().catch((e: unknown) => (error ??= (e as Error).message))
  return { instalado: reachInstalado(), nube: enLaNube(), canales, trabajo, clave: hayClave(), error }
}

/** Empieza un trabajo y vuelve enseguida: entrar en una web o instalar puede tardar minutos. */
async function empezar(t: NonNullable<EstadoReach['trabajo']>, hacer: () => Promise<void>): Promise<EstadoReach> {
  if (trabajo) throw new Error(tr('Espera a que termine lo anterior'))
  trabajo = t
  error = undefined
  void (async () => {
    try {
      await preparado()
      await hacer()
    } catch (e) {
      error = (e as Error).message
    }
    await leerCanales().catch(() => undefined)
    trabajo = null
  })()
  return reachEstado()
}

const exigir = async (args: string[], minutos: number, entrada?: string): Promise<void> => {
  const r = await pedir(args, minutos, entrada)
  if (!r.ok) throw new Error(motivo(r.error))
}

function preparado(): Promise<void> {
  if (reachInstalado()) return Promise.resolve()
  instalando ??= instalar().finally(() => (instalando = null))
  return instalando
}

export async function reachAccion(id: unknown, accion: unknown): Promise<EstadoReach> {
  const canal = canalReach(id)
  if (!canal || !['activar', 'entrar', 'comprobar', 'quitar'].includes(accion as string)) throw new Error(tr('Datos no válidos'))
  if (enLaNube() && canal.tipo === 'cuenta') throw new Error(tr('Las webs con cuenta se activan en la app de tu equipo: en kywai Cloud no hay ventana donde entrar.'))
  if (accion === 'entrar' && canal.tipo !== 'cuenta') throw new Error(tr('Datos no válidos'))
  return empezar({ canal: canal.id, accion: accion as AccionReach }, async () => {
    if (accion === 'quitar') return exigir(['remove', canal.id], 5)
    // En Windows espera hasta tres minutos a que la persona añada la extensión.
    if (accion === 'entrar') return exigir(['login', canal.id], 12)
    if (accion === 'activar') return exigir(['add', canal.id], 12)
    if (canal.pasar) await exigir(['login', canal.id, '--sync'], 3)
    const r = await pedir(['check', canal.id, '--search', '--timeout', '90'], 5)
    if (!r.ok) throw new Error(motivo(r.results?.find((x) => x.error)?.error ?? r.error))
  })
}

/** La clave gratis de Groq: pasa a texto los vídeos sin subtítulos y los podcasts. Se guarda en este equipo, solo para esto. */
export async function reachClave(clave: unknown): Promise<EstadoReach> {
  const v = typeof clave === 'string' ? clave.trim() : ''
  if (!/^gsk_[\w-]{20,200}$/.test(v)) throw new Error(tr('Eso no parece una clave de Groq: empiezan por «gsk_».'))
  return empezar({ canal: 'xiaoyuzhou', accion: 'clave' }, async () => {
    await exigir(['configure', 'groq-key', '--stdin'], 1, v)
    await exigir(['add', 'xiaoyuzhou'], 10)
    await exigir(['add', 'youtube'], 10)
  })
}

/** Lo instala si falta (como mucho un intento al día si falla) y deja la orden al día. Va también en kywai Cloud. */
export async function autoInstallReach(env: NodeJS.ProcessEnv = process.env, now = Date.now()): Promise<boolean> {
  if (env['KYWAI_NO_AGENT_REACH'] === '1') return false
  if (reachInstalado()) {
    ponerOrdenes()
    return true
  }
  if (trabajo) return false
  const marca = join(casaReach(), '.instalacion-automatica.json')
  try {
    if (now - (JSON.parse(readFileSync(marca, 'utf8')) as { at: number }).at < DIA) return false
  } catch {
    // Primera vez.
  }
  mkdirSync(casaReach(), { recursive: true })
  writeFileSync(marca, JSON.stringify({ at: now }))
  await empezar({ canal: '', accion: 'instalar' }, async () => {
    // Bilibili busca con un programa suyo, que también va sin cuenta. Si no se deja instalar, lo demás funciona igual.
    await pedir(['add', 'bilibili'], 10).catch(() => undefined)
  })
  await instalando?.catch(() => undefined)
  if (!reachInstalado()) console.warn('[cowork] no se pudo instalar Agent Reach:', error)
  return reachInstalado()
}
