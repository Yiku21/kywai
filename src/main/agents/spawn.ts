import { agentEnv } from './frontera'
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { waitForFolderAccess } from '../macPermissions'
import type { JsonlParser, ProcessOutcome, RunAgentResult } from './types'
import { tr } from '@shared/i18n'
import { currentSecretEnv, redactSecrets } from './secretScope'
import { envDeRutina } from './guardaMain'

const IS_WIN = process.platform === 'win32'
const STDERR_KEEP = 4096
/** Kill the CLI if it produces no output at all for this long. */
const IDLE_TIMEOUT_MS = 20 * 60 * 1000
/**
 * Tras el corte por silencio: si el CLI no se cierra (p. ej. parado en una ventana de permisos de macOS, que no
 * atiende a SIGTERM), se le fuerza con SIGKILL y, si ni así, la tarea se da por terminada igualmente.
 */
const KILL_GRACE_MS = 10_000
const ABORT_KILL_GRACE_MS = 2000
const ABORT_GIVE_UP_MS = 5000
const EXIT_GRACE_MS = 3000
/**
 * Cuánto se espera a que se cierre un programa que ya dio su trabajo por terminado (JsonlParser.ended). Codex dejó
 * encendido un servidor de prueba y no se cerró: kywai esperó 8 minutos, lo tomó por atascado y otro agente rehízo lo que
 * ya estaba hecho (carrera en un PC con Windows, 29 dic 2026).
 */
const ENDED_GRACE_MS = 5000
/** Tras cortarlo, lo que se espera a que muera de verdad: en Windows, vivo, aún tiene archivos bloqueados. */
const ENDED_KILL_MS = 2000
const GIVE_UP_MS = 30_000
/**
 * Sin salida durante este rato se avisa (una vez por silencio): suele ser una ventana de permisos de macOS o del
 * llavero que solo se puede contestar delante del equipo, y así se ve desde el móvil sin esperar los 20 minutos.
 */
export const STALL_NOTICE_MS = 3 * 60 * 1000
/**
 * Lo más que se deja trabajar a un programa sin escribir nada en pantalla aunque deje rastro en sus archivos: si ese
 * rastro fuera de otra ejecución del mismo programa (dos OpenCode a la vez), una tarea colgada no se quedaría su puesto
 * para siempre.
 */
export const QUIET_WORK_MAX_MS = 60 * 60 * 1000
export const STALL_NOTICE =
  'Lleva 3 min sin dar señales: si sigue así, puede que espere un aviso de permisos en la pantalla del servidor'

/** Model names allowed as CLI arguments. Anything else is dropped. */
export const MODEL_RE = /^[\w.:\-\/]+$/

export function safeModel(model: string | undefined): string | null {
  const m = (model ?? '').trim()
  return m && MODEL_RE.test(m) ? m : null
}

/** Arguments are only fixed flags, validated models or sanitized relative paths. */
// Letras y números de cualquier idioma (rutas con acentos), nunca los caracteres que interpreta una consola.
const PLAIN_ARG = /^[\p{L}\p{N}_.:\-\/=,@]+$/u
const QUOTABLE_ARG = /^[\p{L}\p{N}_.:\-\/=,@ ]+$/u

/** Quote one argument for shell:true (cmd.exe or /bin/sh). Throws on anything unsafe. */
export function quoteArg(arg: string): string {
  if (PLAIN_ARG.test(arg)) return arg
  if (QUOTABLE_ARG.test(arg)) return `"${arg}"`
  throw new Error(tr('Argumento no permitido para el CLI: {v1}', { v1: JSON.stringify(arg) }))
}

export function buildCommandLine(command: string, args: string[]): string {
  if (!/^[\w.\-]+$/.test(command)) throw new Error(tr('Comando no permitido: {command}', { command }))
  return [command, ...args.map(quoteArg)].join(' ')
}

function groupAlive(pid: number): boolean {
  try {
    process.kill(-pid, 0)
    return true
  } catch {
    return false
  }
}

export function killTree(child: ChildProcess, sig: NodeJS.Signals = 'SIGTERM', forceAfterMs = ABORT_KILL_GRACE_MS): void {
  const pid = child.pid
  if (!pid) return
  const send = (s: NodeJS.Signals): void => {
    try {
      if (IS_WIN) {
        const k = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
        k.on('error', () => child.kill())
      } else {
        try {
          process.kill(-pid, s)
        } catch {
          child.kill(s)
        }
      }
    } catch {
      /* already gone */
    }
  }
  send(sig)
  if (!IS_WIN && sig === 'SIGTERM' && forceAfterMs > 0) {
    const force = setTimeout(() => send('SIGKILL'), forceAfterMs)
    force.unref?.()
    child.once('close', () => {
      if (!groupAlive(pid)) clearTimeout(force)
    })
  }
}

export interface CliRun {
  command: string
  args: string[]
  cwd: string
  stdin: string
  signal: AbortSignal
  parser: JsonlParser
  env?: Record<string, string>
  /** Variables que el CLI no debe ver (por ejemplo una clave de API que se cobraría por uso). */
  unsetEnv?: string[]
  /** Se llama con STALL_NOTICE si el CLI lleva STALL_NOTICE_MS sin escribir nada. */
  onStall?: (text: string) => void
  /** Está esperando que el usuario conteste (un permiso): su silencio no es un cuelgue y no se corta. */
  isWaitingUser?: () => boolean
  /**
   * Archivos o carpetas donde el programa deja rastro mientras trabaja aunque no escriba nada en pantalla (OpenCode
   * con sus subagentes: su registro y su base de datos se tocan en cada paso). Si se tocaron desde la última señal,
   * sigue vivo: ni se avisa de silencio ni se corta a los 20 min (con un tope: QUIET_WORK_MAX_MS sin pantalla). Si es
   * una función, se pregunta cada vez (las rutas de esta ejecución pueden aparecer después de lanzarla).
   */
  activityPaths?: string[] | (() => string[])
  /**
   * El encargo entra por stdin desde un archivo, no desde la tubería de Node (que por dentro es un socket). Crush y
   * Cline solo leen stdin si es un archivo o una tubería de verdad: con el socket decían «No prompt provided» o
   * «interactive mode requires a TTY» y nunca hacían el encargo.
   */
  stdinFile?: boolean
}

/** ¿Se tocó alguno de estos archivos (o un archivo dentro de estas carpetas, sin bajar de nivel) después de `sinceMs`? */
export function touchedSince(paths: string[], sinceMs: number): boolean {
  for (const p of paths) {
    try {
      const st = statSync(p)
      if (st.mtimeMs > sinceMs) return true
      if (!st.isDirectory()) continue
      for (const name of readdirSync(p).slice(-500)) {
        try {
          const f = statSync(join(p, name))
          if (f.isFile() && f.mtimeMs > sinceMs) return true
        } catch {
          /* se borró mientras se miraba */
        }
      }
    } catch {
      /* no existe (todavía) */
    }
  }
  return false
}

/**
 * Spawn a CLI through the shell (needed for npm .cmd shims on Windows). The user text NEVER goes
 * in the command line: it is written to stdin. stdout is parsed as JSONL.
 */
export async function runCli(run: CliRun): Promise<RunAgentResult> {
  // En macOS, antes de lanzar: si la carpeta está retenida por una ventana de permisos, se avisa al momento y se
  // espera la respuesta (el agente no se queda colgado sin saber por qué); si macOS la deniega, se dice cómo darla.
  const denied = await waitForFolderAccess(run.cwd, { signal: run.signal, onWaiting: run.onStall })
  if (denied && run.signal.aborted) return run.parser.finish({ code: null, stderrTail: '', cancelled: true })
  if (denied) return { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: denied }
  return runCliProcess(run)
}

function runCliProcess(run: CliRun): Promise<RunAgentResult> {
  return new Promise((resolve) => {
    let cmdline: string
    try {
      cmdline = buildCommandLine(run.command, run.args)
    } catch (e) {
      resolve(run.parser.finish({ code: null, stderrTail: '', spawnError: e as Error, cancelled: false }))
      return
    }
    if (run.signal.aborted) {
      resolve(run.parser.finish({ code: null, stderrTail: '', cancelled: true }))
      return
    }

    // Los secretos del proyecto van como variables del programa (los de kywai, como la cuenta, mandan sobre ellos).
    const base: NodeJS.ProcessEnv = { ...agentEnv(), ...currentSecretEnv(), NO_COLOR: '1', FORCE_COLOR: '0', ...run.env }
    // En una tarea de rutina, git usa los ganchos de kywai: no publica en main, master ni etiquetas (guardaMain.ts).
    const env: NodeJS.ProcessEnv = { ...base, ...envDeRutina(base) }
    for (const k of run.unsetEnv ?? []) delete env[k]
    // Solo lo puede leer este usuario y se borra al terminar (en Linux y macOS, nada más arrancar el programa).
    let stdinDir = ''
    let stdinFd: number | undefined
    if (run.stdinFile) {
      try {
        stdinDir = mkdtempSync(join(tmpdir(), 'kywai-stdin-'))
        const file = join(stdinDir, 'encargo')
        writeFileSync(file, run.stdin, { encoding: 'utf8', mode: 0o600 })
        stdinFd = openSync(file, 'r')
      } catch {
        stdinFd = undefined
      }
    }
    const dropStdin = (): void => {
      if (stdinFd !== undefined) { try { closeSync(stdinFd) } catch { /* ya cerrado */ } stdinFd = undefined }
      if (stdinDir) { try { rmSync(stdinDir, { recursive: true, force: true }) } catch { /* Windows: aún abierto */ } }
    }
    const options: SpawnOptions = { shell: true, cwd: run.cwd, windowsHide: true, detached: !IS_WIN, env }
    if (stdinFd !== undefined) options.stdio = [stdinFd, 'pipe', 'pipe']
    const child = spawn(cmdline, options)
    const fromFile = stdinFd !== undefined
    if (fromFile && !IS_WIN) dropStdin()

    let stdoutBuf = ''
    let stderrTail = ''
    let cancelled = false
    let timedOut = false
    let spawnError: Error | undefined
    let done = false
    let idleTimer: NodeJS.Timeout | undefined
    let stallTimer: NodeJS.Timeout | undefined
    let abortGiveUpTimer: NodeJS.Timeout | undefined
    let exitGraceTimer: NodeJS.Timeout | undefined
    let endedTimer: NodeJS.Timeout | undefined
    let cutting = false

    // Última señal de vida: salida por pantalla o, si el programa lo admite, rastro en sus archivos (activityPaths).
    let lastSignAt = Date.now()
    let lastOutputAt = lastSignAt
    const workingQuietly = (): boolean => {
      if (!run.activityPaths || Date.now() - lastOutputAt > QUIET_WORK_MAX_MS) return false
      const paths = typeof run.activityPaths === 'function' ? run.activityPaths() : run.activityPaths
      return paths.length > 0 && touchedSince(paths, lastSignAt)
    }
    const resetIdle = (output = false): void => {
      lastSignAt = Date.now()
      if (output) lastOutputAt = lastSignAt
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        if (run.isWaitingUser?.() || workingQuietly()) return resetIdle()
        timedOut = true
        killTree(child)
        setTimeout(() => {
          if (done) return
          killTree(child, 'SIGKILL')
          setTimeout(() => finish(null), GIVE_UP_MS).unref()
        }, KILL_GRACE_MS).unref()
      }, IDLE_TIMEOUT_MS)
      if (stallTimer) clearTimeout(stallTimer)
      if (run.onStall) stallTimer = setTimeout(() => (run.isWaitingUser?.() || workingQuietly() ? resetIdle() : run.onStall?.(STALL_NOTICE)), STALL_NOTICE_MS)
    }
    resetIdle()

    const handleLine = (raw: string): void => {
      const line = raw.trim()
      if (!line) return
      if (line.startsWith('{')) {
        let obj: unknown
        try {
          obj = JSON.parse(line)
        } catch {
          run.parser.raw?.(line)
          return
        }
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          try {
            run.parser.line(obj as Record<string, unknown>)
          } catch (e) {
            console.error('[cowork] parser error', e)
          }
        }
      } else {
        run.parser.raw?.(line)
      }
    }

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      if (cancelled || done || cutting) return
      resetIdle(true)
      if (run.parser.chunk) {
        run.parser.chunk(chunk)
        return
      }
      stdoutBuf += chunk
      let nl: number
      while ((nl = stdoutBuf.indexOf('\n')) >= 0) {
        const line = stdoutBuf.slice(0, nl)
        stdoutBuf = stdoutBuf.slice(nl + 1)
        handleLine(line)
      }
      // Si aún escribe algo, la cuenta empieza otra vez.
      if (run.parser.ended?.()) {
        if (endedTimer) clearTimeout(endedTimer)
        endedTimer = setTimeout(() => {
          if (done || cancelled) return
          cutting = true
          endedTimer = setTimeout(() => finish(0), ENDED_KILL_MS)
          child.once('exit', () => finish(0))
          killTree(child)
        }, ENDED_GRACE_MS)
      }
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-STDERR_KEEP)
    })
    child.stdin?.on('error', () => {
      /* EPIPE if the CLI exits early */
    })

    const onAbort = (): void => {
      if (done || cancelled) return
      cancelled = true
      killTree(child, 'SIGTERM', ABORT_KILL_GRACE_MS)
      abortGiveUpTimer = setTimeout(() => {
        killTree(child, 'SIGKILL', 0)
        child.stdout?.destroy()
        child.stderr?.destroy()
        finish(null)
      }, ABORT_KILL_GRACE_MS + ABORT_GIVE_UP_MS)
      abortGiveUpTimer.unref?.()
    }
    if (run.signal.aborted) onAbort()
    else run.signal.addEventListener('abort', onAbort, { once: true })

    const finish = (code: number | null): void => {
      if (done) return
      done = true
      dropStdin()
      if (idleTimer) clearTimeout(idleTimer)
      if (stallTimer) clearTimeout(stallTimer)
      if (abortGiveUpTimer) clearTimeout(abortGiveUpTimer)
      if (exitGraceTimer) clearTimeout(exitGraceTimer)
      if (endedTimer) clearTimeout(endedTimer)
      run.signal.removeEventListener('abort', onAbort)
      // Si se canceló y aún queda algún nieto vivo en su grupo de procesos, se remata antes de devolver el resultado.
      if ((cancelled || timedOut) && !IS_WIN && child.pid && groupAlive(child.pid)) killTree(child, 'SIGKILL', 0)
      if (!cancelled && stdoutBuf.trim()) handleLine(stdoutBuf)
      stdoutBuf = ''
      const outcome: ProcessOutcome = { code, stderrTail: redactSecrets(stderrTail), spawnError, cancelled, timedOut }
      let result: RunAgentResult
      try {
        result = run.parser.finish(outcome)
      } catch (e) {
        result = {
          ok: false,
          text: '',
          usage: { input: 0, output: 0 },
          errorKind: 'failed',
          errorMessage: tr('Error interno: {message}', { message: (e as Error).message })
        }
      }
      if (timedOut && result.ok === false && result.errorKind === 'failed') {
        result.errorMessage = tr('El CLI dejó de responder (sin salida durante 20 min)')
      }
      resolve(result)
    }

    child.on('error', (err) => {
      spawnError = err
      finish(null)
    })
    child.on('exit', (code) => {
      if (done || exitGraceTimer) return
      exitGraceTimer = setTimeout(() => {
        if ((cancelled || timedOut) && !IS_WIN && child.pid && groupAlive(child.pid)) killTree(child, 'SIGKILL', 0)
        finish(code)
      }, EXIT_GRACE_MS)
      exitGraceTimer.unref?.()
    })
    child.on('close', (code) => finish(code))

    if (!fromFile) {
      child.stdin?.write(run.stdin, 'utf8')
      child.stdin?.end()
    }
  })
}

/** Is the CLI available on PATH? (no network, no paid calls) */
export function commandExists(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!/^[\w.\-]+$/.test(name)) return resolve(false)
    const p = IS_WIN
      ? spawn('where.exe', [name], { windowsHide: true, stdio: 'ignore' })
      : spawn('sh', ['-c', `command -v ${name}`], { stdio: 'ignore' })
    const t = setTimeout(() => {
      p.kill()
      resolve(false)
    }, 8000)
    p.on('error', () => {
      clearTimeout(t)
      resolve(false)
    })
    p.on('close', (code) => {
      clearTimeout(t)
      resolve(code === 0)
    })
  })
}

// ---------- helpers shared by the parsers ----------

/** cmd.exe "not recognized" / sh "not found" → the CLI is not installed. */
export function looksMissing(outcome: ProcessOutcome): boolean {
  if (outcome.spawnError && (outcome.spawnError as NodeJS.ErrnoException).code === 'ENOENT') return true
  if (outcome.code === 9009 || outcome.code === 127) return true
  return /is not recognized as an internal or external command|no se reconoce como un comando|command not found/i.test(
    outcome.stderrTail
  )
}

export function baseName(p: unknown): string {
  if (typeof p !== 'string' || !p) return 'un archivo'
  const parts = p.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] || p
}

export function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/** Last meaningful line of stderr, without ANSI codes. */
export function stderrSummary(stderr: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = stderr.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
  // Sin procesos o hilos libres (el límite del contenedor del espacio, 29 nov 2026) o muerte súbita del CLI: se dice claro,
  // no «Aborted (core dumped)» a secas, que parecía un fallo de cada agente.
  const exhausted = processLimitCause(clean)
  if (exhausted) return exhausted
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    // Avisos que no son el error (Claude Code con otra API: «doesn't recognize the model … assumes a context window»).
    .filter((l) => l && !/^(warning:|ripgrep is not available|\(node:|\(use `node)/i.test(l) && !/doesn't recognize the model/i.test(l))
  // Errores en JSON repartido en varias líneas (OpenCode: { "name": …, "data": { "message": …, "ref": "err_…" } }):
  // las últimas líneas son solo llaves y la referencia interna. Se enseña el mensaje, que es lo que se entiende.
  const messages = [...clean.matchAll(/"message"\s*:\s*"((?:[^"\\]|\\.)+)"/g)].map((m) => m[1].replace(/\\"/g, '"'))
  if (messages.length && /^[}\]),\s]*$/.test(lines[lines.length - 1] ?? '')) return messages[messages.length - 1].slice(0, 300)
  return lines.slice(-3).join(' ').slice(0, 300)
}

export const PROCESS_LIMIT_RE =
  /\bEAGAIN\b|resource temporarily unavailable|pids? limit|process or thread limit|failed to start [^\n]{0,40}thread|(?:can't|cannot|unable to) (?:create|spawn|start) (?:a |new )?(?:native )?thread|pthread_create/i
export const CORE_DUMP_RE = /\baborted \(core dumped\)|\bcore dumped\b/i
export const PROCESS_LIMIT_MESSAGE =
  'Se agotaron los procesos o hilos que permite el equipo (en kywai cloud, el límite de tu espacio): espera un momento y vuelve a intentarlo; si se repite, avisa a la administración'
export const CORE_DUMP_MESSAGE =
  'El programa del agente se cerró de golpe («Aborted, core dumped»): suele pasar por falta de procesos, hilos o memoria en el equipo'

/** Si el error del CLI es falta de procesos/hilos o un aborto súbito, la frase que lo explica (con la línea original detrás); si no, ''. */
export function processLimitCause(clean: string): string {
  const detail = (re: RegExp): string => (clean.split(/\r?\n/).find((l) => re.test(l)) ?? '').trim().slice(0, 140)
  if (PROCESS_LIMIT_RE.test(clean)) return [tr(PROCESS_LIMIT_MESSAGE), detail(PROCESS_LIMIT_RE)].filter(Boolean).join(': ')
  if (CORE_DUMP_RE.test(clean)) return [tr(CORE_DUMP_MESSAGE), detail(CORE_DUMP_RE)].filter(Boolean).join(': ')
  return ''
}

export const AUTH_RE =
  /authenticat|\blog ?in\b|oauth|api[ _-]?key|unauthori[sz]ed|\b401\b|not logged|session expired|credentials|refresh token|token (has )?expired/i
export const QUOTA_RE =
  /usage limit|rate limit|rate_limit|limit reached|quota|\b429\b|too many requests|resource[_ ]exhausted|out of credits|spend.?control|insufficient (?:credits|balance|funds)|payment required|credit balance is too low/i
export const MODEL_UNAVAILABLE_RE =
  /model[^.\n]{0,80}(not supported|not found|does not exist|not available|unknown|invalid|no existe)|unknown model|invalid model/i

/** Progress 0..1 from a list of todos with some notion of "completed". */
export function todoProgress(items: unknown, isDone: (item: Record<string, unknown>) => boolean): number | null {
  if (!Array.isArray(items) || items.length === 0) return null
  const list = items.filter((i): i is Record<string, unknown> => !!i && typeof i === 'object')
  if (!list.length) return null
  const done = list.filter(isDone).length
  return Math.max(0, Math.min(1, done / list.length))
}

export function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

export function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

export function obj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}
