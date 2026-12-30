// Agentes de terminal que se pueden conectar con tu suscripción (los de «cli»: kywai los lanza con la sesión que
// ya tienes iniciada en ellos). Cada entrada dice cómo se ejecuta de forma no interactiva y cómo se instala; todo sale
// de su documentación oficial. `verified: false` = alguna pieza no está confirmada y puede necesitar ajustes.
import type { CatalogEntry } from './agentCatalog'

/** Instala un script de PowerShell (Windows) descargándolo y ejecutándolo: sin comillas dobles dentro. */
const ps = (script: string): string => `powershell -NoProfile -ExecutionPolicy Bypass -Command "${script}"`

/** MiniMax Code por npm: necesita permitir sus scripts de instalación (y los de SQLite) en npm 12. */
const MCODE_NPM = 'npm install -g @minimax-ai/code --allow-scripts=@minimax-ai/code,better-sqlite3 --registry=https://registry.npmjs.org/'

/**
 * Reintentos de Claude Code con otra API (DeepSeek, Kimi, GLM). Con una clave mala, Claude Code reintenta el 401 diez
 * veces (más de un minuto) y la prueba acababa en «No respondió a tiempo»; con 4 dice «Invalid API key» en unos 15 s y
 * sigue aguantando un corte pasajero (comprobado con Claude Code 2.1.330, 23 nov 2026).
 */
const CLAUDE_GATEWAY_RETRIES = '4'

/** Alter Zero: su paquete de npm (Linux y Mac) y su instalador de PowerShell en Windows (npm no trae el de Windows). */
const ALTER_ZERO_INSTALL = {
  windows: ps("irm 'https://raw.githubusercontent.com/linuztx/alter-zero/main/install.ps1' -UseBasicParsing | iex"),
  mac: 'npm install -g @linuztx/alter-zero',
  linux: 'npm install -g @linuztx/alter-zero',
  needs: 'node' as const
}

const GENERIC_STRENGTHS = ['programar y editar archivos del proyecto desde la terminal con su propio modelo']
const GENERIC_AVOID = ['imágenes, vídeo y audio: no se ha comprobado que pueda hacerlo']
/** Lo que se le da mejor a OpenClaw. Lo de antes de los dos puntos es lo que cuenta al repartir. */
export const OPENCLAW_STRENGTHS = [
  'asistente personal: recados, recordatorios y tareas del día a día',
  'correo y agenda: leer, resumir, ordenar y preparar respuestas',
  'automatizar: tareas repetitivas con sus herramientas'
]
/** Lo que tenía antes (21 nov 2026): quien lo añadió así recibe lo nuevo al cargar. */
export const OPENCLAW_OLD_STRENGTHS = ['tareas de asistente personal y automatización con herramientas']
/** Ficha actual de NVIDIA (sin comparaciones con otros agentes ni etiqueta de «plan B»). */
export const NVIDIA_STRENGTHS = [
  'cambios concretos en archivos, scripts y tareas de terminal con modelos gratis de NVIDIA',
  'seguir con tareas de código sin gastar la cuota de las suscripciones'
]
export const NVIDIA_OLD_STRENGTHS = [
  'seguir con la tarea cuando los agentes de suscripción se quedan sin cuota',
  'cambios concretos en archivos, scripts y tareas de terminal con un modelo gratis'
]
export const NVIDIA_AVOID = [...GENERIC_AVOID, 'el trabajo más delicado de diseño visual o redacción larga']
export const NVIDIA_OLD_AVOID = [...GENERIC_AVOID, 'el trabajo más delicado de diseño o de textos: sus modelos gratis rinden menos que GPT o Claude']

/** Aider solo edita: lo de integrar, compilar o pasar pruebas no es para él (29 dic 2026). */
export const AIDER_AVOID = [
  ...GENERIC_AVOID,
  'integrar, compilar o ejecutar pruebas: Aider solo edita archivos, no tiene terminal',
  'no tiene permisos ni sandbox: siempre edita archivos salvo en su modo de solo preguntas'
]
export const AIDER_OLD_AVOID = [...GENERIC_AVOID, 'no tiene permisos ni sandbox: siempre edita archivos salvo en su modo de solo preguntas']

export const GENERIC_CATALOG: CatalogEntry[] = [
  {
    id: 'aider',
    name: 'Aider',
    summary: 'Programa en pareja con IA: edita los archivos de tu repositorio con el modelo que elijas.',
    account: 'Solo con claves de API (OpenAI, Anthropic, Google, OpenRouter…): no usa tu suscripción de ChatGPT ni de Claude.',
    free: 'Gratis con una clave de OpenRouter y uno de sus modelos «:free»: unas 50 peticiones al día (1000 si alguna vez compraste 10 $ de saldo).',
    kind: 'cli',
    verified: true,
    color: '#38d98a',
    role: 'Agente conectado: edita el repositorio del proyecto con el modelo que le hayas configurado',
    strengths: ['cambios concretos en archivos de un repositorio, con el mapa del repositorio como contexto'],
    avoid: AIDER_AVOID,
    note: 'Deja unos archivos .aider* en tu proyecto.',
    details: 'No hace commits solo: kywai se lo desactiva.',
    // Empieza con el mejor modelo gratis de OpenRouter para programar (nov. de 2026): basta con la clave de
    // OpenRouter. Quien tenga otra clave lo cambia en el selector de modelo del agente.
    model: 'openrouter/nvidia/nemotron-3-ultra-550b-a55b:free',
    modelLabel: 'Nemotron 3 Ultra Free',
    cli: {
      command: 'aider',
      // Charla corta: razonar poco (3 dic 2026). Aider ignora el ajuste (con un aviso) si el modelo no lo admite.
      effortArgs: ['--reasoning-effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      promptVia: 'file',
      args: [
        '--message-file',
        '{promptFile}',
        '--yes-always',
        '--no-pretty',
        '--no-fancy-input',
        '--no-stream',
        '--no-auto-commits',
        '--no-dirty-commits',
        '--no-suggest-shell-commands',
        '--no-detect-urls',
        '--no-check-update',
        '--no-show-release-notes',
        '--no-analytics'
      ],
      planArgs: ['--chat-mode', 'ask'],
      modelArgs: ['--model', '{model}'],
      env: { NO_COLOR: '1', AIDER_PRETTY: 'false' },
      url: 'https://aider.chat/docs/scripting.html',
      install: {
        windows: ps('irm https://aider.chat/install.ps1 | iex'),
        mac: 'curl -LsSf https://aider.chat/install.sh | sh',
        linux: 'curl -LsSf https://aider.chat/install.sh | sh'
      }
    }
  },
  {
    id: 'claude-deepseek',
    family: { name: 'DeepSeek', option: 'Claude Code' },
    name: 'Claude Code + DeepSeek',
    summary: 'Claude Code con DeepSeek por detrás: mismas herramientas, pago por uso muy barato.',
    account: 'Con una clave de API de DeepSeek (pago por uso, muy barato). No usa tu suscripción de Claude.',
    kind: 'cli',
    verified: false,
    color: '#4d6bfe',
    role: 'Agente conectado: Claude Code con los modelos de DeepSeek',
    strengths: ['programar y editar archivos con las herramientas de Claude Code (subagentes, búsquedas, pruebas) a menos coste que una suscripción de Claude'],
    avoid: [...GENERIC_AVOID, 'lo más delicado de diseño o de textos: el modelo es de DeepSeek, no de Anthropic'],
    note: 'Usa tu Claude Code; tu cuenta de Claude no cambia.',
    details: 'Usa el programa claude de siempre (si ya tienes Claude, no instala nada): kywai solo le cambia la dirección de la API y la clave para este agente; tu Claude normal sigue igual. Datos de la guía oficial de DeepSeek para Claude Code (nov. de 2026).',
    model: 'deepseek-flash',
    modelLabel: 'V4.1 Flash',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { args: ['--mcp-config', '{mcpFile}', '--allowedTools', 'mcp__kywai-navegador'] },
      command: 'claude',
      warm: { kind: 'acp', command: 'claude-agent-acp', args: [] },
      versionArgs: ['--version'],
      // Claude Code de siempre, pero hablando con la API compatible con Anthropic de DeepSeek: la clave va en
      // ANTHROPIC_AUTH_TOKEN y sin los ajustes de tu usuario (--setting-sources), que podrían desviarlo a otro sitio.
      promptVia: 'stdin',
      args: ['-p', '--output-format', 'text', '--setting-sources', 'project,local'],
      // Para verlo trabajar en «En vivo» (la última --output-format es la que vale).
      live: { args: ['--output-format', 'stream-json', '--verbose'], format: 'claude' },
      workArgs: ['--permission-mode', 'acceptEdits'],
      fullAccessArgs: ['--dangerously-skip-permissions'],
      planArgs: ['--permission-mode', 'plan'],
      modelArgs: ['--model', '{model}'],
      env: { ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic', ANTHROPIC_API_KEY: '', ANTHROPIC_DEFAULT_OPUS_MODEL: 'deepseek-flash', ANTHROPIC_DEFAULT_SONNET_MODEL: 'deepseek-flash', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'deepseek-flash', CLAUDE_CODE_SUBAGENT_MODEL: 'deepseek-flash', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_MAX_RETRIES: CLAUDE_GATEWAY_RETRIES },
      apiKey: { env: 'ANTHROPIC_AUTH_TOKEN', label: 'la clave de API de DeepSeek', url: 'https://platform.deepseek.com/api_keys' },
      authPattern: 'Authentication error|authentication_error|invalid api key|401',
      quotaPattern: 'Insufficient Balance|insufficient_quota|rate limit|too many requests|429|402',
      url: 'https://docs.claude.com/en/docs/claude-code/llm-gateway',
      install: {
        windows: 'npm install -g @anthropic-ai/claude-code',
        mac: 'npm install -g @anthropic-ai/claude-code',
        linux: 'npm install -g @anthropic-ai/claude-code',
        needs: 'node'
      }
    }
  },
  {
    id: 'deepseek',
    family: { name: 'DeepSeek', option: 'Aider' },
    name: 'DeepSeek',
    summary: 'Los modelos de DeepSeek como agente de código, a través de Aider: edita los archivos de tu repositorio.',
    account: 'Con una clave de API de DeepSeek (pago por uso, muy barato): DeepSeek no tiene suscripción mensual.',
    kind: 'cli',
    verified: true,
    color: '#4d6bfe',
    role: 'Agente conectado: edita el repositorio con los modelos de DeepSeek, a través de Aider',
    strengths: ['cambios concretos en archivos de un repositorio, con un modelo muy barato'],
    avoid: [...GENERIC_AVOID, 'tareas largas con muchas herramientas: Aider solo edita archivos, no navega ni instala'],
    details: 'Usa Aider (se instala con él): si ya tienes el agente Aider, este es el mismo programa con el modelo de DeepSeek fijado.',
    cli: {
      command: 'aider',
      // Charla corta: razonar poco (3 dic 2026). Aider ignora el ajuste (con un aviso) si el modelo no lo admite.
      effortArgs: ['--reasoning-effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      promptVia: 'file',
      args: [
        '--message-file',
        '{promptFile}',
        '--model',
        'deepseek/deepseek-flash',
        '--yes-always',
        '--no-pretty',
        '--no-fancy-input',
        '--no-stream',
        '--no-auto-commits',
        '--no-dirty-commits',
        '--no-suggest-shell-commands',
        '--no-detect-urls',
        '--no-check-update',
        '--no-show-release-notes',
        '--no-analytics'
      ],
      planArgs: ['--chat-mode', 'ask'],
      env: { NO_COLOR: '1', AIDER_PRETTY: 'false' },
      apiKey: { env: 'DEEPSEEK_API_KEY', label: 'la clave de API de DeepSeek', url: 'https://platform.deepseek.com/api_keys' },
      authPattern: 'AuthenticationError|api key|DEEPSEEK_API_KEY',
      url: 'https://aider.chat/docs/llms/deepseek.html',
      install: {
        windows: ps('irm https://aider.chat/install.ps1 | iex'),
        mac: 'curl -LsSf https://aider.chat/install.sh | sh',
        linux: 'curl -LsSf https://aider.chat/install.sh | sh'
      }
    }
  },
  {
    id: 'deepseek-harness',
    family: { name: 'DeepSeek', option: 'DeepSeek Harness' },
    name: 'DeepSeek Harness',
    summary: 'El agente propio de DeepSeek (dsh): todo es un plugin y se amplía desde el chat. Está en versión de prueba.',
    account: 'Con una clave de API de DeepSeek (pago por uso, muy barato): DeepSeek no tiene suscripción mensual.',
    kind: 'cli',
    verified: true,
    color: '#4d6bfe',
    role: 'Agente conectado: programa en la terminal con el agente propio de DeepSeek',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'está en versión de prueba («developer preview»): puede cambiar de una versión a otra'],
    details: 'Necesita Node.js 22.19 o más nuevo.',
    cli: {
      command: 'dsh',
      versionArgs: ['--version'],
      // «dsh headless» atiende un encargo y sale: el texto entra por la entrada estándar («-») y la respuesta sale
      // por la salida estándar. Sin «--approval-policy never» se pararía a pedir permiso. Comprobado con dsh 0.2.2.
      promptVia: 'stdin',
      args: ['--profile', 'headless', '--approval-policy', 'never', '-'],
      planArgs: ['--permission-mode', 'read-only'],
      fullAccessArgs: ['--permission-mode', 'danger-full-access'],
      env: { NO_COLOR: '1', DSH_TELEMETRY_MODE: 'DISABLED' },
      apiKey: { env: 'DEEPSEEK_API_KEY', label: 'la clave de API de DeepSeek', url: 'https://platform.deepseek.com/api_keys' },
      authPattern: 'AUTH: Authentication Fails|DEEPSEEK_API_KEY',
      quotaPattern: 'Insufficient Balance|rate limit|too many requests|HTTP 402|HTTP 429',
      url: 'https://www.deepseek.com/en/harness/',
      install: {
        windows: 'npm install -g @deepseek-ai/dsh@latest',
        mac: 'npm install -g @deepseek-ai/dsh@latest',
        linux: 'npm install -g @deepseek-ai/dsh@latest'
      }
    }
  },
  {
    id: 'claude-kimi',
    family: { name: 'Kimi', option: 'Claude Code' },
    name: 'Claude Code + Kimi',
    summary: 'Claude Code con Kimi K3 por detrás: mismas herramientas, pago por uso.',
    account: 'Con una clave de API de la plataforma de Kimi (pago por uso). No usa tu suscripción de Claude.',
    kind: 'cli',
    verified: false,
    color: '#4f8cff',
    role: 'Agente conectado: Claude Code con los modelos de Kimi',
    strengths: ['programar y editar archivos con las herramientas de Claude Code (subagentes, búsquedas, pruebas) a menos coste que una suscripción de Claude'],
    avoid: [...GENERIC_AVOID, 'lo más delicado de diseño o de textos: el modelo es de Kimi, no de Anthropic'],
    note: 'Usa tu Claude Code; tu cuenta de Claude no cambia.',
    details: 'Usa el programa claude de siempre: kywai solo le cambia la dirección de la API y la clave para este agente. Datos de la guía de Kimi para Claude Code (nov. de 2026); su modelo kimi-k2.7-code obliga a pensar y aquí no se usa.',
    model: 'kimi-k3',
    modelLabel: 'Kimi K3',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { args: ['--mcp-config', '{mcpFile}', '--allowedTools', 'mcp__kywai-navegador'] },
      command: 'claude',
      warm: { kind: 'acp', command: 'claude-agent-acp', args: [] },
      versionArgs: ['--version'],
      // Claude Code de siempre, pero hablando con la API compatible con Anthropic de Kimi: la clave va en
      // ANTHROPIC_AUTH_TOKEN y sin los ajustes de tu usuario (--setting-sources), que podrían desviarlo a otro sitio.
      promptVia: 'stdin',
      args: ['-p', '--output-format', 'text', '--setting-sources', 'project,local'],
      // Para verlo trabajar en «En vivo» (la última --output-format es la que vale).
      live: { args: ['--output-format', 'stream-json', '--verbose'], format: 'claude' },
      workArgs: ['--permission-mode', 'acceptEdits'],
      fullAccessArgs: ['--dangerously-skip-permissions'],
      planArgs: ['--permission-mode', 'plan'],
      modelArgs: ['--model', '{model}'],
      env: { ANTHROPIC_BASE_URL: 'https://api.moonshot.ai/anthropic', ANTHROPIC_API_KEY: '', ANTHROPIC_DEFAULT_OPUS_MODEL: 'kimi-k3', ANTHROPIC_DEFAULT_SONNET_MODEL: 'kimi-k3', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'kimi-k3', CLAUDE_CODE_SUBAGENT_MODEL: 'kimi-k3', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_MAX_RETRIES: CLAUDE_GATEWAY_RETRIES },
      apiKey: { env: 'ANTHROPIC_AUTH_TOKEN', label: 'la clave de API de Kimi', url: 'https://platform.kimi.ai/console/api-keys' },
      authPattern: 'Authentication error|authentication_error|invalid api key|401',
      quotaPattern: 'Insufficient Balance|insufficient_quota|rate limit|too many requests|429|402',
      url: 'https://docs.claude.com/en/docs/claude-code/llm-gateway',
      install: {
        windows: 'npm install -g @anthropic-ai/claude-code',
        mac: 'npm install -g @anthropic-ai/claude-code',
        linux: 'npm install -g @anthropic-ai/claude-code',
        needs: 'node'
      }
    }
  },
  {
    id: 'claude-glm',
    name: 'Claude Code + GLM',
    summary: 'Claude Code con GLM-5.3 por detrás: plan desde 18 $ al mes o pago por uso.',
    account: 'Con una clave de Z.ai: la del GLM Coding Plan o una de pago por uso (no son intercambiables). No usa tu suscripción de Claude.',
    kind: 'cli',
    verified: false,
    color: '#2563eb',
    role: 'Agente conectado: Claude Code con los modelos de GLM',
    strengths: ['programar y editar archivos con las herramientas de Claude Code (subagentes, búsquedas, pruebas) a menos coste que una suscripción de Claude'],
    avoid: [...GENERIC_AVOID, 'lo más delicado de diseño o de textos: el modelo es de GLM, no de Anthropic'],
    note: 'Usa tu Claude Code; tu cuenta de Claude no cambia.',
    details: 'Usa el programa claude de siempre: kywai solo le cambia la dirección de la API y la clave para este agente. Datos de la guía de Z.ai para Claude Code (nov. de 2026).',
    model: 'glm-5.3',
    modelLabel: 'GLM-5.3',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { args: ['--mcp-config', '{mcpFile}', '--allowedTools', 'mcp__kywai-navegador'] },
      command: 'claude',
      warm: { kind: 'acp', command: 'claude-agent-acp', args: [] },
      versionArgs: ['--version'],
      // Claude Code de siempre, pero hablando con la API compatible con Anthropic de GLM: la clave va en
      // ANTHROPIC_AUTH_TOKEN y sin los ajustes de tu usuario (--setting-sources), que podrían desviarlo a otro sitio.
      promptVia: 'stdin',
      args: ['-p', '--output-format', 'text', '--setting-sources', 'project,local'],
      // Para verlo trabajar en «En vivo» (la última --output-format es la que vale).
      live: { args: ['--output-format', 'stream-json', '--verbose'], format: 'claude' },
      workArgs: ['--permission-mode', 'acceptEdits'],
      fullAccessArgs: ['--dangerously-skip-permissions'],
      planArgs: ['--permission-mode', 'plan'],
      modelArgs: ['--model', '{model}'],
      env: { ANTHROPIC_BASE_URL: 'https://api.z.ai/api/anthropic', ANTHROPIC_API_KEY: '', ANTHROPIC_DEFAULT_OPUS_MODEL: 'glm-5.3', ANTHROPIC_DEFAULT_SONNET_MODEL: 'glm-5.3', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'glm-5.3-flash', CLAUDE_CODE_SUBAGENT_MODEL: 'glm-5.3-flash', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_MAX_RETRIES: CLAUDE_GATEWAY_RETRIES },
      apiKey: { env: 'ANTHROPIC_AUTH_TOKEN', label: 'la clave de API de Z.ai', url: 'https://z.ai/manage-apikey/apikey-list' },
      authPattern: 'Authentication error|authentication_error|invalid api key|401',
      quotaPattern: 'Insufficient Balance|insufficient_quota|rate limit|too many requests|429|402',
      url: 'https://docs.claude.com/en/docs/claude-code/llm-gateway',
      install: {
        windows: 'npm install -g @anthropic-ai/claude-code',
        mac: 'npm install -g @anthropic-ai/claude-code',
        linux: 'npm install -g @anthropic-ai/claude-code',
        needs: 'node'
      }
    }
  },
  {
    // Claude Code con un modelo de tu propio equipo: Strata (github.com/Niko1221/Strata, MIT) sirve en
    // http://127.0.0.1:8080 una API compatible con Anthropic. Strata no mira el nombre del modelo ni pide clave (vale
    // cualquiera); Claude Code necesita saber el contexto que tiene (32K al encender Strata sin cambiarlo). Datos de
    // docs/DETAILS.md y docs/TERMINAL_LAUNCH.md de Strata (dic. de 2026).
    id: 'claude-strata',
    name: 'Claude Code + Strata',
    summary: 'Claude Code con un modelo Qwen que corre en tu tarjeta gráfica con Strata: gratis, sin cuenta y sin gastar cuota.',
    account: 'Sin cuenta ni clave: necesita Strata encendido en este equipo (Modelo local → Strata). No usa tu suscripción de Claude.',
    free: 'Gratis: el modelo corre en tu equipo con Strata, sin cuenta ni clave.',
    kind: 'cli',
    verified: false,
    color: '#7c5cff',
    role: 'Agente conectado: Claude Code con el modelo local de Strata',
    strengths: ['programar y editar archivos con las herramientas de Claude Code sin gastar cuota, con un modelo de tu equipo'],
    avoid: [...GENERIC_AVOID, 'lo más delicado de diseño o de textos: el modelo es un Qwen local, no de Anthropic', 'tareas con mucho contexto: Strata empieza con 32K'],
    note: 'Usa tu Claude Code; tu cuenta de Claude no cambia.',
    details: 'Usa el programa claude de siempre: kywai solo le cambia la dirección de la API a la de Strata (http://127.0.0.1:8080) para este agente. Strata se instala y se enciende desde «Modelo local» (elige Strata) o con «strata launch» en una terminal. Necesita una tarjeta gráfica NVIDIA o AMD, o un Mac con chip Apple.',
    modelLabel: 'Qwen (Strata)',
    cli: {
      command: 'claude',
      warm: { kind: 'acp', command: 'claude-agent-acp', args: [] },
      versionArgs: ['--version'],
      // Claude Code de siempre, pero hablando con la API compatible con Anthropic de Strata, sin los ajustes de tu
      // usuario (--setting-sources), que podrían desviarlo a otro sitio. Sin modelo propio: Strata sirve el suyo.
      promptVia: 'stdin',
      args: ['-p', '--output-format', 'text', '--setting-sources', 'project,local'],
      // Para verlo trabajar en «En vivo» (la última --output-format es la que vale).
      live: { args: ['--output-format', 'stream-json', '--verbose'], format: 'claude' },
      workArgs: ['--permission-mode', 'acceptEdits'],
      fullAccessArgs: ['--dangerously-skip-permissions'],
      planArgs: ['--permission-mode', 'plan'],
      env: { ANTHROPIC_BASE_URL: 'http://127.0.0.1:8080', ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: 'strata', CLAUDE_CODE_MAX_CONTEXT_TOKENS: '32768', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_MAX_RETRIES: CLAUDE_GATEWAY_RETRIES },
      authPattern: 'Authentication error|authentication_error|invalid api key|401',
      quotaPattern: 'too many requests|429',
      url: 'https://github.com/Niko1221/Strata',
      install: {
        windows: 'npm install -g @anthropic-ai/claude-code',
        mac: 'npm install -g @anthropic-ai/claude-code',
        linux: 'npm install -g @anthropic-ai/claude-code',
        needs: 'node'
      }
    }
  },
  {
    id: 'grok-api',
    family: { name: 'Grok', option: 'Aider' },
    name: 'Grok',
    summary: 'Grok de xAI a través de Aider.',
    account: 'Con tu clave de API de xAI.',
    kind: 'cli',
    verified: false,
    color: '#58627a',
    role: 'Agente de código con Grok',
    strengths: ['preguntas sobre código'],
    model: 'xai/grok-4.3',
    modelLabel: 'Grok 4.3',
    cli: {
      command: 'aider',
      // Charla corta: razonar poco (3 dic 2026). Aider ignora el ajuste (con un aviso) si el modelo no lo admite.
      effortArgs: ['--reasoning-effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      promptVia: 'file',
      args: ['--message-file', '{promptFile}', '--yes-always', '--no-auto-commits', '--no-dirty-commits',
        '--no-stream', '--no-pretty', '--no-suggest-shell-commands', '--no-detect-urls'],
      planArgs: ['--chat-mode', 'ask'],
      modelArgs: ['--model', '{model}'],
      apiKey: { env: 'XAI_API_KEY', label: 'la clave de API de xAI', url: 'https://console.x.ai/' },
      url: 'https://docs.x.ai/'
    }
  },
  {
    id: 'nvidia',
    name: 'NVIDIA',
    summary: 'Los modelos gratis de NVIDIA (Nemotron, GLM, DeepSeek, MiniMax…) como agente de código, a través de OpenCode.',
    account: 'Con una clave de API gratis de build.nvidia.com (sin tarjeta). No usa tu suscripción de ChatGPT ni de Claude.',
    free: 'Gratis con la clave de build.nvidia.com: pensada para probar y con un límite de peticiones por minuto (no es ilimitado). Lo que envías pasa por NVIDIA.',
    kind: 'cli',
    verified: true,
    color: '#76b900',
    role: 'Agente conectado: programa en la terminal con los modelos gratis de NVIDIA, a través de OpenCode',
    strengths: NVIDIA_STRENGTHS,
    avoid: NVIDIA_AVOID,
    details: 'Usa OpenCode (se instala con él): si ya tienes el agente OpenCode, este es el mismo programa con el proveedor de NVIDIA. Empieza con Nemotron 3 Ultra; los modelos gratis de NVIDIA cambian a menudo (la lista sale con «opencode models nvidia»). Codex no puede usarlos directamente: solo habla la API Responses y NVIDIA no la tiene (probado en nov. de 2026).',
    model: 'nvidia/nvidia/nemotron-3-ultra-550b-a55b',
    modelLabel: 'Nemotron 3 Ultra',
    cli: {
      command: 'opencode',
      // Siempre encendido en la nube: un `serve` local y cada encargo se engancha con --attach (medido el 4 dic 2026 con
      // OpenCode 1.19.6: 0,8 s en vez de 3,4 s solo en arrancar).
      warm: { kind: 'serve', args: ['serve', '--port', '{port}', '--hostname', '127.0.0.1'], attach: ['--attach', 'http://127.0.0.1:{port}', '--dir', '{cwd}'], passwordEnv: 'OPENCODE_SERVER_PASSWORD' },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['run', '{prompt}'],
      live: { args: ['--format', 'json', '--thinking'], format: 'opencode' },
      planArgs: ['--agent', 'plan'],
      fullAccessArgs: ['--auto'],
      modelArgs: ['--model', '{model}'],
      // Nemotron 3 Ultra razona siempre si no se le dice nada: en la charla corta, sin razonar (variante «none» de
      // OpenCode, que manda reasoning_effort=none). Un modelo sin esa variante la ignora (probado con OpenCode 1.19.6).
      effortArgs: ['--variant', '{effort}'],
      effortValues: { low: 'none', medium: 'medium' },
      env: { OPENCODE_DISABLE_AUTOUPDATE: 'true' },
      apiKey: { env: 'NVIDIA_API_KEY', label: 'la clave de API de NVIDIA (nvapi-…)', url: 'https://build.nvidia.com/settings/api-keys' },
      authPattern: 'Authorization failed|NVIDIA_API_KEY|status\\W+40[13]',
      quotaPattern: 'status\\W+429|Too Many Requests|rate limit',
      url: 'https://opencode.ai/docs/providers/',
      install: {
        windows: 'npm install -g opencode-ai',
        mac: 'curl -fsSL https://opencode.ai/install | bash',
        linux: 'curl -fsSL https://opencode.ai/install | bash',
        needs: 'node'
      }
    }
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    summary: 'Agente de programación de código abierto para la terminal, con muchos proveedores.',
    account: 'Con tu suscripción de ChatGPT Plus/Pro, GitHub Copilot, GitLab Duo o SuperGrok (opencode auth login), o claves de API.',
    free: 'Gratis con los modelos gratuitos de OpenCode Zen, que solo funcionan desde OpenCode: el límite se reparte entre todos sus usuarios y algunos usan lo que envías para entrenar.',
    kind: 'cli',
    verified: false,
    color: '#6ea8fe',
    role: 'Agente conectado: programa en la terminal con tu suscripción de ChatGPT, Copilot o Grok',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Hay dos líneas del programa (OpenCode 1 y 2) que no pueden convivir: los argumentos son los de la 1. Con Claude Pro/Max no cuentes: Anthropic lo prohíbe.',
    cli: {
      command: 'opencode',
      // Siempre encendido en la nube: un `serve` local y cada encargo se engancha con --attach (medido el 4 dic 2026 con
      // OpenCode 1.19.6: 0,8 s en vez de 3,4 s solo en arrancar).
      warm: { kind: 'serve', args: ['serve', '--port', '{port}', '--hostname', '127.0.0.1'], attach: ['--attach', 'http://127.0.0.1:{port}', '--dir', '{cwd}'], passwordEnv: 'OPENCODE_SERVER_PASSWORD' },
      // Charla corta: razonar poco (3 dic 2026). OpenCode ignora una variante que el modelo no tiene (probado con 1.19.6).
      effortArgs: ['--variant', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['run', '{prompt}'],
      live: { args: ['--format', 'json', '--thinking'], format: 'opencode' },
      planArgs: ['--agent', 'plan'],
      fullAccessArgs: ['--auto'],
      modelArgs: ['--model', '{model}'],
      env: { OPENCODE_DISABLE_AUTOUPDATE: 'true' },
      login: 'opencode auth login',
      url: 'https://opencode.ai/docs/cli/',
      install: {
        windows: 'npm install -g opencode-ai',
        mac: 'curl -fsSL https://opencode.ai/install | bash',
        linux: 'curl -fsSL https://opencode.ai/install | bash',
        needs: 'node'
      }
    }
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot CLI',
    summary: 'El agente de programación de GitHub Copilot en la terminal.',
    account: 'Con tu suscripción de GitHub Copilot (copilot login).',
    free: 'Gratis con el plan Copilot Free de GitHub, que incluye Copilot CLI con un cupo mensual pequeño.',
    kind: 'cli',
    verified: true,
    color: '#a371f7',
    role: 'Agente conectado: programa en la terminal con tu suscripción de GitHub Copilot',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'En organizaciones con Copilot Business o Enterprise, la política de la organización tiene que permitirlo.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.mcp.json', format: 'copilot', env: { GITHUB_COPILOT_PROMPT_MODE_WORKSPACE_MCP: 'true' } },
      command: 'copilot',
      // Siempre encendido en la nube: `copilot --acp` (Agent Client Protocol, comprobado con 1.0.119 el 4 dic 2026).
      warm: { kind: 'acp', args: ['--acp'] },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}', '-s', '--no-ask-user', '--no-color'],
      planArgs: ['--plan'],
      // Sin una opción de aprobación el agente no puede escribir ni ejecutar nada en modo sin pantalla.
      workArgs: ['--allow-tool=write'],
      fullAccessArgs: ['--allow-all'],
      modelArgs: ['--model', '{model}'],
      authPattern: 'No authentication information found|Authentication failed|Access denied by policy settings|Classic Personal Access Tokens \\(ghp_\\) are not supported',
      login: 'copilot login',
      url: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/automate-copilot-cli/run-cli-programmatically',
      install: {
        windows: 'winget install -e --id GitHub.Copilot --accept-package-agreements --accept-source-agreements --disable-interactivity',
        // Sin Homebrew, el instalador oficial de GitHub (sirve también en Mac).
        mac: 'if command -v brew >/dev/null 2>&1; then brew install copilot-cli; else curl -fsSL https://gh.io/copilot-install | bash; fi',
        linux: 'curl -fsSL https://gh.io/copilot-install | bash'
      }
    }
  },
  {
    id: 'cursor',
    name: 'Cursor',
    summary: 'El agente de Cursor en la terminal.',
    account: 'Con tu cuenta de Cursor (agent login, en el navegador) o una clave CURSOR_API_KEY.',
    kind: 'cli',
    verified: true,
    color: '#e6e6e6',
    role: 'Agente conectado: programa en la terminal con tu plan de Cursor',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Su comando se llama «agent», un nombre genérico que puede chocar con otro programa del PATH.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.cursor/mcp.json', args: ['--approve-mcps'] },
      // «cursor-agent», no «agent»: el instalador de Grok Build también crea un «agent» en ~/.local/bin y, si se
      // instalaba después, kywai lanzaba Grok en vez de Cursor. Cursor instala los dos nombres (comprobado 23 nov 2026).
      command: 'cursor-agent',
      warm: { kind: 'acp', args: ['acp'] },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '--output-format', 'text', '--trust', '{prompt}'],
      planArgs: ['--mode', 'ask'],
      // Sin --force los cambios solo se proponen. En el proyecto, con su sandbox; con acceso completo, sin él.
      workArgs: ['--force', '--sandbox', 'enabled'],
      fullAccessArgs: ['--force'],
      modelArgs: ['--model', '{model}'],
      authPattern: 'Not authenticated|Authentication required',
      login: 'cursor-agent login',
      url: 'https://cursor.com/docs/cli/headless',
      install: {
        windows: ps("irm 'https://cursor.com/install?win32=true' | iex"),
        mac: 'curl https://cursor.com/install -fsS | bash',
        linux: 'curl https://cursor.com/install -fsS | bash'
      }
    }
  },
  {
    id: 'amp',
    name: 'Amp',
    summary: 'Agente de programación de Amp (ampcode.com) en la terminal.',
    account: 'Con una cuenta de Amp con créditos o suscripción; para scripts pide una clave AMP_API_KEY.',
    kind: 'cli',
    verified: false,
    color: '#ff6b3d',
    role: 'Agente conectado: programa en la terminal con tu cuenta de Amp',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no tiene modo de solo lectura: no pide aprobación para sus herramientas'],
    details: 'Su documentación exige AMP_API_KEY en modo sin pantalla; la sesión de «amp login» es de corta duración.',
    cli: {
      command: 'amp',
      // Charla corta: razonar poco (3 dic 2026). Amp: --effort para el hilo nuevo.
      effortArgs: ['--effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      apiKey: { env: 'AMP_API_KEY', label: 'la clave AMP_API_KEY (token sgamp_)', url: 'https://ampcode.com/settings' },
      versionArgs: ['version'],
      promptVia: 'arg',
      args: ['-x', '{prompt}'],
      login: 'amp login',
      url: 'https://ampcode.com/docs/cli/execute-mode',
      install: {
        windows: ps('irm https://ampcode.com/install.ps1 | iex'),
        mac: 'curl -fsSL https://ampcode.com/install.sh | bash',
        linux: 'curl -fsSL https://ampcode.com/install.sh | bash'
      }
    }
  },
  {
    id: 'goose',
    name: 'Goose',
    summary: 'Agente de código y automatización con herramientas, de la Agentic AI Foundation (antes de Block).',
    account: 'Usa tu suscripción de Claude, ChatGPT, Copilot o Cursor a través de sus programas, o una clave de API o un modelo local.',
    kind: 'cli',
    verified: true,
    color: '#f2994a',
    role: 'Agente conectado: automatiza y programa con herramientas, con el modelo que le hayas configurado',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Antes de usarlo, configúralo una vez (goose configure) para elegir proveedor y modelo.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { args: ['--with-extension', '{gooseExt}'] },
      command: 'goose',
      warm: { kind: 'acp', args: ['acp'] },
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['run', '--no-session', '-q', '-i', '-'],
      modelArgs: ['--model', '{model}'],
      env: { GOOSE_MODE: 'auto', GOOSE_DISABLE_SESSION_NAMING: '1' },
      login: 'goose configure',
      url: 'https://goose-docs.ai/',
      install: {
        windows: ps(
          "$p = Join-Path $env:TEMP 'goose-install.ps1'; Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/aaif-goose/goose/main/download_cli.ps1' -OutFile $p; $env:CONFIGURE = 'false'; & $p"
        ),
        mac: 'curl -fsSL https://github.com/aaif-goose/goose/releases/download/stable/download_cli.sh | CONFIGURE=false bash',
        linux: 'curl -fsSL https://github.com/aaif-goose/goose/releases/download/stable/download_cli.sh | CONFIGURE=false bash'
      }
    }
  },
  {
    id: 'kimi',
    family: { name: 'Kimi', option: 'Kimi Code' },
    name: 'Kimi Code',
    summary: 'Agente de programación de Moonshot AI (Kimi) en la terminal.',
    account: 'Con tu membresía de Kimi Code (inicio de sesión en el navegador), sin clave de API.',
    kind: 'cli',
    verified: false,
    color: '#4f8cff',
    role: 'Agente conectado: programa en la terminal con tu membresía de Kimi Code',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no tiene modo de solo lectura: al planificar solo se le pide por instrucción que no toque nada'],
    details: 'Sustituye al antiguo kimi-cli (archivado). Su inicio de sesión por terminal (kimi login) no está en toda su documentación.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.kimi-code/mcp.json', env: { KIMI_CODE_TRUST_WORKSPACE: '1' } },
      command: 'kimi',
      warm: { kind: 'acp', args: ['acp'] },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}'],
      modelArgs: ['-m', '{model}'],
      env: { KIMI_CODE_NO_AUTO_UPDATE: '1', KIMI_DISABLE_TELEMETRY: '1' },
      authPattern: 'Invalid Authentication|API Key appears to be invalid|unauthenticated|unable to verify your membership',
      quotaPattern: 'reached your (5-hour|weekly|monthly) usage limit|concurrent request limit|too many requests|overloaded',
      login: 'kimi login',
      url: 'https://www.kimi.com/code/docs/en/',
      install: {
        windows: ps('irm https://code.kimi.com/kimi-code/install.ps1 | iex'),
        mac: 'curl -fsSL https://code.kimi.com/kimi-code/install.sh | bash',
        linux: 'curl -fsSL https://code.kimi.com/kimi-code/install.sh | bash'
      }
    }
  },
  {
    id: 'mistral-vibe',
    name: 'Mistral Vibe',
    summary: 'Agente de código de Mistral en la terminal.',
    account: 'Con tu cuenta de Mistral (Le Chat Pro o Team) o una clave de API de Mistral; también con modelos locales.',
    free: 'Gratis con una clave del plan gratuito de Mistral (Experiment), con límites bajos y pensado para probar.',
    kind: 'cli',
    verified: true,
    color: '#ff7000',
    role: 'Agente conectado: programa en la terminal con tu plan de Mistral',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'En modo sin pantalla lo más seguro es la clave de API (MISTRAL_API_KEY): la documentación no aclara si basta la sesión de cuenta.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.vibe/config.toml', format: 'vibe', args: ['--trust'] },
      command: 'vibe',
      warm: { kind: 'acp', command: 'vibe-acp', args: [] },
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['-p'],
      fullAccessArgs: ['--auto-approve'],
      // Vibe 3 quitó su agente «plan» («Agent 'plan' was removed in Vibe 3.0. Use 'ask'»): al planificar, «ask».
      planArgs: ['--agent', 'ask'],
      login: 'vibe --setup',
      url: 'https://docs.mistral.ai/mistral-vibe/introduction/quickstart',
      install: {
        windows: 'python -m pip install mistral-vibe',
        mac: 'curl -LsSf https://mistral.ai/vibe/install.sh | bash',
        linux: 'curl -LsSf https://mistral.ai/vibe/install.sh | bash',
        needs: 'python'
      }
    }
  },
  {
    id: 'grok',
    family: { name: 'Grok', option: 'Grok Build' },
    name: 'Grok Build',
    summary: 'Agente de programación de xAI (Grok) en la terminal.',
    account: 'Con tu suscripción de SuperGrok o X Premium Plus (inicio de sesión en el navegador), sin clave de API.',
    kind: 'cli',
    verified: true,
    color: '#cfd6e4',
    role: 'Agente conectado: programa en la terminal con tu suscripción de Grok',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no tiene un modo de solo lectura documentado: al planificar solo se le pide por instrucción que no toque nada'],
    cli: {
      command: 'grok',
      warm: { kind: 'acp', args: ['agent', 'stdio'] },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}', '--no-auto-update'],
      fullAccessArgs: ['--always-approve'],
      modelArgs: ['-m', '{model}'],
      authPattern: 'Authentication failed|Not signed in',
      login: 'grok login',
      url: 'https://docs.x.ai/build/overview',
      install: {
        windows: ps('irm https://x.ai/cli/install.ps1 | iex'),
        mac: 'curl -fsSL https://x.ai/cli/install.sh | bash',
        linux: 'curl -fsSL https://x.ai/cli/install.sh | bash'
      }
    }
  },
  {
    id: 'cline',
    name: 'Cline',
    summary: 'Agente de programación autónomo en la terminal, con muchos proveedores de modelos.',
    account: 'Con tu cuenta de Cline o tu suscripción de ChatGPT Plus/Pro (inicio de sesión en el navegador), o una clave de API propia.',
    free: 'Gratis con los modelos marcados como FREE en tu cuenta de Cline.',
    kind: 'cli',
    verified: false,
    color: '#7bd88f',
    role: 'Agente conectado: programa de forma autónoma en la terminal con el proveedor que le configures',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Antes de usarlo, inicia sesión una vez (cline auth). Su salida en modo sin pantalla no está confirmada del todo.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { env: { CLINE_MCP_SETTINGS_PATH: '{mcpFile}' } },
      command: 'cline',
      versionArgs: ['--version'],
      // Cline 3 solo trabaja sin pantalla si el encargo va como argumento; sin él abre su modo interactivo y falla con
      // «interactive mode requires a TTY» (cline 3.0.75, 23 nov 2026).
      promptVia: 'arg',
      args: ['{prompt}'],
      planArgs: ['--plan'],
      fullAccessArgs: ['--yolo'],
      modelArgs: ['--model', '{model}'],
      login: 'cline auth',
      url: 'https://docs.cline.bot/cline-cli/overview',
      install: { windows: 'npm install -g cline', mac: 'npm install -g cline', linux: 'npm install -g cline', needs: 'node' }
    }
  },
  {
    id: 'continue',
    name: 'Continue',
    summary: 'Agente de código de Continue en la terminal (beta).',
    account: 'Con tu cuenta de Continue (inicio de sesión en el navegador) o una clave de API de Anthropic; no usa suscripciones de Claude ni de ChatGPT.',
    kind: 'cli',
    verified: true,
    color: '#5b8def',
    role: 'Agente conectado: programa en la terminal con tu cuenta de Continue',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    cli: {
      command: 'cn',
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}', '--silent'],
      planArgs: ['--readonly'],
      fullAccessArgs: ['--auto'],
      login: 'cn login',
      url: 'https://docs.continue.dev/cli/quickstart',
      install: {
        windows: ps('irm https://raw.githubusercontent.com/continuedev/continue/main/extensions/cli/scripts/install.ps1 | iex'),
        mac: 'curl -fsSL https://raw.githubusercontent.com/continuedev/continue/main/extensions/cli/scripts/install.sh | bash',
        linux: 'curl -fsSL https://raw.githubusercontent.com/continuedev/continue/main/extensions/cli/scripts/install.sh | bash'
      }
    }
  },
  {
    id: 'openhands',
    name: 'OpenHands',
    summary: 'Agente de desarrollo de software de código abierto (OpenHands).',
    account: 'Con tu cuenta de OpenHands Cloud (inicio de sesión en el navegador) o una clave de API propia.',
    kind: 'cli',
    verified: false,
    color: '#f2c94c',
    role: 'Agente conectado: desarrolla software en la terminal',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no tiene modo de solo lectura: ejecuta todo sin pedir permiso'],
    details: 'En Windows solo funciona dentro de WSL. Antes de usarlo, inicia sesión una vez (openhands login). Usa el modelo que tengas elegido en tu cuenta de OpenHands Cloud.',
    cli: {
      command: 'openhands',
      warm: { kind: 'acp', args: ['acp'] },
      versionArgs: ['--version'],
      // El encargo entra entero con «-f» (sin tener que leer un archivo) y «--json» da sus eventos en JSON (uno por
      // línea en la 1.16; en varias líneas en la 1.14, la de su instalador): sin él, la respuesta solo sale dentro de
      // un recuadro de su resumen y kywai no la encontraba.
      promptVia: 'file',
      args: ['--headless', '--json', '-f', '{promptFile}'],
      env: { OPENHANDS_SUPPRESS_BANNER: '1' },
      output: 'openhands',
      login: 'openhands login',
      url: 'https://docs.openhands.dev/openhands/usage/cli/installation',
      install: {
        mac: 'curl -fsSL https://install.openhands.dev/install.sh | sh',
        linux: 'curl -fsSL https://install.openhands.dev/install.sh | sh'
      }
    }
  },
  {
    id: 'droid',
    name: 'Factory Droid',
    summary: 'Agente de programación de Factory en la terminal.',
    account: 'Con tu plan de Factory (Pro o superior); en modo sin pantalla pide una clave FACTORY_API_KEY de tu cuenta.',
    kind: 'cli',
    verified: true,
    color: '#ff5d5d',
    role: 'Agente conectado: programa y automatiza proyectos con tu plan de Factory',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Sin una clave FACTORY_API_KEY, la documentación no confirma que la sesión del navegador valga en modo sin pantalla.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.factory/mcp.json' },
      command: 'droid',
      warm: { kind: 'acp', args: ['exec', '--output-format', 'acp'] },
      // Charla corta: razonar poco (3 dic 2026). Droid: --reasoning-effort (sin él usa el nivel por defecto del modelo, a menudo high). Si el modelo no lo admite, se repite sin él.
      effortArgs: ['--reasoning-effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      apiKey: { env: 'FACTORY_API_KEY', label: 'la clave FACTORY_API_KEY de tu cuenta de Factory', url: 'https://app.factory.ai/settings/api-keys' },
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['exec'],
      // Sin ningún nivel, `droid exec` solo lee: para trabajar necesita uno (low edita archivos del proyecto).
      workArgs: ['--auto', 'low'],
      fullAccessArgs: ['--auto', 'medium'],
      modelArgs: ['--model', '{model}'],
      login: 'droid',
      url: 'https://docs.factory.com/cli/droid-exec/overview',
      install: {
        windows: ps('irm https://app.factory.ai/cli/windows | iex'),
        mac: 'curl -fsSL https://app.factory.ai/cli | sh',
        linux: 'curl -fsSL https://app.factory.ai/cli | sh'
      }
    }
  },
  {
    id: 'auggie',
    name: 'Auggie',
    summary: 'Agente de código de Augment en la terminal (beta).',
    account: 'Con tu plan de Augment (inicio de sesión en el navegador).',
    kind: 'cli',
    verified: false,
    color: '#34c0a0',
    role: 'Agente conectado: analiza y modifica bases de código con tu plan de Augment',
    strengths: ['analizar y modificar bases de código grandes con su propio índice del proyecto'],
    avoid: GENERIC_AVOID,
    details: 'En Windows solo figura como compatible con WSL. Cómo aprueba las herramientas en modo sin pantalla no está documentado.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { args: ['--mcp-config', '{mcpFile}'] },
      command: 'auggie',
      warm: { kind: 'acp', args: ['--acp'] },
      // Charla corta: razonar poco (3 dic 2026). Auggie: --thinking con un nivel que admita el modelo. Si el modelo no lo admite, se repite sin él.
      effortArgs: ['--thinking', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      promptVia: 'arg',
      // Auggie 1.2 ya no tiene «--quiet» (fallaba con «Unknown option»). Al planificar, solo herramientas de leer.
      args: ['--print', '--no-session', '{prompt}'],
      planArgs: ['--tools', 'read,grep,find,ls'],
      modelArgs: ['--model', '{model}'],
      authPattern: 'No API key found|Use /login|not authenticated|auth login',
      login: 'auggie auth login',
      url: 'https://docs.augmentcode.com/cli/overview',
      install: {
        windows: 'npm install -g @augmentcode/auggie',
        mac: 'npm install -g @augmentcode/auggie',
        linux: 'npm install -g @augmentcode/auggie',
        needs: 'node'
      }
    }
  },
  {
    id: 'junie',
    name: 'Junie',
    summary: 'Agente de código de JetBrains en la terminal.',
    account: 'Con tu suscripción de JetBrains AI (cuenta de JetBrains), una clave de API de Junie o tus propias claves.',
    kind: 'cli',
    verified: false,
    color: '#21d789',
    role: 'Agente conectado: escribe, revisa y modifica código con tu suscripción de JetBrains',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no está documentado qué hace en modo sin pantalla cuando una acción pide aprobación'],
    details: 'La documentación pide una clave JUNIE_API_KEY en modo sin pantalla y no confirma que reutilice la sesión de la cuenta. Ejecuta lo del proyecto sin preguntar: úsalo en proyectos de confianza.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.junie/mcp/mcp.json' },
      command: 'junie',
      warm: { kind: 'acp', args: ['--acp=true'] },
      apiKey: { env: 'JUNIE_API_KEY', label: 'la clave JUNIE_API_KEY', url: 'https://junie.jetbrains.com/docs/junie-headless.html' },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['--task', '{prompt}', '--skip-update-check'],
      modelArgs: ['--model', '{model}'],
      login: 'junie',
      url: 'https://junie.jetbrains.com/docs/junie-cli.html',
      install: {
        windows: ps("iex (irm 'https://junie.jetbrains.com/install.ps1')"),
        mac: 'curl -fsSL https://junie.jetbrains.com/install.sh | bash',
        linux: 'curl -fsSL https://junie.jetbrains.com/install.sh | bash'
      }
    }
  },
  {
    id: 'crush',
    name: 'Crush',
    summary: 'Agente de programación de Charm con interfaz de terminal.',
    account: 'Con tu cuenta de GitHub Copilot, ChatGPT o Grok (crush login), Charm Hyper o claves de API propias.',
    kind: 'cli',
    verified: true,
    color: '#ff5fa2',
    role: 'Agente conectado: programa en la terminal con tu suscripción de Copilot, ChatGPT o Grok',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no tiene modo de solo lectura: aprueba todo por sí solo'],
    details: 'Crea una carpeta .crush/ en el proyecto con sus datos y registros.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.crush.json', format: 'crush' },
      command: 'crush',
      versionArgs: ['--version'],
      // Por argumento (con el encargo en un archivo): «crush run» solo lee la entrada estándar si es una tubería del
      // sistema o un archivo, y la de kywai (Node) no lo es: decía «No prompt provided» (crush 0.102, 23 nov 2026).
      promptVia: 'arg',
      args: ['run', '--quiet', '{prompt}'],
      modelArgs: ['--model', '{model}'],
      authPattern: "no providers configured|please run 'crush' to set up a provider",
      login: 'crush login',
      url: 'https://github.com/charmbracelet/crush',
      install: {
        windows: 'winget install -e --id charmbracelet.crush --accept-package-agreements --accept-source-agreements --disable-interactivity',
        mac: 'npm install -g @charmland/crush',
        linux: 'npm install -g @charmland/crush',
        needs: 'node'
      }
    }
  },
  {
    id: 'codewhale',
    name: 'Codewhale',
    summary: 'Agente de programación en Rust que funciona con más de 40 proveedores; por defecto DeepSeek V4.1 Flash, muy barato.',
    account: 'Con una clave de DeepSeek (la más barata), de OpenRouter, OpenAI o Anthropic, tu cuenta de ChatGPT (codewhale auth chatgpt) o modelos locales.',
    kind: 'cli',
    verified: true,
    color: '#3fb6ff',
    role: 'Agente conectado: programa en la terminal con DeepSeek u otro proveedor barato',
    strengths: ['programar y editar archivos del proyecto con un modelo barato (DeepSeek V4.1 Flash)', 'repartir una tarea grande en subagentes propios'],
    avoid: GENERIC_AVOID,
    details: 'MIT. kywai le apaga el aviso de uso y la comprobación de versión. Puede leer .codewhale/config.toml y AGENTS.md del proyecto.',
    model: 'deepseek-flash',
    modelLabel: 'DeepSeek V4.1 Flash',
    cli: {
      command: 'codewhale',
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['exec'],
      planArgs: ['--permission-mode', 'plan'],
      workArgs: ['--auto', '--sandbox', 'workspace-write'],
      fullAccessArgs: ['--auto'],
      modelArgs: ['--model', '{model}'],
      env: { NO_COLOR: '1', DO_NOT_TRACK: '1', CODEWHALE_TELEMETRY: 'false', CODEWHALE_NO_UPDATE_CHECK: '1' },
      authPattern: 'API key not found|codewhale auth set',
      apiKey: { env: 'DEEPSEEK_API_KEY', label: 'la clave de API de DeepSeek', url: 'https://platform.deepseek.com/api_keys' },
      login: 'codewhale auth set --provider deepseek',
      url: 'https://github.com/codewhale-hq/Codewhale',
      install: {
        windows: 'winget install -e --id HunterBown.CodeWhale --accept-package-agreements --accept-source-agreements --disable-interactivity',
        mac: 'npm install -g codewhale',
        linux: 'npm install -g codewhale',
        needs: 'node'
      }
    }
  },
  {
    id: 'open-interpreter',
    name: 'Open Interpreter',
    summary: 'Agente que trabaja con archivos, código y comandos locales (la versión nueva, basada en Codex).',
    account: 'Con tu cuenta de ChatGPT (inicio de sesión en el navegador), claves de API o modelos locales.',
    kind: 'cli',
    verified: false,
    color: '#a0a8ff',
    role: 'Agente conectado: trabaja con archivos, código y comandos con tu cuenta de ChatGPT',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Es el Open Interpreter nuevo (en Rust): si tienes instalado el antiguo de Python, comparten el nombre del comando.',
    cli: {
      command: 'interpreter',
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['exec', '--skip-git-repo-check', '--color', 'never', '-'],
      planArgs: ['--sandbox', 'read-only'],
      workArgs: ['--sandbox', 'workspace-write'],
      fullAccessArgs: ['--dangerously-bypass-approvals-and-sandbox'],
      modelArgs: ['--model', '{model}'],
      login: 'interpreter login',
      authCheck: 'interpreter login status',
      url: 'https://www.openinterpreter.com/docs/terminal/quickstart',
      install: {
        windows: ps('irm https://www.openinterpreter.com/install.ps1 | iex'),
        mac: 'curl -fsSL https://www.openinterpreter.com/install | sh',
        linux: 'curl -fsSL https://www.openinterpreter.com/install | sh'
      }
    }
  },
  {
    id: 'gptme',
    name: 'gptme',
    summary: 'Asistente con herramientas para ejecutar código y manejar archivos desde la terminal.',
    account: 'Con tu suscripción de ChatGPT Plus/Pro o SuperGrok, o claves de API (no con la suscripción de Claude).',
    kind: 'cli',
    verified: true,
    color: '#7fd1ff',
    role: 'Agente conectado: ejecuta código y maneja archivos con tu suscripción de ChatGPT o Grok',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'sin aprobaciones ni sandbox: ejecuta todo lo que decide'],
    details: 'En Windows solo funciona dentro de WSL o Docker.',
    cli: {
      command: 'gptme',
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-n', '{prompt}'],
      planArgs: ['-t', 'read-only'],
      modelArgs: ['-m', '{model}'],
      login: 'gptme-auth openai-subscription',
      url: 'https://gptme.org/docs/getting-started.html',
      install: {
        // uv (instalador oficial de Astral) en vez de pipx de Homebrew: no pide contraseña.
        mac: '(command -v uv >/dev/null 2>&1 || curl -LsSf https://astral.sh/uv/install.sh | sh) && PATH="$HOME/.local/bin:$PATH" uv tool install gptme',
        linux: 'pipx install gptme',
        needs: 'python'
      }
    }
  },
  {
    id: 'letta',
    name: 'Letta Code',
    summary: 'Agente de código con memoria persistente entre sesiones.',
    account: 'Con tu cuenta de Letta o, con «letta connect», tu suscripción de ChatGPT, GitHub Copilot, Kimi, xAI…',
    kind: 'cli',
    verified: true,
    color: '#b583ff',
    role: 'Agente conectado: programa con memoria propia que persiste entre tareas',
    strengths: ['programar recordando lo aprendido del proyecto: tiene su propia memoria entre sesiones'],
    avoid: GENERIC_AVOID,
    details: 'Por defecto reutiliza el último agente (y su memoria) de la carpeta. Inicia sesión una vez (letta, y /login).',
    cli: {
      command: 'letta',
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}'],
      planArgs: ['--tools', 'Read,Glob,Grep'],
      fullAccessArgs: ['--yolo'],
      modelArgs: ['--model', '{model}'],
      login: 'letta',
      url: 'https://docs.letta.com/letta-code/headless/',
      install: {
        windows: 'npm install -g @letta-ai/letta-code',
        mac: 'npm install -g @letta-ai/letta-code',
        linux: 'npm install -g @letta-ai/letta-code',
        needs: 'node'
      }
    }
  },
  {
    id: 'forge',
    name: 'ForgeCode',
    summary: 'Agente de programación con distintos proveedores de IA.',
    account: 'Con tu suscripción de Claude Code, Codex (ChatGPT) o GitHub Copilot (forge provider login) o claves de API.',
    kind: 'cli',
    verified: false,
    color: '#ffb347',
    role: 'Agente conectado: programa en la terminal con tu suscripción de Claude, ChatGPT o Copilot',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'El modelo se elige con «forge config set model» (no tiene opción por consulta). Su salida sin pantalla no está confirmada.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.mcp.json' },
      command: 'forge',
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}'],
      login: 'forge provider login',
      url: 'https://github.com/antinomyhq/forge',
      install: {
        // Su instalador web (forgecode.dev/cli) da 404 desde nov. de 2026: el paquete oficial de npm es el mismo programa.
        windows: 'npm install -g forgecode',
        mac: 'npm install -g forgecode',
        linux: 'npm install -g forgecode',
        needs: 'node'
      }
    }
  },
  {
    id: 'openclaw',
    name: 'OpenClaw',
    summary: 'Asistente personal con herramientas (no solo de código), con su propia puerta de enlace.',
    account: 'Con tu suscripción de ChatGPT/Codex o GitHub Copilot, o reutilizando el programa de Claude ya iniciado; también claves de API.',
    kind: 'cli',
    verified: true,
    color: '#ff5b5b',
    role: 'Agente conectado: asistente personal con herramientas y automatización',
    // Entra como un agente más del equipo (no como coordinador: ese es Hermes). Hermes le pasa lo de asistente
    // personal; el código, mejor a Claude o Codex.
    strengths: OPENCLAW_STRENGTHS,
    avoid: [
      ...GENERIC_AVOID,
      'no tiene un modo de solo lectura: al planificar solo se le pide por instrucción que no toque nada'
    ],
    details: 'Inicia sesión una vez con tu proveedor (el botón abre «openclaw models auth login»).',
    cli: {
      command: 'openclaw',
      warm: { kind: 'acp', args: ['acp'] },
      versionArgs: ['--version'],
      promptVia: 'stdin',
      // Por su cuenta corta cada encargo a los 10 minutos («Agent deadline», 600 s). Se le quita ese tope (2 horas):
      // el que manda es el de kywai, que lo para si pasa 20 minutos sin escribir nada.
      args: ['agent', 'exec', '--message-file', '-', '--timeout', '7200'],
      modelArgs: ['--model', '{model}'],
      // El esfuerzo de kywai va a su nivel de razonamiento (admite low, medium, high y xhigh tal cual).
      effortArgs: ['--thinking', '{effort}'],
      env: { NO_COLOR: '1' },
      login: 'openclaw models auth login --provider openai',
      authCheck: 'openclaw models status --check',
      url: 'https://docs.openclaw.ai/cli/agent.md',
      install: {
        windows: ps('iwr -useb https://openclaw.ai/install.ps1 | iex'),
        // Su instalador web quiere cambiar la versión de Node.js del equipo (y se para si hay nvm): para el agente basta
        // el paquete de npm, igual que en kywai cloud (comprobado con openclaw 2026.9.2 y Node 22, 23 nov 2026).
        mac: 'npm install -g openclaw',
        linux: 'npm install -g openclaw',
        needs: 'node'
      }
    }
  },
  {
    id: 'kiro',
    name: 'Kiro CLI',
    summary: 'Agente de código de AWS (Kiro, antes Amazon Q Developer CLI) en la terminal.',
    account: 'Con tu suscripción de Kiro (kiro-cli login, en el navegador) o una clave KIRO_API_KEY (planes Pro o superiores) para el modo sin pantalla.',
    kind: 'cli',
    verified: false,
    color: '#9b6bff',
    role: 'Agente conectado: programa en la terminal con tu suscripción de Kiro',
    strengths: GENERIC_STRENGTHS,
    avoid: [
      ...GENERIC_AVOID,
      'no tiene un modo de solo lectura documentado: al planificar no se le aprueba ninguna herramienta y solo se le pide por instrucción que no toque nada'
    ],
    details:
      'Vale la sesión de «kiro-cli login» (se comprueba con kiro-cli whoami, sin confirmar) o la clave KIRO_API_KEY, que su documentación pide para el modo sin pantalla. En el proyecto se le aprueban leer, buscar y escribir (--trust-tools); con acceso completo, todo. Kiro CLI 3.0 pasa los permisos a permissions.yaml y esas opciones pueden cambiar. Si lo añadiste antes, quítalo y vuelve a añadirlo para coger estos cambios.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.kiro/settings/mcp.json' },
      command: 'kiro-cli',
      warm: { kind: 'acp', args: ['acp'] },
      apiKey: { env: 'KIRO_API_KEY', label: 'la clave KIRO_API_KEY de tu cuenta de Kiro', url: 'https://app.kiro.dev' },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['chat', '--no-interactive', '{prompt}'],
      // Sin herramientas aprobadas, en modo sin pantalla se deniega lo que pediría permiso: para editar hay que aprobar escribir.
      workArgs: ['--trust-tools=read,grep,write'],
      fullAccessArgs: ['--trust-all-tools'],
      login: 'kiro-cli login',
      authCheck: 'kiro-cli whoami',
      url: 'https://kiro.dev/docs/cli/headless/',
      install: {
        windows: ps("irm 'https://cli.kiro.dev/install.ps1' | iex"),
        mac: 'curl -fsSL https://cli.kiro.dev/install | bash',
        linux: 'curl -fsSL https://cli.kiro.dev/install | bash'
      }
    }
  },
  {
    id: 'qwen-code',
    name: 'Qwen Code',
    summary: 'Agente de programación de código abierto de Qwen (Alibaba) en la terminal.',
    account:
      'Con tu Qwen Coding Plan de Alibaba Cloud (su clave y el endpoint https://coding.dashscope.aliyuncs.com/v1, o coding-intl fuera de China) u otro proveedor (OpenAI, Anthropic, OpenRouter, modelos locales). El acceso gratuito con la cuenta de Qwen cerró en abril de 2026.',
    kind: 'cli',
    verified: true,
    color: '#7c5cff',
    role: 'Agente conectado: programa en la terminal con tu Qwen Coding Plan',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Configúralo una vez: el botón abre «qwen»; dentro, /auth y elige Coding Plan con la clave del plan (o tu proveedor). «qwen auth» ya no existe. Es el programa qwen, no el agente local «Qwen» de Ollama.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { file: '.qwen/settings.json' },
      command: 'qwen',
      warm: { kind: 'acp', args: ['--acp'] },
      versionArgs: ['--version'],
      // El encargo entra por stdin y Qwen Code lo antepone al texto de -p.
      promptVia: 'stdin',
      args: ['-p', 'Follow the instructions above.'],
      live: { args: ['-o', 'stream-json'], format: 'claude' },
      planArgs: ['--approval-mode', 'plan'],
      workArgs: ['--approval-mode', 'auto-edit'],
      fullAccessArgs: ['--approval-mode', 'yolo'],
      modelArgs: ['-m', '{model}'],
      login: 'qwen',
      url: 'https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/',
      install: {
        windows: ps('irm https://qwen-code-assets.oss-cn-hangzhou.aliyuncs.com/installation/install-qwen-standalone.ps1 | iex'),
        mac: 'curl -fsSL https://qwen-code-assets.oss-cn-hangzhou.aliyuncs.com/installation/install-qwen-standalone.sh | bash',
        linux: 'curl -fsSL https://qwen-code-assets.oss-cn-hangzhou.aliyuncs.com/installation/install-qwen-standalone.sh | bash'
      }
    }
  },
  {
    id: 'antigravity',
    name: 'Antigravity CLI',
    summary: 'El agente de Google Antigravity en la terminal (agy); desde junio de 2026 sustituye a Gemini CLI en las cuentas personales de Google.',
    account: 'Con tu cuenta de Google: gratis con un límite semanal, o con más cuota en Google AI Pro o Ultra (inicio de sesión de Google en el navegador la primera vez que abres agy).',
    free: 'Gratis con tu cuenta personal de Google, con un límite semanal (lee la nota sobre sus condiciones).',
    kind: 'cli',
    verified: false,
    color: '#4285f4',
    role: 'Agente conectado: programa en la terminal con tu cuenta de Google',
    strengths: GENERIC_STRENGTHS,
    avoid: [
      ...GENERIC_AVOID,
      'sin acceso completo no puede editar: en modo sin pantalla deniega en silencio lo que pediría permiso',
      'no tiene un modo de solo lectura documentado: al planificar solo se le pide por instrucción que no toque nada'
    ],
    note: 'Antes de usarlo lee «Más detalles»: hay condiciones de Google.',
    details:
      'La versión 1.0.6 falla con -p cuando no hay terminal (así lo lanza kywai): actualízalo. Sus condiciones adicionales (§6) prohíben acceder al servicio con software de terceros (su ejemplo es OpenClaw con el inicio de sesión de Antigravity) y avisan de que pueden suspender la cuenta de Antigravity y la de Gemini CLI. kywai lanza el programa oficial, pero Google no ha aclarado si eso cuenta. La dirección del instalador no está confirmada en su documentación.',
    cli: {
      command: 'agy',
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['-p', '{prompt}'],
      fullAccessArgs: ['--dangerously-skip-permissions'],
      // Cuenta sus pasos según trabaja (qué lee, qué ejecuta, qué escribe); sin esto solo daba la respuesta al acabar.
      live: { args: ['--output-format', 'stream-json'], format: 'agy' },
      // En lo fácil y lo normal razona menos: siempre iba con su nivel por defecto y tenía al equipo esperando (22 dic 2026).
      effortArgs: ['--effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      // Lee sus servidores MCP de este archivo de la carpeta de trabajo (antigravity.google/docs/mcp).
      mcp: { file: '.agents/mcp_config.json' },
      login: 'agy',
      url: 'https://antigravity.google/docs/cli/headless/',
      install: {
        windows: ps('irm https://antigravity.google/cli/install.ps1 | iex'),
        mac: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
        linux: 'curl -fsSL https://antigravity.google/cli/install.sh | bash'
      }
    }
  },
  {
    id: 'rovodev',
    name: 'Rovo Dev',
    summary: 'El agente de programación de Atlassian (Rovo Dev) en la terminal, dentro de la CLI de Atlassian (acli).',
    account: 'Con tu cuenta de Atlassian con Rovo Dev en tu sitio de Atlassian Cloud (acli rovodev auth login, con tu correo y un token de API).',
    kind: 'cli',
    verified: false,
    color: '#1868db',
    role: 'Agente conectado: programa en la terminal con tu plan de Rovo Dev de Atlassian',
    strengths: [...GENERIC_STRENGTHS, 'tareas ligadas a Jira, Confluence o Bitbucket de tu sitio de Atlassian'],
    avoid: [...GENERIC_AVOID, 'no tiene un modo de solo lectura documentado: al planificar solo se le pide por instrucción que no toque nada'],
    details:
      'Una guía de terceros dice que el encargo de «acli rovodev run» no puede pasar de 256 caracteres: kywai solo le pasa la instrucción de leer el archivo del encargo, pero con rutas muy largas podría no caber (sin comprobar). En Windows y Linux, instala la CLI de Atlassian (acli) desde su página.',
    cli: {
      command: 'acli',
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['rovodev', 'run', '{prompt}'],
      fullAccessArgs: ['--yolo'],
      login: 'acli rovodev auth login',
      url: 'https://support.atlassian.com/rovo/docs/rovo-dev-cli-commands/',
      install: {
        // Sin Homebrew, el binario oficial de Atlassian para el procesador del Mac, en ~/.local/bin.
        mac:
          'if command -v brew >/dev/null 2>&1; then brew tap atlassian/homebrew-acli && brew install acli; else R=amd64; { [ "$(uname -m)" = arm64 ] || [ "$(sysctl -in sysctl.proc_translated 2>/dev/null)" = 1 ]; } && R=arm64; mkdir -p "$HOME/.local/bin" && curl -fL --retry 3 -o "$HOME/.local/bin/acli" "https://acli.atlassian.com/darwin/latest/acli_darwin_$R/acli" && chmod +x "$HOME/.local/bin/acli"; fi'
      }
    }
  },
  {
    id: 'minimax',
    name: 'MiniMax Code',
    summary: 'Agente de programación de MiniMax en la terminal (mcode).',
    account: 'Con tu cuenta de MiniMax (mcode login, en el navegador); también con otros proveedores que le añadas.',
    kind: 'cli',
    verified: true,
    color: '#ff4f6d',
    role: 'Agente conectado: programa en la terminal con tu cuenta de MiniMax',
    strengths: GENERIC_STRENGTHS,
    avoid: [...GENERIC_AVOID, 'no tiene modo de solo lectura en «mcode exec»: al planificar solo se le pide por instrucción que no toque nada'],
    details: 'Necesita Node.js 22.19 o superior (o 24–26). El botón inicia sesión con una cuenta internacional (--region global); las cuentas de China continental usan «mcode login».',
    cli: {
      command: 'mcode',
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['exec', '--input', '-'],
      fullAccessArgs: ['--permission', 'full'],
      modelArgs: ['--model', '{model}'],
      authPattern: 'authentication required|mcode login',
      login: 'mcode login --region global',
      url: 'https://agent.minimax.io/docs/cli/quick-start',
      install: {
        windows: MCODE_NPM,
        mac: MCODE_NPM,
        linux: MCODE_NPM,
        needs: 'node'
      }
    }
  },
  {
    id: 'qoder',
    name: 'Qoder CLI',
    summary: 'Agente de programación de Qoder (Alibaba) en la terminal.',
    account: 'Con tu cuenta de Qoder (qodercli login, en el navegador) o un token personal QODER_PERSONAL_ACCESS_TOKEN.',
    kind: 'cli',
    verified: true,
    color: '#2ecc9a',
    role: 'Agente conectado: programa en la terminal con tu cuenta de Qoder',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Se lanza como «qodercli»: el comando «qoder» del paquete reparte entre la CLI y el editor Qoder. Sin navegador vale un token personal (QODER_PERSONAL_ACCESS_TOKEN) en el entorno del equipo.',
    cli: {
      // Las herramientas de kywai (agents/cliMcp.ts).
      mcp: { args: ['--mcp-config', '{mcpFile}'] },
      command: 'qodercli',
      warm: { kind: 'acp', args: ['--acp'] },
      // Charla corta: razonar poco (3 dic 2026). Qoder CLI: --reasoning-effort.
      effortArgs: ['--reasoning-effort', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      // Sin terminal, -p lee el encargo de stdin.
      promptVia: 'stdin',
      args: ['-p'],
      planArgs: ['--permission-mode', 'plan'],
      // En modo sin pantalla se deniega lo que pediría permiso: para editar hay que aceptar las ediciones.
      workArgs: ['--permission-mode', 'accept_edits'],
      fullAccessArgs: ['--yolo'],
      modelArgs: ['-m', '{model}'],
      authPattern: 'Not logged in',
      login: 'qodercli login',
      url: 'https://docs.qoder.com/cli/headless',
      install: {
        windows: 'npm install -g @qoder-ai/qodercli',
        mac: 'npm install -g @qoder-ai/qodercli',
        linux: 'npm install -g @qoder-ai/qodercli',
        needs: 'node'
      }
    }
  },
  {
    id: 'kilo',
    name: 'Kilo CLI',
    summary: 'Agente de programación de código abierto de Kilo en la terminal, con cientos de modelos y varios gratuitos.',
    account: 'Sin cuenta con sus modelos gratuitos; con tu cuenta de Kilo (kilo auth login) para los de pago, o tus propias claves de API.',
    free: 'Gratis, sin tarjeta y sin cuenta, con sus modelos gratuitos (empieza con Kilo Auto Free).',
    kind: 'cli',
    verified: true,
    color: '#f5d33f',
    role: 'Agente conectado: programa en la terminal con los modelos de Kilo (gratuitos o de tu cuenta)',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Empieza con el modelo gratuito Kilo Auto Free (kilo/kilo-auto/free): sin él, su modelo por defecto es de pago y pide cuenta. Los gratuitos cambian cuando acaban sus promociones; la lista sale con «kilo models kilo».',
    // Sin cuenta, su modelo por defecto es de pago: se empieza con el enrutado gratuito de Kilo.
    model: 'kilo/kilo-auto/free',
    modelLabel: 'Kilo Auto Free',
    cli: {
      command: 'kilo',
      // Siempre encendido en la nube: un `serve` local y cada encargo se engancha con --attach (medido el 4 dic 2026 con
      // OpenCode 1.19.6: 0,8 s en vez de 3,4 s solo en arrancar).
      warm: { kind: 'serve', args: ['serve', '--port', '{port}', '--hostname', '127.0.0.1'], attach: ['--attach', 'http://127.0.0.1:{port}', '--dir', '{cwd}'], passwordEnv: 'KILO_SERVER_PASSWORD' },
      // Charla corta: razonar poco (3 dic 2026). Kilo es OpenCode por dentro: misma opción --variant.
      effortArgs: ['--variant', '{effort}'],
      effortValues: { low: 'low', medium: 'medium' },
      versionArgs: ['--version'],
      promptVia: 'arg',
      args: ['run', '{prompt}'],
      live: { args: ['--format', 'json', '--thinking'], format: 'opencode' },
      // El agente «plan» no edita archivos ni ejecuta comandos que cambien nada (probado con kilo 7.8).
      planArgs: ['--agent', 'plan'],
      // Sin --auto, lo que pediría permiso se rechaza solo; las ediciones del proyecto ya están permitidas.
      fullAccessArgs: ['--auto'],
      modelArgs: ['-m', '{model}'],
      login: 'kilo auth login',
      url: 'https://kilo.ai/docs/cli',
      install: {
        windows: 'npm install -g @kilocode/cli',
        mac: 'npm install -g @kilocode/cli',
        linux: 'npm install -g @kilocode/cli',
        needs: 'node'
      }
    }
  },
  // Alter Zero (linuztx/alter-zero, Apache-2.0; 18 dic 2026): un agente de terminal en Rust con comandos, permisos,
  // subagentes y MCP. Lo que aporta a kywai: que un modelo local (Ollama) o cualquier proveedor suyo trabaje con
  // terminal, cosa que los modelos locales de kywai no tienen (localTools.ts no ejecuta comandos). Sin telemetría ni
  // aviso de versión nueva: DO_NOT_TRACK y ALTER_ZERO_UPDATE_CHECK. Probado con alter-zero 0.23.0 sin pantalla.
  {
    id: 'alter-zero-ollama',
    family: { name: 'Alter Zero', option: 'Ollama' },
    name: 'Alter Zero + Ollama',
    summary: 'Da terminal a un modelo de Ollama de tu equipo: ejecuta comandos, pruebas y compilaciones, gratis y sin cuenta.',
    account: 'Sin cuenta ni clave: necesita Ollama encendido en este equipo con un modelo que sepa usar herramientas.',
    free: 'Gratis: el modelo corre en tu equipo con Ollama, sin cuenta ni clave.',
    kind: 'cli',
    verified: true,
    color: '#89dceb',
    role: 'Agente conectado: un modelo local de Ollama con terminal (Alter Zero)',
    strengths: ['ejecutar comandos, pruebas y compilaciones con un modelo local, sin gastar cuota'],
    avoid: [...GENERIC_AVOID, 'lo más delicado de diseño o de textos: depende del modelo local que elijas'],
    details: 'Usa el programa alter-zero sin pantalla (-p) contra el Ollama de http://127.0.0.1:11434. El modelo se elige como en cualquier agente (empieza con qwen3:14b; descárgalo con «ollama pull qwen3:14b»). Planificando no puede cambiar nada; trabajando cambia archivos y ejecuta los comandos que su revisor aprueba, y con «Acceso completo» todo. Sin telemetría.',
    model: 'qwen3:14b',
    modelLabel: 'Qwen 14B (Ollama)',
    cli: {
      command: 'alter-zero',
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['-p', '--output-format', 'text'],
      planArgs: ['--permission-mode', 'manual'],
      workArgs: ['--permission-mode', 'auto'],
      fullAccessArgs: ['--permission-mode', 'master'],
      // No tiene opción --model: lo lee de ALTER_ZERO_MODEL.
      modelEnv: 'ALTER_ZERO_MODEL',
      env: { ALTER_ZERO_PROVIDER: 'ollama', DO_NOT_TRACK: '1', ALTER_ZERO_UPDATE_CHECK: '0' },
      authPattern: 'no model is configured',
      url: 'https://github.com/linuztx/alter-zero',
      install: ALTER_ZERO_INSTALL
    }
  },
  {
    id: 'alter-zero',
    family: { name: 'Alter Zero', option: 'Copilot, ChatGPT, OpenRouter…' },
    name: 'Alter Zero',
    summary: 'Agente de terminal de código abierto que trabaja con el modelo que conectes: LM Studio, OpenRouter, Copilot, ChatGPT y más.',
    account: 'Con la cuenta o el modelo que conectes en Alter Zero (/login). Claude solo con clave de API, no con la suscripción.',
    kind: 'cli',
    verified: true,
    color: '#89dceb',
    role: 'Agente conectado: programa en la terminal con el modelo que conectaste en Alter Zero',
    strengths: GENERIC_STRENGTHS,
    avoid: GENERIC_AVOID,
    details: 'Conecta el modelo una vez abriendo «alter-zero» en una terminal: /login para la cuenta o el servidor local (LM Studio, Ollama, OpenRouter…) y /model para el modelo. El inicio de sesión de Google Antigravity es no oficial y Google puede bloquear la cuenta: mejor no usarlo. Sin telemetría.',
    cli: {
      command: 'alter-zero',
      versionArgs: ['--version'],
      promptVia: 'stdin',
      args: ['-p', '--output-format', 'text'],
      planArgs: ['--permission-mode', 'manual'],
      workArgs: ['--permission-mode', 'auto'],
      fullAccessArgs: ['--permission-mode', 'master'],
      modelEnv: 'ALTER_ZERO_MODEL',
      env: { DO_NOT_TRACK: '1', ALTER_ZERO_UPDATE_CHECK: '0' },
      authPattern: 'no model is configured',
      login: 'alter-zero',
      url: 'https://github.com/linuztx/alter-zero',
      install: ALTER_ZERO_INSTALL
    }
  }
]
