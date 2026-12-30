// «Qué sabe cada agente» (idea de OpenCognit, 7 dic 2026): de dónde le llega a cada agente lo que sabe del proyecto
// (instrucciones, AGENTS.md y compañía, memoria, habilidades, extensiones) y una nota sobre 100 con lo que la baja.
// Función pura: la interfaz le pasa lo que ya tiene y lo que lee del disco el motor (repoInstructionFiles).
import type { McpAgentKind, McpServerInfo } from './extensions'
import { MCP_AGENT_KINDS } from './extensions'
import type { ProviderKind } from './types'

/** Un archivo de instrucciones del repositorio tal como lo ve el motor (sin su texto). */
export interface RepoInstructionFile {
  name: 'AGENTS.md' | 'CLAUDE.md' | 'GEMINI.md'
  chars: number
  /** Solo apunta a otro («@AGENTS.md»): no aporta nada propio. */
  pointer: boolean
  /** Dice exactamente lo mismo que este otro archivo. */
  sameAs?: string
}

/** Qué archivo lee ya cada CLI por su cuenta (los demás se los añade kywai al encargo). */
export const NATIVE_REPO_FILE: Partial<Record<ProviderKind, RepoInstructionFile['name']>> = {
  claude: 'CLAUDE.md',
  codex: 'AGENTS.md',
  gemini: 'GEMINI.md'
}

/** Lo que kywai recorta de un archivo del repositorio al pasárselo a quien no lo lee solo (repoInstructions.ts). */
export const REPO_FILE_MAX_CHARS = 20_000

export interface KnowledgeInput {
  instructionsChars: number
  repoFiles: RepoInstructionFile[]
  memory: { confirmed: number; provisional: number }
  skills: number
  mcp: Pick<McpServerInfo, 'id' | 'title' | 'agents' | 'test'>[]
  agents: { id: string; name: string; color: string; provider: ProviderKind }[]
}

export type KnowledgeSourceId = 'instructions' | 'repo' | 'memory' | 'skills' | 'mcp'

export interface KnowledgeSource {
  id: KnowledgeSourceId
  /** ≈ tokens que suma al encargo (null si no se puede saber: habilidades y extensiones se cargan al usarlas). */
  tokens: number | null
  /** Cuántas piezas (archivos, recuerdos, habilidades, servidores). */
  count: number
}

export interface AgentKnowledge {
  id: string
  name: string
  color: string
  /** Qué fuentes le llegan. */
  gets: KnowledgeSourceId[]
  /** El archivo del repositorio que lee solo (si lo tiene y existe). */
  nativeFile?: RepoInstructionFile['name']
  /** Servidores MCP que recibe (0 si su programa no sabe recibirlos). */
  mcp: number
  /** Su programa no admite extensiones MCP. */
  noMcp: boolean
}

export interface KnowledgeReport {
  sources: KnowledgeSource[]
  agents: AgentKnowledge[]
  score: number
  grade: 'A' | 'B' | 'C' | 'D'
  /** Lo que baja la nota, del más grave al menos (cada uno con su texto en español, se traduce en la interfaz). */
  deductions: { points: number; key: string; vars?: Record<string, string | number> }[]
}

const tokens = (chars: number): number => Math.round(chars / 4)

export function gradeOf(score: number): KnowledgeReport['grade'] {
  return score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : 'D'
}

export function agentKnowledge(input: KnowledgeInput): KnowledgeReport {
  const real = input.repoFiles.filter((f) => !f.pointer && !f.sameAs && f.chars > 0)
  const repoChars = real.reduce((n, f) => n + Math.min(f.chars, REPO_FILE_MAX_CHARS), 0)
  const memories = input.memory.confirmed + input.memory.provisional
  const sources: KnowledgeSource[] = [
    { id: 'instructions', tokens: tokens(input.instructionsChars), count: input.instructionsChars > 0 ? 1 : 0 },
    { id: 'repo', tokens: tokens(repoChars), count: real.length },
    { id: 'memory', tokens: null, count: memories },
    { id: 'skills', tokens: null, count: input.skills },
    { id: 'mcp', tokens: null, count: input.mcp.length }
  ]

  const agents = input.agents.map((a): AgentKnowledge => {
    const kind = MCP_AGENT_KINDS.includes(a.provider as McpAgentKind) ? (a.provider as McpAgentKind) : null
    const mcp = kind ? input.mcp.filter((m) => m.agents.includes(kind)).length : 0
    const native = NATIVE_REPO_FILE[a.provider]
    const gets: KnowledgeSourceId[] = []
    if (input.instructionsChars > 0) gets.push('instructions')
    if (real.length > 0) gets.push('repo')
    if (memories > 0) gets.push('memory')
    if (input.skills > 0) gets.push('skills')
    if (mcp > 0) gets.push('mcp')
    return {
      id: a.id,
      name: a.name,
      color: a.color,
      gets,
      nativeFile: native && input.repoFiles.some((f) => f.name === native && f.chars > 0) ? native : undefined,
      mcp,
      noMcp: kind == null
    }
  })

  const deductions: KnowledgeReport['deductions'] = []
  if (real.length === 0) deductions.push({ points: 20, key: 'La carpeta no tiene AGENTS.md: los agentes no saben cómo está montado el proyecto.' })
  if (real.length > 1) deductions.push({ points: 10, key: 'Hay {n} archivos de instrucciones distintos ({files}): pueden contradecirse.', vars: { n: real.length, files: real.map((f) => f.name).join(', ') } })
  for (const f of real) if (f.chars > REPO_FILE_MAX_CHARS) deductions.push({ points: 10, key: '{file} es muy largo: a quien no lo lee solo le llega recortado.', vars: { file: f.name } })
  if (input.instructionsChars === 0) deductions.push({ points: 10, key: 'El proyecto no tiene instrucciones propias para el equipo.' })
  if (memories === 0) deductions.push({ points: 10, key: 'La memoria del proyecto está vacía.' })
  const broken = input.mcp.filter((m) => m.test && !m.test.ok)
  if (broken.length) deductions.push({ points: Math.min(15, 5 * broken.length), key: 'Extensiones que fallan: {names}.', vars: { names: broken.map((m) => m.title || m.id).join(', ') } })
  deductions.sort((a, b) => b.points - a.points)
  const score = Math.max(0, 100 - deductions.reduce((n, d) => n + d.points, 0))
  return { sources, agents, score, grade: gradeOf(score), deductions }
}
