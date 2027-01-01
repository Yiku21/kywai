// «Permitir siempre» vuelve a preguntar tras leer algo de fuera (30 dic 2026, idea vista en Agently).
//
// Una web, un correo o lo que devuelve una app conectada los escribe otra persona y pueden traer órdenes escondidas.
// Lo que permitiste antes de esa lectura lo permitiste sin contar con ella. Por eso, desde que en un chat se lee algo de
// fuera, lo recordado («siempre en esta sesión», «siempre en este proyecto»…) deja de valer en ese chat para lo que puede
// hacer daño o sacar datos, hasta que lo confirmes una vez más. Una sola vez por cosa y chat: no se repite en cada lectura.
//
// Lo que no puede hacer daño (leer, pruebas, compilar, un commit local, buscar en internet) sigue sin preguntar.
// Se guarda solo en memoria: al reiniciar kywai se olvida, igual que lo permitido «en esta sesión».
import type { TraceUpdate } from './agents/types'
import { isReadOnlySegment, splitSegments } from './autoPermisos'

/** Lo leído en cada chat: de dónde salió lo último, y lo que confirmaste después de haberlo leído. */
interface ChatState {
  from: string
  renewed: Set<string>
}

const chats = new Map<string, ChatState>()

/** El chat de una petición. Sin él (pruebas, o una petición que ya no está), cada petición cuenta como un chat. */
let chatOf: (projectId: string, runId: string) => string = (_p, runId) => runId
export function setChatOfRun(fn: (projectId: string, runId: string) => string): void {
  chatOf = fn
}

const chatKey = (projectId: string, runId: string): string => `${projectId}|${chatOf(projectId, runId)}`
const grantKey = (agentId: string, key: string): string => `${agentId}|${key}`

/** En este chat se ha leído algo de fuera (`from`: una web, «Gmail»…). */
export function noteOutside(projectId: string, runId: string, from: string): void {
  const id = chatKey(projectId, runId)
  const state = chats.get(id)
  if (state) state.from = from
  else chats.set(id, { from, renewed: new Set() })
}

/** De dónde salió lo leído, si lo que se recordaba de esto ya no vale en este chat; null si sigue valiendo. */
export function mustAskAgain(projectId: string, runId: string, agentId: string, key: string): string | null {
  const state = chats.get(chatKey(projectId, runId))
  return state && !state.renewed.has(grantKey(agentId, key)) ? state.from : null
}

/** Lo has vuelto a permitir «siempre» después de esa lectura: en este chat ya no se pregunta más. */
export function confirmAgain(projectId: string, runId: string, agentId: string, key: string): void {
  chats.get(chatKey(projectId, runId))?.renewed.add(grantKey(agentId, key))
}

/** Solo para las pruebas. */
export function __clearOutsideForChecks(): void {
  chats.clear()
}

// ─────────────────────────────── Qué cuenta como leer algo de fuera ───────────────────────────────

const LOCAL_HOST = /^(localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1\]|.+\.localhost)$/i

/** El sitio de una dirección de internet; null si es de este equipo o no es una web. */
export function outsideHost(url: string): string | null {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) && !LOCAL_HOST.test(u.hostname) ? u.hostname : null
  } catch {
    return null
  }
}

const URLS = /https?:\/\/[^\s'"`<>|;)]+/gi
const hostsIn = (text: string): string[] => (text.match(URLS) ?? []).map(outsideHost).filter((h): h is string => !!h)
const DOWNLOADS = /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|obscura|lynx|w3m)\b/i
/** Lo de GitHub (issues, PR, comentarios, buscar) lo escribe cualquiera: es la puerta más usada para colar órdenes. */
const GH_READS = /\bgh(?:\.exe)?(?:\s+(?:-R|--repo)[\s=]\S+)?\s+(?:api|search|(?:issue|pr|release|gist|discussion|repo|run)\s+(?:view|list|status|diff|checks|checkout|clone|download))\b/i
const CLONES = /\bgit\s+(?:-\S+\s+)*clone\b[^\n|;&]*?[\s'"](?:ssh:\/\/)?[\w.-]+@([\w.-]+)[:/]/i
/** «curl ejemplo.com/x», sin «https://». Lo que va detrás de estas opciones es un archivo o un texto, no la dirección. */
const BARE_DOWNLOAD = /(?:^|[|;&(\n'"])\s*(?:curl|wget|iwr|irm|obscura|lynx|w3m)(\s[^\n|;&]*)/gi
const FLAG_VALUE = /\s(?:-[oOHdTuAbcKeF]|--?(?:output|output-document|outfile|header|headers|data[\w-]*|body|upload-file|user|user-agent|cookie|cookie-jar|config|cert|key|referer|form))[\s=]+(?:"[^"]*"|'[^']*'|\S+)/gi
const BARE_HOST = /(?:^|[\s'"])((?:[a-z\d-]+\.)+[a-z]{2,})(?::\d+)?(?=[/?\s'"]|$)/i

/** De dónde lee un comando, o null si no trae nada de fuera. */
function outsideOfCommand(cmd: string): string | null {
  if (GH_READS.test(cmd)) return 'github.com'
  const ssh = CLONES.exec(cmd)?.[1]
  if (ssh) return ssh
  if (DOWNLOADS.test(cmd) || /\bgit\s+(?:-\S+\s+)*clone\b/i.test(cmd)) {
    const host = hostsIn(cmd)[0]
    if (host) return host
  }
  for (const m of cmd.matchAll(BARE_DOWNLOAD)) {
    const host = BARE_HOST.exec(m[1].replace(FLAG_VALUE, ' '))?.[1]
    if (host && !LOCAL_HOST.test(host)) return host.toLowerCase()
  }
  return null
}

/**
 * De dónde lee este paso, o null si no es de fuera. Las herramientas del propio kywai no se miran aquí: las apunta
 * coworkMcp, que sabe qué página abrió.
 */
export function outsideOfStep(u: TraceUpdate, ownServer: string): string | null {
  if (u.type !== 'tool') return null
  const text = `${u.title}\n${u.body ?? ''}`
  if (u.tool === 'web') {
    // Buscar no lleva dirección: también trae texto de fuera.
    const urls = text.match(URLS) ?? []
    return hostsIn(text)[0] ?? (urls.length ? null : 'internet')
  }
  // «kywai-reach reddit search …»: suele ir sin dirección y todo lo que trae es de fuera.
  if (u.tool === 'command' && /\bkywai-reach\b/i.test(u.body ?? '')) return hostsIn(u.body ?? '')[0] ?? 'internet'
  if (u.tool === 'command') return outsideOfCommand(u.body ?? '')
  // «mcp__servidor__herramienta» (Claude) o «servidor · herramienta» (Codex).
  const mcp = /\bmcp__(.+?)__/.exec(u.title) ?? /(\S+) · \S+$/.exec(u.title)
  return mcp && mcp[1] !== ownServer ? mcp[1] : null
}

/**
 * Mira los pasos de un agente. Se apunta cuando el paso ha terminado, no al pedirlo: si no, el permiso para abrir una web
 * diría que ya se leyó esa misma web. Hay programas que no avisan del final: vale también que el agente siga hablando.
 */
export function outsideWatcher(projectId: string, runId: string, ownServer: string): (u: TraceUpdate) => void {
  const open = new Map<string, string>()
  return (u) => {
    if (u.type === 'result') {
      const from = open.get(u.id)
      open.delete(u.id)
      if (from) noteOutside(projectId, runId, from)
      return
    }
    if (u.type === 'text' || u.type === 'thinking') {
      for (const from of open.values()) noteOutside(projectId, runId, from)
      open.clear()
      return
    }
    const from = outsideOfStep(u, ownServer)
    if (!from) return
    if (u.type === 'tool' && u.id) open.set(u.id, from)
    else noteOutside(projectId, runId, from)
  }
}

// ─────────────────────────────── Qué puede hacer daño o sacar datos ───────────────────────────────

const SCRIPT = /^(test|tests|t|build|compile|lint|typecheck|type-check|check|format|fmt|coverage|dev|start|preview)(:(?!.*(deploy|publish|release|upload|push|prod))[\w:-]+)?$/i
const RUNNERS = new Set(['npm', 'pnpm', 'yarn', 'bun'])
const CHECKERS = new Set(['vitest', 'jest', 'tsc', 'eslint', 'prettier', 'pytest', 'mypy', 'ruff', 'mkdir', 'touch', 'cd'])
const BUILDERS: Record<string, RegExp> = {
  cargo: /^(test|build|check|clippy|fmt)$/,
  go: /^(test|build|vet|fmt)$/,
  dotnet: /^(test|build)$/,
  make: /^(test|build|lint|check)$/,
  git: /^(add|commit)$/
}

function harmlessSegment(words: string[], shell: 'bash' | 'powershell'): boolean {
  if (isReadOnlySegment(words, shell)) return true
  const [prog, a, b, c] = words
  if (RUNNERS.has(prog)) return SCRIPT.test(a === 'run' ? (b ?? '') : (a ?? ''))
  if (prog === 'npx') return !!a && a !== 'cd' && CHECKERS.has(a)
  if (/^python3?$/.test(prog)) return a === '-m' && /^(pytest|unittest)$/.test(b ?? '') && c !== '-c'
  if (CHECKERS.has(prog)) return true
  return !!BUILDERS[prog]?.test(a ?? '')
}

/** ¿Un comando de los de cada día (pruebas, compilar, leer, un commit local)? Ante la duda, no. */
export function isHarmlessCommand(command: string, shell: 'bash' | 'powershell' = 'bash'): boolean {
  const cmd = command.trim().replace(/\s2>&1(?=\s|$)/g, '')
  if (!cmd || cmd.length > 2000 || /[<>`{}]|\$\(/.test(cmd) || hostsIn(cmd).length) return false
  const segments = splitSegments(cmd, shell)
  return !!segments?.length && segments.every((w) => harmlessSegment(w, shell))
}

/** ¿La dirección lleva datos dentro (un texto largo o algo que parece una clave)? Abrirla sería mandarlos. */
export function urlCarriesData(url: string): boolean {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return true
  }
  if (!outsideHost(url)) return false
  if (u.username || u.password || u.search.length > 80 || u.hostname.length > 80) return true
  const token = (s: string): boolean => /[A-Za-z0-9+/=_]{20,}/.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s)
  return token(u.search) || u.hostname.split('.').some((l) => l.length > 40) || u.pathname.split('/').some((p) => p.length > 120)
}

/** Herramientas de los agentes que solo miran (buscar en internet va al buscador, no a quien escribió la página). */
const LOOK_TOOLS = new Set(['Read', 'Glob', 'Grep', 'LS', 'NotebookRead', 'TodoWrite', 'WebSearch'])

/**
 * La clave con la que se vuelve a confirmar tras una lectura de fuera, o null si la acción no puede hacer daño ni sacar
 * datos (entonces lo recordado sigue valiendo). `key` es la que recuerda el permiso.
 */
export function riskKey(tool: string, input: Record<string, unknown>, key: string): string | null {
  const s = (v: unknown): string => (typeof v === 'string' ? v : '')
  if (LOOK_TOOLS.has(tool)) return null
  if (tool === 'Bash' || tool === 'PowerShell') return isHarmlessCommand(s(input.command), tool === 'PowerShell' ? 'powershell' : 'bash') ? null : key
  // El permiso de abrir webs vale para cualquiera: confirmarlo para un sitio no lo confirma para otro.
  if (tool === 'WebFetch') return urlCarriesData(s(input.url)) ? `${key}:${outsideHost(s(input.url)) ?? ''}` : null
  return key
}

/** Cómo se nombra lo que leyó una herramienta de kywai, o null si no lee nada de fuera. */
export function outsideOfOwnTool(name: string, args: Record<string, unknown>, browserUrl: () => string): string | null {
  const url = typeof args.url === 'string' ? args.url.trim() : ''
  if (name === 'leer_pagina' || name === 'ver_video' || name === 'peticion_api') return url ? outsideHost(/^https?:/i.test(url) ? url : `https://${url}`) : null
  if (name === 'webs_llamar') return typeof args.sitio === 'string' && args.sitio.trim() ? args.sitio.trim().slice(0, 60) : 'internet'
  // Hacer clic o escribir no se apunta: la página ya se leyó antes, y si no, cada clic pediría confirmar el siguiente.
  if (/^mi_navegador_(leer|captura|ir)$/.test(name)) return outsideHost(url) ?? 'internet'
  if (/^navegador_(leer|captura|ir|pasos)$/.test(name)) return outsideHost(browserUrl())
  return null
}
