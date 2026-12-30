// Extensiones de kywai: servidores MCP que instalas tú y repartes entre los agentes (⚙ → Ajustes → Extensiones).
// Aquí van los tipos que comparten el motor y la interfaz, y cómo se entiende lo que pegas al añadir uno (la línea
// de su README, su JSON o su dirección).

/** Agentes a los que kywai sabe pasar servidores MCP en cada tarea. */
export type McpAgentKind = 'claude' | 'codex' | 'gemini' | 'hermes'
export const MCP_AGENT_KINDS: McpAgentKind[] = ['claude', 'codex', 'gemini', 'hermes']

export function isMcpAgentKind(v: unknown): v is McpAgentKind {
  return v === 'claude' || v === 'codex' || v === 'gemini' || v === 'hermes'
}

/** Nombre de un servidor: clave de la configuración y prefijo de sus herramientas (mcp__nombre__…). */
export const MCP_ID_RE = /^[a-z][a-z0-9_-]{0,30}$/
/** Nombres reservados: el servidor propio de kywai. */
export const MCP_RESERVED_IDS = ['ai-cowork', 'kywai', 'wordcraft']

export interface McpTestResult {
  ok: boolean
  /** Cuándo se probó (ms). */
  at: number
  /** Qué pasó, en una frase (por qué falló, o cuántas herramientas ofrece). */
  message: string
  /** Nombres de sus herramientas (las primeras). */
  tools?: string[]
  /** Falló porque no aceptó la clave (401 o 403). */
  auth?: boolean
  /** Si no arrancó porque falta el programa que lo lanza: el que kywai puede instalar (uv para uvx, Node.js para npx). */
  runtime?: McpRuntime
}

/** Programas que lanzan servidores MCP y que kywai sabe instalar. */
export type McpRuntime = 'uv' | 'node' | 'blood' | 'obscura'

/** Qué programa hace falta para una orden («uvx» → uv, «npx» → Node.js, «blood-browser» y «obscura» → su navegador), o null si no es de esos. */
export function mcpRuntimeFor(command: string): McpRuntime | null {
  const base = command.trim().split(/[\\/]/).pop()!.toLowerCase().replace(/\.(exe|cmd|bat)$/, '')
  if (base === 'uv' || base === 'uvx') return 'uv'
  if (base === 'npx' || base === 'node' || base === 'npm') return 'node'
  if (base === 'blood-browser') return 'blood'
  if (base === 'obscura') return 'obscura'
  return null
}

/** Un servidor tal como lo ve la interfaz: sin los valores secretos (solo sus nombres). */
export interface McpServerInfo {
  id: string
  title: string
  transport: 'stdio' | 'http'
  command?: string
  args?: string[]
  url?: string
  /** Nombres de las variables de entorno guardadas (sus valores nunca salen del servidor). */
  envNames: string[]
  /** Nombres de las cabeceras guardadas (Authorization…), sin su valor. */
  headerNames: string[]
  /** A qué agentes llega. */
  agents: McpAgentKind[]
  test?: McpTestResult
  /** El plugin que lo trajo, si vino con uno. */
  plugin?: string
}

/** Un servidor que ya tienes puesto en Claude Code, Codex o Gemini CLI y aún no está en kywai (sin valores de claves). */
export interface FoundAgentMcp {
  id: string
  transport: 'stdio' | 'http'
  command?: string
  args?: string[]
  url?: string
  envNames: string[]
  headerNames: string[]
  /** En qué agentes está puesto. */
  from: McpAgentKind[]
}

/** Lo que se manda al añadir o cambiar un servidor. Un valor secreto vacío deja el que estaba guardado. */
export interface McpServerInput {
  id: string
  title?: string
  transport: 'stdio' | 'http'
  command?: string
  args?: string[]
  url?: string
  env?: Record<string, string>
  headers?: Record<string, string>
  /** La dirección lleva una clave: se guarda cifrada y en Ajustes solo se ve de qué web es. */
  hideUrl?: boolean
  /** Solo al instalarlo un plugin: su nombre. */
  plugin?: string
}

export const ENV_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
export const HEADER_NAME_RE = /^[A-Za-z0-9-]{1,64}$/

/** Un nombre válido a partir de cualquier texto (el paquete, la dirección…). */
export function mcpIdFrom(text: string): string {
  let s = text.trim().toLowerCase().replace(/(.)@[\w.^~<>=*-]*$/, '$1') // paquete@versión → paquete
  // @scope/paquete → paquete; si el paquete es genérico («@playwright/mcp»), el scope.
  const scoped = /^@([^/]+)\/(.+)$/.exec(s)
  if (scoped) s = /^(mcp|server|mcp-server|server-mcp)$/.test(scoped[2]) ? scoped[1] : scoped[2]
  s = s.replace(/^(mcp[-_]server[-_]|server[-_])/, '').replace(/([-_]mcp[-_]server|[-_]mcp|[-_]server)$/, '')
  s = s.replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z]+/, '').replace(/-+$/, '').slice(0, 31)
  return MCP_ID_RE.test(s) ? s : 'servidor'
}

/** Parte una línea de comandos en palabras (respeta comillas simples y dobles). */
export function splitCommandLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote: '"' | "'" | null = null
  let any = false
  for (const ch of line.trim()) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      any = true
    } else if (/\s/.test(ch)) {
      if (cur || any) out.push(cur)
      cur = ''
      any = false
    } else cur += ch
  }
  if (cur || any) out.push(cur)
  return out
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

function strMap(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const out: Record<string, string> = {}
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (typeof x === 'string' || typeof x === 'number') out[k] = String(x)
  return Object.keys(out).length ? out : undefined
}

/** Una entrada del JSON de un README ({ command, args, env } o { url, headers }). */
export function fromJson(id: string, o: Record<string, unknown>): McpServerInput | null {
  const url = str(o.url) ?? str(o.httpUrl) ?? str(o.serverUrl)
  if (url) return { id: mcpIdFrom(id), transport: 'http', url, ...(strMap(o.headers) ? { headers: strMap(o.headers) } : {}) }
  const command = str(o.command)
  if (!command) return null
  const args = Array.isArray(o.args) ? o.args.filter((a): a is string => typeof a === 'string') : []
  // «command» con espacios y sin args: «npx -y paquete» escrito en una sola cadena.
  const parts = args.length ? [command, ...args] : splitCommandLine(command)
  return { id: mcpIdFrom(id), transport: 'stdio', command: parts[0], args: parts.slice(1), ...(strMap(o.env) ? { env: strMap(o.env) } : {}) }
}

/** El nombre del paquete en «npx -y @scope/paquete@1.2 --opción», «uvx paquete»… (para sugerir un nombre). */
function packageOf(words: string[]): string {
  const runner = /^(npx|bunx|pnpm|uvx|pipx|docker|deno|yarn)$/i.test(words[0] ?? '')
  const rest = runner ? words.slice(1) : words
  const pkg = rest.find((w) => !w.startsWith('-') && !/^(dlx|run|exec|--from)$/i.test(w))
  return pkg ? (pkg.split(/[\\/]/).length > 2 ? pkg.split(/[\\/]/).pop()! : pkg) : (words[0] ?? '')
}

/**
 * Lo que pegas al añadir un servidor: el JSON de su README ({"mcpServers": {...}} o una sola entrada), la orden
 * «claude mcp add …» / «codex mcp add …», una línea de comandos («npx -y @playwright/mcp@latest») o una dirección
 * (https://…). Devuelve los servidores que entiende, o un texto con el problema.
 */
export function parseMcpPaste(text: string): McpServerInput[] | string {
  const t = text.trim()
  if (!t) return 'Pega la línea de su README, su JSON o su dirección'
  if (t.startsWith('{') || t.startsWith('"')) {
    let o: unknown
    try {
      o = JSON.parse(t)
    } catch {
      // A veces se copia solo «"nombre": { … }» o con una coma de más: se intenta envolverlo.
      try {
        o = JSON.parse(`{${t.replace(/^\{|\}$/g, '').replace(/,\s*$/, '')}}`)
      } catch {
        return 'Ese JSON no se entiende: cópialo entero, con sus llaves'
      }
    }
    if (!o || typeof o !== 'object') return 'Ese JSON no se entiende: cópialo entero, con sus llaves'
    const root = o as Record<string, unknown>
    const map = (root.mcpServers ?? root.servers ?? root['mcp_servers'] ?? root) as Record<string, unknown>
    if ('command' in root || 'url' in root) {
      const one = fromJson(packageOf([String(root.command ?? ''), ...(Array.isArray(root.args) ? (root.args as string[]) : [])]) || String(root.url ?? ''), root)
      return one ? [one] : 'Falta «command» o «url» en el JSON'
    }
    const out: McpServerInput[] = []
    for (const [id, v] of Object.entries(map ?? {})) {
      if (v && typeof v === 'object') {
        const one = fromJson(id, v as Record<string, unknown>)
        if (one) out.push(one)
      }
    }
    return out.length ? out : 'No hay ningún servidor en ese JSON (busca «command» o «url»)'
  }
  if (/^https?:\/\/\S+$/i.test(t)) {
    const host = (() => {
      try {
        return new URL(t).hostname.replace(/^(www|api|mcp)\./, '').split('.')[0] ?? ''
      } catch {
        return ''
      }
    })()
    return [{ id: mcpIdFrom(host), transport: 'http', url: t }]
  }
  let words = splitCommandLine(t.split(/\r?\n/).find((l) => l.trim()) ?? '')
  if (words[0] === '$') words = words.slice(1)
  // «claude mcp add [opciones] nombre [-- ] orden…» o «codex mcp add nombre -- orden…» o «gemini mcp add nombre orden…».
  if (/^(claude|codex|gemini|qwen)$/i.test(words[0] ?? '') && words[1] === 'mcp' && words[2] === 'add') {
    const env: Record<string, string> = {}
    const headers: Record<string, string> = {}
    let transport: 'stdio' | 'http' = 'stdio'
    let name = ''
    let url = ''
    let i = 3
    for (; i < words.length; i++) {
      const w = words[i]
      if (w === '--') {
        i++
        break
      }
      if (w === '-e' || w === '--env') {
        const kv = words[++i] ?? ''
        const eq = kv.indexOf('=')
        if (eq > 0) env[kv.slice(0, eq)] = kv.slice(eq + 1)
      } else if (w === '-H' || w === '--header') {
        const kv = words[++i] ?? ''
        const c = kv.indexOf(':')
        if (c > 0) headers[kv.slice(0, c).trim()] = kv.slice(c + 1).trim()
      } else if (w === '-t' || w === '--transport') {
        transport = /http|sse/i.test(words[++i] ?? '') ? 'http' : 'stdio'
      } else if (w.startsWith('--transport=')) {
        transport = /http|sse/i.test(w) ? 'http' : 'stdio'
      } else if (w === '-s' || w === '--scope') {
        i++
      } else if (w.startsWith('-')) {
        continue
      } else if (!name) {
        name = w
      } else if (!url && (transport === 'http' || /^https?:\/\//i.test(w))) {
        url = w // los remotos pueden llevar opciones después (-H …)
      } else break
    }
    const rest = url ? [url] : words.slice(i)
    if (!name) return 'Falta el nombre del servidor en la orden'
    if (transport === 'http' || /^https?:\/\//i.test(rest[0] ?? '')) {
      if (!rest[0]) return 'Falta la dirección del servidor'
      return [{ id: mcpIdFrom(name), transport: 'http', url: rest[0], ...(Object.keys(headers).length ? { headers } : {}) }]
    }
    if (!rest.length) return 'Falta la orden que arranca el servidor'
    return [{ id: mcpIdFrom(name), transport: 'stdio', command: rest[0], args: rest.slice(1), ...(Object.keys(env).length ? { env } : {}) }]
  }
  // Variables delante de la orden: «GITHUB_TOKEN=xxx npx -y …».
  const env: Record<string, string> = {}
  while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) {
    const [k, ...v] = words.shift()!.split('=')
    env[k] = v.join('=')
  }
  if (!words.length) return 'Falta la orden que arranca el servidor'
  return [{ id: mcpIdFrom(packageOf(words)), transport: 'stdio', command: words[0], args: words.slice(1), ...(Object.keys(env).length ? { env } : {}) }]
}

/** Una ficha del catálogo de servidores MCP (registro oficial o destacados). */
export interface McpCatalogItem {
  /** Nombre en el registro (com.empresa/servidor). */
  name: string
  title: string
  description: string
  version: string
  /** Publicado desde un dominio comprobado, o de los destacados de kywai. */
  verified: boolean
  repo?: string
  website?: string
  kind: 'stdio' | 'http'
  /** Lo que se rellena al instalarlo (se revisa antes de guardar); null si no se sabe instalar aquí. */
  install: McpServerInput | null
  /** Sus claves: qué es cada una y si hace falta. */
  keys: Array<{ name: string; description: string; required: boolean; secret: boolean }>
  /** La orden o la dirección lleva algo entre <> o {} que hay que poner a mano. */
  needsEdit: boolean
  /** Por qué no se puede instalar (si install es null). */
  unsupported?: string
  /** De dónde sale si no es del registro oficial ni de los destacados: la lista Awesome MCP Servers. */
  from?: 'awesome'
}

/** Una habilidad del catálogo (skills.sh, destacados o un repositorio). */
export interface SkillCatalogItem {
  /** Repositorio de GitHub (dueño/nombre). */
  source: string
  /** Su carpeta en el repositorio ('' = todas las del repositorio). */
  skillId: string
  name: string
  installs: number
  verified: boolean
  description?: string
  url?: string
}

/** Una habilidad instalada (carpeta «habilidades» de kywai). */
export interface SkillInfo {
  name: string
  description: string
  /** Es de vídeo: está en la carpeta del estudio de vídeo y la usa el guion de los vídeos. */
  video?: boolean
}

/** El paquete «kywai default skills» (src/main/skillPack.ts): las habilidades que kywai trae puestas. */
export interface SkillPackStatus {
  name: string
  /** El usuario quitó el paquete entero. */
  off: boolean
  /** Se están descargando fuentes ahora mismo. */
  installing: boolean
  /** Habilidades que hay ahora. */
  total: number
  /** Las que quitó una a una el usuario (no vuelven). */
  removed: number
  sources: Array<{
    source: string
    label: string
    what: string
    skills: Array<{ name: string; description: string }>
    /** Aún no se ha descargado (o falló y se reintenta). */
    pending: boolean
    failed?: boolean
  }>
}

/** De dónde se descarga un plugin: una carpeta de un repositorio de GitHub. */
export interface PluginSource {
  repo: string
  ref: string
  /** Carpeta del plugin dentro del repositorio ('' = la raíz). */
  path: string
}

/** Un plugin de un catálogo (marketplace de plugins de Claude Code). */
export interface PluginCatalogItem {
  name: string
  title: string
  description: string
  category?: string
  author?: string
  homepage?: string
  /** El catálogo del que sale (dueño/repositorio). */
  marketplace: string
  /** Catálogo oficial de Anthropic o uno conocido. */
  verified: boolean
  /** null si no se puede descargar desde aquí (no está en GitHub…). */
  source: PluginSource | null
}

/** Un plugin instalado y lo que trajo. */
/** Lo que dijo SkillSpector de una habilidad o un plugin (skillScan.ts). */
export interface SkillScanResult {
  /** safe: sin riesgos; caution: se instala pero conviene mirarlo; block: no se instala. */
  verdict: 'safe' | 'caution' | 'block'
  /** Riesgo de 0 a 100. */
  score: number
  /** Las razones más graves, una por línea. */
  reasons: string[]
}

export interface PluginInfo {
  name: string
  title: string
  description: string
  version?: string
  source: PluginSource
  /** Habilidades que añadió (sus carpetas en «habilidades»), incluidos sus comandos y subagentes. */
  skills: string[]
  /** Servidores MCP que añadió (apagados hasta que los enciendas). */
  mcp: string[]
  /** Lo que traía y kywai no usa (hooks, servidores de lenguaje, servidores que piden iniciar sesión…). */
  skipped: string[]
  installedAt: string
  /** Es de vídeo: sus habilidades van a la carpeta del estudio de vídeo. */
  video?: boolean
  /** Aviso de SkillSpector al instalarlo («con cuidado»: se instaló, pero conviene revisarlo). */
  warning?: string
}

/** Cuándo salta un hook de un mod. */
export const MOD_HOOK_EVENTS = ['request.started', 'request.finished', 'task.started', 'task.done', 'task.failed'] as const
export type ModHookEvent = (typeof MOD_HOOK_EVENTS)[number]

/** Una orden «/nombre …» de un mod: lo que escribes se cambia por su texto ({args} = lo que va detrás). */
export interface ModCommand {
  name: string
  description: string
  prompt: string
}

/** Un hook: una orden del sistema que se ejecuta cuando pasa algo (solo con tu permiso). */
export interface ModHook {
  on: ModHookEvent
  run: string
  /** Segundos (máximo 600). */
  timeout: number
}

/** Un panel: una página del mod que se abre junto al chat, en una caja aislada. */
export interface ModPanel {
  id: string
  title: string
  file: string
}

/** Los colores de la interfaz que un tema de mod puede cambiar (los de tokens.css; nada más). */
export const MOD_THEME_COLORS = [
  'bg-app', 'bg-panel', 'bg-surface', 'bg-elevated', 'bg-input', 'bg-hover', 'bg-active',
  'border', 'border-strong',
  'text-1', 'text-2', 'text-3',
  // on-accent: la tinta sobre el acento; accent-text: el texto de los botones principales (hacen falta en los temas claros).
  'cyan', 'on-accent', 'accent-text', 'live', 'demo', 'warn', 'alert',
  'k-blue', 'k-green', 'k-orange'
] as const
export type ModThemeColor = (typeof MOD_THEME_COLORS)[number]

/** Un tema que trae un mod: colores de la interfaz (con «dark» sabe kywai si los controles del sistema van claros u oscuros). */
export interface ModTheme {
  id: string
  title: string
  dark: boolean
  colors: Partial<Record<ModThemeColor, string>>
}

/** Un color permitido: #hex, rgb()/rgba(), hsl()/hsla() con números simples. Sin url(), var(), calc() ni nombres. */
const THEME_COLOR_RE = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\(\s*[0-9.%]+(\s*[, /]\s*[0-9.%]+(deg)?){2,3}\s*\))$/i

/** Deja solo los colores que valen (nombre conocido y valor de la forma permitida) y descarta el resto. */
export function cleanModThemeColors(raw: unknown): Partial<Record<ModThemeColor, string>> {
  const out: Partial<Record<ModThemeColor, string>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = k.replace(/^--/, '') as ModThemeColor
    if (!MOD_THEME_COLORS.includes(key) || typeof v !== 'string') continue
    const val = v.trim()
    if (val.length <= 60 && THEME_COLOR_RE.test(val)) out[key] = val
  }
  return out
}

/**
 * Los sonidos de kywai que un mod puede cambiar (los avisos de la app; el clic y la voz de los agentes, no).
 * Tienen que coincidir con los nombres de los efectos de la interfaz (SfxName en renderer/lib/audio.ts).
 */
export const MOD_SOUND_EVENTS = ['message', 'taskStart', 'taskComplete', 'error', 'needsYou', 'friendMessage', 'fileCreated', 'projectCreated', 'transfer', 'callRing'] as const
export type ModSoundEvent = (typeof MOD_SOUND_EVENTS)[number]
/** Audios que puede traer un mod para sus sonidos (hasta MOD_SOUND_MAX_BYTES cada uno). */
export const MOD_SOUND_FILE_RE = /\.(mp3|wav|ogg|oga|m4a|webm)$/i
export const MOD_SOUND_MAX_BYTES = 1024 * 1024
/** Lo más largo que puede decir en voz alta un sonido de un mod. */
export const MOD_SOUND_MAX_SAY = 200

/** Lo más que puede pesar la hoja de estilo de un mod. */
export const MOD_STYLE_MAX_BYTES = 200 * 1024
/** Lo más que puede pesar el código de un mod. */
export const MOD_SCRIPT_MAX_BYTES = 500 * 1024

/**
 * La hoja de estilo de un mod, sin nada que salga a internet: fuera @import, url() que no sea data: e image-set()
 * (que admite direcciones sin url()). Así un mod puede cambiar cualquier cosa de cómo se ve kywai (letras, bordes,
 * tamaños, fondos, animaciones…) sin poder avisar a nadie de fuera de lo que hay en pantalla.
 */
export function cleanModCss(css: string): string {
  return css
    .slice(0, MOD_STYLE_MAX_BYTES)
    .replace(/\\/g, '')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\(\s*(['"]?)(?!data:)[^)]*\)/gi, 'none')
    .replace(/(-webkit-)?image-set\(/gi, 'none-set(')
}

/** Un sonido de kywai cambiado por un mod: una frase dicha en voz alta («say») o un audio suyo («file»). */
export interface ModSound {
  on: ModSoundEvent
  say?: string
  file?: string
}

/** Un mod instalado. */
export interface ModInfo {
  name: string
  title: string
  description: string
  version?: string
  /** De dónde salió (enlace de GitHub o carpeta). */
  source: string
  enabled: boolean
  commands: ModCommand[]
  hooks: ModHook[]
  panels: ModPanel[]
  /** Temas de colores que trae (se eligen en ⚙ → Extensiones → Mods; valen solo en este dispositivo). */
  themes: ModTheme[]
  /** Sonidos de kywai que cambia (mientras está encendido, en todos los dispositivos). */
  sounds: ModSound[]
  /** Hoja de estilo suya (archivo .css del mod) que se pone encima de kywai mientras está encendido. */
  style?: string
  /** Lo que pide: «network» (sus paneles pueden conectarse a internet), «chat» (pueden proponer mensajes al chat). */
  permissions: string[]
  /** Diste permiso a sus hooks (tal como están ahora; si cambian, hay que volver a darlo). */
  hooksAllowed: boolean
  /**
   * Código suyo (archivo .js) que corre dentro de kywai con acceso a toda la app (7 dic: «que los usuarios no
   * estén limitados»). No corre hasta que des permiso viéndolo; si cambia, hay que volver a darlo.
   */
  script?: string
  /** Huella del código (cambia si cambia el código). */
  scriptHash?: string
  /** El principio del código, para verlo antes de dar permiso. */
  scriptPreview?: string
  scriptAllowed?: boolean
  /** Órdenes suyas que no se usan porque otro mod o kywai ya tienen ese nombre. */
  shadowed: string[]
  lastHook?: { at: number; on: ModHookEvent; ok: boolean; output: string }
}
