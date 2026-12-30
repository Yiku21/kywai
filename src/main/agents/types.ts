import type { AgentAccess, AgentConfig, Effort, ProviderKind, TokenUsage, TraceTool } from '@shared/types'
import type { LocalExtraTools } from './localTools'

export type AgentMode = 'plan' | 'work'

export type AgentErrorKind = 'auth' | 'quota' | 'missing' | 'offline' | 'failed' | 'cancelled'

/** One rate-limit window reported by a CLI (utilization 0..100). */
export interface RateLimitWindow {
  /** 'five_hour' | 'seven_day' | ... (as reported). */
  name: string
  usedPct: number | null
  resetsAt?: number | null
}

export interface RateLimitInfo {
  provider: ProviderKind
  /** 'allowed' | 'allowed_warning' | 'rejected' | ... */
  status?: string
  windows: RateLimitWindow[]
  /** Global reset time (ms) when no per-window data exists. */
  resetsAt?: number | null
  receivedAt: number
  /** Solo en las «otras cuentas»: el grupo de cuota de esa cuenta (la de siempre no lo lleva). */
  quotaGroupId?: string
}

export interface UsageUpdate {
  /** Tokens of context used by the latest model call. */
  contextUsed?: number
  contextCapacity?: number
}

export type { Effort }

/**
 * Un paso para el registro de la tarea. Con `id`, un paso posterior con el mismo id lo actualiza
 * (el resultado de una herramienta, una lista de pasos que avanza…). `delta` añade texto al último paso igual.
 */
export type TraceUpdate =
  | { type: 'thinking'; text: string; delta?: boolean; id?: string }
  | { type: 'text'; text: string; delta?: boolean; id?: string }
  | { type: 'tool'; id?: string; tool: TraceTool; title: string; body?: string }
  | { type: 'result'; id: string; ok: boolean; output?: string }
  | { type: 'note'; text: string; error?: boolean }

/** Cómo lanzar un servidor MCP por stdio. */
export interface McpServerLaunch {
  name: string
  command: string
  args: string[]
  env: Record<string, string>
  /** La misma configuración en un archivo JSON ({ mcpServers }): lo que se pasa por la línea de comandos. */
  configFile: string
  /** Otros servidores del mismo archivo (los que el usuario encendió para este agente). */
  extraNames?: string[]
}

/** Servidores MCP del usuario para Codex o Gemini en esta tarea (⚙ → Ajustes → Extensiones). */
export interface ExtraMcp {
  /** Nombres de los servidores. */
  names: string[]
  /** Argumentos que añadir al CLI (los «-c» de Codex). */
  args: string[]
  /** Variables para el CLI (las claves de los servidores). */
  env: Record<string, string>
}

/** Servidores MCP con la forma del mcp.json de Alter Zero. */
export type AlterZeroMcp = Record<string, { command: string; args: string[]; env: Record<string, string> } | { type: 'http'; url: string; headers: Record<string, string> }>

export interface RunAgentOptions {
  agent: AgentConfig
  /** Model to pass to the CLI ('' = CLI default). */
  model: string
  /** Esfuerzo de razonamiento (sin indicar = el predeterminado del CLI). */
  effort?: Effort
  /**
   * Respuesta al momento (triaje): contestar ya, sin razonar antes y con las herramientas justas. Hoy solo lo usa
   * Hermes (`--reasoning none`); el resto ya va con `effort: 'low'`.
   */
  quick?: boolean
  prompt: string
  /**
   * Cuántas letras del principio de `prompt` son iguales de una llamada a otra: el agente que puede las manda aparte
   * para que su modelo las reutilice de la caché (encargoFijo.ts). `prompt` va siempre entero.
   */
  fixedChars?: number
  /** La forma exacta (JSON Schema) que tiene que tener la respuesta, para los programas que la obligan (Codex). */
  schema?: Record<string, unknown>
  /** Project directory (absolute). */
  cwd: string
  /** La tarea de kywai que hace esta llamada: el gancho de archivos asignados sabe así cuáles son suyos. */
  owner?: { projectId: string; taskId: string }
  mode: AgentMode
  /** Permisos al trabajar (por defecto, solo la carpeta del proyecto). */
  access?: AgentAccess
  /** Image attachments as paths RELATIVE to cwd. */
  images?: string[]
  /**
   * Sesión anterior del CLI que retomar (Claude: session_id; Codex: thread_id). El agente vuelve con lo que leyó,
   * hizo y decidió entonces en su memoria de trabajo. Solo tiene sentido en la misma carpeta y la misma familia.
   */
  resume?: string
  /**
   * Mensaje directo del usuario («@Agente …»): el prompt es su texto tal cual y no se le añaden instrucciones de
   * equipo (LM Studio lo manda sin su mensaje de sistema).
   */
  direct?: boolean
  /** Servidor MCP de kywai para esta tarea (solo los CLI que lo admiten por la línea de comandos). */
  mcp?: McpServerLaunch
  extraMcp?: ExtraMcp
  /** Las herramientas de kywai como servidores MCP por stdio, para los agentes de catálogo que los aceptan (cliMcp.ts). */
  fileMcp?: Record<string, { command: string; args: string[]; env: Record<string, string> }>
  /** Para el Agente kywai con Alter Zero: las herramientas de kywai y las apps conectadas del usuario. */
  alterZeroMcp?: AlterZeroMcp
  /** Herramientas de kywai para los agentes sin servidor MCP (el Agente kywai): las colab_* de la pizarra. */
  localTools?: LocalExtraTools
  /** Secretos del proyecto (pestaña «Secretos»): variables de entorno para el programa del agente. */
  secrets?: Record<string, string>
  /** Una prueba de conexión: solo con el proveedor en uso, sin su reserva (providerReserve.ts). */
  onlyProvider?: boolean
  signal: AbortSignal
  /** Está esperando que el usuario conteste un permiso: no se le avisa ni se le corta por estar callado. */
  isWaitingUser?: () => boolean
  /** Human readable activity (Spanish). `kind` tells if it came from a tool or from text output. */
  onActivity?: (text: string, kind: 'tool' | 'text') => void
  onThinking?: (text: string) => void
  onText?: (text: string) => void
  /** Trozos del texto de la respuesta según se escribe, para verla en directo (solo los CLI que los dan). */
  onDraft?: (delta: string) => void
  /** Real progress 0..1 (only from todo lists). */
  onProgress?: (progress: number) => void
  onUsage?: (usage: UsageUpdate) => void
  onRateLimit?: (info: RateLimitInfo) => void
  /** A file the agent wrote/edited (absolute or relative to cwd), when the CLI reports it. */
  onFile?: (path: string) => void
  /** Paso a paso de lo que hace (para ver la tarea en directo). Se llama antes que onActivity del mismo paso. */
  onTrace?: (update: TraceUpdate) => void
}

export interface RunAgentResult {
  ok: boolean
  /** Final answer text. */
  text: string
  usage: TokenUsage
  errorKind?: AgentErrorKind
  /** Short Spanish message for the UI. */
  errorMessage?: string
  /** Lo que de verdad dijo el programa cuando falló la sesión (código HTTP, mensaje…): para no esconderlo tras el texto genérico. */
  cause?: string
  /** The CLI rejected the model (e.g. light model not available for this account). */
  modelUnavailable?: boolean
  /** Cuánto apartar al agente tras este fallo, si no vale el descanso de siempre (su modelo ya no existe: horas). */
  blockForMs?: number
  /** Resolved model reported by the CLI, if any. */
  model?: string
  /** Sesión del CLI que se puede retomar después con `resume` (Claude: session_id; Codex: thread_id). */
  sessionId?: string
  /** Si se canceló o se pasó de tiempo: lo último que el programa escribió en stderr (reintentos, errores de red…). */
  stderrTail?: string
  /**
   * El fallo no es de este agente y otro fallaría igual (p. ej. el equipo conectado no puede hacer la película): no se
   * pasa a otro agente.
   */
  noRelay?: boolean
  /** La petición no cabía en su modelo: el mismo agente fallaría igual, así que la sigue otro aunque ya viniera de un relevo. */
  tooBig?: boolean
  /**
   * Dónde se fue el tiempo (de momento solo Gemini): si fue por el programa ya encendido, cuánto tardó en dar la primera
   * señal (arrancar o abrir la sesión) y la primera palabra de la respuesta, en ms desde que se lanzó.
   */
  timing?: { warm: boolean; startupMs?: number; firstTextMs?: number; totalMs: number; retries?: number }
  /** Lo que hicieron las reglas de comandos en esta llamada (bloqueado, preguntado, avisado), listo para el chat. */
  ruleNotices?: string
  /**
   * La herramienta del agente no le dejó trabajar (p. ej. la caja de arena de Codex, bwrap, no arrancó y no pudo leer
   * los archivos): la línea del error. No dice nada del trabajo que revisaba o hacía.
   */
  toolBlocked?: string
  /** Se repitió con otra caja de arena porque la de siempre no arrancó (Codex: Landlock en vez de bwrap). */
  sandboxFallback?: boolean
}

/** Callbacks a pure JSONL parser invokes; same names as RunAgentOptions. */
export type ParserCallbacks = Pick<
  RunAgentOptions,
  'onActivity' | 'onThinking' | 'onText' | 'onDraft' | 'onProgress' | 'onUsage' | 'onRateLimit' | 'onFile' | 'onTrace'
>

/** Outcome of the CLI process, given to a parser to compute the final result. */
export interface ProcessOutcome {
  code: number | null
  stderrTail: string
  spawnError?: Error
  cancelled: boolean
  timedOut?: boolean
}

export interface JsonlParser {
  /** Si existe, la salida llega aquí tal cual (sin partirla en líneas ni descartar vacías) y no se usa line/raw. */
  chunk?(text: string): void
  line(obj: Record<string, unknown>): void
  /** Un paso (herramienta, razonamiento) que llega aparte del texto: los programas ACP encendidos (cliWarm.ts). */
  step?(obj: Record<string, unknown>): void
  /** Non-JSON stdout lines (warnings, etc.). */
  raw?(line: string): void
  /** Ya dijo que ha terminado: si el programa no se cierra solo, no se le espera más (ENDED_GRACE_MS en spawn.ts). */
  ended?(): boolean
  finish(outcome: ProcessOutcome): RunAgentResult
}

export const EMPTY_USAGE: TokenUsage = { input: 0, output: 0, cached: 0 }
