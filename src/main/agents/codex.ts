import { agentEnv } from './frontera'
import { keepInFile } from './encargoFijo'
import { existsSync, promises as fsp, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentAccess, TokenUsage } from '@shared/types'
import {
  AUTH_RE,
  MODEL_UNAVAILABLE_RE,
  QUOTA_RE,
  baseName,
  clip,
  looksMissing,
  num,
  obj,
  runCli,
  safeModel,
  stderrSummary,
  str,
  todoProgress
} from './spawn'
import type { Effort, JsonlParser, ParserCallbacks, ProcessOutcome, RunAgentOptions, RunAgentResult } from './types'
import { resultText, todoTrace, unwrapShell } from './traceText'
import { tr } from '@shared/i18n'
import { withAccount } from './accounts'
import { currentSecretEnv } from './secretScope'
import { isolateCommands } from './aislar'
import { tryCodexWarmRun, type CodexLaunch } from './codexWarm'

export const CODEX_AUTH_MESSAGE = 'Sesión de Codex caducada: ejecuta `codex login` en una terminal'

/** Image paths must be sanitized relative paths (attachments/foo.png). */
const REL_IMAGE_RE = /^[\w.\-]+(\/[\w.\-]+)*$/

/** Un identificador de hilo de Codex (UUID): solo lo que es seguro poner en la línea de comandos. */
const THREAD_ID_RE = /^[0-9a-fA-F-]{36}$/

/**
 * La caja de arena de Codex en Linux (bubblewrap, «bwrap») no siempre arranca: dentro de Docker, con los espacios de
 * usuario sin privilegios apagados o con AppArmor (Ubuntu 24.04) falla al crear el espacio y Codex no puede ni leer los
 * archivos del proyecto (14 dic 2026: un Codex que revisaba no pudo leer artifacts/desglose-proyecto.md). Lo que
 * escribe entonces: «bwrap: …», «setting up uid map: Permission denied», «No permissions to create new namespace»…
 */
export const CODEX_SANDBOX_BROKEN_RE =
  /\bbwrap\b|bubblewrap|setting up uid map|(?:creat(?:e|ing)|unshare)[^\n]{0,40}namespace|namespace[^\n]{0,40}(?:permission denied|not permitted)|sandbox[^\n]{0,40}(?:denied|failed|error)|landlock[^\n]{0,40}(?:denied|failed|error|not supported)|CreateProcess(?:AsUser|WithLogon)W failed|setup refresh had errors/i

/**
 * Qué caja de arena usa Codex en Linux, por pasos, cuando la de siempre no arranca (dura lo que dure el proceso):
 *  0. la de siempre (bubblewrap);
 *  1. la antigua de Linux (Landlock, `features.use_legacy_landlock`): no necesita espacios de usuario y protege igual
 *     (solo lectura al revisar, solo el proyecto al trabajar);
 *  2. solo en kywai Cloud: sin caja de Codex. El espacio del usuario ya es un contenedor aislado (no hay nada suyo
 *     fuera del espacio) y dentro de él bwrap no puede crear espacios de nombres («bwrap: No permissions to create a
 *     new namespace», 14 dic 2026). En un equipo de verdad nunca se llega aquí: sin caja no se le quita la protección.
 */
export type CodexSandboxLevel = 0 | 1 | 2
let storedSandboxLevel: CodexSandboxLevel = 0
export function setCodexSandboxLevel(level: CodexSandboxLevel): void {
  storedSandboxLevel = level
}
/**
 * La caja que toca ahora. En kywai Cloud, desde el principio sin caja de Codex: dentro del contenedor bwrap nunca
 * arranca y los agentes tienen todos los permisos en el espacio del usuario (14 dic 2026).
 */
export function codexSandboxLevelNow(cloud = process.env.KYWAI_CLOUD === '1'): CodexSandboxLevel {
  return cloud && process.platform === 'linux' ? 2 : storedSandboxLevel
}
/** Hasta qué paso se puede bajar aquí: nada fuera de Linux, Landlock en un equipo, sin caja dentro de kywai Cloud. */
export function maxCodexSandboxLevel(platform: NodeJS.Platform = process.platform, cloud = process.env.KYWAI_CLOUD === '1'): CodexSandboxLevel {
  return platform !== 'linux' ? 0 : cloud ? 2 : 1
}

/** La caja de Windows, cuando es ella la que no arranca (no un comando al que se le negó algo). */
const WIN_SANDBOX_BROKEN_RE = /windows sandbox|CreateProcess(?:AsUser|WithLogon)W failed|setup refresh had errors/i
let winElevatedBroken = false

/**
 * Qué caja usa Codex en Windows. Con «unelevated» lee, pero un programa no puede abrir otro («spawn EPERM»): `node --test`,
 * npm y vitest fallan. Con «elevated» sí, sin poder escribir al revisar (probado en un PC, 29 dic 2026, codex 0.180.0).
 * Pide administrador al prepararse, así que kywai solo la usa si ya la tienes puesta en tu configuración de Codex, y
 * vuelve a la otra si no arranca.
 */
export function codexWinSandbox(home = process.env.CODEX_HOME || join(homedir(), '.codex')): 'elevated' | 'unelevated' {
  if (winElevatedBroken) return 'unelevated'
  try {
    const windows = /^\s*\[windows\]\s*$([\s\S]*?)(?=^\s*\[|(?![\s\S]))/m.exec(readFileSync(join(home, 'config.toml'), 'utf8'))?.[1] ?? ''
    return /^\s*sandbox\s*=\s*["']elevated["']/m.test(windows) ? 'elevated' : 'unelevated'
  } catch {
    return 'unelevated'
  }
}
export function setWinElevatedBroken(broken: boolean): void {
  winElevatedBroken = broken
}

export function codexArgs(model: string, mode: 'plan' | 'work', images: string[] = [], access: AgentAccess = 'project', effort?: Effort, resume?: string, extraMcp?: string[], isolate = isolateCommands(), sandboxLevel: CodexSandboxLevel = codexSandboxLevelNow(), schemaFile?: string | null): string[] {
  const args = ['exec']
  const resuming = !!resume && THREAD_ID_RE.test(resume)
  const imageArgs: string[] = []
  // -i takes several values: put images first so the following flags end the list.
  for (const img of images) {
    const rel = img.replace(/\\/g, '/')
    if (REL_IMAGE_RE.test(rel) && !rel.split('/').includes('..')) imageArgs.push('-i', rel)
  }
  if (!resuming) args.push(...imageArgs)
  // Con acceso completo, sin entorno protegido: puede instalar dependencias y usar internet.
  // «Aislar los comandos» (aislar.ts): con acceso completo, escribe solo en el proyecto pero sigue teniendo internet.
  const isolated = mode === 'work' && access === 'full' && isolate
  const sandbox = sandboxLevel >= 2 ? 'danger-full-access' : mode === 'plan' ? 'read-only' : access === 'full' && !isolated ? 'danger-full-access' : 'workspace-write'
  args.push('--json', '--skip-git-repo-check', '--sandbox', sandbox)
  if (isolated && sandbox === 'workspace-write') args.push('-c', 'sandbox_workspace_write.network_access=true')
  // bwrap no arranca en este equipo (ver CODEX_SANDBOX_BROKEN_RE): la caja de Landlock, sin espacios de usuario.
  if (sandboxLevel === 1 && sandbox !== 'danger-full-access') args.push('-c', 'features.use_legacy_landlock=true')
  // Al lanzarlo (runCodexCli) pasa a «elevated» si ya está preparada en este equipo: ver codexWinSandbox.
  if (process.platform === 'win32' && sandbox !== 'danger-full-access') args.push('-c', 'windows.sandbox=unelevated')
  const m = safeModel(model)
  if (m) args.push('-m', m)
  if (effort) args.push('-c', `model_reasoning_effort=${effort}`)
  // La respuesta, con una forma exacta (al arreglar un plan que llegó mal).
  if (schemaFile) args.push('--output-schema', schemaFile)
  // Servidores MCP que el usuario encendió para Codex (Ajustes › Extensiones): solo «-c clave=valor» sin comillas.
  if (extraMcp?.length) args.push(...extraMcp)
  // Retomar un hilo: `codex exec [opciones] resume <id> [-i img] -`. Las opciones no se heredan del hilo, por eso
  // van siempre; si el hilo ya no existe, Codex empieza uno nuevo sin fallar.
  if (resuming) args.push('resume', resume!, ...imageArgs)
  args.push('-') // prompt from stdin
  return args
}

/** Codex errors often embed a JSON payload in the message. */
function innerMessage(msg: string): string {
  const t = msg.trim()
  if (t.startsWith('{')) {
    try {
      const j = JSON.parse(t) as Record<string, unknown>
      const e = obj(j.error)
      return str(e?.message) || str(j.message) || t
    } catch {
      /* not JSON */
    }
  }
  return t
}

export function createCodexParser(cb: ParserCallbacks): JsonlParser {
  let lastMessage = ''
  let completed = false
  let failedMsg = ''
  const errors: string[] = []
  let threadId: string | undefined
  let sandboxBroken = ''
  const usage: TokenUsage = { input: 0, output: 0, cached: 0 }
  const sawSandbox = (text: string): void => {
    if (sandboxBroken || !text) return
    const m = CODEX_SANDBOX_BROKEN_RE.exec(text)
    if (!m) return
    const line = text.split('\n').find((l) => CODEX_SANDBOX_BROKEN_RE.test(l)) ?? m[0]
    sandboxBroken = clip(line.trim(), 200)
  }

  return {
    line(o) {
      const type = str(o.type)
      if (type === 'thread.started' && THREAD_ID_RE.test(str(o.thread_id))) {
        threadId = str(o.thread_id)
        return
      }
      if (type.startsWith('item.')) {
        const item = obj(o.item)
        if (!item) return
        const phase = type.slice(5)
        const it = str(item.type)
        const id = str(item.id) || undefined
        const finished = phase === 'completed'
        const failed = str(item.status) === 'failed'
        switch (it) {
          case 'agent_message': {
            const t = str(item.text)
            if (phase === 'completed' && t.trim()) {
              lastMessage = t
              cb.onTrace?.({ type: 'text', text: t, id })
              cb.onText?.(t)
              cb.onActivity?.('Redactando', 'text')
            }
            break
          }
          case 'reasoning': {
            const t = str(item.text)
            if (t.trim()) cb.onTrace?.({ type: 'thinking', text: t, id })
            if (t) cb.onThinking?.(t)
            break
          }
          case 'command_execution': {
            const cmd = unwrapShell(str(item.command))
            if (phase === 'started' || !id) cb.onTrace?.({ type: 'tool', id, tool: 'command', title: tr('Ejecutando: {v1}', { v1: clip(cmd, 70) }), body: cmd })
            if (finished && id) {
              const code = typeof item.exit_code === 'number' ? item.exit_code : null
              const out = str(item.aggregated_output)
              if (code) sawSandbox(out)
              cb.onTrace?.({ type: 'result', id, ok: !failed && (code == null || code === 0), output: code ? tr('{out}{v2}(código de salida {code})', { out, v2: out ? '\n' : '', code }) : out })
            }
            if (phase === 'started') cb.onActivity?.(`Ejecutando: ${clip(cmd, 40)}`, 'tool')
            break
          }
          case 'file_change': {
            const changes = (Array.isArray(item.changes) ? item.changes : []).map(obj).filter((c): c is Record<string, unknown> => !!c)
            const paths = changes.map((c) => str(c.path)).filter(Boolean)
            const names = [...new Set(paths.map(baseName))]
            const label = names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '') : 'archivos'
            const verb = (k: string): string => (k === 'add' ? 'nuevo' : k === 'delete' ? 'borrado' : 'cambiado')
            cb.onTrace?.({
              type: 'tool',
              id,
              tool: 'edit',
              title: tr('Editando {label}', { label }),
              body: changes.map((c) => `${verb(str(c.kind))}: ${str(c.path)}`).join('\n') || undefined
            })
            if (finished && id) cb.onTrace?.({ type: 'result', id, ok: !failed })
            if (paths.length) {
              cb.onActivity?.(`Editando ${label}`, 'tool')
              for (const p of paths) cb.onFile?.(p)
            } else {
              cb.onActivity?.(tr('Editando archivos'), 'tool')
            }
            break
          }
          case 'mcp_tool_call': {
            const name = [str(item.server), str(item.tool)].filter(Boolean).join(' · ') || tr('una herramienta')
            if (phase === 'started' || !id) {
              let args: string | undefined
              try {
                args = item.arguments != null ? JSON.stringify(item.arguments, null, 2) : undefined
              } catch {
                args = undefined
              }
              cb.onTrace?.({ type: 'tool', id, tool: 'other', title: tr('Usando {name}', { name }), body: args })
            }
            if (finished && id) {
              const err = str(obj(item.error)?.message) || str(item.error)
              cb.onTrace?.({ type: 'result', id, ok: !failed && !err, output: err || resultText(obj(item.result)?.content ?? item.result) })
            }
            if (phase === 'started') cb.onActivity?.(`Usando ${str(item.tool) || str(item.server) || 'una herramienta'}`, 'tool')
            break
          }
          case 'web_search': {
            const q = str(item.query)
            cb.onTrace?.({ type: 'tool', id, tool: 'web', title: q ? tr('Buscando en la web: «{clip}»', { clip: clip(q, 60) }) : tr('Buscando en la web') })
            if (finished && id) cb.onTrace?.({ type: 'result', id, ok: !failed })
            if (phase === 'started') cb.onActivity?.(tr('Buscando en la web'), 'tool')
            break
          }
          case 'todo_list': {
            const p = todoProgress(item.items, (t) => t.completed === true)
            if (p != null) cb.onProgress?.(p)
            cb.onTrace?.({ type: 'tool', id, ...todoTrace(item.items, (t) => t.completed === true, (t) => str(t.text)) })
            if (phase === 'started') cb.onActivity?.(tr('Organizando las tareas'), 'tool')
            break
          }
          case 'error': {
            // Non fatal warnings ("Model metadata ... not found") arrive as items.
            const m = str(item.message)
            sawSandbox(m)
            if (m) {
              errors.push(m)
              cb.onTrace?.({ type: 'note', text: innerMessage(m) })
            }
            break
          }
        }
        return
      }
      if (type === 'turn.completed') {
        completed = true
        const u = obj(o.usage)
        if (u) {
          usage.input += num(u.input_tokens)
          usage.cached = (usage.cached ?? 0) + num(u.cached_input_tokens)
          usage.output += num(u.output_tokens) + num(u.reasoning_output_tokens)
        }
        return
      }
      if (type === 'turn.failed') {
        failedMsg = innerMessage(str(obj(o.error)?.message) || tr('La tarea falló'))
        sawSandbox(failedMsg)
        return
      }
      if (type === 'error') {
        const m = innerMessage(str(o.message))
        sawSandbox(m)
        if (m) errors.push(m)
      }
    },

    // `codex exec` hace un solo turno: tras «turn.completed» o «turn.failed» ya no llega nada más.
    ended: () => completed || !!failedMsg,

    finish(outcome: ProcessOutcome): RunAgentResult {
      // El aviso de arranque de bwrap sin más (p. ej. «usando el bwrap incluido») no cuenta si la tarea salió bien.
      if (!completed || failedMsg) sawSandbox(outcome.stderrTail ?? '')
      const r = finishInner(outcome)
      return { ...r, ...(threadId ? { sessionId: threadId } : {}), ...(sandboxBroken ? { toolBlocked: sandboxBroken } : {}) }
    }
  }

  function finishInner(outcome: ProcessOutcome): RunAgentResult {
      if (outcome.cancelled) {
        return { ok: false, text: lastMessage, usage, errorKind: 'cancelled', errorMessage: 'Cancelada', stderrTail: outcome.stderrTail }
      }
      if (!completed && !failedMsg && looksMissing(outcome)) {
        return { ok: false, text: '', usage, errorKind: 'missing', errorMessage: tr('No se encontró el CLI de Codex') }
      }
      if (completed && !failedMsg) return { ok: true, text: lastMessage, usage }

      const errText = [failedMsg, ...errors.slice(-3), stderrSummary(outcome.stderrTail)].filter(Boolean).join(' ')
      if (MODEL_UNAVAILABLE_RE.test(errText)) {
        return {
          ok: false,
          text: lastMessage,
          usage,
          errorKind: 'failed',
          modelUnavailable: true,
          errorMessage: tr('El modelo no está disponible para tu cuenta: {clip}', { clip: clip(failedMsg || errText, 160) })
        }
      }
      if (QUOTA_RE.test(errText)) {
        return { ok: false, text: lastMessage, usage, errorKind: 'quota', errorMessage: tr('Codex alcanzó su límite de uso') }
      }
      if (AUTH_RE.test(errText)) {
        return { ok: false, text: lastMessage, usage, errorKind: 'auth', errorMessage: tr(CODEX_AUTH_MESSAGE) }
      }
      if (outcome.timedOut) {
        return { ok: false, text: lastMessage, usage, errorKind: 'failed', errorMessage: tr('El CLI dejó de responder (sin salida durante 20 min)') }
      }
      return {
        ok: false,
        text: lastMessage,
        usage,
        errorKind: 'failed',
        errorMessage: errText ? clip(errText, 200) : outcome.spawnError ? tr('No se pudo lanzar: {clip}', { clip: clip(outcome.spawnError.message, 180) }) : tr('Codex terminó con un error (código {v1})', { v1: outcome.code ?? '?' })
      }
  }
}

const RECONNECT_RE = /^Reconnecting\b|Falling back from WebSockets/i

/**
 * Cuánto tarda cada parte (4 dic 2026: un «OK» de Codex tardó 18 s en la prueba de agentes del equipo): hasta que el
 * programa arranca (thread.started), hasta el primer texto, y cuántas veces reintentó la conexión con OpenAI.
 */
export function timedCodexParser(parser: JsonlParser, started = Date.now()): JsonlParser {
  let startupMs: number | undefined
  let firstTextMs: number | undefined
  let retries = 0
  return {
    ...parser,
    line(o) {
      const at = Date.now() - started
      const type = str(o.type)
      if (startupMs === undefined && type === 'thread.started') startupMs = at
      const item = obj(o.item)
      if (firstTextMs === undefined && type === 'item.completed' && str(item?.type) === 'agent_message') firstTextMs = at
      if ((type === 'error' && RECONNECT_RE.test(str(o.message))) || (str(item?.type) === 'error' && RECONNECT_RE.test(str(item?.message)))) retries++
      parser.line(o)
    },
    finish(outcome) {
      const res = parser.finish(outcome)
      return { ...res, timing: { warm: false, startupMs, firstTextMs, totalMs: Date.now() - started, retries } }
    }
  }
}

/**
 * kywai cloud: el lanzamiento del Codex que se queda encendido para este agente (codexWarm.ts), o null si aún no puede
 * entrar (sin sesión de ChatGPT ni clave de OpenAI).
 */
export function codexWarmLaunch(agent: Pick<RunAgentOptions['agent'], 'provider' | 'accountId'>): CodexLaunch | null {
  const run = withAccount<{ env?: Record<string, string>; unsetEnv?: string[] }>(agent, {})
  const env: Record<string, string | undefined> = { ...agentEnv(), ...run.env }
  for (const k of run.unsetEnv ?? []) delete env[k]
  const home = env.CODEX_HOME || join(env.HOME || homedir(), '.codex')
  if (!env.OPENAI_API_KEY && !env.CODEX_API_KEY && !existsSync(join(home, 'auth.json'))) return null
  return { command: 'codex', env }
}

export async function runCodex(opts: RunAgentOptions): Promise<RunAgentResult> {
  // kywai cloud: por el Codex que se queda encendido (sin esperar a que arranque). No para retomar un hilo, con
  // imágenes, con extensiones propias ni con secretos del proyecto: esos van como siempre con `codex exec`.
  const launch = process.env.KYWAI_CLOUD === '1' && !opts.schema && !opts.resume && !opts.images?.length && !opts.extraMcp && !Object.keys(currentSecretEnv()).length ? codexWarmLaunch(opts.agent) : null
  if (launch) {
    const started = Date.now()
    const parser = timedCodexParser(createCodexParser(opts), started)
    const res = await tryCodexWarmRun(opts.agent.id, launch, {
      prompt: opts.prompt,
      cwd: opts.cwd,
      mode: opts.mode,
      access: opts.access ?? 'project',
      model: safeModel(opts.model) ?? '',
      effort: opts.effort,
      signal: opts.signal,
      parser,
      onStall: (text) => opts.onActivity?.(text, 'tool')
    })
    // Si su caja de arena no arrancó, se repite con `codex exec` y la siguiente caja.
    if (res) return retryWithNextSandbox(opts, { ...res, timing: res.timing ? { ...res.timing, warm: true } : undefined })
  }
  const res = await retryWithNextSandbox(opts, await runCodexCli(opts))
  // Un Codex viejo no conoce «--output-schema» y otro puede no aceptar el esquema: se le pide igual, solo con palabras.
  if (opts.schema && !res.ok && /output-schema|schema/i.test(`${res.errorMessage ?? ''} ${res.stderrTail ?? ''}`) && !opts.signal.aborted) return retryWithNextSandbox(opts, await runCodexCli({ ...opts, schema: undefined }))
  return res
}

/**
 * La caja de arena no arrancó y Codex no pudo ni leer el proyecto (toolBlocked): se repite con la siguiente caja
 * (ver CodexSandboxLevel) y desde entonces se usa esa. No es un fallo del trabajo: el resultado lo sigue diciendo si
 * ninguna caja sirve.
 */
async function retryWithNextSandbox(opts: RunAgentOptions, first: RunAgentResult): Promise<RunAgentResult> {
  let res = first
  if (process.platform === 'win32' && !winElevatedBroken && WIN_SANDBOX_BROKEN_RE.test(res.toolBlocked ?? '') && !opts.signal?.aborted && res.errorKind !== 'cancelled') {
    winElevatedBroken = true
    opts.onActivity?.(tr('La caja de arena de Codex no arrancó: lo repito con la básica de Windows'), 'tool')
    res = { ...(await runCodexCli({ ...opts, resume: undefined })), sandboxFallback: true }
  }
  while (res.toolBlocked && codexSandboxLevelNow() < maxCodexSandboxLevel() && !opts.signal?.aborted && res.errorKind !== 'cancelled') {
    // Con acceso completo y sin aislar no hay caja de Codex: el fallo no es de la caja y no se repite.
    if (codexArgs('', opts.mode, [], opts.access).includes('danger-full-access')) break
    setCodexSandboxLevel((codexSandboxLevelNow() + 1) as CodexSandboxLevel)
    opts.onActivity?.(codexSandboxLevelNow() === 1 ? tr('La caja de arena de Codex (bwrap) no arrancó: lo repito con la de Landlock') : tr('La caja de arena de Codex no arranca dentro de kywai Cloud: lo repito sin ella (tu espacio ya está aislado)'), 'tool')
    res = { ...(await runCodexCli({ ...opts, resume: undefined })), sandboxFallback: true }
  }
  return res
}

function runCodexCli(opts: RunAgentOptions): Promise<RunAgentResult> {
  // «Otra cuenta»: se lanza con su propia carpeta de sesión; el de siempre, tal cual (ver accounts.ts).
  const run = withAccount(opts.agent, {
    command: 'codex',
    args: codexArgs(opts.model, opts.mode, opts.images, opts.access, opts.effort, opts.resume, opts.extraMcp?.args, undefined, undefined, opts.schema ? keepInFile(JSON.stringify(opts.schema), 'json') : null),
    cwd: opts.cwd,
    ...(opts.extraMcp && Object.keys(opts.extraMcp.env).length ? { env: opts.extraMcp.env } : {}),
    stdin: opts.prompt,
    signal: opts.signal,
    parser: timedCodexParser(createCodexParser(opts)),
    onStall: (text: string) => opts.onActivity?.(text, 'tool')
  })
  const args = run.args.map((a) => (a === 'windows.sandbox=unelevated' ? `windows.sandbox=${codexWinSandbox(run.env?.CODEX_HOME)}` : a))
  return runCli({ ...run, args })
}

// ---------- Real rate limits from the persisted sessions (~/.codex/sessions) ----------

export interface CodexRateWindow {
  usedPercent: number
  windowMinutes: number | null
  resetsAt: number | null
}

export interface CodexRateLimits {
  windows: { primary?: CodexRateWindow; secondary?: CodexRateWindow }
  reachedType: string | null
  planType: string | null
  /** mtime of the rollout file the data came from. */
  updatedAt: number
  file: string
}

/** Extract the balanced JSON object that starts at `start` ('{'). */
export function balancedObject(text: string, start: number): string | null {
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
      continue
    }
    if (c === '"') inStr = true
    else if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return null
}

function parseWindow(v: unknown): CodexRateWindow | undefined {
  const w = obj(v)
  if (!w || typeof w.used_percent !== 'number') return undefined
  const resets = typeof w.resets_at === 'number' ? w.resets_at * 1000 : null
  return {
    usedPercent: w.used_percent,
    windowMinutes: typeof w.window_minutes === 'number' ? w.window_minutes : null,
    resetsAt: resets
  }
}

/** Find the LAST `"rate_limits":{...}` object with data in a chunk of rollout JSONL. */
export function lastRateLimitsIn(text: string): Record<string, unknown> | null {
  const key = '"rate_limits":'
  let idx = text.lastIndexOf(key)
  while (idx >= 0) {
    const brace = text.indexOf('{', idx + key.length)
    const between = text.slice(idx + key.length, brace)
    if (brace > 0 && /^\s*$/.test(between)) {
      const json = balancedObject(text, brace)
      if (json) {
        try {
          const o = JSON.parse(json) as Record<string, unknown>
          const limitId = str(o.limit_id)
          if ((!limitId || limitId === 'codex') && (obj(o.primary) || obj(o.secondary))) return o
        } catch {
          /* partial line */
        }
      }
    }
    idx = idx > 0 ? text.lastIndexOf(key, idx - 1) : -1
  }
  return null
}

async function listDirsDesc(dir: string, re: RegExp): Promise<string[]> {
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true })
    return entries
      .filter((e) => e.isDirectory() && re.test(e.name))
      .map((e) => e.name)
      .sort((a, b) => Number(b) - Number(a))
  } catch {
    return []
  }
}

async function readTail(file: string, size: number, bytes: number): Promise<string> {
  const fh = await fsp.open(file, 'r')
  try {
    const len = Math.min(size, bytes)
    const buf = Buffer.alloc(len)
    await fh.read(buf, 0, len, size - len)
    return buf.toString('utf8')
  } finally {
    await fh.close()
  }
}

/** Newest rollout files (walks YYYY/MM/DD newest-first, a few days deep), sorted by mtime desc. */
async function newestRollouts(root: string, maxDays = 4): Promise<{ file: string; mtime: number; size: number }[]> {
  const out: { file: string; mtime: number; size: number }[] = []
  let days = 0
  for (const y of await listDirsDesc(root, /^\d{4}$/)) {
    for (const m of await listDirsDesc(join(root, y), /^\d{1,2}$/)) {
      for (const d of await listDirsDesc(join(root, y, m), /^\d{1,2}$/)) {
        const dayDir = join(root, y, m, d)
        let names: string[] = []
        try {
          names = (await fsp.readdir(dayDir)).filter((n) => n.startsWith('rollout-') && n.endsWith('.jsonl'))
        } catch {
          /* ignore */
        }
        for (const n of names) {
          try {
            const st = await fsp.stat(join(dayDir, n))
            out.push({ file: join(dayDir, n), mtime: st.mtimeMs, size: st.size })
          } catch {
            /* ignore */
          }
        }
        if (++days >= maxDays) return out.sort((a, b) => b.mtime - a.mtime)
      }
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime)
}

export async function readCodexRateLimits(codexHome = process.env.CODEX_HOME || join(homedir(), '.codex')): Promise<CodexRateLimits | null> {
  const files = await newestRollouts(join(codexHome, 'sessions'))
  for (const f of files.slice(0, 15)) {
    for (const bytes of [256 * 1024, 4 * 1024 * 1024]) {
      let tail: string
      try {
        tail = await readTail(f.file, f.size, bytes)
      } catch {
        break
      }
      const rl = lastRateLimitsIn(tail)
      if (rl) {
        return {
          windows: { primary: parseWindow(rl.primary), secondary: parseWindow(rl.secondary) },
          reachedType: rl.rate_limit_reached_type == null ? null : String(rl.rate_limit_reached_type),
          planType: rl.plan_type == null ? null : String(rl.plan_type),
          updatedAt: f.mtime,
          file: f.file
        }
      }
      if (f.size <= bytes) break
    }
  }
  return null
}
