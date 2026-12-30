// Claves de API de los agentes de terminal que no traen una en su ficha del catálogo: la variable que lee su programa y,
// si hace falta, el entorno fijo que lo apunta a ese proveedor. Lo usan kywai cloud (Mi cuenta y la ventana «Configura»)
// y la app de Mac y PC, para que un agente se conecte con clave igual en las dos. Comprobado con cada programa real.
// Modelo gratuito de OpenRouter con el que empiezan los agentes que se conectan con esa clave (el mismo que Aider).
export const OPENROUTER_FREE = 'nvidia/nemotron-3-ultra-550b-a55b:free'
export const OPENROUTER_KEY = { env: 'OPENROUTER_API_KEY', label: 'la clave de OpenRouter', url: 'https://openrouter.ai/keys' }
export type CloudCliKey = {
  env: string; label: string; url: string; extra?: Record<string, string>
  /** Modelo con el que empieza en la nube. */
  model?: string
  /** Orden que deja configurado el programa con la clave antes de probarlo ({key} se sustituye; sin shell). */
  setup?: string[]
  /** Cómo se instala en el espacio, si no vale la orden de Linux del catálogo. */
  install?: string
  /** Además de la clave pide un usuario (p. ej. el correo de la cuenta); en «setup» va como {user}. */
  user?: string
  /** La clave se le da al programa por su entrada estándar al configurarlo, no como argumento. */
  stdin?: boolean
}
export const AGENT_KEYS: Record<string, CloudCliKey> = {
  opencode: { ...OPENROUTER_KEY, model: 'openrouter/' + OPENROUTER_FREE },
  goose: { ...OPENROUTER_KEY, model: OPENROUTER_FREE, extra: { GOOSE_PROVIDER: 'openrouter', GOOSE_DISABLE_KEYRING: '1' } },
  gptme: {
    ...OPENROUTER_KEY, model: 'openrouter/' + OPENROUTER_FREE,
    install: 'python3 -m venv "$HOME/.kywai-gptme" && "$HOME/.kywai-gptme/bin/pip" install -q gptme && mkdir -p "$HOME/.local/bin" && ln -sf "$HOME/.kywai-gptme/bin/gptme" "$HOME/.local/bin/gptme"'
  },
  cline: { ...OPENROUTER_KEY, model: OPENROUTER_FREE, setup: ['cline', 'auth', '-p', 'openrouter', '-k', '{key}', '-m', OPENROUTER_FREE] },
  copilot: { env: 'COPILOT_GITHUB_TOKEN', label: 'un token personal de GitHub con permiso «Copilot Requests»', url: 'https://github.com/settings/personal-access-tokens/new' },
  cursor: { env: 'CURSOR_API_KEY', label: 'la clave de API de Cursor', url: 'https://cursor.com/dashboard' },
  'mistral-vibe': { env: 'MISTRAL_API_KEY', label: 'la clave de API de Mistral', url: 'https://console.mistral.ai/api-keys' },
  continue: { env: 'ANTHROPIC_API_KEY', label: 'la clave de API de Anthropic', url: 'https://console.anthropic.com/settings/keys' },
  letta: { env: 'LETTA_API_KEY', label: 'la clave de API de Letta', url: 'https://app.letta.com/api-keys' },
  qoder: { env: 'QODER_PERSONAL_ACCESS_TOKEN', label: 'el token personal de Qoder', url: 'https://qoder.com/account/integrations' },
  crush: { env: 'OPENROUTER_API_KEY', label: 'la clave de OpenRouter', url: 'https://openrouter.ai/keys' },
  'qwen-code': {
    env: 'OPENAI_API_KEY', label: 'la clave de OpenRouter', url: 'https://openrouter.ai/keys',
    extra: { OPENAI_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_MODEL: 'qwen/qwen3-coder' }
  },
  // Rovo Dev no tiene inicio de sesión en el navegador: se configura con el correo de Atlassian y un token de API con
  // permiso de Rovo Dev, que «acli» lee por su entrada estándar y guarda en su configuración.
  rovodev: {
    env: 'ROVODEV_API_TOKEN', label: 'un token de API de Atlassian con permiso de Rovo Dev',
    url: 'https://id.atlassian.com/manage-profile/security/api-tokens', user: 'correo',
    setup: ['acli', 'rovodev', 'auth', 'login', '--email', '{user}', '--token'], stdin: true
  }
}

/** La clave con la que se conecta un agente del catálogo en un equipo (Mac o PC): las que piden también un usuario
 * (Rovo Dev) se conectan con su propio inicio de sesión, y las que solo valen en Linux no cuentan aquí. */
export function deviceKey(presetId: string): CloudCliKey | undefined {
  const key = DEVICE_KEYS[presetId] ?? AGENT_KEYS[presetId]
  return key && !key.user ? key : undefined
}

/** Solo en la app: en la nube Aider se conecta con su clave de OpenRouter por su propio camino (cloudTestAgent). */
const DEVICE_KEYS: Record<string, CloudCliKey> = {
  aider: { ...OPENROUTER_KEY }
}

/** Lo que una clave de la tabla le pone a un agente al guardarla en el equipo (y le quita al borrarla). */
export function withDeviceKey<T extends { model?: string; cli?: { apiKey?: { env: string; label: string; url: string }; env?: Record<string, string> } }>(
  agent: T, key: CloudCliKey, on: boolean
): T {
  if (!agent.cli) return agent
  const env = { ...(agent.cli.env ?? {}) }
  if (on) {
    Object.assign(env, key.extra ?? {})
    const model = key.model && !agent.model ? key.model : agent.model
    return { ...agent, model, cli: { ...agent.cli, apiKey: { env: key.env, label: key.label, url: key.url }, env } }
  }
  for (const name of Object.keys(key.extra ?? {})) delete env[name]
  const model = key.model && agent.model === key.model ? '' : agent.model
  const apiKey = agent.cli.apiKey?.env === key.env ? undefined : agent.cli.apiKey
  return { ...agent, model, cli: { ...agent.cli, apiKey, env } }
}
