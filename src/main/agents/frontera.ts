// La frontera de secretos (15 dic 2026, revisión de seguridad, punto 4): los agentes trabajan con todos los permisos
// en su proyecto (y en kywai Cloud, en todo el espacio del usuario: El equipo, 14 dic 2026), pero nunca leen la carpeta de
// datos de kywai donde están las claves: la llave que las descifra, las claves de los agentes, los secretos de los
// proyectos, la sesión de WhatsApp, el código de acceso, el perfil del navegador de kywai…
//
// Qué lo hace cumplir, por agente (lo mismo que dice Ajustes → Agentes → «La carpeta de datos de kywai»):
//  - Claude Code: reglas de permiso «deny» en los ajustes que kywai le pasa con --settings, en TODAS sus tareas y en
//    todos los sistemas (también en kywai Cloud y en Windows, sin caja de arena). Valen para sus herramientas de
//    archivos (Read, Edit, Grep…) y, con la caja de arena encendida (macOS/Linux), también para sus comandos.
//  - Todos los demás: el encargo se lo prohíbe y su entorno no lleva las variables con claves de kywai
//    (agentEnv). Su programa no tiene una regla que lo impida a nivel del sistema: la app lo dice tal cual.
// Los secretos que sí necesita una tarea le llegan aparte, solo los suyos (secretosDeTarea.ts).
import { join, resolve } from 'node:path'

let dataDir = ''
let configDir = ''

/** La app lo pone al arrancar: la carpeta de datos (userData) y la de config.json (puede estar dentro). */
export function setKywaiDataDirs(data: string, config: string): void {
  dataDir = data
  configDir = config
}

/**
 * Lo que guarda claves, tokens o sesiones dentro de la carpeta de datos. No es la carpeta entera: ahí también viven
 * la carpeta de proyectos («workspace»), las herramientas que los agentes sí leen (mcp/, ahorro/) y el estudio de
 * vídeo. Si se añade un archivo con claves a la carpeta de datos, va en esta lista.
 */
export const DATOS_PRIVADOS = [
  'clave-local.key',
  'agent-keys.json',
  'secretos-proyectos.json',
  'mcp-servers.json',
  'acceso-servidor.txt',
  'accesos.jsonl',
  'access-log.jsonl',
  'devices.json',
  'perfil-cloud.json',
  'apps-conectadas.json',
  'whatsapp-sesion',
  'whatsapp.json',
  'telegram.json',
  'slack.json',
  'teams.json',
  'instagram.json',
  'tiktok.json',
  'zernio.json',
  'mi-youtube.json',
  'google-calendar.json',
  'omniroute.json',
  'web-api.json',
  'navegador',
  'cuentas'
]

/** Los de la carpeta de config.json (la configuración, con el token del acceso web, y las llaves del móvil y la web). */
export const CONFIG_PRIVADA = ['config.json', 'mobile-key', 'web-cert']

/** Las rutas absolutas que ningún agente debe leer (vacío si la app aún no dijo dónde están los datos). */
export function protectedDataPaths(data = dataDir, config = configDir): string[] {
  const out: string[] = []
  if (data) for (const name of DATOS_PRIVADOS) out.push(resolve(join(data, name)))
  if (config) for (const name of CONFIG_PRIVADA) out.push(resolve(join(config, name)))
  return [...new Set(out)]
}

/**
 * Una ruta absoluta en la forma de las reglas de Claude Code: «//» delante y, en Windows, con barras y la unidad en
 * minúscula («C:\Users\x» → «//c/Users/x»).
 */
export function claudeRulePath(p: string): string {
  const posix = p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_m, d: string) => '/' + d.toLowerCase())
  return '/' + (posix.startsWith('/') ? posix : '/' + posix)
}

/** Las reglas «deny» de Claude Code para la carpeta de datos: leer y escribir, el archivo y lo que tenga dentro. */
export function claudeDenyRules(paths = protectedDataPaths()): string[] {
  const rules: string[] = []
  for (const p of paths) {
    const r = claudeRulePath(p)
    for (const tool of ['Read', 'Edit']) rules.push(`${tool}(${r})`, `${tool}(${r}/**)`)
  }
  return rules
}

/** Lo que se añade a los ajustes de Claude Code en todas sus tareas (con caja de arena o sin ella). */
export function claudeDataFenceSettings(paths = protectedDataPaths()): Record<string, unknown> {
  const deny = claudeDenyRules(paths)
  return deny.length ? { permissions: { deny } } : {}
}

/**
 * Variables del proceso de kywai que llevan claves (en kywai Cloud, p. ej. el token del espacio KYWAI_VOZ_SECRETO; en
 * un equipo, las claves que kywai lee del entorno) o datos personales (KYWAI_CARA, el correo). Ningún agente las hereda.
 */
const KYWAI_PRIVATE_ENV = /^(?:KYWAI|AICW|COWORK)_(?:CARA$|.*(?:SECRET|SECRETO|TOKEN|CLAVE|KEY|PASSWORD|CONTRASENA))/i

/** Palabras que delatan credenciales en variables con prefijo permitido (p. ej. HOMEBREW_GITHUB_API_TOKEN, NPM_CONFIG__AUTHTOKEN). */
const SENSITIVE_ENV_RE = /(?:SECRET|SECRETO|TOKEN|CLAVE|KEY|PASSWORD|PASSWD|CONTRASENA|CREDENTIAL|AUTH|PRIVATE|COOKIE|DSN|CONNECTION_STRING|CARA$)/i

/**
 * Lista blanca de variables de sistema, consola, idioma, red y herramientas que un agente necesita para trabajar sin
 * heredar claves ajenas del equipo (OPENAI_API_KEY, AWS_SESSION_TOKEN, GITHUB_TOKEN, DATABASE_URL…). Las credenciales
 * que sí le tocan a cada agente o tarea se añaden explícitamente aparte (secretScope / run.env).
 */
const ALLOWED_ENV_EXACT = new Set([
  // Sistema y consola (POSIX y Windows)
  'PATH', 'PATHEXT', 'COMSPEC', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'OS',
  'PROCESSOR_ARCHITECTURE', 'PROCESSOR_IDENTIFIER', 'PROCESSOR_LEVEL', 'PROCESSOR_REVISION', 'NUMBER_OF_PROCESSORS',
  'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432', 'PROGRAMDATA',
  'COMMONPROGRAMFILES', 'COMMONPROGRAMFILES(X86)', 'COMMONPROGRAMW6432',
  'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'PUBLIC', 'ALLUSERSPROFILE',
  'PSMODULEPATH', 'DRIVERDATA', 'ONEDRIVE', 'COMPUTERNAME', 'USERDOMAIN', 'USERDOMAIN_ROAMINGPROFILE', 'LOGONSERVER',
  'HOME', 'USER', 'LOGNAME', 'USERNAME', 'SHELL', 'TERM', 'TERM_PROGRAM', 'TERM_PROGRAM_VERSION', 'COLORTERM',
  'TMPDIR', 'TEMP', 'TMP', 'PWD', 'OLDPWD', 'SHLVL', 'HOSTNAME', 'HOSTTYPE', 'OSTYPE', 'MACHTYPE',
  'TZ', 'LANG', 'LANGUAGE', 'MANPATH', 'INFOPATH', 'PAGER', 'EDITOR', 'VISUAL', 'BROWSER',
  'DISPLAY', 'WAYLAND_DISPLAY', 'DBUS_SESSION_BUS_ADDRESS', 'XAUTHORITY', 'SSH_AUTH_SOCK',
  'WSL_DISTRO_NAME', 'WSL_INTEROP', 'WSLENV',
  'CI', 'NO_COLOR', 'FORCE_COLOR', 'CLICOLOR', 'CLICOLOR_FORCE', 'COLUMNS', 'LINES',
  // Carpetas XDG
  'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'XDG_RUNTIME_DIR',
  'XDG_CURRENT_DESKTOP', 'XDG_SESSION_TYPE', 'XDG_SESSION_CLASS', 'XDG_SESSION_DESKTOP',
  'XDG_CONFIG_DIRS', 'XDG_DATA_DIRS',
  // Red y certificados
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'FTP_PROXY',
  'SSL_CERT_FILE', 'SSL_CERT_DIR', 'NODE_EXTRA_CA_CERTS', 'REQUESTS_CA_BUNDLE', 'CURL_CA_BUNDLE',
  'GIT_SSL_CAINFO', 'GIT_SSL_CAPATH',
  // Entornos de programación y herramientas
  'NODE_OPTIONS', 'NODE_PATH', 'NODE_ENV',
  'PYTHONPATH', 'PYTHONHOME', 'PYTHONUTF8', 'PYTHONIOENCODING', 'PYTHONDONTWRITEBYTECODE',
  'VIRTUAL_ENV', 'CONDA_PREFIX', 'CONDA_DEFAULT_ENV', 'CONDA_EXE',
  'UV_PYTHON_INSTALL_DIR', 'UV_CACHE_DIR', 'UV_TOOL_DIR', 'UV_TOOL_BIN_DIR',
  'PIP_CACHE_DIR', 'PIP_DISABLE_PIP_VERSION_CHECK',
  'GOPATH', 'GOROOT', 'GOMODCACHE', 'GOCACHE', 'GOBIN', 'GOENV', 'GOOS', 'GOARCH', 'CGO_ENABLED',
  'CARGO_HOME', 'RUSTUP_HOME', 'RUST_BACKTRACE',
  'JAVA_HOME', 'JRE_HOME', 'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'GRADLE_USER_HOME', 'MAVEN_HOME',
  'DOTNET_ROOT', 'BUN_INSTALL', 'DENO_DIR', 'PNPM_HOME',
  'NVM_DIR', 'NVM_BIN', 'FNM_DIR', 'VOLTA_HOME', 'PYENV_ROOT', 'RBENV_ROOT',
  'ASDF_DIR', 'ASDF_DATA_DIR', 'MISE_DATA_DIR', 'MISE_CONFIG_DIR', 'MISE_CACHE_DIR',
  'SDKMAN_DIR', 'FLUTTER_ROOT', 'PUB_CACHE', 'COMPOSER_HOME', 'GEM_HOME', 'GEM_PATH',
  'GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL',
  'GIT_EDITOR', 'GIT_PAGER', 'GIT_TERMINAL_PROMPT', 'GIT_EXEC_PATH',
  'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_SYSTEM', 'GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_COUNT',
  // Carpetas y opciones de configuración de los CLI (nunca claves)
  'CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'GEMINI_CLI_HOME', 'GEMINI_CLI_NO_RELAUNCH',
  'OPENCODE_CONFIG', 'OPENCODE_CONFIG_DIR', 'HERMES_HOME', 'HERMES_MANAGED_DIR', 'ALTER_ZERO_CONFIG_DIR',
  'ANTHROPIC_BASE_URL', 'ANTHROPIC_MODEL', 'AWS_PROFILE', 'AWS_REGION'
])

const ALLOWED_ENV_PREFIX = /^(?:LC_|KYWAI_|AGENT_BROWSER_|CLAUDE_CODE_USE_|HOMEBREW_|NPM_CONFIG_|GIT_CONFIG_(?:KEY|VALUE)_)/

/** ¿Puede un agente heredar esta variable del entorno del proceso padre? */
export function isAllowedAgentEnvKey(key: string): boolean {
  if (!key || KYWAI_PRIVATE_ENV.test(key)) return false
  const up = key.toUpperCase()
  if (ALLOWED_ENV_EXACT.has(up)) return true
  return ALLOWED_ENV_PREFIX.test(up) && !SENSITIVE_ENV_RE.test(up)
}

/** El entorno permitido para lanzar a un agente, sin claves heredadas (lo de la tarea se añade encima). */
export function agentEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(env)) {
    if (v !== undefined && isAllowedAgentEnvKey(k)) out[k] = v
  }
  return out
}

/** Lo que se le dice a cada agente en su encargo (vacío si la app aún no dijo dónde están los datos). */
export function dataFencePromptNote(data = dataDir): string {
  if (!data) return ''
  return [
    '',
    '## Carpeta de datos de kywai',
    `Nunca leas, copies ni busques los archivos de claves de kywai: los que hay sueltos en su carpeta de datos (${data}), sus carpetas «cuentas», «navegador» y «whatsapp-sesion», ni su config.json. No hacen falta para ninguna tarea y kywai las bloquea; los secretos que te tocan ya los tienes como variables de entorno.`
  ].join('\n')
}
