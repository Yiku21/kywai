// kywai con tu espacio de kywai Cloud abierto en la ventana: este PC se conecta solo con
// el espacio para que el Agente kywai use su ratón, teclado y pantalla («Manos libres», 16 dic 2026: «que lo haga
// y ya», como Skydive y Freefall).
//
// Cómo se enlaza: al pulsar la mano, la página de tu espacio pide un pase de un solo uso (equipoPase en la nube) y se lo
// da a la ventana de Rust, que lo pasa aquí (equipoEnlazar, solo desde la ventana de este equipo). Con el pase se
// empareja este PC con el espacio (como la mudanza) y su llave se guarda en `puente-nube.json` (solo legible por ti).
// Solo vale para el espacio que esta app tiene puesto («Usar kywai Cloud en esta app»): en Mac y Linux la ventana recibe
// también las direcciones que piden los marcos de dentro (un HTML en vista previa, el panel de un mod), así que la petición
// puede no venir de tu espacio. Sin esto, uno de esos marcos podía enlazar el equipo con el espacio de otra persona.
//
// «Usar los modelos de este ordenador» (29 dic 2026: el modelo corre en el ordenador de la persona y el resto de
// agentes, en su cuenta de la nube): se enlaza igual y se apunta `modelos: true`. Con la nube en la ventana este equipo
// está en reposo (reposo.ts) y no se usa nada suyo; esto es la excepción, y solo la enciende la persona. Solo se presta
// mientras esta app tenga abierto ese espacio: al volver a «Este equipo» se deja de prestar.
//
// Desde entonces, el puente (bridgeClient.ts) se conecta solo cada vez que arranca kywai.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { join } from 'node:path'
import { app } from './sistema'
import { BridgeClient } from './bridgeClient'
import { CLOUD_SPACE_DOMAIN, cloudSpaceOrigin } from './clientConfig'
import { LMSTUDIO_URL } from './agents/lmstudio'
import { OLLAMA_URL } from './agents/ollama'
import { colibriUrl } from './agents/colibri'
import { computerAvailable, runComputer } from './computerControl'
import { detectHardware } from './hardware'
import { esMotorLocal, motorInstalado, prepararMotor } from './motorLocal'
import { NUBE_CLIENTE_FILE, readSavedOrigin } from './nubeCliente'
import { lang, tr } from '@shared/i18n'
import type { BridgeEngine } from '@shared/localEngines'

export const PUENTE_FILE = 'puente-nube.json'
const PASS_RE = /^[A-Za-z0-9_-]{20,128}$/

export interface PuenteGuardado {
  origin: string
  token: string
  deviceId?: string
  /** La persona encendió «Usar los modelos de este ordenador» para ese espacio. */
  modelos?: boolean
}

/** Lo guardado, si es un espacio de kywai Cloud con su llave. */
export function readPuente(text: string | null, domain = CLOUD_SPACE_DOMAIN): PuenteGuardado | null {
  if (!text) return null
  try {
    const d = JSON.parse(text) as Record<string, unknown>
    const origin = cloudSpaceOrigin(d.origin, domain)
    if (!origin || typeof d.token !== 'string' || !d.token) return null
    return { origin, token: d.token, ...(typeof d.deviceId === 'string' ? { deviceId: d.deviceId } : {}), ...(d.modelos === true ? { modelos: true } : {}) }
  } catch {
    return null
  }
}

function domain(): string {
  return process.env['KYWAI_CLOUD_DOMAIN'] || CLOUD_SPACE_DOMAIN
}

const file = (): string => join(app.getPath('userData'), PUENTE_FILE)

function saved(): PuenteGuardado | null {
  try {
    return readPuente(readFileSync(file(), 'utf8'), domain())
  } catch {
    return null
  }
}

const nombreDelEquipo = (): string => hostname().replace(/\.local$/i, '').slice(0, 60) || 'kywai'

/** El espacio que esta app abre en su ventana, si lo hay (solo lo pone quien inicia sesión en la app). */
export function espacioDeLaApp(): string | null {
  try {
    return readSavedOrigin(readFileSync(join(app.getPath('userData'), NUBE_CLIENTE_FILE), 'utf8'), domain())
  } catch {
    return null
  }
}

function guardar(p: PuenteGuardado): void {
  writeFileSync(file(), JSON.stringify(p), { encoding: 'utf8', mode: 0o600 })
}

/** ¿Se prestan ahora los modelos? Solo si se encendió y esta app sigue abriendo ese mismo espacio. */
export function prestaModelos(p: PuenteGuardado | null, espacio: string | null): boolean {
  return p?.modelos === true && p.origin === espacio
}

const prestando = (): boolean => prestaModelos(saved(), espacioDeLaApp())

/** Dónde está cada programa de modelos en este equipo ('' si no se presta: el OmniRoute de aquí se queda aquí). */
function engineUrl(engine: BridgeEngine): string {
  if (engine === 'ollama') return OLLAMA_URL
  if (engine === 'lmstudio') return LMSTUDIO_URL
  return engine === 'colibri' ? colibriUrl() : ''
}

let bridge: BridgeClient | null = null

function puente(): BridgeClient {
  return (bridge ??= new BridgeClient({
    server: () => {
      const s = saved()
      return s ? { origin: s.origin, token: s.token } : null
    },
    // El ratón, el teclado y la pantalla, siempre; los modelos, solo si la persona lo encendió.
    enabled: prestando,
    engineUrl,
    installed: (engine) => esMotorLocal(engine) && motorInstalado(engine),
    // Sin prestar no se mira nada del equipo.
    hardware: async () => (prestando() ? detectHardware() : undefined),
    programs: {
      installed: async () => undefined,
      install: async (ref, log) => (prestando() && esMotorLocal(ref) ? prepararMotor(ref, log) : { ok: false, message: tr('Este equipo no instala ese programa') })
    },
    computer: { enabled: () => computerAvailable(), run: (name, args, meta) => runComputer(name, args, { ...meta, remote: true }) },
    // Las cuentas que se conectan en el OmniRoute de tu espacio vuelven aquí (localhost:1455…): se recogen solas.
    oauth: { enabled: () => true, lang },
    onState: (st) => {
      if (st.error) console.warn(`[puente] ${st.error}`)
    }
  }))
}

/** Al arrancar el núcleo: si este PC ya está enlazado con tu espacio, se conecta. */
export function startPuenteNucleo(): void {
  if (saved()) puente().start()
}

type Post = (url: string, body: unknown) => Promise<{ status: number; data: Record<string, unknown> }>

const post: Post = async (url, body) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store'
  })
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> }
}

/**
 * Enlaza este PC con el espacio de `origin` usando un pase de un solo uso. Si ya estaba enlazado con ese espacio, no
 * hace nada (el pase caduca solo). Devuelve 'ya', 'enlazado' o lanza el error.
 */
export async function equipoEnlazar(originIn: unknown, passIn: unknown, deps: { post?: Post; save?: (p: PuenteGuardado) => void; current?: () => PuenteGuardado | null; espacio?: () => string | null } = {}): Promise<'ya' | 'enlazado'> {
  const origin = cloudSpaceOrigin(originIn, domain())
  if (!origin) throw new Error('Esa dirección no es la de un espacio de kywai Cloud')
  const now = (deps.current ?? saved)()
  if (now && now.origin === origin) {
    puente().start()
    puente().nudge()
    return 'ya'
  }
  if ((deps.espacio ?? espacioDeLaApp)() !== origin) throw new Error('Ese espacio no es el que usa esta app')
  if (typeof passIn !== 'string' || !PASS_RE.test(passIn)) throw new Error('Pase no válido')
  const name = nombreDelEquipo()
  const paired = await (deps.post ?? post)(`${origin}/api/mobile/v1/pair`, { pass: passIn, deviceName: name, kind: 'client', platform: process.platform })
  const token = paired.data['accessToken']
  if (paired.status !== 200 || typeof token !== 'string' || !token) throw new Error(`Tu espacio no aceptó este PC (${paired.status})`)
  const deviceId = paired.data['deviceId']
  const p: PuenteGuardado = { origin, token, ...(typeof deviceId === 'string' ? { deviceId } : {}) }
  ;(deps.save ?? guardar)(p)
  puente().start()
  puente().nudge()
  return 'enlazado'
}

/** Deja de usar este PC desde la nube (y olvida su llave). */
export function equipoOlvidar(): void {
  bridge?.stop()
  rmSync(file(), { force: true })
}

/** Cómo están los modelos de este equipo para la página de tu espacio (la ventana se lo devuelve, lib.rs). */
export interface EquipoModelos {
  /** Encendido: tu espacio puede usar los modelos de este equipo. */
  on: boolean
  /** El espacio contestó la última consulta. */
  conectado: boolean
  equipo: string
  error?: string
}

/** Sin `on`, solo dice cómo está. Encenderlo enlaza antes este PC con el espacio si aún no lo estaba. */
export async function equipoModelos(on: unknown, origin?: unknown, pass?: unknown): Promise<EquipoModelos> {
  let error: string | undefined
  try {
    if (on === true) {
      // El espacio quitó este equipo (Mi cuenta → Seguridad): su llave ya no vale y se enlaza de nuevo con el pase.
      if (bridge?.current().rejected) rmSync(file(), { force: true })
      await equipoEnlazar(origin, pass)
    }
    const now = saved()
    if (typeof on === 'boolean' && now) {
      const { modelos: _antes, ...resto } = now
      guardar({ ...resto, ...(on ? { modelos: true } : {}) })
      puente().refresh()
    }
  } catch (e) {
    error = (e as Error).message
  }
  const st = bridge?.current()
  const activo = prestando()
  return { on: activo, conectado: activo && !!st?.connected, equipo: nombreDelEquipo(), ...(error || (activo && st?.error) ? { error: error ?? st?.error } : {}) }
}
