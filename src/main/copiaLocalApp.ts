// «Guardar copia de seguridad» y «Cargar copia de seguridad» (Ajustes → General). Guardar escribe un archivo .kywai
// donde elijas (copiaLocal.ts). Cargar lo comprueba entero, lo deja listo y reinicia kywai: al arrancar, antes de
// cargar nada, se coloca (lo que se pisa se guarda antes en una copia previa) y se cuenta que todo llegó.
// Quien la pide (la ventana de Tauri, un navegador u otro dispositivo) la descarga de aquí al terminar, y para cargarla
// sube el archivo primero (webServer.ts: /api/backup-download y /api/backup-upload).
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { hostname } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import type { BackupInfo, BackupProgress, MoveCloudScan } from '@shared/types'
import { BACKUP_EXT, BadPassword, checkBackupPassword, readBackup, readBackupHeader, writeBackup } from './copiaLocal'
import { defaultWorkspaceRoot, getConfig } from './config'
import { hermesHome } from './hermesModels'
import { systemCipher } from './keys'
import { collectMove, countWorkspace, workDirName, type MovePaths, type MovePlan, type PackItem } from './mudanza'
import { MoveReceiver, freeBytesAt } from './mudanzaRecibir'
import { moveSource, secretItems } from './mudanzaEnvio'
import * as store from './projects'
import { carpetaDeProyectos } from './reposDeProyecto'
import { app } from './sistema'
import { flushBackground } from './conversations'
import { backupFiles, webMethods } from './webServer'
import { tr } from '@shared/i18n'

let progress: BackupProgress = { step: 'idle' }
let run = 0
let restorer: MoveReceiver | null = null
/** En kywai Cloud, las carpetas de trabajo nuevas van a ~/proyectos y kywai se reabre con el código 75 (entrada.sh). */
const CLOUD = process.env.KYWAI_CLOUD === '1'
const projectsHome = carpetaDeProyectos

class Stopped extends Error {}

function here(): MovePaths {
  const hermes = hermesHome()
  return { userData: app.getPath('userData'), configDir: defaultWorkspaceRoot(), workspace: getConfig().workspaceRoot, hermes: existsSync(hermes) ? hermes : null }
}

/** Donde espera una copia cargada hasta el próximo arranque. */
function restoreRoot(): string {
  return join(app.getPath('userData'), 'copias-cargadas')
}

/**
 * Al arrancar (antes de loadConfig): coloca la copia que se cargó antes de reiniciar. Las rutas de este equipo se
 * calculan sin config (la carpeta de proyectos va en el plan de la copia).
 */
export async function placeLoadedBackup(): Promise<void> {
  restorer = new MoveReceiver({
    root: restoreRoot(),
    here: { userData: app.getPath('userData'), configDir: defaultWorkspaceRoot(), workspace: defaultWorkspaceRoot(), hermes: hermesHome() },
    projectsHome: projectsHome(),
    cipher: systemCipher,
    freeBytes: () => freeBytesAt(app.getPath('userData')),
    restart: () => undefined
  })
  await restorer.placePending()
}

function lastReport(): BackupProgress['last'] {
  const st = restorer?.latest()
  if (!st?.report) return st?.state === 'error' ? { rows: [], at: 0, ok: false, ...(st.error ? { error: st.error } : {}) } : undefined
  return { rows: st.report.rows, at: st.report.at, ok: st.state === 'listo', ...(st.error ? { error: st.error } : {}) }
}

async function scan(): Promise<MoveCloudScan> {
  store.flushAll()
  flushBackground()
  const s = await collectMove(moveSource())
  return { bytes: s.bytes, files: s.files, workDirs: s.workDirs }
}

function stamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** Donde se deja la copia hecha hasta que la descarga (solo la última). */
function webSaveDir(): string {
  return join(app.getPath('userData'), 'copias-para-descargar')
}

/** Donde llega la copia que se sube para cargarla (solo la última). */
function webUploadDir(): string {
  return join(app.getPath('userData'), 'copias-subidas')
}

/** Vacía una de esas carpetas: allí solo vive la última copia. */
function freshDir(dir: string): string {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  return dir
}

/** Que el archivo esté dentro de la carpeta (nunca una ruta cualquiera que llegue desde fuera). */
function inside(dir: string, file: string): boolean {
  const f = resolve(file)
  return f.startsWith(resolve(dir) + sep) && existsSync(f)
}

async function save(skip: string[], password: string | undefined, me: number, file: string): Promise<boolean> {
  progress = { step: 'save', done: 0, total: 0, file, preparing: { files: 0, bytes: 0 } }
  void (async () => {
    const src = moveSource()
    store.flushAll()
    flushBackground()
    // Mientras se mira qué va, se cuenta lo encontrado (antes la barra se quedaba en «1 KB de 1 KB» sin moverse).
    // Las carpetas de trabajo que no se marcaron no se recorren: pueden ser muchos GB que no van en la copia.
    const preparing = { files: 0, bytes: 0 }
    const s = await collectMove(src, {
      skipWork: skip,
      onFile: (n) => {
        preparing.files++
        preparing.bytes += n
        if (me === run && preparing.files % 200 === 0) progress = { step: 'save', done: 0, total: 0, file, preparing: { ...preparing } }
      }
    })
    if (me !== run) return false
    const bring = s.workDirs.filter((w) => !w.blocked && !skip.includes(w.projectId))
    const secrets = password ? secretItems(src.userData) : { items: [] as PackItem[], count: 0, lost: 0 }
    const items: PackItem[] = [...s.entries, ...bring.flatMap((w) => s.workEntries[w.projectId] ?? []), ...secrets.items]
    const bytes = items.reduce((n, i) => n + (i.data ? i.data.length : (i.size ?? 0)), 0)
    progress = { step: 'save', done: 0, total: bytes, file }
    const counts = await countWorkspace(src.workspace, join(src.configDir, 'config.json'))
    await writeBackup({
      file,
      items,
      ...(password ? { password } : {}),
      platform: src.platform,
      host: hostname().replace(/\.local$/i, ''),
      bytes,
      counts,
      from: { userData: src.userData, configDir: src.configDir, workspace: src.workspace, hermes: src.hermes },
      workDirs: bring.map((w) => ({ projectId: w.projectId, name: w.name, dir: w.dir })),
      secrets: secrets.count,
      onProgress: (done) => {
        if (me === run) progress = { step: 'save', done, total: bytes, file }
      },
      stopped: () => me !== run
    })
    if (me === run) progress = { step: 'saved', done: bytes, total: bytes, file }
  })().catch((e) => {
    if (me !== run) return
    progress = { step: 'error', error: (e as Error).message || tr('No se pudo guardar la copia.'), file }
  })
  return true
}

async function infoOf(file: string): Promise<BackupInfo> {
  const { header } = await readBackupHeader(file)
  return { file, created: header.created, host: header.host, bytes: header.bytes, files: header.files, secrets: header.secrets, needsPassword: !!header.kdf }
}

/** Dónde va la carpeta de trabajo de cada proyecto: la misma si sigue existiendo su carpeta de arriba, si no una nueva. */
function workDirsHere(list: Array<{ projectId: string; name: string; dir: string }>, samePlatform: boolean): Record<string, string> {
  const out: Record<string, string> = {}
  const taken = new Set<string>()
  for (const w of list) {
    if (!/^[\w-]+$/.test(w.projectId)) continue
    out[w.projectId] = samePlatform && existsSync(dirname(w.dir)) ? w.dir : join(projectsHome(), workDirName(w.name || basename(w.dir), taken))
  }
  return out
}

async function load(file: string, password: string | undefined, me: number): Promise<void> {
  if (!restorer) throw new Error(tr('No se pudo preparar la carga de la copia.'))
  progress = { step: 'check', done: 0, total: 0, file }
  const { header } = await readBackupHeader(file)
  try {
    await checkBackupPassword(file, password)
  } catch (e) {
    if (e instanceof BadPassword) {
      progress = { step: 'error', badPassword: true, error: tr('La contraseña no es la de esta copia.'), file }
      return
    }
    throw e
  }
  const free = freeBytesAt(app.getPath('userData'))
  if (free < header.bytes * 2 + 256 * 1024 * 1024) {
    progress = { step: 'error', error: tr('No hay sitio en el disco para cargar la copia.'), file }
    return
  }
  progress = { step: 'check', done: 0, total: header.bytes, file }
  const id = await restorer.begin()
  const secrets: Array<[string, Buffer]> = []
  try {
    const r = await readBackup(file, restorer.treeOf(id), password, (name, data) => secrets.push([name, data]), (done) => {
      if (me !== run) throw new Stopped()
      progress = { step: 'check', done, total: header.bytes, file }
    })
    const to = here()
    const plan: MovePlan = {
      id,
      platform: header.platform,
      from: { ...r.trailer.from, workDirs: Object.fromEntries(r.trailer.workDirs.map((w) => [w.projectId, w.dir])) },
      to: { ...to, hermes: to.hermes ?? hermesHome(), workDirs: workDirsHere(r.trailer.workDirs, header.platform === process.platform) }
    }
    const ok = await restorer.ready(id, plan, r.trailer.manifest, r.got, secrets, r.trailer.counts, r.trailer.secrets)
    if (!ok) {
      const st = restorer.status(id)
      progress = { step: 'error', error: tr('La copia no está completa: faltan archivos o no coinciden.'), ...(st?.missing ? { missing: st.missing } : {}), file }
      return
    }
  } catch (e) {
    await restorer.fail(id, (e as Error).message)
    throw e
  }
  if (me !== run) return
  progress = { step: 'restart', file }
  // Se coloca al arrancar, antes de cargar proyectos y ajustes: así nada de lo abierto la pisa.
  setTimeout(() => {
    if (CLOUD) return app.exit(75)
    app.relaunch()
    app.quit()
  }, 1500)
}

/** Lo que pide la interfaz por el acceso web. */
export function registerBackup(): void {
  const status = (): BackupProgress => {
    const last = lastReport()
    return { ...progress, ...(last ? { last } : {}) }
  }
  webMethods.set('backupScan', () => scan())
  webMethods.set('backupStatus', () => status())
  webMethods.set('backupCancel', () => {
    if (progress.step === 'restart') return
    run++
    progress = { step: 'idle' }
  })
  webMethods.set('backupWebSave', (opts: unknown) => {
    const { skip, password } = saveOpts(opts)
    const file = join(freshDir(webSaveDir()), `kywai-copia-${stamp()}.${BACKUP_EXT}`)
    return save(skip, password, ++run, file)
  })
  webMethods.set('backupWebInfo', (file: unknown) => {
    if (typeof file !== 'string' || !inside(webUploadDir(), file)) throw new Error(tr('Sube la copia primero.'))
    return infoOf(file)
  })
  webMethods.set('backupWebLoad', (opts: unknown) => {
    const o = (opts && typeof opts === 'object' ? opts : {}) as { file?: unknown }
    if (typeof o.file !== 'string' || !inside(webUploadDir(), o.file)) throw new Error(tr('Sube la copia primero.'))
    return startLoad(opts)
  })
  backupFiles.download = () => (progress.step === 'saved' && progress.file && inside(webSaveDir(), progress.file) ? progress.file : null)
  backupFiles.uploadDir = () => freshDir(webUploadDir())
}

function saveOpts(opts: unknown): { skip: string[]; password: string | undefined } {
  const o = (opts && typeof opts === 'object' ? opts : {}) as { skip?: unknown; password?: unknown }
  const skip = Array.isArray(o.skip) ? o.skip.filter((x): x is string => typeof x === 'string') : []
  const password = typeof o.password === 'string' && o.password.length > 0 ? o.password : undefined
  return { skip, password }
}

function startLoad(opts: unknown): void {
  const o = (opts && typeof opts === 'object' ? opts : {}) as { file?: unknown; password?: unknown }
  if (typeof o.file !== 'string' || !o.file) throw new Error(tr('Elige una copia primero.'))
  const password = typeof o.password === 'string' && o.password.length > 0 ? o.password : undefined
  const me = ++run
  void load(o.file, password, me).catch((e) => {
    if (e instanceof Stopped || me !== run) return
    progress = { step: 'error', error: (e as Error).message || tr('No se pudo cargar la copia.'), file: o.file as string }
  })
}
