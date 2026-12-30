// Los modelos locales (LM Studio, Colibri y Ollama) con terminal por Alter Zero (29 dic 2026: «sí, a los tres»), como
// el Agente kywai (kywaiAlterZero.ts): Alter Zero pone las herramientas y el modelo sigue siendo el del usuario.
// - LM Studio y Colibri: solo con acceso completo. Sin él, su bucle de siempre (lee, edita y busca en internet), porque
//   Alter Zero sin acceso completo deniega los comandos y no aportaría nada.
// - Ollama, que por su cuenta solo escribe texto: siempre que su modelo sepa usar herramientas; los comandos, con acceso completo.
// - Las charlas directas, la planificación, la respuesta rápida, la pizarra y el ordenador siguen por el camino de siempre.
// En kywai cloud el modelo está en el equipo del usuario: Alter Zero habla con un relevo de aquí dentro que pasa cada
// petición por el puente (deviceBridge.ts). Los comandos corren en el espacio, nunca en su equipo.
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { CliAgentSpec, LocalEngine, ProviderKind } from '@shared/types'
import { isLocalEngine } from '@shared/localEngines'
import { commandExists } from './spawn'
import { runGeneric } from './generic'
import type { RunAgentOptions, RunAgentResult } from './types'

/** Contexto mínimo: lo que manda Alter Zero antes de empezar son unos 4.000 tokens. */
const MIN_CONTEXT = 16_384

let found = false
/** Modelos de Ollama: si saben usar herramientas (lo dice /api/show; sin saberlo, se prueba y se recuerda). */
const ollamaTools = new Map<string, boolean>()

/** Motores que ahora no pueden trabajar así: poco contexto, o AirLLM en el sitio de Colibri. */
const without = new Set<LocalEngine>()

export function noteLocalTerminal(engine: LocalEngine, can: boolean): void {
  if (can) without.delete(engine)
  else without.add(engine)
}

/** Mira si está el programa (con cada comprobación del agente). */
export async function lookForAlterZero(find: () => Promise<boolean> = () => commandExists('alter-zero')): Promise<boolean> {
  found = await find()
  return found
}

export function noteOllamaTools(model: string, tools: boolean): void {
  ollamaTools.set(model, tools)
}

/** ¿Trabaja este motor con Alter Zero? (para LM Studio y Colibri, con acceso completo). */
export function localHasAlterZero(provider: ProviderKind): boolean {
  if (!found || !isLocalEngine(provider) || without.has(provider)) return false
  return provider !== 'ollama' || ![...ollamaTools.values()].includes(false)
}

/** Solo para las pruebas. */
export function __setLocalAlterZero(on: boolean, models: Record<string, boolean> = {}): void {
  found = on
  without.clear()
  ollamaTools.clear()
  for (const [m, t] of Object.entries(models)) ollamaTools.set(m, t)
}

const TOKEN_ENV = 'KYWAI_LOCAL_TOKEN'

/** El archivo de proveedores con solo este motor (con él, Alter Zero no carga ningún otro). */
export function localProvidersToml(engine: LocalEngine, base: string): string {
  const ollama = engine === 'ollama'
  return [
    `[providers.${ollama ? 'ollama' : 'local'}]`,
    `name = "${engine}"`,
    ...(ollama ? ['auth = "optional_key"', 'wire_api = "ollama"'] : []),
    `api_key_env = "${TOKEN_ENV}"`,
    '',
    `[providers.${ollama ? 'ollama' : 'local'}.kwargs]`,
    `api_base = ${JSON.stringify(ollama ? base : `${base}/v1`)}`,
    ''
  ].join('\n')
}

export function localAlterZeroSpec(engine: LocalEngine, context: number, dir: string): CliAgentSpec {
  const noProxy = [process.env.NO_PROXY || process.env.no_proxy, '127.0.0.1', 'localhost'].filter(Boolean).join(',')
  return {
    command: 'alter-zero',
    versionArgs: ['--version'],
    promptVia: 'stdin',
    args: ['-p'],
    live: { args: ['--output-format', 'stream-json'], format: 'alter-zero' },
    planArgs: ['--permission-mode', 'manual'],
    // «edit» y no «auto»: el revisor de «auto» sería otra respuesta de un modelo lento por cada orden.
    workArgs: ['--permission-mode', 'edit'],
    fullAccessArgs: ['--permission-mode', 'master'],
    modelEnv: 'ALTER_ZERO_MODEL',
    env: {
      ALTER_ZERO_PROVIDER: engine === 'ollama' ? 'ollama' : 'local',
      ALTER_ZERO_PROVIDERS_FILE: join(dir, 'providers.toml'),
      ALTER_ZERO_CONFIG_DIR: dir,
      [TOKEN_ENV]: 'local',
      ALTER_ZERO_CONTEXT_WINDOW: String(context),
      ALTER_ZERO_THREAD_TITLE: '0',
      ALTER_ZERO_SKILLS: '0',
      ALTER_ZERO_PLUGINS: '0',
      ALTER_ZERO_PROJECT_CONFIG: '0',
      DO_NOT_TRACK: '1',
      ALTER_ZERO_TELEMETRY: '0',
      ALTER_ZERO_UPDATE_CHECK: '0',
      NO_PROXY: noProxy,
      no_proxy: noProxy
    },
    url: 'https://github.com/linuztx/alter-zero'
  }
}

export interface LocalAlterZeroTarget {
  engine: LocalEngine
  model: string
  context: number
  /** Dirección del motor, sin /v1. */
  base: string
}

/** ¿Esta ejecución va por Alter Zero? */
export function usesLocalAlterZero(engine: LocalEngine, opts: RunAgentOptions): boolean {
  if (!found || opts.mode !== 'work' || opts.direct || opts.quick || opts.localTools?.defs.length) return false
  return engine === 'ollama' ? ollamaTools.get(opts.model) !== false : opts.access === 'full'
}

/** null: que siga el camino de siempre (el programa ya no está o el modelo no sabe usar herramientas). */
export async function runLocalAlterZero(opts: RunAgentOptions, target: LocalAlterZeroTarget, run: (o: RunAgentOptions) => Promise<RunAgentResult> = runGeneric): Promise<RunAgentResult | null> {
  // Se recuerda para no decir en el siguiente encargo que tiene terminal.
  noteLocalTerminal(target.engine, target.context >= MIN_CONTEXT)
  if (target.context < MIN_CONTEXT) return null
  let dir = ''
  try {
    dir = mkdtempSync(join(tmpdir(), 'kywai-local-az-'))
    writeFileSync(join(dir, 'providers.toml'), localProvidersToml(target.engine, target.base), 'utf8')
    const res = await run({ ...opts, model: target.model, agent: { ...opts.agent, cli: localAlterZeroSpec(target.engine, target.context, dir) } })
    if (res.errorKind === 'missing') {
      found = false
      return null
    }
    if (!res.ok && /does not support tools/i.test(`${res.errorMessage ?? ''}\n${res.stderrTail ?? ''}\n${res.text}`)) {
      if (target.engine === 'ollama') ollamaTools.set(opts.model, false)
      return null
    }
    // Su conversación se borra con la carpeta: no se puede retomar.
    const { sessionId: _gone, ...rest } = res
    return res.ok ? { ...rest, model: target.model } : rest
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
}

const MAX_BODY = 4 * 1024 * 1024

async function bodyOf(req: IncomingMessage, max: number): Promise<string> {
  const parts: Buffer[] = []
  let size = 0
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length
    if (size > max) throw new Error('too large')
    parts.push(c)
  }
  return Buffer.concat(parts).toString('utf8')
}

/** kywai cloud: hace la petición al motor por el puente. */
export type BridgeFetch = (path: string, init: { method: 'GET' | 'POST'; body?: string; signal: AbortSignal }) => Promise<Response>

/**
 * El relevo de una sola ejecución: escucha en 127.0.0.1 en un puerto cualquiera y solo atiende las direcciones que llevan
 * su clave. Qué rutas pasan lo decide el puente (BRIDGE_ROUTES).
 */
export async function withBridgeRelay<T>(fetchVia: BridgeFetch, use: (base: string) => Promise<T>, maxBody = MAX_BODY): Promise<T> {
  const key = `/${randomBytes(18).toString('hex')}`
  const fail = (res: ServerResponse, status: number, message: string): void => {
    if (res.headersSent) return void res.destroy()
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message } }))
  }
  const server = createServer((req, res) => {
    void (async () => {
      const path = (req.url ?? '').split('?')[0]
      if (!path.startsWith(`${key}/`) || (req.method !== 'GET' && req.method !== 'POST')) return fail(res, 404, 'Not found')
      const body = req.method === 'POST' ? await bodyOf(req, maxBody) : undefined
      const ctl = new AbortController()
      res.on('close', () => {
        if (!res.writableFinished) ctl.abort()
      })
      const answer = await fetchVia(path.slice(key.length), { method: req.method, ...(body !== undefined ? { body } : {}), signal: ctl.signal })
      const sse = answer.ok && path.endsWith('/v1/chat/completions') && /"stream"\s*:\s*true/.test(body ?? '')
      res.writeHead(answer.status, { 'content-type': sse ? 'text/event-stream' : 'application/json', 'cache-control': 'no-cache' })
      if (!answer.body) return void res.end()
      Readable.fromWeb(answer.body as import('node:stream/web').ReadableStream).on('error', () => res.destroy()).pipe(res)
    })().catch((e: Error) => fail(res, /no permitida/.test(e.message) ? 404 : 503, e.message))
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  try {
    return await use(`http://127.0.0.1:${(server.address() as AddressInfo).port}${key}`)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
