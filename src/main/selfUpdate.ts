// Buscar actualizaciones de kywai. La app instalada (Tauri) se actualiza sola desde la Release «kywai-2»: aquí se mira si
// hay versión nueva y cómo va su descarga. Un núcleo que corre desde un clon de git (desarrollo) se actualiza con git:
// buscar = git fetch y comparar; actualizar = git pull + dependencias (si cambiaron) + compilar + reiniciar. Si algo falla
// después de descargar, se vuelve a la versión anterior.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DescargaKywai2, PendingUpdate, UpdateCommit, UpdateStatus } from '@shared/types'
import { flushUiSettings } from './uiSettings'
import { emit } from './events'
import { sh } from './setup'
import { tr } from '@shared/i18n'
import { newerVersion } from './updateChannel'
import { plataforma } from './plataforma'

declare const __BUILD_COMMIT__: string | undefined
/** Commit con el que se compiló esta app ('' si no se sabe, como en las versiones anteriores a esto). */
function buildCommit(): string {
  return typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : (process.env.AICW_CHECK_BUILD_COMMIT ?? '')
}

/** Carpeta del código, si el núcleo corre desde un clon de git (desarrollo). */
export function sourceDir(): string | null {
  return existsSync(join(plataforma().rutaApp(), '.git')) ? plataforma().rutaApp() : null
}

const q = (s: string): string => `"${s.replace(/"/g, '\\"')}"`

async function git(dir: string, args: string, timeoutMs = 60_000): Promise<{ ok: boolean; out: string }> {
  const r = await sh(`git -C ${q(dir)} ${args}`, timeoutMs)
  return { ok: r.code === 0, out: r.out.trim() }
}

function parseCommits(out: string): UpdateCommit[] {
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [hash, date, ...subject] = l.split('\t')
      return { hash, date, subject: subject.join('\t') }
    })
}

const FORMAT = '--format=%h%x09%ad%x09%s --date=short'

/** Como mucho se listan estos commits: sh() guarda solo el final de la salida y una lista larga llegaría cortada. */
const LIST_MAX = 100

/** Commits de un rango (los más recientes, como mucho LIST_MAX) y cuántos hay de verdad. */
async function commitsIn(dir: string, range: string): Promise<{ commits: UpdateCommit[]; count: number }> {
  const commits = parseCommits((await git(dir, `log -n ${LIST_MAX} ${FORMAT} ${range}`)).out)
  const counted = Number.parseInt((await git(dir, `rev-list --count ${range}`)).out, 10)
  return { commits, count: Number.isFinite(counted) ? Math.max(counted, commits.length) : commits.length }
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  const status = await readUpdateStatus()
  // Lo que se vio al buscar enciende o apaga el aviso amarillo del botón ⚙ (salvo si no se pudo consultar GitHub).
  if (process.env.KYWAI_TAURI === '1') {
    if (status.descarga) setPending({ pending: true, version: status.descarga.version })
    else if (tauriConsultaOk) setPending({ pending: false })
    return status
  }
  if (status.canUpdate || status.localChanges !== undefined) setPending(pendingFrom(status))
  return status
}

// ---------- Aviso de actualización pendiente (el botón ⚙ brilla en amarillo) ----------
// Se mira al poco de abrir y cada hora. Los dispositivos conectados lo reciben con el evento update.pending o lo piden
// con updatePending().

const WATCH_FIRST_MS = 90_000
const WATCH_EVERY_MS = 60 * 60_000
let pending: PendingUpdate = { pending: false }
let watching = false

function pendingFrom(s: UpdateStatus): PendingUpdate {
  return s.commits.length ? { pending: true, commits: s.commitCount ?? s.commits.length } : { pending: false }
}

function setPending(next: PendingUpdate): void {
  if (next.pending === pending.pending && next.version === pending.version && next.commits === pending.commits) return
  pending = next
  emit({ kind: 'update.pending', update: next })
}

/** Si hay una actualización esperando (no consulta GitHub: devuelve lo último que se vio). */
export function updatePending(): PendingUpdate {
  return pending
}

/** Empieza a vigilar si hay versión nueva (15 dic 2026: al poco de abrir y cada hora). */
export function startUpdateWatch(): void {
  if (watching) return
  watching = true
  const run = (): void => void checkForUpdates().catch((error: unknown) => console.error('[update] No se pudo mirar si hay versión nueva:', error))
  setTimeout(run, WATCH_FIRST_MS).unref?.()
  setInterval(run, WATCH_EVERY_MS).unref?.()
}

// kywai 2.0 (Tauri): la carcasa en Rust se actualiza sola desde la Release fija «kywai-2» (src-tauri/src/actualizar.rs:
// descarga al abrir, instala al cerrar). Aquí solo se mira su latest.json para decir si hay versión nueva.
const KYWAI2_LATEST = 'https://github.com/Yiku21/kywai/releases/download/kywai-2/latest.json'

/** La versión de kywai 2.0 que corresponde a este núcleo: la de package.json con el 1 cambiado por 2. */
export function versionKywai2(paquete: string): string {
  return paquete.replace(/^\d+\./, '2.')
}

/** Lee `actualizacion.json`, que deja la ventana (src-tauri/src/actualizar.rs) mientras descarga la versión nueva. */
export function leerDescargaKywai2(texto: string): DescargaKywai2 | null {
  let j: unknown
  try {
    j = JSON.parse(texto)
  } catch {
    return null
  }
  if (!j || typeof j !== 'object') return null
  const o = j as Record<string, unknown>
  const estados = { disponible: 'available', descargando: 'downloading', lista: 'downloaded', instalando: 'installing', error: 'error' } as const
  const state = typeof o.estado === 'string' ? estados[o.estado as keyof typeof estados] : undefined
  if (typeof o.version !== 'string' || !o.version || !state) return null
  const received = typeof o.recibido === 'number' && o.recibido >= 0 ? o.recibido : 0
  const total = typeof o.total === 'number' && o.total > 0 ? o.total : undefined
  const progress = state === 'downloaded' ? 100 : total ? Math.min(100, Math.floor((received / total) * 100)) : undefined
  return {
    version: o.version,
    state,
    received,
    ...(total ? { total } : {}),
    ...(progress !== undefined ? { progress } : {}),
    ...(typeof o.error === 'string' && o.error ? { error: o.error } : {})
  }
}

/** El aviso de «Buscar actualizaciones» en kywai 2.0, según la versión publicada y cómo va su descarga. */
export function estadoKywai2(actual: string, publicada: string | null, descarga: DescargaKywai2 | null = null): UpdateStatus {
  // La descarga solo cuenta si es de una versión más nueva que la instalada (la de la vez anterior ya no vale).
  const d = descarga && newerVersion(descarga.version, actual) ? descarga : null
  if (d) {
    const v = { latest: d.version, current: actual }
    const reason =
      d.state === 'available'
        ? tr('Hay la versión {latest} (tienes la {current}). Pulsa «Descargar actualización» para bajarla.', v)
        : d.state === 'downloaded'
          ? tr('La versión {latest} ya está descargada. Pulsa «Instalar y reiniciar»: se instala por detrás y kywai se vuelve a abrir sola.', v)
          : d.state === 'installing'
            ? tr('Instalando la versión {latest}. kywai se cierra y se vuelve a abrir sola en unos segundos.', v)
            : d.state === 'error'
              ? tr('No se pudo descargar la versión {latest}: {message}. Se vuelve a intentar sola en unos minutos.', { latest: d.version, message: d.error ?? tr('sin conexión') })
              : tr('Descargando la versión {latest} (tienes la {current}).', v)
    return { canUpdate: false, commits: [], reason, descarga: d }
  }
  if (!publicada) return { canUpdate: false, commits: [], reason: tr('No se pudo consultar GitHub') }
  // La ventana aún no la ha visto (lo mira al abrirse y cada hora): se avisa igual, con su botón de descargar.
  if (newerVersion(publicada, actual)) return estadoKywai2(actual, null, { version: publicada, state: 'available', received: 0 })
  return { canUpdate: false, commits: [], reason: tr('Tienes la última versión ({current}), comprobado en GitHub.', { current: actual }) }
}

function descargaTauri(): DescargaKywai2 | null {
  try {
    return leerDescargaKywai2(readFileSync(join(plataforma().rutaDe('userData'), 'actualizacion.json'), 'utf8'))
  } catch {
    return null
  }
}

// La barra pregunta cada segundo mientras descarga: latest.json se guarda un minuto para no llamar a GitHub cada vez.
let ultimaPublicada: { v: string | null; en: number } | null = null

async function publicadaKywai2(): Promise<string | null> {
  if (ultimaPublicada && ultimaPublicada.v && Date.now() - ultimaPublicada.en < 60_000) return ultimaPublicada.v
  let v: string | null = null
  try {
    const r = await fetch(KYWAI2_LATEST, { signal: AbortSignal.timeout(15_000) })
    const j = r.ok ? ((await r.json()) as { version?: unknown }).version : null
    v = typeof j === 'string' ? j : null
  } catch {
    v = null
  }
  ultimaPublicada = { v, en: Date.now() }
  return v
}

/** kywai 2.0: la última consulta a GitHub salió bien (si no, el aviso de versión nueva se queda como estaba). */
let tauriConsultaOk = false

async function estadoTauri(): Promise<UpdateStatus> {
  const actual = versionKywai2(plataforma().version())
  const descarga = descargaTauri()
  // Mientras baja o instala, la barra no necesita GitHub: lo que dice la ventana basta.
  if (descarga && (descarga.state === 'downloading' || descarga.state === 'downloaded' || descarga.state === 'installing') && newerVersion(descarga.version, actual)) return estadoKywai2(actual, null, descarga)
  const publicada = await publicadaKywai2()
  tauriConsultaOk = publicada !== null
  return estadoKywai2(actual, publicada, descarga)
}

async function readUpdateStatus(): Promise<UpdateStatus> {
  if (process.env.KYWAI_TAURI === '1') return estadoTauri()
  const dir = sourceDir()
  if (!dir) {
    return {
      canUpdate: false,
      commits: [],
      reason: tr('La carpeta del proyecto no es un repositorio de git.')
    }
  }
  const current = parseCommits((await git(dir, `log -1 ${FORMAT}`)).out)[0]
  const branch = (await git(dir, 'rev-parse --abbrev-ref HEAD')).out || 'main'
  const fetch = await git(dir, 'fetch --quiet origin', 90_000)
  if (!fetch.ok) {
    return {
      canUpdate: false,
      current,
      branch,
      commits: [],
      reason: /auth|denied|could not read|403|401/i.test(fetch.out)
        ? tr('GitHub no acepta la conexión: inicia sesión en este equipo con «gh auth login» y «gh auth setup-git».')
        : tr('No se pudo consultar GitHub: {v1}', { v1: fetch.out.split('\n').pop() ?? tr('sin conexión') })
    }
  }
  const { commits, count: commitCount } = await commitsIn(dir, `HEAD..origin/${branch}`)
  // Commits hechos aquí (por ejemplo, por un agente) que no están en GitHub: impiden actualizar sin más.
  const localCommits = (await commitsIn(dir, `origin/${branch}..HEAD`)).commits
  const dirty = (await git(dir, 'status --porcelain --untracked-files=no')).out
  // «XY ruta» → ruta (git() recorta la salida, así que la primera línea puede haber perdido su espacio inicial).
  const localChanges = dirty
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^\S+\s+/, ''))
    .filter(Boolean)
  if (localCommits.length) {
    return {
      canUpdate: false,
      current,
      branch,
      commits,
      commitCount,
      localChanges,
      localCommits,
      reason:
        tr('El código de este equipo tiene commits hechos aquí (por ejemplo, por tus agentes) que no están en GitHub. ') +
        tr('Apártalos para actualizar: quedan guardados en una rama de git, no se borran.')
    }
  }
  if (commits.length && localChanges.length) {
    return {
      canUpdate: false,
      current,
      branch,
      commits,
      commitCount,
      localChanges,
      reason:
        tr('El código de este equipo tiene cambios hechos aquí (por ejemplo, por tus agentes) que no están en GitHub. ') +
        tr('Apártalos para actualizar: se guardan en git, no se borran.')
    }
  }
  // Nada nuevo en GitHub, pero la app instalada se compiló con un código anterior al descargado (por ejemplo,
  // alguien lo bajó o lo subió desde aquí sin recompilar): se ofrece instalarlo.
  if (!commits.length && buildCommit() && !localChanges.length) {
    const head = (await git(dir, 'rev-parse HEAD')).out
    if (head && head !== buildCommit()) {
      const known = (await git(dir, `cat-file -e ${q(`${buildCommit()}^{commit}`)}`)).ok
      const pending = known ? await commitsIn(dir, `${buildCommit()}..HEAD`) : { commits: current ? [current] : [], count: current ? 1 : 0 }
      if (pending.commits.length) return { canUpdate: true, current, branch, commits: pending.commits, commitCount: pending.count, pendingInstall: true }
    }
  }
  return { canUpdate: true, current, branch, commits, commitCount }
}

/** Aparta los commits hechos aquí en una rama («apartado/fecha») y deja el código como en GitHub. */
export async function setAsideLocalCommits(dir: string, branch: string, count: number): Promise<string | null> {
  const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '-').replace(':', '')
  const name = `apartado/${stamp}`
  const r = await git(dir, `branch ${q(name)} HEAD`)
  if (!r.ok) return tr('No se pudieron apartar los commits locales: {v1}', { v1: r.out.split('\n').pop() ?? tr('error de git') })
  const reset = await git(dir, `reset --hard origin/${branch}`)
  if (!reset.ok) return tr('No se pudo volver a la versión de GitHub: {v1}', { v1: reset.out.split('\n').pop() ?? tr('error de git') })
  emit({ kind: 'update.log', line: tr('▸ {count} {v2} aquí apartados en la rama {name} (git log {name2})', { count, v2: count === 1 ? tr('commit hecho') : tr('commits hechos'), name, name2: name }) })
  return null
}

/** Guarda los cambios locales del código aparte (git stash) para poder actualizar sin perderlos. */
async function setAsideLocalChanges(dir: string, files: string[]): Promise<string | null> {
  const when = new Date().toLocaleString('sv-SE').slice(0, 16) // «2026-10-11 09:30», hora local
  // Identidad propia por si este equipo no tiene git configurado (stash la necesita).
  const r = await git(dir, `-c user.name="AI Cowork" -c user.email="ai-cowork@localhost" stash push -m ${q(`AI Cowork: cambios locales apartados antes de actualizar (${when})`)}`)
  if (!r.ok) return tr('No se pudieron apartar los cambios locales: {v1}', { v1: r.out.split('\n').pop() ?? tr('error de git') })
  emit({ kind: 'update.log', line: tr('▸ Cambios locales apartados con git stash ({length}): {v2}', { length: files.length, v2: files.join(', ') }) })
  return null
}

/**
 * Si cambiaron las dependencias (package.json o package-lock.json) desde «base». Se pregunta a git directamente:
 * la lista entera de archivos cambiados puede pasar del límite de salida de sh() y llegar cortada sin package.json
 * (pasó con 763 archivos: se saltaba npm install, la compilación fallaba y la app volvía sola a la versión anterior).
 */
export async function depsChangedSince(dir: string, base: string): Promise<boolean> {
  return !(await git(dir, `diff --quiet ${q(base)} HEAD -- package.json package-lock.json`)).ok
}

let running = false

/** Ejecuta un paso mostrando su salida en el diálogo de actualización. */
async function step(label: string, command: string, cwd: string, timeoutMs = 20 * 60_000): Promise<void> {
  const log = (line: string) => emit({ kind: 'update.log', line: line.slice(0, 400) })
  log(`▸ ${label}`)
  const r = await sh(command, timeoutMs, log, cwd)
  if (r.code !== 0) throw new Error(`${label}: falló (${r.out.split('\n').filter(Boolean).pop() ?? 'sin detalles'})`)
}

const BUILD_COMMAND = 'npm run build:nucleo && npm run build:interfaz'

export async function applyUpdate(setAside = false): Promise<string> {
  if (running) return tr('Ya hay una actualización en curso')
  if (process.env.KYWAI_TAURI === '1') return (await estadoTauri()).reason ?? ''
  let status = await checkForUpdates()
  if (!status.canUpdate && setAside && (status.localChanges?.length || status.localCommits?.length)) {
    if (status.localChanges?.length) {
      const failed = await setAsideLocalChanges(sourceDir()!, status.localChanges)
      if (failed) return failed
    }
    if (status.localCommits?.length) {
      const failed = await setAsideLocalCommits(sourceDir()!, status.branch ?? 'master', status.localCommits.length)
      if (failed) return failed
    }
    status = await checkForUpdates()
  }
  if (!status.canUpdate) return status.reason ?? tr('No se puede actualizar')
  if (!status.commits.length) return tr('Ya tienes la última versión')
  const dir = sourceDir()!
  running = true
  const before = (await git(dir, 'rev-parse HEAD')).out
  // Lo que cambió desde lo que está instalado (si se sabe): así se reinstalan las dependencias si hace falta.
  const base = status.pendingInstall && buildCommit() && (await git(dir, `cat-file -e ${q(`${buildCommit()}^{commit}`)}`)).ok ? buildCommit() : before
  try {
    await step(tr('Descargando los cambios de GitHub'), `git pull --ff-only origin ${status.branch}`, dir, 5 * 60_000)
    if (await depsChangedSince(dir, base)) await step(tr('Actualizando dependencias'), 'npm install --no-audit --no-fund', dir)
    await step(tr('Compilando kywai'), BUILD_COMMAND, dir)
  } catch (e) {
    // Vuelve a la versión anterior para no dejar la app a medias.
    emit({ kind: 'update.log', line: tr('↺ Volviendo a la versión anterior…') })
    await git(dir, `reset --hard ${before}`)
    await sh(BUILD_COMMAND, 20 * 60_000, undefined, dir).catch(() => undefined)
    running = false
    return tr('No se pudo actualizar: {message}', { message: (e as Error).message })
  }

  emit({ kind: 'update.log', line: tr('✓ Listo. Reiniciando kywai…') })
  setTimeout(() => {
    plataforma().reiniciar()
    flushUiSettings() // salir con código no pasa por before-quit: que tus ajustes queden en disco antes
    plataforma().salir(0)
  }, 800)
  return ''
}
