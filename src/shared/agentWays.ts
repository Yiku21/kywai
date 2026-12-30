// Formas de conectar cada agente del catálogo, igual que en «Mis agentes» de kywai cloud y en kywai.app:
// primero la cuenta o suscripción que la persona ya paga (como en su programa de terminal) y, solo como
// alternativa, una clave de API. Lo enseña la ventana «Añadir un agente»; el inicio de sesión sigue en «Sesiones».

export interface AgentWays {
  /** Con qué cuenta o suscripción propia inicia sesión (la forma recomendada). */
  account?: string
  /** De quién es la clave de API que también acepta (la alternativa, que se paga por uso). */
  key?: string
  /** Funciona sin cuenta ni clave (modelos gratuitos o locales). */
  none?: boolean
  /** La forma gratis es la clave (por ejemplo, Google AI Studio) y no la cuenta. */
  keyFree?: boolean
  /** El modelo corre en el equipo de la persona (Ollama, LM Studio o Colibri). */
  onDevice?: boolean
  /** El modelo propio de kywai: incluido en kywai Cloud o, en la app del equipo, con la cuenta kywai. Se paga con créditos kywai. */
  included?: boolean
}

export const AGENT_WAYS: Record<string, AgentWays> = {
  hermes: { account: 'Nous Portal', key: 'OpenRouter, OmniRoute u otro proveedor', keyFree: true },
  claude: { account: 'Claude (Pro o Max)' },
  codex: { account: 'ChatGPT' },
  gemini: { account: 'Gemini Code Assist (empresa)', key: 'Google AI Studio', keyFree: true },
  muse: { account: 'Meta (Muse Code)' },
  // El modelo local (Ollama, LM Studio o Colibri en tu equipo).
  qwen: { onDevice: true },
  // El Agente kywai: el modelo propio de kywai.
  kywai: { included: true },
  aider: { key: 'OpenAI, Anthropic, Google u OpenRouter', keyFree: true },
  deepseek: { key: 'DeepSeek' },
  'deepseek-harness': { key: 'DeepSeek' },
  // Claude Code con la API compatible de otro proveedor (su clave, pagando por uso).
  'claude-deepseek': { key: 'DeepSeek' },
  'claude-kimi': { key: 'Moonshot (Kimi)' },
  'claude-glm': { key: 'Z.ai (GLM)' },
  // Claude Code con el modelo de tu equipo (Strata): sin cuenta ni clave.
  'claude-strata': { none: true, onDevice: true },
  nvidia: { key: 'NVIDIA (gratis, build.nvidia.com)', keyFree: true },
  opencode: { account: 'ChatGPT, GitHub Copilot, GitLab Duo o SuperGrok', key: 'tu proveedor' },
  copilot: { account: 'GitHub Copilot' },
  cursor: { account: 'Cursor', key: 'Cursor' },
  amp: { account: 'Amp', key: 'Amp' },
  goose: { account: 'Claude, ChatGPT, Copilot o Cursor', key: 'tu proveedor' },
  kimi: { account: 'Kimi Code' },
  'mistral-vibe': { account: 'Mistral (Le Chat Pro o Team)', key: 'Mistral' },
  grok: { account: 'SuperGrok o X Premium Plus' },
  // Grok por Aider con clave de xAI (catálogo de kywai cloud).
  'grok-api': { key: 'xAI' },
  cline: { account: 'Cline o ChatGPT', key: 'tu proveedor' },
  continue: { account: 'Continue', key: 'Anthropic' },
  openhands: { account: 'OpenHands Cloud', key: 'tu proveedor' },
  droid: { account: 'Factory', key: 'Factory' },
  auggie: { account: 'Augment' },
  junie: { account: 'JetBrains AI', key: 'Junie' },
  crush: { account: 'GitHub Copilot, ChatGPT o Grok', key: 'tu proveedor' },
  codewhale: { account: 'ChatGPT', key: 'DeepSeek u otro proveedor' },
  'open-interpreter': { account: 'ChatGPT', key: 'tu proveedor' },
  gptme: { account: 'ChatGPT o SuperGrok', key: 'tu proveedor' },
  letta: { account: 'Letta, ChatGPT o GitHub Copilot' },
  forge: { account: 'Claude Code, ChatGPT o GitHub Copilot', key: 'tu proveedor' },
  openclaw: { account: 'ChatGPT o GitHub Copilot', key: 'tu proveedor' },
  kiro: { account: 'Kiro', key: 'Kiro' },
  'qwen-code': { account: 'Qwen Coding Plan', key: 'tu proveedor' },
  antigravity: { account: 'Google' },
  rovodev: { account: 'Atlassian (Rovo Dev)' },
  minimax: { account: 'MiniMax' },
  qoder: { account: 'Qoder', key: 'Qoder' },
  kilo: { none: true, account: 'Kilo', key: 'tu proveedor' },
  // Alter Zero con el Ollama del equipo, o con la cuenta o la clave que conectes en él (/login).
  'alter-zero-ollama': { none: true, onDevice: true },
  'alter-zero': { account: 'ChatGPT, GitHub Copilot o SuperGrok', key: 'tu proveedor' }
}

/** Agentes que comparten la marca de otro (el mismo icono). */
// Claude Code con GLM lleva el de Claude Code: Z.ai no publica un icono que se pueda copiar.
export const LOGO_OF: Record<string, string> = { 'grok-api': 'grok', 'deepseek-harness': 'deepseek', 'claude-deepseek': 'deepseek', 'claude-kimi': 'kimi', 'claude-glm': 'claude', 'claude-strata': 'claude', qwen: 'ollama', 'alter-zero-ollama': 'alter-zero' }

/** Las formas de un agente; uno sin ficha propia (un programa a medida) se conecta como en su terminal. */
export function agentWays(id: string): AgentWays {
  return AGENT_WAYS[id] ?? {}
}
