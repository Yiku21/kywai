import { actualizarApp, mirarApp, ventanaActualiza } from './appVentana'
import type { AppConfig, BackupInfo, BackupProgress, ClientUpdateState, CoworkApi, CoworkEvent, MoveCloudProgress, MoveCloudScan, NubeClienteEstado, OmniRoutePrepared, OmniRouteState, ProjectSummary, UninstallInfo, UpdateChannel } from '@shared/types'
import type { SyncPairStatus } from '@shared/sync'
import type { HardwareInfo } from '@shared/modelAdvisor'
import type { HermesSetupChoice, HermesSetupScan, ImportScan } from '@shared/imports'
import type { PttWatchStatus } from '@shared/pushToTalk'
import { requestServerFolder } from './serverFiles'
import { t } from '@/lib/i18n'
import { noteServerTime } from './serverClock'
import { methodProxy } from './apiProxy'
import { pedirOrdenNativa } from './ordenNativa'

const w = window as unknown as {
  cowork?: CoworkApi
  __COWORK_WEB__?: boolean
  /** La ventana de la app de escritorio (Tauri) en el mismo equipo que el núcleo (lo pone /__cowork_web.js). */
  __KYWAI_ESCRITORIO__?: boolean
  /** Tu espacio de kywai Cloud abierto dentro de la app de escritorio (lo pone la ventana, src-tauri/src/lib.rs). */
  __KYWAI_NUBE_EN_LA_APP__?: boolean
  /** El servidor es un espacio de kywai Cloud (lo pone /__cowork_web.js). */
  __KYWAI_CLOUD__?: boolean
  __COWORK_BOOT__?: string
  /** Puente del cliente de escritorio de kywai (la interfaz del servidor dentro de la app instalada). */
  coworkClient?: {
    openFile?: (projectId: string, relPath: string) => Promise<void>
    info?: () => Promise<{ client: true; server: string; device: string; version: string } | null>
    /** Prestar los modelos de este equipo a kywai cloud (null fuera de kywai cloud). */
    lendState?: () => Promise<LendState | null>
    setLending?: (enabled: boolean) => Promise<void>
    onLendState?: (cb: (state: LendState) => void) => () => void
    /** «Ratón y teclado»: que kywai cloud use este ordenador (1.21.3). */
    setComputerLend?: (enabled: boolean) => Promise<void>
    /** «Conectar kywai cloud con este PC» (apps de escritorio desde la 1.17.0; antes, las dos opciones por separado). */
    setConnect?: (enabled: boolean) => Promise<void>
    pcInfo?: () => Promise<{ hardware?: HardwareInfo; programs: string[] } | null>
    /** Instala Ollama o LM Studio en este equipo (la app pregunta antes) y presta sus modelos. */
    startEngine?: (engine: 'lmstudio') => Promise<void>
    installEngine?: (engine: 'ollama' | 'lmstudio' | 'colibri' | 'airllm' | 'strata') => Promise<{ ok: boolean; cancelled?: boolean; message: string }>
    /** OmniRoute en este equipo para el Hermes de kywai cloud (la app pregunta antes de instalarlo). */
    omniRouteState?: () => Promise<(OmniRouteState & { lending: boolean }) | null>
    prepareOmniRoute?: () => Promise<OmniRoutePrepared>
    /** El panel real del OmniRoute del espacio en una ventana, por un túnel privado de este equipo (desde la 1.54.0). */
    openOmniRoutePanel?: () => Promise<{ ok: boolean; message?: string }>
    /** «Pulsar para hablar» con kywai en segundo plano (apps de cliente desde la 1.32.0). */
    pushToTalkWatch?: (input: { accel: string } | null) => Promise<PttWatchStatus>
    onPushToTalk?: (cb: (state: 'down' | 'up') => void) => () => void
    syncList?: () => Promise<SyncPairStatus[]>
    syncAdd?: (remoteDir: string) => Promise<SyncPairStatus | null>
    syncRemove?: (id: string) => Promise<void>
    syncToggle?: (id: string, enabled: boolean) => Promise<void>
    syncNow?: (id: string) => Promise<void>
    syncConfirm?: (id: string) => Promise<void>
    /** Abre con la aplicación de este equipo un archivo cualquiera del servidor (lo descarga antes). */
    openRemotePath?: (path: string) => Promise<void>
    /** Baja una carpeta del servidor como zip, donde se elija en este equipo. */
    saveRemoteFolder?: (path: string) => Promise<string | null>
    /** Lo que hay en este equipo de Claude Code, Codex y Hermes Desktop (no en el servidor). */
    importScan?: () => Promise<ImportScan>
    /** Sube al servidor las sesiones elegidas de este equipo; devuelve su ruta allí para importArchive. */
    importSend?: (ids: string[]) => Promise<string>
    /** La configuración de Hermes Desktop de este equipo; `have` es lo que ya hay en el servidor. */
    hermesSetupScan?: (have: { skills: string[]; mcp: string[] }) => Promise<HermesSetupScan>
    /** Sube al servidor lo elegido; devuelve su ruta allí para importHermesSetupFile. */
    hermesSetupSend?: (choice: HermesSetupChoice) => Promise<string>
    update?: () => Promise<ClientUpdateState | null>
    installUpdate?: () => Promise<string | void>
    updateChannel?: () => Promise<UpdateChannel | null>
    setUpdateChannel?: (channel: UpdateChannel) => Promise<UpdateChannel | null>
    reload?: () => Promise<void>
    switchServer?: () => Promise<void>
    forget?: () => Promise<void>
    useAsServer?: () => Promise<void>
    chooseModeAgain?: () => Promise<void>
    uninstallInfo?: () => Promise<UninstallInfo | null>
    uninstall?: (wipe: boolean) => Promise<string | void>
    /** ytm-rs de este equipo (la música suena aquí, no en el servidor). */
    ytmrs?: (action: unknown) => Promise<unknown>
    lyrics?: (query: unknown) => Promise<unknown>
  }
}

/** Lo que cuenta la app de escritorio de sus modelos prestados a kywai cloud (bridgeClient.ts). */
export interface LendState {
  lending: boolean
  connected: boolean
  busy: boolean
  engines: { engine: 'ollama' | 'lmstudio' | 'colibri' | 'omniroute'; running: boolean; models: { id: string }[] }[]
  error?: string
  /** «Conectar kywai cloud con este PC» encendido. */
  pc?: boolean
  /** Instalando un programa que pidió la nube (su id del catálogo). */
  installing?: string
  /** «Ratón y teclado»: kywai cloud puede usar este ordenador. */
  computer?: boolean
}

/** La interfaz se abrió desde otro dispositivo (navegador) a través del acceso web del Mac. */
export const isWeb = !w.cowork && w.__COWORK_WEB__ === true

/** La ventana de la app de escritorio de kywai (Tauri) en el mismo equipo que su núcleo. */
export const isEscritorio = isWeb && w.__KYWAI_ESCRITORIO__ === true

/**
 * La interfaz corre en el mismo equipo que el motor (Electron o la ventana de kywai 2.0): aquí se instalan programas, se
 * inicia sesión y se guardan claves.
 */
export const enEsteEquipo = !isWeb || isEscritorio

/** Tu espacio de kywai Cloud abierto dentro de la app de escritorio («Usar kywai Cloud en esta app»). */
export const isNubeEnLaApp = w.__KYWAI_NUBE_EN_LA_APP__ === true

/** El motor es un espacio de kywai Cloud, se abra donde se abra. Allí los agentes trabajan siempre con acceso completo. */
export const isCloud = w.__KYWAI_CLOUD__ === true || isNubeEnLaApp

/** Vuelve a usar este equipo: la ventana olvida el espacio (src-tauri/src/lib.rs intercepta esta dirección). */
export function volverAEsteEquipo(): void {
  pedirOrdenNativa('https://este-equipo.invalid/')
}

/** «Usar kywai Cloud en esta app»: solo en la app de escritorio (Tauri); null en el navegador, el móvil y la nube. */
export interface NubeClienteApi {
  estado(): Promise<NubeClienteEstado>
  /** pista: cómo quiere entrar en Mi cuenta (pantalla «Inicia sesión»); sin ella, la pantalla de siempre. */
  enlazar(pista?: { con?: 'google' | 'azure'; correo?: string }): Promise<NubeClienteEstado>
  cancelar(): Promise<NubeClienteEstado>
  /** «Inicia sesión» con correo y contraseña dentro de la app: sin navegador ni código. */
  entrarConCorreo(email: string, password: string): Promise<NubeClienteEstado>
  /** «Continuar con correo»: Mi cuenta manda un enlace y un código (como Claude). */
  enviarCorreo(email: string): Promise<NubeClienteEstado>
  /** El código de ese correo, escrito en la app. */
  entrarConCodigo(code: string): Promise<NubeClienteEstado>
  /** Mi cuenta en el navegador: crear cuenta, restablecer contraseña o terminar lo que falte. */
  abrirMiCuenta(que: 'crear' | 'contrasena' | 'cuenta', correo?: string): Promise<void>
  abrirOtraVez(): Promise<void>
  usar(origin: string): Promise<NubeClienteEstado>
  dejar(): Promise<NubeClienteEstado>
}

export function nubeClienteApi(): NubeClienteApi | null {
  if (!isEscritorio) return null
  return {
    estado: () => call('nubeClienteEstado', []) as Promise<NubeClienteEstado>,
    enlazar: (pista) => call('nubeClienteEnlazar', pista ? [pista] : []) as Promise<NubeClienteEstado>,
    cancelar: () => call('nubeClienteCancelar', []) as Promise<NubeClienteEstado>,
    entrarConCorreo: (email, password) => call('nubeClienteEntrarConCorreo', [email, password]) as Promise<NubeClienteEstado>,
    enviarCorreo: (email) => call('nubeClienteEnviarCorreo', [email]) as Promise<NubeClienteEstado>,
    entrarConCodigo: (code) => call('nubeClienteEntrarConCodigo', [code]) as Promise<NubeClienteEstado>,
    abrirMiCuenta: (que, correo) => call('nubeClienteAbrirMiCuenta', correo ? [que, correo] : [que]) as Promise<void>,
    abrirOtraVez: () => call('nubeClienteAbrirOtraVez', []) as Promise<void>,
    usar: (origin) => call('nubeClienteUsar', [origin]) as Promise<NubeClienteEstado>,
    dejar: () => call('nubeClienteDejar', []) as Promise<NubeClienteEstado>
  }
}

/** La interfaz está dentro del cliente de escritorio de kywai (la app instalada que se conecta con un servidor). */
export const isClient = isWeb && !!w.coworkClient

/** El puente del cliente de escritorio (null en el navegador y en la app del servidor). */
export function clientBridge(): NonNullable<(typeof w)['coworkClient']> | null {
  return isClient ? (w.coworkClient ?? null) : null
}

/** Acciones del cliente de escritorio (recargar, cambiar de servidor, olvidar este dispositivo); null fuera del cliente. */
export interface ClientActions {
  reload: () => Promise<void>
  switchServer: () => Promise<void>
  forget: () => Promise<void>
  /** Reinicia esta app como servidor (null si la app es una versión anterior que no lo sabe hacer). */
  useAsServer: (() => Promise<void>) | null
  /** Busca una versión nueva del cliente en el servidor (null si esta app no lo sabe: es una versión anterior). */
  checkUpdate: (() => Promise<ClientUpdateState | null>) | null
  installUpdate: (() => Promise<string | void>) | null
  /** Canal Estable/Beta de este equipo (null si esta app es una versión anterior que no lo tiene). */
  updateChannel: (() => Promise<UpdateChannel | null>) | null
  setUpdateChannel: ((channel: UpdateChannel) => Promise<UpdateChannel | null>) | null
}

export function clientActions(): ClientActions | null {
  const c = w.coworkClient
  if (!isClient || !c?.reload || !c.switchServer || !c.forget) return null
  return { reload: c.reload, switchServer: c.switchServer, forget: c.forget, useAsServer: c.useAsServer ?? null, checkUpdate: c.update ?? null, installUpdate: c.installUpdate ?? null, updateChannel: c.updateChannel ?? null, setUpdateChannel: c.setUpdateChannel ?? null }
}

/** Cómo mirar e instalar la app de ESTE equipo cuando la interfaz es la de otro motor (servidor o kywai Cloud). */
export interface DeviceUpdater {
  checkUpdate: () => Promise<ClientUpdateState | null>
  installUpdate: () => Promise<string | void>
  /** La app 2.0 (Tauri) dentro de tu espacio: sale con el espacio del mismo «Publicar escritorio» (19 dic 2026). */
  ventana: boolean
}

/**
 * La app de este equipo, para «Actualizar ahora» de un solo botón: el cliente de escritorio de antes (coworkClient) o
 * tu espacio de kywai Cloud dentro de la app 2.0 (appVentana.ts). null en el navegador y en Órbita.
 */
export function deviceUpdater(): DeviceUpdater | null {
  const c = clientActions()
  if (c?.checkUpdate && c.installUpdate) return { checkUpdate: c.checkUpdate, installUpdate: c.installUpdate, ventana: false }
  if (ventanaActualiza()) return { checkUpdate: mirarApp, installUpdate: actualizarApp, ventana: true }
  return null
}

/**
 * «Cómo se usa este equipo» (Ajustes → General): vuelve a preguntar servidor, cliente o kywai Cloud. Solo en la app de
 * escritorio (servidor o cliente); en el navegador y en Órbita es null.
 */
export type MoveCloudApi = Required<Pick<CoworkApi, 'moveCloudScan' | 'moveCloudStart' | 'moveCloudStatus' | 'moveCloudCancel' | 'moveCloudOpen'>>

/** «Pasar a kywai cloud» (Ajustes → General): solo en la app de escritorio de una self host (nunca en el navegador ni en la nube). */
export function moveCloudApi(): MoveCloudApi | null {
  // App de escritorio (Tauri): la ventana es el acceso web de este equipo y lo pide por /api/call.
  if (isEscritorio) {
    return {
      moveCloudScan: () => call('moveCloudScan', []) as Promise<MoveCloudScan>,
      moveCloudStart: (skip, mode) => call('moveCloudStart', [skip, mode]) as Promise<void>,
      moveCloudStatus: () => call('moveCloudStatus', []) as Promise<MoveCloudProgress>,
      moveCloudCancel: () => call('moveCloudCancel', []) as Promise<void>,
      moveCloudOpen: () => call('moveCloudOpen', []) as Promise<void>
    }
  }
  const c = w.cowork
  if (isWeb || !c?.moveCloudScan || !c.moveCloudStart || !c.moveCloudStatus || !c.moveCloudCancel || !c.moveCloudOpen) return null
  return { moveCloudScan: c.moveCloudScan, moveCloudStart: c.moveCloudStart, moveCloudStatus: c.moveCloudStatus, moveCloudCancel: c.moveCloudCancel, moveCloudOpen: c.moveCloudOpen }
}

export type BackupApi = Required<Pick<CoworkApi, 'backupScan' | 'backupSave' | 'backupPick' | 'backupLoad' | 'backupStatus' | 'backupCancel' | 'backupShow'>>

/**
 * Copia de seguridad: en todas. En la app de escritorio del servidor van por los diálogos del sistema; desde otro
 * dispositivo (cliente, navegador o kywai Cloud) la copia se hace en el servidor y se descarga aquí, y para cargarla
 * se sube antes el archivo (webBackup).
 */
export function backupApi(): BackupApi | null {
  if (isWeb) return webBackup
  const c = w.cowork
  if (!c?.backupScan || !c.backupSave || !c.backupPick || !c.backupLoad || !c.backupStatus || !c.backupCancel || !c.backupShow) return null
  return { backupScan: c.backupScan, backupSave: c.backupSave, backupPick: c.backupPick, backupLoad: c.backupLoad, backupStatus: c.backupStatus, backupCancel: c.backupCancel, backupShow: c.backupShow }
}

export function chooseModeAgain(): (() => Promise<void>) | null {
  if (isClient) return w.coworkClient?.chooseModeAgain ?? null
  if (isWeb) return null
  return w.cowork?.chooseModeAgain ?? null
}

/** «Desinstalar kywai» (Ajustes → Avanzado): solo en la app de escritorio, sea servidor o cliente. */
export interface UninstallApi {
  info: () => Promise<UninstallInfo | null>
  run: (wipe: boolean) => Promise<string | void>
}

export function uninstallApi(): UninstallApi | null {
  if (isClient) {
    const c = w.coworkClient
    return c?.uninstallInfo && c.uninstall ? { info: c.uninstallInfo, run: c.uninstall } : null
  }
  if (isWeb) return null
  const c = w.cowork
  return c?.uninstallInfo && c.uninstall ? { info: c.uninstallInfo, run: (wipe) => c.uninstall!({ wipe }) } : null
}

/** Datos del cliente de escritorio: nombre del servidor y de este equipo (null fuera del cliente). */
export function clientInfo(): Promise<{ server: string; device: string; version?: string } | null> {
  return (
    w.coworkClient?.info?.().then((i) => (i ? { server: i.server, device: i.device, ...(i.version ? { version: i.version } : {}) } : null), () => null) ??
    Promise.resolve(null)
  )
}

/** Arranque de la app que sirvió esta página (acceso web). Si cambia, la app se reinició. */
const pageBoot = w.__COWORK_BOOT__ ?? ''

/** La app que responde ahora es otro arranque distinto del de esta página: hay que recargarla. */
export function isNewBoot(boot: string | null | undefined): boolean {
  return !!boot && !!pageBoot && boot !== pageBoot
}

/** Arranque actual de la app (acceso web), o null si no responde. */
export async function serverBoot(timeoutMs = 4000): Promise<string | null> {
  try {
    // Con límite: una conexión con la app que se está cerrando puede quedarse colgada.
    const res = await fetch('/api/ping', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
    if (res.status === 401) {
      location.reload()
      return null
    }
    if (!res.ok) return null
    return ((await res.json()) as { boot?: string }).boot ?? null
  } catch {
    return null
  }
}

/** Dirección de un archivo del proyecto servido por el acceso web. */
function webFileUrl(projectId: string, relPath: string): string {
  const rel = relPath
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/')
  return `/api/file/${encodeURIComponent(projectId)}/${rel}`
}

/** 502, 503 y 504: el servidor se está reiniciando (p. ej. kywai cloud desplegando una versión nueva). */
const SERVER_UPDATING = new Set([502, 503, 504])
/** Lo que solo lee (estado, listas) se puede repetir sin miedo mientras el servidor vuelve. */
const READ_ONLY_CALL = /^(get|list)|Status$|Progress$|^mediaEngines$/
const UPDATING_RETRIES_MS = [3000, 6000, 10000]

async function call(method: string, args: unknown[]): Promise<unknown> {
  const send = (): Promise<Response> =>
    fetch(`/api/call/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ args })
    })
  let res = await send()
  // Mientras el servidor se actualiza responde 502: lo que solo lee espera y lo intenta otra vez, sin enseñar el error.
  if (READ_ONLY_CALL.test(method)) {
    for (const wait of UPDATING_RETRIES_MS) {
      if (!SERVER_UPDATING.has(res.status)) break
      await new Promise((ok) => setTimeout(ok, wait))
      res = await send()
    }
  }
  if (SERVER_UPDATING.has(res.status)) throw new Error(t('El servidor se está actualizando a una versión nueva. Espera un minuto y vuelve a intentarlo.'))
  if (res.status === 401) {
    // El código de acceso cambió o caducó la cookie: vuelve a la pantalla de acceso.
    location.reload()
    throw new Error(t('Sin acceso'))
  }
  const data = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string }
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`)
  return data.result
}

export function transcribeHands(wav: Uint8Array, language: string): Promise<string> {
  return postWav('manos=1', wav, language)
}

/** Dictado en directo: un borrador rápido mientras hablas o el repaso de un trozo ya dicho (lib/dictadoVivo.ts). */
export async function transcribeDictation(a: CoworkApi, wav: Uint8Array, pass: 'borrador' | 'frase', language: string): Promise<string> {
  if (isWeb) return postWav(`dictado=${pass}`, wav, language)
  const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
  return a.transcribeAudio(await a.savePastedFile(`dictado-${pass}-${stamp}.wav`, wav), language)
}

/** El audio va en la propia petición: un solo viaje, sin subirlo antes. */
async function postWav(kind: string, wav: Uint8Array, language: string): Promise<string> {
  const res = await fetch(`/api/call/transcribeAudio?${kind}&lang=${encodeURIComponent(language)}`, {
    method: 'POST',
    credentials: 'same-origin',
    body: new Blob([wav as BlobPart], { type: 'audio/wav' })
  })
  const data = (await res.json().catch(() => ({}))) as { result?: string; error?: string }
  if (!res.ok || typeof data.result !== 'string') throw new Error(data.error ?? t('No se pudo subir el archivo'))
  return data.result
}

/** Sube un archivo al Mac y devuelve su ruta allí (para adjuntarlo como si se hubiera elegido en el Mac). */
async function upload(name: string, body: Blob): Promise<string> {
  const res = await fetch(`/api/upload?name=${encodeURIComponent(name)}`, { method: 'POST', credentials: 'same-origin', body })
  const data = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
  if (!res.ok || !data.path) throw new Error(data.error ?? t('No se pudo subir el archivo'))
  return data.path
}

/** Sube la exportación de ChatGPT o Claude.ai al servidor (puede pasar de 1 GB: va sin pasar por la memoria). */
async function uploadImport(file: File): Promise<string> {
  const res = await fetch(`/api/import-upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', credentials: 'same-origin', body: file })
  const data = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
  if (!res.ok || !data.path) throw new Error(data.error ?? t('No se pudo subir el archivo'))
  return data.path
}

/** Descarga en este dispositivo la copia que el servidor acaba de hacer. */
function downloadBackup(): Promise<void> {
  const a = document.createElement('a')
  a.href = '/api/backup-download'
  a.download = ''
  document.body.append(a)
  a.click()
  a.remove()
  return Promise.resolve()
}

/** Elige un .kywai de este dispositivo y lo sube al servidor (puede ocupar varios GB: va sin pasar por la memoria). */
async function pickAndUploadBackup(): Promise<BackupInfo | null> {
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.kywai'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
  if (!file) return null
  const res = await fetch('/api/backup-upload', { method: 'POST', credentials: 'same-origin', body: file })
  const data = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
  if (!res.ok || !data.path) throw new Error(data.error ?? t('No se pudo subir el archivo'))
  return (await call('backupWebInfo', [data.path])) as BackupInfo
}

const webBackup: BackupApi = {
  backupScan: () => call('backupScan', []) as Promise<MoveCloudScan>,
  backupStatus: () => call('backupStatus', []) as Promise<BackupProgress>,
  backupCancel: async () => {
    await call('backupCancel', [])
  },
  backupSave: (opts) => call('backupWebSave', [opts]) as Promise<boolean>,
  backupPick: pickAndUploadBackup,
  backupLoad: async (opts) => {
    await call('backupWebLoad', [opts])
  },
  backupShow: downloadBackup
}

function pickLocalFiles(kind: 'any' | 'image' | 'import'): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    if (kind === 'image') input.accept = 'image/*'
    if (kind === 'import') input.accept = '.zip,.json,application/zip,application/json'
    input.onchange = () => resolve([...(input.files ?? [])])
    input.oncancel = () => resolve([])
    input.click()
  })
}

/** Mide la diferencia de hora con el servidor (ver serverClock.ts). Sin respuesta, se queda la que había. */
async function syncServerClock(): Promise<void> {
  try {
    const sentAt = Date.now()
    const res = await fetch('/api/ping', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    const receivedAt = Date.now()
    if (!res.ok) return
    const { now } = (await res.json()) as { now?: number }
    if (typeof now === 'number') noteServerTime(now, sentAt, receivedAt)
  } catch {
    // Sin conexión ahora: se vuelve a medir más tarde.
  }
}

/** Pide la configuración al motor y la entrega como si hubiera llegado por eventos (para ponerse al día). */
export async function resyncConfig(cb: (e: CoworkEvent) => void): Promise<void> {
  try {
    const config = (await call('getConfig', [])) as AppConfig
    cb({ id: 'resync-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), ts: Date.now(), kind: 'config.updated', config })
  } catch {
    // Sin conexión ahora: llegará con el próximo evento o al volver a la ventana.
  }
}

/** Tu espacio de kywai Cloud abierto dentro de la app de escritorio 2.0 (lo marca la ventana de Tauri). */
export function enLaApp(): boolean {
  return Boolean((window as { __KYWAI_EN_APP__?: boolean }).__KYWAI_EN_APP__)
}

/**
 * «Manos libres» en kywai 2.0: avisa a la ventana de Tauri de que escucha (sale el logo de kywai encima de la pantalla)
 * o de que paró. Con tu espacio de la nube abierto, la primera vez lleva un pase de un solo uso para que este PC se
 * enlace solo con tu espacio y el Agente kywai pueda usar su ratón (src-tauri/src/lib.rs → puenteNucleo.ts).
 * Va como una navegación que la app corta (como «Pulsar para hablar»): la página no cambia.
 */
export async function manosEnLaVentana(on: boolean, enlazar = false): Promise<void> {
  if (!isEscritorio && !enLaApp()) return
  // Solo si la ventana de Tauri entiende el aviso: una ventana sin actualizar enseñaría «no se encuentra la página».
  if (!(window as { __KYWAI_MANOS__?: number }).__KYWAI_MANOS__) return
  const q = new URLSearchParams({ on: on ? '1' : '0' })
  if (on && enlazar && enLaApp()) {
    try {
      const r = (await call('manosPase', [])) as { pass?: unknown } | null
      if (r && typeof r.pass === 'string') {
        q.set('origin', location.origin)
        q.set('pass', r.pass)
      }
    } catch {
      // Sin pase (acceso desde otros equipos apagado): el logo sale igual; el agente dirá qué falta.
    }
  }
  pedirOrdenNativa(`https://kywai-equipo.invalid/manos?${q}`)
}

/** El pase de un solo uso para enlazar este ordenador y usar sus modelos (modelosEquipo.ts). */
export async function pedirPaseModelos(): Promise<string> {
  const r = (await call('modelosPase', [])) as { pass?: unknown } | null
  if (typeof r?.pass !== 'string') throw new Error(t('Error desconocido'))
  return r.pass
}

/**
 * «Manos libres»: avisa al motor de que la persona empezó a hablar (`on`) o de que lo oído era ruido. Mientras habla,
 * el agente no hace ninguna acción nueva (así una corrección llega antes de que siga con lo de antes).
 */
export function manosEspera(projectId: string, on: boolean): void {
  if (!isWeb) return
  call('manosEspera', [projectId, on]).catch(() => {})
}

/** kywai 2.0: «Manos libres» se enciende o se apaga; el motor olvida la charla anterior (cada uso empieza de cero). */
export function manosFin(projectId: string): Promise<void> {
  if (!isWeb) return Promise.resolve()
  return call('manosFin', [projectId]).then(() => undefined, () => undefined)
}

/** kywai 2.0: lo que avisa la app de Tauri (atajos.rs) llega como un evento del navegador con `detail`. */
function escritorioEvento<T extends string>(nombre: string): (cb: (v: T) => void) => () => void {
  return (cb) => {
    const fn = (e: Event): void => {
      const v = (e as CustomEvent<unknown>).detail
      if (typeof v === 'string') cb(v as T)
    }
    window.addEventListener(nombre, fn)
    return () => window.removeEventListener(nombre, fn)
  }
}

/**
 * kywai 2.0: pide a la app de Tauri que mire (o deje de mirar) la tecla de «Pulsar para hablar» en cualquier aplicación.
 * Va como una navegación que la app corta (como «Descargar actualización»): la página no cambia. Tauri ve cuándo se
 * pulsa y cuándo se suelta, así que siempre es «mantener».
 */
export function escritorioMirarTecla(input: { accel: string } | null): Promise<PttWatchStatus> {
  const tecla = input?.accel ? `?tecla=${encodeURIComponent(input.accel)}` : ''
  pedirOrdenNativa(`https://atajo-hablar.invalid/${tecla}`)
  return Promise.resolve(input ? { mode: 'hold' } : { mode: 'off' })
}

/** Misma API que la app de escritorio, por HTTP: llamadas con fetch y eventos con EventSource. */
function createWebApi(): CoworkApi {
  // La hora del servidor, al abrir y cada 10 minutos (por si este equipo cambia de hora).
  void syncServerClock()
  window.setInterval(() => void syncServerClock(), 10 * 60_000)
  const special: Partial<Record<keyof CoworkApi, unknown>> = {
    onEvent: (cb: (e: CoworkEvent) => void) => {
      let es: EventSource
      let connected = false
      let closed = false
      // Última señal del servidor (un evento o su latido «ping» cada 20 s). Un proxy o una red que se corta sin avisar
      // deja la conexión «abierta» pero muda: sin el latido, lo que enviabas no aparecía hasta reiniciar la app.
      let lastSeen = Date.now()
      let beats = false
      const open = (): void => {
        es = new EventSource('/api/events')
        // Al reconectar después de un reinicio de la app (desde aquí, desde el Mac o por una actualización),
        // la página se recarga para no seguir con datos de la sesión anterior.
        es.addEventListener('hello', (m) => {
          lastSeen = Date.now()
          void syncServerClock()
          try {
            if (isNewBoot((JSON.parse((m as MessageEvent).data as string) as { boot?: string }).boot)) {
              // Antes de recargar, lo que estaba a medias en la página (el texto sin enviar) se guarda: ver composerStore.
              window.dispatchEvent(new Event('cowork:before-reload'))
              location.reload()
            }
          } catch {
            // Mensaje no válido: se ignora.
          }
          // Reconexión con la misma app (red cortada, equipo dormido…): lo que cambió mientras tanto (un agente añadido
          // o quitado desde Mi cuenta u otro dispositivo, los mensajes del chat) no llegó por eventos, así que se vuelve
          // a pedir la configuración y la conversación abierta.
          if (connected) {
            void resyncConfig(cb)
            window.dispatchEvent(new Event('cowork:resync'))
          }
          connected = true
        })
        es.addEventListener('ping', () => {
          lastSeen = Date.now()
          beats = true
        })
        es.onmessage = (m) => {
          lastSeen = Date.now()
          try {
            cb(JSON.parse(m.data as string) as CoworkEvent)
          } catch {
            // Mensaje no válido: se ignora.
          }
        }
      }
      open()
      // Vigilante: si el servidor late y lleva 50 s callado, la conexión está muerta aunque parezca abierta; se abre otra
      // (al llegar su «hello» se pone al día el chat). Con un servidor sin latido (versión anterior) no hace nada.
      const watch = window.setInterval(() => {
        if (closed || !beats || Date.now() - lastSeen < 50_000) return
        lastSeen = Date.now()
        es.close()
        open()
      }, 10_000)
      // Al volver a la ventana (por ejemplo, después de añadir un agente en Mi cuenta) se pone al día, como mucho
      // cada 5 segundos.
      let last = 0
      const onBack = (): void => {
        if (document.visibilityState !== 'visible' || Date.now() - last < 5000) return
        last = Date.now()
        void resyncConfig(cb)
      }
      document.addEventListener('visibilitychange', onBack)
      window.addEventListener('focus', onBack)
      return () => {
        closed = true
        window.clearInterval(watch)
        es.close()
        document.removeEventListener('visibilitychange', onBack)
        window.removeEventListener('focus', onBack)
      }
    },
    pickFiles: async (kind: 'any' | 'image') => {
      const files = await pickLocalFiles(kind)
      return Promise.all(files.map((f) => upload(f.name, f)))
    },
    pickImportFile: async () => {
      const files = await pickLocalFiles('import')
      if (!files.length) return null
      // Uno a uno: cada archivo puede pesar gigas.
      const paths: string[] = []
      for (const f of files) paths.push(await uploadImport(f))
      return paths
    },
    // El dictado en cualquier aplicación (atajo global) es de la app del equipo: en kywai 2.0 lo registra la app de
    // Tauri (src-tauri/src/atajos.rs) y avisa con el evento «kywai-dictado»; en el navegador no hay atajo que escuchar.
    onDictation: isEscritorio ? escritorioEvento<'start' | 'stop'>('kywai-dictado') : () => () => {},
    // «Pulsar para hablar» fuera de kywai: la app de escritorio (Tauri, o Electron en modo cliente); el navegador solo
    // da las teclas a la pestaña de delante.
    ...(isEscritorio
      ? { pushToTalkWatch: escritorioMirarTecla, onPushToTalk: escritorioEvento<'down' | 'up'>('kywai-hablar') }
      : w.coworkClient?.pushToTalkWatch && w.coworkClient.onPushToTalk
        ? { pushToTalkWatch: w.coworkClient.pushToTalkWatch, onPushToTalk: w.coworkClient.onPushToTalk }
        : {}),
    // En el navegador un archivo soltado no tiene ruta en el Mac: se sube con savePastedFile.
    pathForFile: () => '',
    savePastedFile: (name: string, data: Uint8Array) => upload(name, new Blob([data as BlobPart])),
    readArtifact: async (projectId: string, relPath: string, opts?: { text?: boolean; pdf?: boolean }) => {
      const r = (await call('readArtifact', opts ? [projectId, relPath, opts] : [projectId, relPath])) as { text?: string; url?: string }
      // El PDF de vista previa de un .doc o un .ppt (hecho con LibreOffice en el servidor).
      const preview = r.url?.startsWith('cowork://preview/') ? r.url.slice('cowork://preview/'.length) : null
      if (preview) return { ...r, url: `/api/preview/${encodeURIComponent(preview)}` }
      return r.url ? { ...r, url: webFileUrl(projectId, relPath) } : r
    },
    downloadFile: async (projectId: string, relPath: string) => {
      const link = document.createElement('a')
      link.href = webFileUrl(projectId, relPath)
      link.download = relPath.split('/').pop() || ''
      document.body.appendChild(link)
      link.click()
      link.remove()
    },
    downloadArtifacts: async (projectId: string, artifactIds: string[]) => {
      const link = document.createElement('a')
      link.href = `/api/artifact-download/${encodeURIComponent(projectId)}?ids=${artifactIds.map(encodeURIComponent).join(',')}`
      link.download = ''
      document.body.appendChild(link)
      link.click()
      link.remove()
    },
    openPath: async (projectId: string, relPath?: string) => {
      // kywai 2.0 (ventana de Tauri en este equipo): se abre con los programas del propio equipo, como en Electron.
      if (isEscritorio) {
        await call('openPath', relPath ? [projectId, relPath] : [projectId])
        return
      }
      if (!relPath) throw new Error(t('La carpeta del proyecto se abre desde el Mac'))
      // En el cliente de escritorio se abre con la aplicación de este equipo; en el navegador, en otra pestaña.
      if (w.coworkClient?.openFile) return w.coworkClient.openFile(projectId, relPath)
      window.open(webFileUrl(projectId, relPath), '_blank', 'noopener')
    },
    openExternal: async (url: string) => {
      window.open(url, '_blank', 'noopener')
    },
    // En el navegador el permiso lo pide el propio navegador al grabar.
    requestMicrophone: async () => true,
    // La carpeta se elige en el explorador de los archivos del servidor (no hay un diálogo del sistema que sirva).
    pickProjectFolder: async (projectId: string) => {
      const dir = await requestServerFolder()
      return dir ? ((await call('setProjectFolder', [projectId, dir])) as ProjectSummary) : null
    }
  }
  // Un método = una función fija (ver apiProxy.ts): si cambiara en cada lectura, «Mi YouTube» pedía en bucle.
  return methodProxy<CoworkApi>(special, call)
}

/**
 * El chat de al lado es la misma interfaz dentro de un marco de la ventana principal: en la app de escritorio usa el
 * puente de la ventana (los marcos no lo tienen propio). Solo un marco de la propia interfaz (misma página) lo alcanza.
 */
function parentBridge(): CoworkApi | undefined {
  if (typeof window === 'undefined' || window.parent === window) return undefined
  if (!new URLSearchParams(location.search).get('chatProject')) return undefined
  try {
    return (window.parent as unknown as typeof w).cowork
  } catch {
    return undefined
  }
}

/** API del motor: la de Electron, la del acceso web o null (navegador sin motor: solo demo). */
export const api: CoworkApi | null = w.cowork ?? parentBridge() ?? (isWeb ? createWebApi() : null)
