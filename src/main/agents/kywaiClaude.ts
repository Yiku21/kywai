// Agente kywai con terminal (1.174.0): el programa `claude` (Claude Code) con el modelo de kywai detrás.
// Es la misma idea que «Claude Code + DeepSeek/Kimi/GLM» del catálogo: Claude Code pone las herramientas (terminal,
// leer, buscar y editar archivos) y el modelo lo pone kywai. Claude Code habla la API de Anthropic (`/v1/messages`),
// que llama-server entiende desde enero de 2026; el portal la deja pasar y la cobra igual (1 crédito cada 20
// respuestas) solo si lo dice su estado (`messages`, KYWAI_MODELO_MENSAJES en kywai-cloud). Si no, o si no hay `claude`
// instalado, el Agente kywai sigue con su bucle de siempre, sin terminal (kywai.ts).
import type { CliAgentSpec } from '@shared/types'
import { KYWAI_EXPERT_SYSTEM, KYWAI_SYSTEM, type KywaiPortal } from './kywai'

/**
 * Solo estas herramientas: con todas, lo que manda Claude Code antes de empezar (unos 14.000 tokens medidos con la
 * 2.1.334) no cabe en los 16.384 de cada conversación con el modelo; con estas seis son unos 6.000.
 */
export const KYWAI_CLAUDE_TOOLS = 'Bash,Read,Edit,Write,Grep,Glob'
/** Lo más largo que puede escribir en una respuesta (Claude Code pide 32.000 por defecto, más que todo el contexto). */
export const KYWAI_CLAUDE_MAX_OUTPUT = '4096'

/** `expert`: lo difícil, con el modelo experto (`/api/modelo/experto`) en vez de Ornith. */
export function kywaiClaudeSpec(portal: KywaiPortal, model: string, expert = false): CliAgentSpec {
  return {
    presetId: 'kywai',
    command: 'claude',
    versionArgs: ['--version'],
    promptVia: 'stdin',
    args: [
      '-p',
      '--output-format',
      'text',
      // Sin los ajustes del usuario (un desvío a OmniRoute…), sin sus servidores MCP ni sus órdenes: solo lo justo.
      '--setting-sources',
      'project,local',
      '--strict-mcp-config',
      '--disable-slash-commands',
      '--tools',
      KYWAI_CLAUDE_TOOLS,
      '--append-system-prompt',
      expert ? KYWAI_EXPERT_SYSTEM : KYWAI_SYSTEM
    ],
    workArgs: ['--permission-mode', 'acceptEdits'],
    fullAccessArgs: ['--dangerously-skip-permissions'],
    planArgs: ['--permission-mode', 'plan'],
    modelArgs: ['--model', '{model}'],
    env: {
      // Claude Code añade /v1/messages: llega a <portal>/api/modelo/v1/messages, que Caddy lleva al modelo.
      ANTHROPIC_BASE_URL: `${portal.base}/api/modelo${expert ? '/experto' : ''}`,
      // El secreto del espacio (o el token kyl_ de la cuenta enlazada) va solo al entorno de este programa.
      ANTHROPIC_AUTH_TOKEN: portal.token,
      ANTHROPIC_API_KEY: '',
      ANTHROPIC_MODEL: model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: model,
      ANTHROPIC_DEFAULT_SONNET_MODEL: model,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
      ANTHROPIC_SMALL_FAST_MODEL: model,
      CLAUDE_CODE_SUBAGENT_MODEL: model,
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: KYWAI_CLAUDE_MAX_OUTPUT,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      DISABLE_AUTOUPDATER: '1',
      CLAUDE_CODE_MAX_RETRIES: '2'
    },
    // Los «no» del portal (ver explainKywaiError): 402 sin créditos, 401/403 sin permiso.
    authPattern: 'API Error: 40[13]\\b|kywai_no_disponible',
    quotaPattern: 'API Error: 402\\b|kywai_creditos',
    url: 'https://docs.claude.com/en/docs/claude-code/llm-gateway'
  }
}
