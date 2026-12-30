// Agente kywai con terminal por Alter Zero (18 dic 2026): trabaja con el programa `alter-zero`
// (github.com/linuztx/alter-zero, Apache-2.0) y el modelo de kywai detrás. Alter Zero pone las herramientas (terminal, leer,
// buscar y editar archivos) y habla la API de OpenAI con un relevo de este equipo (withBridgeRelay), que lleva cada petición
// a `<portal>/api/modelo/v1/chat/completions`, la misma ruta que el bucle de siempre (el experto, a `/api/modelo/experto`).
// Los créditos no cambian: el portal cobra cada `POST …/chat/completions` (1 crédito cada 20 respuestas) y pone el tope por
// minuto venga de donde venga; ver la lista de modelos es gratis.
//
// 29 dic 2026 («que pueda hacer todo eso»): las herramientas de kywai y las apps conectadas por MCP (Alter Zero solo le
// enseña sus nombres y carga la que haga falta: con todas a la vez no cabía el encargo), retomar su conversación, ver
// capturas (kywaiImagenes.ts) y el modelo experto también con terminal.
import { mkdirSync, mkdtempSync, readdirSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CliAgentSpec } from '@shared/types'
import { SESSION_MAX_AGE_MS } from '../agentSessions'
import { KYWAI_EXPERT_SYSTEM, KYWAI_SYSTEM } from './kywai'
import type { AlterZeroMcp } from './types'

/** Variable donde Alter Zero lee su clave. No es la de la cuenta: esa la pone el relevo y no llega al programa. */
export const KYWAI_ALTER_ZERO_TOKEN_ENV = 'KYWAI_MODELO_TOKEN'

/** El archivo de proveedores de Alter Zero con solo el de kywai (con él, Alter Zero no carga ningún otro). */
export function kywaiProvidersToml(base: string): string {
  // JSON y TOML escriben igual una cadena sencilla.
  return ['[providers.kywai]', 'name = "Agente kywai"', `api_key_env = "${KYWAI_ALTER_ZERO_TOKEN_ENV}"`, '', '[providers.kywai.kwargs]', `api_base = ${JSON.stringify(`${base}/v1`)}`, ''].join('\n')
}

/** Los servidores MCP de esta tarea, como los lee Alter Zero (ALTER_ZERO_MCP_FILE). */
export function alterZeroMcpJson(servers: AlterZeroMcp): string {
  return JSON.stringify({ mcpServers: servers }, null, 2)
}

let home = ''

/** Dónde guarda sus conversaciones, para retomarlas. Se llama al arrancar; borra las que ya no se pueden retomar. */
export function initKywaiAlterZero(workspaceRoot: string, now = Date.now()): void {
  home = join(workspaceRoot, 'agent-sessions', 'alter-zero')
  dropOldSessions(join(home, 'sessions'), now)
}

function dropOldSessions(dir: string, now: number): void {
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name)
      if (e.isDirectory()) {
        dropOldSessions(path, now)
        if (!readdirSync(path).length) rmdirSync(path)
      } else if (e.isFile() && now - statSync(path).mtimeMs > SESSION_MAX_AGE_MS) rmSync(path, { force: true })
    }
  } catch {
    /* aún no hay ninguna */
  }
}

/** Su carpeta propia: sin los ajustes, ganchos ni servidores MCP del usuario. */
export function kywaiAlterZeroHome(): string {
  return home || join(tmpdir(), 'kywai-alter-zero')
}

export interface KywaiAlterZeroFiles {
  providers: string
  mcp: string
  drop: () => void
}

/** Los archivos de una sola ejecución (llevan claves de esta tarea: se borran al terminar). */
export function writeAlterZeroFiles(base: string, servers: AlterZeroMcp = {}): KywaiAlterZeroFiles {
  mkdirSync(kywaiAlterZeroHome(), { recursive: true })
  const dir = mkdtempSync(join(tmpdir(), 'kywai-az-'))
  const drop = (): void => rmSync(dir, { recursive: true, force: true })
  try {
    const providers = join(dir, 'providers.toml')
    const mcp = join(dir, 'mcp.json')
    writeFileSync(providers, kywaiProvidersToml(base), { encoding: 'utf8', mode: 0o600 })
    writeFileSync(mcp, alterZeroMcpJson(servers), { encoding: 'utf8', mode: 0o600 })
    return { providers, mcp, drop }
  } catch (e) {
    drop()
    throw e
  }
}

const SESSION_RE = /^[\w-]{6,80}$/

export function kywaiAlterZeroSpec(o: { model: string; context: number; files: Pick<KywaiAlterZeroFiles, 'providers' | 'mcp'>; expert?: boolean; resume?: string }): CliAgentSpec {
  const noProxy = [process.env.NO_PROXY || process.env.no_proxy, '127.0.0.1', 'localhost'].filter(Boolean).join(',')
  return {
    presetId: 'kywai',
    command: 'alter-zero',
    versionArgs: ['--version'],
    promptVia: 'stdin',
    args: ['-p', ...(o.resume && SESSION_RE.test(o.resume) ? ['--resume', o.resume] : []), '--append-system-prompt', o.expert ? KYWAI_EXPERT_SYSTEM : KYWAI_SYSTEM],
    live: { args: ['--output-format', 'stream-json'], format: 'alter-zero' },
    // Planificando no cambia nada. Trabajando en «edit», no en «auto»: «auto» pregunta a un revisor (el mismo modelo) por
    // cada orden y eso serían respuestas de más, que se cobran. Con «Acceso completo», todo sin preguntar.
    planArgs: ['--permission-mode', 'manual'],
    workArgs: ['--permission-mode', 'edit'],
    fullAccessArgs: ['--permission-mode', 'master'],
    modelEnv: 'ALTER_ZERO_MODEL',
    env: {
      ALTER_ZERO_PROVIDER: 'kywai',
      ALTER_ZERO_PROVIDERS_FILE: o.files.providers,
      ALTER_ZERO_CONFIG_DIR: kywaiAlterZeroHome(),
      ALTER_ZERO_MCP_FILE: o.files.mcp,
      // Solo los nombres de las herramientas MCP; cada una se carga cuando la va a usar.
      ALTER_ZERO_TOOL_SEARCH: '1',
      [KYWAI_ALTER_ZERO_TOKEN_ENV]: 'relevo',
      // La memoria de cada conversación con el modelo (16.384; el experto, 32.768): resume antes de pasarse.
      ALTER_ZERO_CONTEXT_WINDOW: String(o.context),
      // Nada que gaste respuestas de más (el título del hilo es una petición al modelo por mensaje) ni contexto de más.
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
    // Los «no» del portal (ver explainKywaiError): Alter Zero escribe «HTTP 402: {…kywai_creditos…}».
    authPattern: 'HTTP 40[13]\\b|kywai_no_disponible',
    quotaPattern: 'HTTP 402\\b|kywai_creditos',
    url: 'https://github.com/linuztx/alter-zero'
  }
}
