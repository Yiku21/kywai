// Hermes Agent (Nous Research) como coordinador. Se ejecuta en modo «una sola consulta» y devuelve
// solo la respuesta final; su modelo y proveedor los decide su propia configuración (p. ej. OmniRoute).
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AUTH_RE, QUOTA_RE, clip, looksMissing, runCli, safeModel, stderrSummary } from './spawn'
import { EMPTY_USAGE, type JsonlParser, type RunAgentOptions, type RunAgentResult } from './types'
import { tr } from '@shared/i18n'
import type { AgentConfig } from '@shared/types'
import { hermesHomeToolsets } from '../hermesHomeMcp'
import { ensureOmniRouteForHermes, hermesNeedsSpaceOmniRoute, withOmniRoute } from '../omniroute'
import type { HermesMovedToSpace, HermesSpaceMove } from '../hermesSpaceFallback'
import { HERMES_ENDPOINT_NAMES, HERMES_KEY_ENV, hermesReserveKeyId } from '../hermesEndpoint'
import { savedAgentKey } from './generic'
import { hermesGatewaySeen, noteHermesUse, warmHermesGateway } from './hermesGateway'
import { currentSecretEnv, secretScope } from './secretScope'
import { takeSqueezeTotals } from '../outputSqueeze'

/**
 * Para planificar, Hermes lee el proyecto y los adjuntos con sus herramientas de archivos y su terminal, como Claude,
 * Codex y Gemini (14 dic 2026: antes planificaba sin ellas y encargaba a Claude que le leyera un documento). Su
 * CLI no tiene modo de solo lectura: el encargo del plan le dice que solo mire y no cambie, instale ni ejecute el
 * trabajo. Sin subagentes propios (delegation): el reparto lo hace kywai.
 */
export const HERMES_PLAN_TOOLSETS = 'web,file,terminal,memory,skills,todo,session_search'
export const HERMES_WORK_TOOLSETS = 'web,file,terminal,memory,skills,todo,vision'
/**
 * Respuesta al momento: una sola herramienta, la más pequeña (Hermes pide al menos una). Con las del plan, su encargo
 * pasaba de 2 200 a 5 000 tokens; en el triaje no usa ninguna (o responde, o dice MIRAR/PLAN).
 */
export const HERMES_QUICK_TOOLSETS = 'todo'

/** Hermes antiguo que no conoce `--reasoning`: se repite sin él. */
const UNKNOWN_REASONING_RE = /unrecognized arguments?:[^\n]*--reasoning|no such option:?\s*--reasoning/i

/** Avisos de arranque, actualizaciones e identificadores que no forman parte de la respuesta. */
const NOISE = /^(\s*[⚠✓✗→•…]|hermes:|Preparing the isolated|session_id:|\s*Restored hermes|install out of sync)/i

/**
 * Un plan normal le lleva 20–60 s, pero uno grande (mucho contexto y seis tareas) puede pasar de 2 minutos solo en
 * escribirse: el 13 oct, uno de 11 000 palabras tardó 2 min 14 s con Fable 5.1 y con Opus 5 por OmniRoute se cortó a
 * los 3 minutos (y lo repitió otro agente desde cero). Hermes en modo -Q no enseña nada hasta el final, así que no
 * se distingue «escribiendo» de «colgado»: pasado esto, su modelo no responde y planifica el siguiente.
 */
export const HERMES_PLAN_TIMEOUT_MS = 6 * 60_000

/** El gateway de Hermes rechaza la sesión por un toolset que no está en su configuración. */
export const INVALID_TOOLSET_RE = /invalid toolset name|unknown toolset/i

/** Este Hermes ya rechazó un servidor de la carpeta de la tarea: no se le vuelven a pedir mientras kywai esté abierto. */
let rejectsTaskServers = false
/** Solo para las pruebas. */
export function resetHermesTaskServers(): void {
  rejectsTaskServers = false
}

/** Lo más que se espera al gateway antes de una tarea (encenderlo lleva de 13 a 35 s; «hermes chat» lo haría igual). */
const GATEWAY_WAIT_MS = 40_000

/**
 * Los servidores MCP que Hermes puede usar de verdad en una tarea. Con gateway, la sesión la abre él y solo conoce los
 * de ~/.hermes (hermesHomeMcp.ts): los de HERMES_MANAGED_DIR los rechaza SIEMPRE, con la sesión entera. Hasta el 30 dic
 * 2026 se le pedían en cada tarea, fallaba, se repetía sin ellos («Hermes no admite esas herramientas») y el encargo
 * seguía diciéndole que los tenía. `task` = se le pueden pasar los de la tarea (un Hermes antiguo, sin gateway).
 */
export async function hermesTaskServers(ids: string[], home: string[] = hermesHomeToolsets()): Promise<{ task: boolean; ids: string[] }> {
  if (!ids.length) return { task: false, ids: [] }
  if (!rejectsTaskServers && !hermesGatewaySeen()) {
    let timer: NodeJS.Timeout | undefined
    const wait = new Promise<false>((ok) => {
      timer = setTimeout(() => ok(false), GATEWAY_WAIT_MS)
    })
    await Promise.race([warmHermesGateway().catch(() => false), wait])
    clearTimeout(timer)
  }
  if (rejectsTaskServers || hermesGatewaySeen()) return { task: false, ids: ids.filter((id) => home.includes(id)) }
  return { task: true, ids }
}

/** Nombre de un proveedor de Hermes (propio, como «anthropic», o de `providers:` en su config, como «omnirouter»). */
const PROVIDER_RE = /^[\w.\-:]+$/

export function hermesArgs(
  queryFile: string,
  model: string,
  mode: 'plan' | 'work',
  provider?: string,
  mcpNames: string[] = [],
  images = false,
  homeToolsets: string[] = [],
  quick = false,
  /** Charla corta (esfuerzo «low»): razona poco, con todas sus herramientas. */
  lowReasoning = false
): string[] {
  const args = ['chat', '-Q', '--query-file', queryFile.replace(/\\/g, '/'), '--ignore-rules']
  // Los servidores MCP de Extensiones entran como «toolsets» con su nombre (solo al trabajar, no al planificar). Al
  // planificar, ninguno: «hermes chat» abre la sesión en su gateway, que valida -t con SU configuración (~/.hermes) y
  // no con la de HERMES_MANAGED_DIR; un servidor que solo existe ahí («kywai-navegador») hace que rechace la sesión
  // entera («unknown or invalid toolset name», 13 nov) y Hermes no puede coordinar.
  // Los que kywai apuntó en ~/.hermes (Obscura, hermesHomeMcp.ts) sí valen en los dos modos: el gateway los conoce.
  const valid = (n: string): boolean => /^[a-z][a-z0-9_-]{0,30}$/.test(n)
  const extra = [...new Set([...(mode === 'work' ? mcpNames.filter(valid) : []), ...homeToolsets.filter(valid)])]
  // Con capturas adjuntas, Hermes planifica igual y las mira con su herramienta de visión (vision_analyze).
  if (mode === 'plan' && images) extra.push('vision')
  // Respuesta al momento: sin razonar (su configuración suele traer «medium», que con Haiku eran 7 s por un saludo) y
  // con una sola herramienta. Sin capturas: esas las mira con «vision».
  if (quick && mode === 'plan' && !images) args.push('-t', HERMES_QUICK_TOOLSETS, '--reasoning', 'none')
  else {
    args.push('-t', [mode === 'plan' ? HERMES_PLAN_TOOLSETS : HERMES_WORK_TOOLSETS, ...extra].join(','))
    if (lowReasoning) args.push('--reasoning', 'low')
  }
  const m = safeModel(model)
  if (m) args.push('-m', m)
  // El modelo elegido con «/model» en kywai, con su proveedor (sin tocar la configuración de Hermes).
  if (m && provider && PROVIDER_RE.test(provider)) args.push('--provider', provider)
  return args
}

export function createHermesParser(): JsonlParser {
  const lines: string[] = []
  return {
    line(o) {
      lines.push(JSON.stringify(o))
    },
    raw(line) {
      if (!NOISE.test(line)) lines.push(line)
    },
    finish(outcome): RunAgentResult {
      const text = lines.join('\n').trim()
      const usage = { ...EMPTY_USAGE }
      if (outcome.cancelled) return { ok: false, text, usage, errorKind: 'cancelled', errorMessage: 'Cancelada', stderrTail: outcome.stderrTail }
      if (outcome.spawnError || looksMissing(outcome)) {
        return { ok: false, text, usage, errorKind: 'missing', errorMessage: tr('No se encontró Hermes Agent (comando `hermes`)') }
      }
      const all = `${text}\n${outcome.stderrTail}`
      if (outcome.code !== 0 || !text) {
        if (AUTH_RE.test(all) || /\b401\b|unauthori[sz]ed/i.test(all)) {
          return { ok: false, text, usage, errorKind: 'auth', errorMessage: tr('Hermes no pudo autenticarse con su proveedor de modelos (revisa OmniRoute o `hermes model`)') }
        }
        if (/connection refused|connecterror|failed to connect|unreachable|ECONNREFUSED|timed? ?out/i.test(all)) {
          return { ok: false, text, usage, errorKind: 'offline', errorMessage: tr('Hermes no puede conectar con su proveedor de modelos (¿OmniRoute está apagado?)') }
        }
        if (QUOTA_RE.test(all)) return { ok: false, text, usage, errorKind: 'quota', errorMessage: tr('El proveedor de Hermes alcanzó su límite de uso') }
        return {
          ok: false,
          text,
          usage,
          errorKind: 'failed',
          // Sin nada en stderr, su propio aviso (p. ej. «Hermes couldn't start the model connection: …») dice más que «terminó con error».
          errorMessage: clip(`Hermes: ${stderrSummary(outcome.stderrTail) || stderrSummary(text) || 'no devolvió respuesta'}`, 220)
        }
      }
      return { ok: true, text, usage }
    }
  }
}

/** Fallos de Hermes con OmniRoute o tu suscripción que la reserva de OpenRouter salva: no llega, no le deja entrar o se quedó sin cupo. */
const RESERVE_KINDS = new Set(['offline', 'auth', 'quota'])
/** Proveedores de Hermes con tu suscripción (inicio de sesión de Hermes): si fallan, también sigue con la reserva. */
export const HERMES_SUBSCRIPTIONS = new Set(['openai-codex', 'anthropic', 'nous'])

export async function runHermes(opts: RunAgentOptions, keyOf: (id: string) => string | null = savedAgentKey): Promise<RunAgentResult> {
  const res = await runHermesWithReserve(opts, keyOf)
  // Lo que recortó y los bucles que avisó el plugin de kywai (hermesAhorro.ts) mientras trabajaba, para «Uso y coste».
  const saved = opts.mode === 'work' ? takeSqueezeTotals('hermes') : null
  if (saved) res.usage = { ...res.usage, trimmedTokens: saved.trimmedTokens, loops: saved.loops }
  return res
}

/**
 * kywai cloud: quien pasa a Hermes del OmniRoute de tu ordenador al del espacio (hermesSpaceFallback.ts; lo
 * registra index.ts, para que este archivo no cargue la configuración entera).
 */
let moveToSpace: ((agent: AgentConfig) => Promise<HermesSpaceMove>) | null = null
export function setHermesSpaceMover(fn: ((agent: AgentConfig) => Promise<HermesSpaceMove>) | null): void {
  moveToSpace = fn
}

/**
 * Hermes en kywai cloud apuntado al OmniRoute de tu ordenador (nunca debe usarlo): pasa al del espacio y sigue (con los
 * modelos de ese). Si no puede, el motivo (con qué hacer). El agente se pone al día en el sitio: lo que sigue en esta
 * llamada ya usa el proveedor y los modelos nuevos.
 */
async function leaveOfflineBridge(opts: RunAgentOptions): Promise<{ ok: true; moved: HermesMovedToSpace; model: string | undefined } | { ok: false; message: string } | null> {
  if (!moveToSpace || !hermesNeedsSpaceOmniRoute()) return null
  const before = { model: opts.agent.model, light: opts.agent.lightModel, strong: opts.agent.strongModel }
  const r = await moveToSpace(opts.agent)
  if (!r.ok) return r
  Object.assign(opts.agent, r.moved.agent)
  // El modelo de esta llamada era de la lista del ordenador: se cambia por el del mismo nivel en la del espacio.
  const next = r.moved.agent
  const model = opts.model === before.strong ? next.strongModel : opts.model === before.light ? next.lightModel : opts.model === before.model ? next.model : undefined
  return { ok: true, moved: r.moved, model: model ?? next.model }
}

async function runHermesWithReserve(opts: RunAgentOptions, keyOf: (id: string) => string | null): Promise<RunAgentResult> {
  const omni = opts.agent.modelProvider === HERMES_ENDPOINT_NAMES.omniroute
  if (!omni && !HERMES_SUBSCRIPTIONS.has(opts.agent.modelProvider ?? '')) return runHermesOnce(opts)
  const reserve = keyOf(hermesReserveKeyId(opts.agent.parentId ?? opts.agent.id))
  // Si su OmniRoute o tu suscripción no responden, Hermes no se queda parado: sigue con OpenRouter gratis (si guardaste esa clave).
  const withReserve = (): Promise<RunAgentResult> => {
    opts.onActivity?.(omni ? tr('OmniRoute no responde: Hermes sigue con los modelos gratis de OpenRouter') : tr('Tu suscripción no responde o se quedó sin cupo: Hermes sigue con los modelos gratis de OpenRouter'), 'tool')
    const agent = { ...opts.agent, modelProvider: 'openrouter', model: 'openrouter/free' }
    return secretScope.run({ ...currentSecretEnv(), OPENROUTER_API_KEY: reserve! }, () => runHermesOnce({ ...opts, agent, model: 'openrouter/free' }))
  }
  // Con OmniRoute en este equipo: si está apagado, se enciende antes de empezar.
  let why = omni ? await ensureOmniRouteForHermes() : null
  if (why && omni) {
    // kywai cloud: Hermes nunca usa el OmniRoute de tu ordenador, solo el del espacio (24/7): si quedó apuntado al PC, pasa.
    const left = await leaveOfflineBridge(opts)
    if (left?.ok) {
      opts.onActivity?.(tr('Hermes apuntaba al OmniRoute de tu equipo: ahora usa solo el de tu espacio'), 'tool')
      return secretScope.run({ ...currentSecretEnv(), ...(left.moved.key ? { [HERMES_KEY_ENV]: left.moved.key } : {}) }, () =>
        withOmniRoute(() => runHermesOnce({ ...opts, ...(left.model ? { model: left.model } : {}) }))
      )
    }
    if (left) why = left.message
  }
  if (why) return reserve ? withReserve() : { ok: false, text: '', usage: { ...EMPTY_USAGE }, errorKind: 'offline', errorMessage: why }
  // En el espacio cuenta como «en uso» (si Hermes lo usa, ya no se apaga; ver omniroute.ts).
  const res = await withOmniRoute(() => runHermesOnce(opts))
  return !res.ok && reserve && !opts.signal.aborted && RESERVE_KINDS.has(res.errorKind ?? '') ? withReserve() : res
}

/**
 * Antes de cronometrar a Hermes (la prueba de agentes, la respuesta al momento): su gateway y, si usa OmniRoute y está
 * apagado, OmniRoute se encienden ya. En kywai cloud OmniRoute se apagaba tras 20 minutos sin Hermes (desde el 25 nov se
 * queda encendido si Hermes lo usa, pero puede estar arrancando) y volver a encenderlo lleva hasta un minuto: si ese arranque contaba en el tope, Hermes salía como «no responde (más de 60 s)» aunque su modelo
 * contestara en segundos (23 nov). null si está listo o no usa OmniRoute; si no, el motivo.
 */
export async function warmHermes(agent: AgentConfig): Promise<string | null> {
  if (agent.provider !== 'hermes') return null
  // Su gateway también (se apaga tras 10 min sin uso y encenderlo lleva de 13 a 35 s), a la vez que OmniRoute.
  const [off] = await Promise.all([
    agent.modelProvider === HERMES_ENDPOINT_NAMES.omniroute ? ensureOmniRouteForHermes() : Promise.resolve(null),
    warmHermesGateway().catch(() => false)
  ])
  if (!off || agent.modelProvider !== HERMES_ENDPOINT_NAMES.omniroute) return off
  // En kywai cloud, un Hermes apuntado al OmniRoute de tu ordenador pasa al del espacio (ver leaveOfflineBridge).
  const left = await leaveOfflineBridge({ agent } as RunAgentOptions)
  return left ? (left.ok ? null : left.message) : off
}

async function runHermesOnce(opts: RunAgentOptions): Promise<RunAgentResult> {
  // La consulta va en un archivo temporal: el texto del usuario nunca pasa por la línea de comandos.
  const dir = join(tmpdir(), 'ai-cowork-hermes')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${randomUUID()}.txt`)
  writeFileSync(file, opts.prompt, 'utf8')
  opts.onActivity?.(opts.mode === 'plan' ? tr('Planificando el trabajo') : tr('Trabajando'), 'tool')
  const slow = new AbortController()
  const timer = opts.mode === 'plan' ? setTimeout(() => slow.abort(), HERMES_PLAN_TIMEOUT_MS) : null
  try {
    const home = hermesHomeToolsets()
    let quick = !!opts.quick
    let low = opts.effort === 'low'
    const call = (mcp: boolean, homeToo = mcp) =>
      runCli({
        command: 'hermes',
        args: hermesArgs(file, opts.model, opts.mode, opts.agent.modelProvider, mcp ? opts.extraMcp?.names : [], !!opts.images?.length, homeToo ? home : [], quick, low),
        ...(mcp && opts.mode === 'work' && opts.extraMcp && Object.keys(opts.extraMcp.env).length ? { env: opts.extraMcp.env } : {}),
        cwd: opts.cwd,
        stdin: '',
        signal: AbortSignal.any([opts.signal, slow.signal]),
        parser: createHermesParser(),
        onStall: (text) => opts.onActivity?.(text, 'tool')
      })
    let res = await call(true)
    // Un Hermes antiguo sin `--reasoning`: se repite como siempre.
    if (!res.ok && (quick || low) && UNKNOWN_REASONING_RE.test(`${res.text}\n${res.errorMessage ?? ''}`)) {
      quick = false
      low = false
      res = await call(true)
    }
    // Su gateway valida las herramientas con ~/.hermes: si rechaza uno de la tarea, se repite solo con los de ~/.hermes
    // (y se recuerda); si aun así rechaza, sin ninguno. Sin avisar en el chat: la tarea sigue y no hay nada que hacer.
    const rejected = (): boolean => !res.ok && !opts.signal.aborted && INVALID_TOOLSET_RE.test(`${res.text}\n${res.errorMessage ?? ''}`)
    if (opts.mode === 'work' && opts.extraMcp?.names.some((n) => !home.includes(n)) && rejected()) {
      rejectsTaskServers = true
      res = await call(false, true)
    }
    if (home.length && rejected()) res = await call(false)
    if (slow.signal.aborted && !opts.signal.aborted) {
      const minutes = HERMES_PLAN_TIMEOUT_MS / 60_000
      return {
        ...res,
        ok: false,
        errorKind: 'failed',
        errorMessage: tr('Hermes no respondió en {minutes} minutos: su modelo es demasiado lento o no responde (revísalo con «hermes status»)', { minutes })
      }
    }
    return res
  } finally {
    // Cada consulta mantiene encendido el gateway de Hermes: hasta dentro de 5 min no hace falta despertarlo.
    noteHermesUse()
    if (timer) clearTimeout(timer)
    rmSync(file, { force: true })
  }
}
