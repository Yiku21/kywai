// OmniRoute (https://github.com/diegosouzapw/OmniRoute, MIT) en este equipo, para que Hermes trabaje con él sin tocar
// la terminal: kywai lo instala (`npm install -g omniroute`), le pone una contraseña segura al panel (nunca la de
// fábrica, CHANGEME), lo enciende en segundo plano (`omniroute serve`) cuando Hermes lo usa y lo apaga al cerrar
// kywai, pero solo si lo encendió kywai. Lo único que hay que hacer en su panel es conectar un proveedor (una
// suscripción o una clave): eso no tiene orden ni API documentada.
// En kywai cloud cada espacio tiene el suyo (viene en la imagen), para que Hermes funcione 24/7 aunque tu ordenador
// esté apagado: si el Hermes del espacio lo usa, está siempre encendido (y se vuelve a encender si se cae); si no, se
// enciende cuando hace falta y se apaga tras 20 minutos sin uso (omniRouteSpace.ts conecta
// tus suscripciones). El de tu ordenador también puede llegar al espacio por el puente (deviceBridge.ts), en otro puerto.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { plataforma } from './plataforma'
import { tr } from '@shared/i18n'
import type { AgentConfig, OmniRoutePrepared, OmniRouteState } from '@shared/types'
import { keys } from './keys'
import { installTool, refreshPath, sh } from './setup'
import { hermesHome, parseHermesConfig } from './hermesModels'
import { HERMES_ENDPOINT_NAMES } from './hermesEndpoint'
import { getConfig } from './config'

/** Su panel y su API (puerto de fábrica de OmniRoute). */
export const OMNIROUTE_PORT = 20128
export const OMNIROUTE_ORIGIN = `http://127.0.0.1:${OMNIROUTE_PORT}`
/** En kywai cloud: el relevo al OmniRoute de tu ordenador (omnirouteRelay.ts). El 20128 es el del propio espacio. */
export const OMNIROUTE_RELAY_PORT = 20129
const CLOUD = process.env.KYWAI_CLOUD === '1'
/**
 * En el espacio se apaga solo tras este rato sin uso (deja la memoria libre para lo demás), pero solo si el Hermes del
 * espacio no lo usa: entonces se queda encendido siempre (25 nov 2026).
 */
export const OMNIROUTE_IDLE_MS = 20 * 60_000
/** Si no arrancó, no se vuelve a intentar en cada vuelta (cada intento es un programa pesado que arranca). */
export const OMNIROUTE_RETRY_MS = 5 * 60_000
/** Dónde guarda kywai la contraseña del panel (cifrada, con las claves de los agentes). */
const PASSWORD_KEY = 'omniroute:panel'
const IS_WIN = process.platform === 'win32'

/** OmniRoute pide Node.js 22.22.2 o más nuevo dentro de la 22, o de la 24 a la 26 (su package.json, «engines»). */
export function nodeFitsOmniRoute(version: string): boolean {
  const m = /v?(\d+)\.(\d+)\.(\d+)/.exec(version)
  if (!m) return false
  const [maj, min, patch] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (maj === 22) return min > 22 || (min === 22 && patch >= 2)
  return maj >= 24 && maj < 27
}

/** Una contraseña larga y aleatoria para su panel (letras y números, fácil de copiar y pegar). */
export function newPanelPassword(bytes: Buffer = randomBytes(18)): string {
  return bytes.toString('base64url').replace(/[-_]/g, 'x')
}

/** ¿Hay algo escuchando en su puerto? Cualquier respuesta vale (también 401 si pide clave). */
export async function omniRouteResponds(doFetch: typeof fetch = fetch, timeoutMs = 2500): Promise<boolean> {
  try {
    await doFetch(`${OMNIROUTE_ORIGIN}/v1/models`, { signal: AbortSignal.timeout(timeoutMs) })
    return true
  } catch {
    return false
  }
}

/** La dirección es la de OmniRoute en este mismo equipo (no una de otro sitio que también se llame «omniroute»). */
export function isLocalOmniRoute(baseUrl: string | undefined): boolean {
  if (!baseUrl) return false
  try {
    const u = new URL(baseUrl)
    return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && (u.port || (u.protocol === 'https:' ? '443' : '80')) === String(OMNIROUTE_PORT)
  } catch {
    return false
  }
}

/** La dirección es la del relevo al OmniRoute de tu ordenador (solo en kywai cloud). */
export function isBridgedOmniRoute(baseUrl: string | undefined): boolean {
  if (!baseUrl) return false
  try {
    const u = new URL(baseUrl)
    return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && u.port === String(OMNIROUTE_RELAY_PORT)
  } catch {
    return false
  }
}

/**
 * kywai cloud, «Configura Hermes» → OmniRoute: Hermes usa SIEMPRE el OmniRoute del ESPACIO (viene en su imagen, siempre
 * encendido; se prepara y se enciende ahí, nunca en tu ordenador) y nunca el de tu PC (29 nov 2026). Sin dirección o
 * con cualquier «localhost» (también la del relevo al PC, 20129, de versiones anteriores) es el del espacio. Una dirección
 * pública (un OmniRoute tuyo en internet) se deja como está: null.
 */
export function cloudHermesOmniRoute(url: string): 'space' | null {
  const typed = url.trim()
  if (!typed) return 'space'
  try {
    const u = new URL(/^https?:\/\//i.test(typed) ? typed : 'http://' + typed)
    if (!['127.0.0.1', 'localhost', '[::1]', '0.0.0.0'].includes(u.hostname)) return null
    return u.port === String(OMNIROUTE_PORT) || u.port === String(OMNIROUTE_RELAY_PORT) ? 'space' : null
  } catch {
    return null
  }
}

/** Dirección de OmniRoute que tiene Hermes en su config.yaml (la que escribe «Configura Hermes»). */
export function hermesOmniRouteUrl(home = hermesHome()): string | undefined {
  try {
    return parseHermesConfig(readFileSync(join(home, 'config.yaml'), 'utf8')).named.get(HERMES_ENDPOINT_NAMES.omniroute)
  } catch {
    return undefined
  }
}

/**
 * kywai cloud: el Hermes del espacio está apuntado al OmniRoute de tu ordenador (el relevo 20129, o la dirección de antes
 * en un espacio que nunca preparó el suyo) y eso ya no se usa: Hermes pasa al del espacio (hermesSpaceFallback.ts).
 */
export function hermesNeedsSpaceOmniRoute(url: string | undefined = hermesOmniRouteUrl(), prepared = preparedByKywai(), cloud = CLOUD): boolean {
  return cloud && (isBridgedOmniRoute(url) || (!prepared && isLocalOmniRoute(url)))
}

/** Algún Hermes del equipo (encendido) trabaja con el OmniRoute de este equipo. */
export function teamUsesLocalOmniRoute(agents: AgentConfig[], url: string | undefined = hermesOmniRouteUrl()): boolean {
  return agents.some((a) => a.provider === 'hermes' && a.enabled && !a.isSubagent && a.modelProvider === HERMES_ENDPOINT_NAMES.omniroute) && isLocalOmniRoute(url)
}

// ---------- Lo que recuerda kywai ----------

function stateFile(): string {
  return join(plataforma().rutaDe('userData'), 'omniroute.json')
}

/** kywai lo preparó en este equipo (así, al prestar los modelos a la nube, también lo enciende él). */
export function preparedByKywai(): boolean {
  try {
    return (JSON.parse(readFileSync(stateFile(), 'utf8')) as { prepared?: unknown }).prepared === true
  } catch {
    return false
  }
}

export function markPrepared(): void {
  mkdirSync(dirname(stateFile()), { recursive: true })
  writeFileSync(stateFile(), JSON.stringify({ prepared: true }), { encoding: 'utf8', mode: 0o600 })
}

/** La contraseña del panel que puso kywai (null si OmniRoute ya tenía una tuya). */
export function panelPassword(): string | null {
  try {
    return keys().get(PASSWORD_KEY) || null
  } catch {
    return null
  }
}

// ---------- Encender y apagar ----------

/**
 * En el espacio: solo escucha dentro del contenedor y con la memoria contada (el plan Cloud tiene 2 GB para todo). Su
 * panel web está encendido (unos 36 MB más en reposo, medido con la 3.8.54) pero no se ve desde fuera: se abre desde la
 * app de escritorio por un túnel privado. Hasta la 1.53 iba sin panel (OMNIROUTE_HEADLESS).
 */
function spaceEnv(): Record<string, string> {
  return {
    OMNIROUTE_SERVER_HOST: '127.0.0.1',
    NODE_OPTIONS: '--max-old-space-size=512',
    // La «llave» con la que kywai maneja su API sin contraseña (omniRouteSpace.ts): propia de cada espacio.
    OMNIROUTE_CLI_SALT: spaceCliSalt()
  }
}

const SALT_KEY = 'omniroute:cli-salt'

/** El secreto de este espacio para la llave de la API de OmniRoute (se crea la primera vez y se guarda cifrado). */
export function spaceCliSalt(): string {
  const saved = keys().get(SALT_KEY)
  if (saved) return saved
  const salt = randomBytes(32).toString('hex')
  keys().set(SALT_KEY, salt)
  return salt
}

/** El OmniRoute que encendió kywai (el único que apaga al cerrar). */
let child: ChildProcess | null = null
let starting: Promise<boolean> | null = null

async function installed(): Promise<boolean> {
  return (await sh('omniroute --version', 20_000)).code === 0
}

function waitUntilUp(ms: number, doFetch: typeof fetch = fetch): Promise<boolean> {
  const until = Date.now() + ms
  return new Promise((resolve) => {
    const tick = async (): Promise<void> => {
      if (await omniRouteResponds(doFetch, 1500)) return resolve(true)
      if (!child || child.exitCode !== null || Date.now() > until) return resolve(false)
      setTimeout(() => void tick(), 1000)
    }
    void tick()
  })
}

/**
 * Lo enciende en segundo plano si no contesta ya (si lo abriste tú, se usa ese y no se toca). Sin ventana y sin abrir
 * el navegador; lo que dice va a omniroute.log, en la carpeta de datos de kywai. true si al final contesta.
 */
export function startOmniRoute(): Promise<boolean> {
  return (starting ??= (async () => {
    try {
      if (await omniRouteResponds()) return true
      if (!(await installed())) return false
      const log = join(plataforma().rutaDe('userData'), 'omniroute.log')
      mkdirSync(dirname(log), { recursive: true })
      const out = openSync(log, 'a')
      const password = panelPassword()
      try {
        child = spawn('omniroute', ['serve', '--no-open', '--no-tray', '--port', String(OMNIROUTE_PORT)], {
          // En su propio grupo de procesos: al apagarlo se va también el servidor que arranca por debajo.
          detached: !IS_WIN,
          shell: IS_WIN,
          windowsHide: true,
          stdio: ['ignore', out, out],
          // Solo cuenta mientras no tenga contraseña guardada: así nunca se queda con la de fábrica.
          env: { ...process.env, PORT: String(OMNIROUTE_PORT), ...(password ? { INITIAL_PASSWORD: password } : {}), ...(CLOUD ? spaceEnv() : {}) }
        })
      } finally {
        closeSync(out)
      }
      const mine = child
      mine.on('exit', () => {
        if (child === mine) child = null
      })
      mine.on('error', () => {
        if (child === mine) child = null
      })
      mine.unref()
      // La primera vez prepara su base de datos: puede tardar.
      return await waitUntilUp(60_000)
    } finally {
      starting = null
    }
  })())
}

/** Al cerrar kywai: lo apaga solo si lo encendió kywai (el que abriste tú sigue funcionando). */
export function stopOmniRoute(): void {
  const c = child
  child = null
  if (!c?.pid || c.exitCode !== null) return
  try {
    if (IS_WIN) spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).unref()
    else process.kill(-c.pid, 'SIGTERM')
  } catch {
    try {
      c.kill('SIGTERM')
    } catch {
      /* ya no estaba */
    }
  }
}

/** Quien lo mira o lo usa (el panel abierto) cuenta como uso: no se apaga por estar sin uso mientras tanto. */
export function touchOmniRoute(): void {
  lastUse = Date.now()
}

/**
 * Lo apaga y lo vuelve a encender (con el entorno de ahora). También el que dejó encendida una vuelta anterior de kywai,
 * que ya no es hijo de este proceso: se busca por su nombre, solo dentro de este espacio.
 */
export async function restartOmniRoute(): Promise<boolean> {
  stopOmniRoute()
  if (!IS_WIN) await sh("pkill -f '[o]mniroute serve'; pkill -f 'node_modules/[o]mniroute/'; true", 8000)
  const until = Date.now() + 15_000
  while (Date.now() < until && (await omniRouteResponds(fetch, 800))) await new Promise((r) => setTimeout(r, 500))
  return startOmniRoute()
}

// ---------- En el espacio: siempre encendido si Hermes lo usa; si no, a demanda ----------

let lastUse = 0
let inUse = 0
let lastFailedStart = 0
let idleTimer: ReturnType<typeof setInterval> | null = null

/** ¿Toca apagarlo? Solo si lo encendió kywai, nadie lo está usando y lleva el rato de OMNIROUTE_IDLE_MS sin uso. */
export function idleExpired(now: number, last: number, busy: number, mine: boolean, idleMs = OMNIROUTE_IDLE_MS): boolean {
  return mine && busy === 0 && now - last >= idleMs
}

/**
 * Lo que toca en cada vuelta (cada minuto) en el espacio. Si el Hermes del espacio usa este OmniRoute, nunca se apaga y,
 * si no contesta, se enciende (sin reintentar antes de OMNIROUTE_RETRY_MS tras un arranque fallido). Si no lo usa, se
 * apaga tras OMNIROUTE_IDLE_MS sin uso, como antes.
 */
export function spaceOmniRouteStep(o: { now: number; lastUse: number; busy: number; mine: boolean; hermesUsesIt: boolean; up: boolean; lastFailedStart: number }): 'start' | 'stop' | null {
  if (o.hermesUsesIt) return o.up || o.now - o.lastFailedStart < OMNIROUTE_RETRY_MS ? null : 'start'
  return idleExpired(o.now, o.lastUse, o.busy, o.mine) ? 'stop' : null
}

function hermesUsesSpaceOmniRoute(): boolean {
  try {
    return teamUsesLocalOmniRoute(getConfig().agents)
  } catch {
    return false
  }
}

let ticking = false
async function spaceTick(): Promise<void> {
  if (ticking || starting) return
  ticking = true
  try {
    const hermesUsesIt = hermesUsesSpaceOmniRoute()
    const up = hermesUsesIt ? await omniRouteResponds() : startedByKywai()
    const step = spaceOmniRouteStep({ now: Date.now(), lastUse, busy: inUse + viewers, mine: startedByKywai(), hermesUsesIt, up, lastFailedStart })
    if (step === 'stop') stopOmniRoute()
    if (step === 'start') {
      if (await startOmniRoute().catch(() => false)) console.log('[omniroute] encendido de nuevo: el Hermes del espacio lo usa')
      else lastFailedStart = Date.now()
    }
  } finally {
    ticking = false
  }
}

/**
 * kywai cloud: cada minuto mira el OmniRoute del espacio (siempre encendido si Hermes lo usa, apagado sin uso si no).
 * En tu equipo sigue como siempre, encendido mientras kywai esté abierto.
 */
function watchIdle(): void {
  if (!CLOUD || idleTimer) return
  idleTimer = setInterval(() => void spaceTick(), 60_000)
  idleTimer.unref?.()
}

/**
 * kywai cloud, al arrancar el espacio: si su Hermes usa el OmniRoute del espacio, se enciende ya (sin esperar a que
 * alguien abra kywai o escriba) y desde entonces se vigila cada minuto para que no se quede apagado.
 */
export function keepSpaceOmniRouteOn(): void {
  if (!CLOUD) return
  watchIdle()
  void spaceTick()
}

export async function withOmniRoute<T>(work: () => Promise<T>): Promise<T> {
  inUse++
  lastUse = Date.now()
  watchIdle()
  try {
    return await work()
  } finally {
    inUse--
    lastUse = Date.now()
  }
}

/** Pantallas de kywai abiertas ahora mismo en el espacio (la web conectada). */
let viewers = 0

/**
 * Se abre kywai en el navegador (kywai cloud): OmniRoute se despierta ya, en segundo plano, y no se apaga mientras
 * haya alguna pantalla abierta. Arrancarlo en frío tras un rato apagado llevaba de 5 a 48 s (medido el 23 nov con
 * 2 CPU, como un espacio): si eso pasaba al escribir, Hermes tardaba un minuto en contestar «hola». Así, cuando
 * escribes, ya está despierto. Al cerrar la última pantalla vuelve a contar el rato sin uso (OMNIROUTE_IDLE_MS).
 * Devuelve la función que la cierra.
 */
export function omniRouteViewerOpened(teamUsesIt: () => boolean = () => teamUsesLocalOmniRoute(getConfig().agents)): () => void {
  if (!CLOUD) return () => undefined
  viewers++
  lastUse = Date.now()
  watchIdle()
  try {
    if (teamUsesIt()) void ensureOmniRouteForHermes().catch(() => null)
  } catch {
    /* sin configuración aún: ya lo encenderá Hermes al trabajar */
  }
  let open = true
  return () => {
    if (!open) return
    open = false
    viewers = Math.max(0, viewers - 1)
    lastUse = Date.now()
  }
}

/** Cuántas pantallas de kywai hay abiertas (para las pruebas y el panel). */
export const omniRouteViewers = (): number => viewers

/** Está encendido y lo encendió kywai. */
export function startedByKywai(): boolean {
  return !!child && child.exitCode === null
}

/** Lo que se le dice a Hermes (y a ti) si en kywai cloud sigue apuntando al OmniRoute de tu equipo. */
export const OMNIROUTE_BRIDGE_OFF = 'Hermes apuntaba al OmniRoute de tu equipo y en kywai cloud solo usa el de tu espacio: conecta tu Claude o tu ChatGPT en Mi cuenta'

/**
 * Antes de que Hermes trabaje con OmniRoute: si es el de este equipo (o el del espacio, en kywai cloud) y está apagado,
 * se enciende (una vez). El de tu ordenador, que llega por el puente, no se puede encender desde aquí: solo saber si
 * está. null si puede trabajar; si no, el motivo.
 */
export async function ensureOmniRouteForHermes(url: string | undefined = hermesOmniRouteUrl()): Promise<string | null> {
  if (CLOUD && isBridgedOmniRoute(url)) return tr(OMNIROUTE_BRIDGE_OFF)
  if (!isLocalOmniRoute(url ?? `${OMNIROUTE_ORIGIN}/v1`)) return null
  if (await omniRouteResponds()) return null
  if (await startOmniRoute()) return null
  return tr('OmniRoute no está encendido y kywai no pudo encenderlo: ábrelo en «Configura Hermes» → OmniRoute')
}

// ---------- Instalar y preparar ----------

export async function omniRouteState(): Promise<OmniRouteState> {
  const [isInstalled, running] = await Promise.all([installed(), omniRouteResponds()])
  const password = panelPassword()
  return { installed: isInstalled, running, startedByKywai: startedByKywai(), panelUrl: `${OMNIROUTE_ORIGIN}/`, ...(password ? { password } : {}) }
}

/**
 * «Instalar y preparar OmniRoute»: lo instala si falta (con Node.js de la versión que pide), le pone una contraseña
 * segura al panel si aún no tiene ninguna y lo enciende. Lo siguiente es conectar un proveedor en su panel.
 */
export async function prepareOmniRoute(): Promise<OmniRoutePrepared> {
  await refreshPath()
  const node = await sh('node --version', 10_000)
  if (node.code !== 0) return { ok: false, message: tr('Primero instala Node.js') }
  const version = node.out.trim().split(/\r?\n/).pop() ?? ''
  if (!nodeFitsOmniRoute(version)) return { ok: false, message: tr('OmniRoute necesita Node.js 22.22 o 24 (este equipo tiene {version}): actualiza Node.js desde nodejs.org y vuelve a probar', { version }) }
  if (!(await installed())) {
    const r = await installTool('omniroute')
    if (!r.ok) return r
  }
  // La contraseña del panel: si OmniRoute aún no tiene ninguna, `omniroute setup` guarda la de INITIAL_PASSWORD (si ya
  // tenía una tuya, la deja y no dice nada). Así el panel nunca se queda con CHANGEME.
  if (!panelPassword()) {
    const password = newPanelPassword()
    const r = await sh('omniroute setup --non-interactive', 120_000, undefined, undefined, { env: { INITIAL_PASSWORD: password }, unsetEnv: [] })
    if (r.code === 0 && /admin password configured/i.test(r.out)) keys().set(PASSWORD_KEY, password)
  }
  markPrepared()
  const up = await startOmniRoute()
  const state = await omniRouteState()
  if (!up) return { ok: false, message: tr('OmniRoute está instalado, pero no arrancó. Mira omniroute.log en la carpeta de datos de kywai.'), state }
  return { ok: true, message: tr('OmniRoute está listo'), state }
}
