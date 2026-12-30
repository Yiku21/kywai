/**
 * Vigilante de trabajos largos: la ÚNICA forma de lanzar un programa de fondo (ffmpeg, un render, una descarga, una
 * instalación) sin que kywai pueda quedarse esperándolo para siempre.
 *
 * Nació en el estudio de vídeo el 21 nov 2026, tras un render que estuvo casi 4 horas «Animando y montando»: se pasó
 * del tiempo, se cortó solo el programa principal y sus hijos (un navegador oculto) dejaron la salida abierta, así que
 * la app esperaba un cierre que no iba a llegar. Los recortes, las demos de webs, /aprender y las instalaciones tenían
 * cada uno su copia del mismo fallo. Ahora todos pasan por aquí:
 *
 *  - Tiempo máximo siempre (10 minutos si no se dice otro) y, si se pide, tiempo máximo sin avanzar (`idleMs`: sin
 *    escribir nada; solo para programas que van contando lo que hacen).
 *  - Al cortar se corta el programa CON todo lo que abrió (su grupo de procesos; en Windows, taskkill /T).
 *  - La promesa se resuelve siempre: al cerrarse, 3 s después de que acabe el principal aunque un hijo deje la salida
 *    abierta, o 15 s después de cortarlo si algo se resiste a morir.
 *  - Dice por qué se cortó (`cut`) y `cutReason` lo pone en palabras de usuario, para que el fallo salga con su motivo.
 *  - `liveJobs()` lista lo que está en marcha ahora (qué, desde cuándo y cuánto lleva sin avanzar).
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { tr } from '@shared/i18n'
import { agentEnv } from './agents/frontera'
import { recordHealth } from './healthLog'
import { lowerPriority } from './lowPriority'

const IS_WIN = process.platform === 'win32'

/** Si no se dice otro: ningún programa de fondo pasa de 10 minutos. */
export const JOB_TIMEOUT_MS = 10 * 60_000
/** Tras cortarlo, lo más que se espera a que se cierre del todo antes de darlo por terminado. */
const KILL_GRACE_MS = 15_000
/** Acabó el principal pero algún hijo sigue con la salida abierta: este margen y se da por terminado. */
const EXIT_GRACE_MS = 3000

export interface JobOut {
  code: number | null
  /** Lo último que escribió (salida y errores juntos). */
  out: string
  /** Por qué se cortó: se pasó del tiempo, llevaba demasiado sin avanzar o se pulsó «Detener». */
  cut?: 'timeout' | 'idle' | 'abort'
}

export interface JobOptions {
  cwd?: string
  env?: NodeJS.ProcessEnv
  /** Como mucho este tiempo en total (JOB_TIMEOUT_MS si no se dice). */
  timeoutMs?: number
  /** Como mucho este tiempo seguido sin escribir nada. Solo para programas que cuentan su avance. */
  idleMs?: number
  /** «Detener». */
  signal?: AbortSignal
  /** Cada línea que escribe (para enseñar el avance). */
  onLine?: (line: string) => void
  /** Lanzarlo con la consola del sistema (una orden entera en `cmd`, sin `args`). */
  shell?: boolean
  /** Cuántos caracteres del final de la salida se guardan (30 000 si no se dice). */
  keep?: number
  /** Qué es, para la lista de trabajos en marcha («Recortes: unir tramos»). Sin él, el nombre del programa. */
  label?: string
  /** Texto que se le escribe por la entrada (y se cierra): para programas que leen de ahí lo que tienen que hacer. */
  input?: string
  /**
   * «below» (si no se dice otro): prioridad por debajo de la normal, para que un ffmpeg, una voz o un render no frenen
   * la interfaz de kywai (lowPriority.ts). «normal» solo para algo que de verdad tiene prisa.
   */
  priority?: 'below' | 'normal'
}

export interface LiveJob {
  id: number
  label: string
  pid?: number
  startedAt: number
  /** Última vez que escribió algo. */
  lastOutputAt: number
  /** Cuándo se cortará si no acaba. */
  deadline: number
}

const live = new Map<number, LiveJob>()
let seq = 0
/** Trabajos de los que ya se avisó que llevan mucho callados (watchJobs): al acabar se retira el aviso. */
const noticed = new Set<number>()
const goneListeners = new Set<(job: LiveJob) => void>()

/** Los programas de fondo que están en marcha ahora mismo, del más antiguo al más nuevo. */
export function liveJobs(): LiveJob[] {
  return [...live.values()].map((j) => ({ ...j })).sort((a, b) => a.startedAt - b.startedAt)
}

/**
 * Corta un programa y todo lo que abrió: si solo se corta el principal, sus hijos se quedan vivos con la salida abierta
 * y quien espera su cierre esperaría para siempre.
 */
function groupAlive(pid: number): boolean {
  try {
    process.kill(-pid, 0)
    return true
  } catch {
    return false
  }
}

export function killTree(child: ChildProcess): void {
  const pid = child.pid
  if (!pid) return
  try {
    if (IS_WIN) {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {
        try {
          child.kill('SIGKILL')
        } catch {
          /* ya terminó */
        }
      })
      return
    }
    // Lanzado con su propio grupo (detached): -pid es el grupo entero.
    process.kill(-pid, 'SIGTERM')
    const force = setTimeout(() => {
      try {
        process.kill(-pid, 'SIGKILL')
      } catch {
        /* ya terminó */
      }
    }, 2000)
    force.unref?.()
    child.once('close', () => {
      if (!groupAlive(pid)) clearTimeout(force)
    })
  } catch {
    try {
      child.kill('SIGKILL')
    } catch {
      /* ya terminó */
    }
  }
}

/**
 * Con `shell: true` Node pega el programa y los argumentos con espacios y no pone comillas: una ruta con espacio
 * (la carpeta «AI Cowork» del estudio) llegaba a cmd.exe partida y daba «'…' is not recognized as an internal or
 * external command» en cada render de Windows. Aquí se comillan las que llevan espacios.
 */
export function winShellCall(cmd: string, args: string[]): [string, string[]] {
  const q = (a: string): string => (/\s/.test(a) && !/["^&|<>%]/.test(a) && !/^".*"$/.test(a) ? `"${a}"` : a)
  return [q(cmd), args.map(q)]
}

/**
 * Ejecuta un programa (sin consola a la vista) y junta su salida. Nunca se queda esperando para siempre: ver arriba.
 * No lanza excepciones: un programa que no existe devuelve `code: -1` con el motivo en `out`.
 */
export function runJob(cmd: string, args: string[] = [], opts: JobOptions = {}): Promise<JobOut> {
  return new Promise((resolve) => {
    if (opts.signal?.aborted) {
      resolve({ code: null, out: '', cut: 'abort' })
      return
    }
    const keep = opts.keep ?? 30_000
    const timeoutMs = opts.timeoutMs ?? JOB_TIMEOUT_MS
    let out = ''
    let buf = ''
    let cut: JobOut['cut']
    let done = false
    let child: ChildProcess
    const env = opts.env ?? agentEnv()
    try {
      // En Windows los .cmd (npm, npx, hyperframes) necesitan la consola. En macOS y Linux, su propio grupo de procesos
      // para poder cortarlo con todos sus hijos.
      const viaShell = IS_WIN && /\.cmd$|^npm$|^npx$/i.test(cmd)
      child = opts.shell
        ? spawn(cmd, { cwd: opts.cwd, env, windowsHide: true, detached: !IS_WIN, shell: true })
        : viaShell
          ? spawn(...winShellCall(cmd, args), { cwd: opts.cwd, env, windowsHide: true, shell: true })
          : spawn(cmd, args, { cwd: opts.cwd, env, windowsHide: true, detached: !IS_WIN, shell: false })
    } catch (e) {
      resolve({ code: -1, out: (e as Error).message })
      return
    }
    if (opts.priority !== 'normal') lowerPriority(child.pid)
    const id = ++seq
    const now = Date.now()
    const job: LiveJob = { id, label: opts.label || cmd.split(/[\\/]/).pop()!.slice(0, 80), pid: child.pid, startedAt: now, lastOutputAt: now, deadline: now + timeoutMs }
    live.set(id, job)
    const timers: ReturnType<typeof setTimeout>[] = []
    let idle: ReturnType<typeof setTimeout> | undefined
    const finish = (code: number | null): void => {
      if (done) return
      done = true
      live.delete(id)
      if (noticed.delete(id)) for (const fn of goneListeners) fn({ ...job })
      timers.forEach(clearTimeout)
      if (idle) clearTimeout(idle)
      opts.signal?.removeEventListener('abort', onAbort)
      if (cut && !IS_WIN && child.pid && groupAlive(child.pid)) {
        try {
          process.kill(-child.pid, 'SIGKILL')
        } catch {
          /* ya terminó */
        }
      }
      // Lo que hubo que parar (no lo que detuvo el usuario) queda en el registro de salud, con su motivo.
      if (cut === 'timeout' || cut === 'idle') recordHealth('job', false, { how: job.label, ms: Date.now() - job.startedAt, why: `${job.label}: ${cutReason({ cut }, opts)}` })
      // La última línea, si no acabó en salto.
      if (!cut && opts.onLine && buf.trim()) opts.onLine(buf)
      resolve({ code, out, ...(cut ? { cut } : {}) })
    }
    const stop = (why: NonNullable<JobOut['cut']>): void => {
      if (done) return
      cut ??= why
      killTree(child)
      // Si no se ha cerrado del todo (algún hijo que no muere), se da por terminado igualmente.
      timers.push(setTimeout(() => finish(null), KILL_GRACE_MS))
    }
    const onAbort = (): void => stop('abort')
    const armIdle = (): void => {
      if (!opts.idleMs || done) return
      if (idle) clearTimeout(idle)
      idle = setTimeout(() => stop('idle'), opts.idleMs)
    }
    const take = (chunk: Buffer): void => {
      const text = chunk.toString('utf8')
      out = (out + text).slice(-keep)
      job.lastOutputAt = Date.now()
      armIdle()
      if (!opts.onLine) return
      buf += text
      const lines = buf.split(/\r?\n|\r/)
      buf = lines.pop() ?? ''
      for (const l of lines) if (l.trim()) opts.onLine(l)
    }
    child.stdout?.on('data', take)
    child.stderr?.on('data', take)
    if (opts.input !== undefined) {
      // Si el programa se cierra sin leerla, escribir daría un error sin dueño: no es un fallo de quien lo lanza.
      child.stdin?.on('error', () => {})
      child.stdin?.end(opts.input, 'utf8')
    }
    timers.push(setTimeout(() => stop('timeout'), timeoutMs))
    armIdle()
    if (opts.signal?.aborted) onAbort()
    else opts.signal?.addEventListener('abort', onAbort, { once: true })
    child.on('error', (e) => {
      out = e.message
      finish(-1)
    })
    // «close» espera a que se cierre la salida; si un hijo la deja abierta, «exit» del principal y un margen.
    child.on('exit', (code) => timers.push(setTimeout(() => finish(code), EXIT_GRACE_MS)))
    child.on('close', (code) => finish(code))
  })
}

/** Un programa de fondo que lleva este tiempo sin escribir nada merece un aviso: sigue ahí y cuándo se cortará. */
export const JOB_QUIET_NOTICE_MS = 10 * 60_000

/** Los que llevan `quietMs` sin escribir nada y de los que aún no se ha avisado; quedan apuntados como avisados. */
export function quietJobs(now = Date.now(), quietMs = JOB_QUIET_NOTICE_MS): LiveJob[] {
  const out: LiveJob[] = []
  for (const j of live.values()) {
    if (noticed.has(j.id) || now - j.lastOutputAt < quietMs) continue
    noticed.add(j.id)
    out.push({ ...j })
  }
  return out
}

/**
 * Nada se queda colgado sin avisar: mira cada minuto los programas en marcha y llama a `quiet` (una vez por programa)
 * cuando uno lleva 10 minutos sin escribir nada, y a `gone` cuando ese programa acaba o se corta. Devuelve cómo pararlo.
 */
export function watchJobs(on: { quiet: (job: LiveJob, now: number) => void; gone: (job: LiveJob) => void }, everyMs = 60_000): () => void {
  goneListeners.add(on.gone)
  const timer = setInterval(() => {
    const now = Date.now()
    for (const j of quietJobs(now)) on.quiet(j, now)
  }, everyMs)
  timer.unref?.()
  return () => {
    clearInterval(timer)
    goneListeners.delete(on.gone)
  }
}

const mins = (ms: number): number => Math.max(1, Math.round(ms / 60_000))

/**
 * Por qué se cortó, en palabras de usuario ('' si acabó solo). Quien lanza el trabajo lo pone en su mensaje de fallo:
 * «Falló: tardaba demasiado (más de 20 min) y lo he parado» dice más que la última línea de ffmpeg.
 */
export function cutReason(r: Pick<JobOut, 'cut'>, opts: Pick<JobOptions, 'timeoutMs' | 'idleMs'> = {}): string {
  if (r.cut === 'timeout') return tr('tardaba demasiado (más de {n} min) y lo he parado', { n: mins(opts.timeoutMs ?? JOB_TIMEOUT_MS) })
  if (r.cut === 'idle') return tr('se quedó trabado ({n} min sin avanzar) y lo he parado', { n: mins(opts.idleMs ?? JOB_TIMEOUT_MS) })
  if (r.cut === 'abort') return tr('detenido')
  return ''
}

/**
 * Lo mismo que runJob, con el motivo del corte añadido al final de la salida: así los mensajes de fallo que enseñan
 * «la última línea» del programa enseñan por qué se paró, sin cambiar a quien lo llama.
 */
export async function runJobTold(cmd: string, args: string[] = [], opts: JobOptions = {}): Promise<JobOut> {
  const r = await runJob(cmd, args, opts)
  const why = r.cut && r.cut !== 'abort' ? cutReason(r, opts) : ''
  return why ? { ...r, out: `${r.out.trimEnd()}\n${why}`.trim() } : r
}
