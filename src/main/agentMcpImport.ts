// «En tus agentes» (idea de Orca, 7 dic 2026): los servidores MCP que ya tienes puestos en Claude Code, Codex o Gemini
// CLI por tu cuenta, para traerlos a Extensiones con un botón en vez de volver a escribirlos. Solo se leen sus archivos
// (~/.claude.json, ~/.codex/config.toml, ~/.gemini/settings.json): nunca se cambian. A la interfaz solo le llegan los
// nombres de las claves, nunca sus valores; al traerlo, el motor vuelve a leerlo y guarda las claves cifradas como las demás.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fromJson, MCP_ID_RE, MCP_RESERVED_IDS, type FoundAgentMcp, type McpAgentKind, type McpServerInput } from '@shared/extensions'

type Source = { agent: McpAgentKind; servers: McpServerInput[] }

function readText(path: string): string | null {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

/** Los `mcpServers` de un JSON (Claude Code y Gemini CLI usan la misma forma). */
export function jsonServers(text: string | null): McpServerInput[] {
  if (!text) return []
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    return []
  }
  const map = root && typeof root === 'object' ? (root as Record<string, unknown>).mcpServers : null
  if (!map || typeof map !== 'object' || Array.isArray(map)) return []
  const out: McpServerInput[] = []
  for (const [name, v] of Object.entries(map as Record<string, unknown>)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue
    const one = fromJson(name, v as Record<string, unknown>)
    if (one) out.push({ ...one, id: cleanId(name) ?? one.id })
  }
  return out
}

/** Un nombre de servidor tal cual, si ya vale como nombre de kywai. */
function cleanId(name: string): string | null {
  const id = name.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z]+/, '').slice(0, 31)
  return MCP_ID_RE.test(id) ? id : null
}

// ---------- Un TOML pequeño: solo lo que Codex escribe en [mcp_servers.*] ----------

function tomlString(raw: string): string | undefined {
  const v = raw.trim()
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
    try {
      return JSON.parse(v) as string
    } catch {
      return undefined
    }
  }
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) return v.slice(1, -1)
  return undefined
}

/** Separa por comas fuera de comillas. */
function splitTop(body: string): string[] {
  const out: string[] = []
  let cur = ''
  let q: string | null = null
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (q) {
      cur += ch
      if (ch === '\\' && q === '"') cur += body[++i] ?? ''
      else if (ch === q) q = null
    } else if (ch === '"' || ch === "'") {
      q = ch
      cur += ch
    } else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out.map((x) => x.trim()).filter(Boolean)
}

function tomlArray(raw: string): string[] | undefined {
  const v = raw.trim()
  if (!v.startsWith('[') || !v.endsWith(']')) return undefined
  const items = splitTop(v.slice(1, -1)).map(tomlString)
  return items.every((x): x is string => typeof x === 'string') ? items : undefined
}

function tomlInline(raw: string): Record<string, string> | undefined {
  const v = raw.trim()
  if (!v.startsWith('{') || !v.endsWith('}')) return undefined
  const out: Record<string, string> = {}
  for (const part of splitTop(v.slice(1, -1))) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const key = tomlString(part.slice(0, eq)) ?? part.slice(0, eq).trim()
    const val = tomlString(part.slice(eq + 1))
    if (key && val !== undefined) out[key] = val
  }
  return out
}

/** Los `[mcp_servers.nombre]` de ~/.codex/config.toml (command, args, env, url y su tabla `.env`). */
export function codexServers(text: string | null): McpServerInput[] {
  if (!text) return []
  const servers = new Map<string, Record<string, unknown>>()
  let cur: { name: string; sub: 'env' | 'headers' | null } | null = null
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const head = /^\[([^\]]+)\]$/.exec(line)
    if (head) {
      const parts = head[1].split('.').map((p) => tomlString(p) ?? p.trim())
      if (parts[0] === 'mcp_servers' && parts[1]) {
        const sub = parts[2] === 'env' ? 'env' : parts[2] === 'http_headers' || parts[2] === 'headers' ? 'headers' : null
        if (parts.length > 2 && !sub) cur = null
        else {
          cur = { name: parts[1], sub }
          if (!servers.has(parts[1])) servers.set(parts[1], {})
        }
      } else cur = null
      continue
    }
    if (!cur) continue
    const eq = line.indexOf('=')
    if (eq < 0) continue
    const key = tomlString(line.slice(0, eq)) ?? line.slice(0, eq).trim()
    const value = line.slice(eq + 1).trim()
    const o = servers.get(cur.name)!
    if (cur.sub) {
      const val = tomlString(value)
      if (val !== undefined) o[cur.sub] = { ...((o[cur.sub] as Record<string, string>) ?? {}), [key]: val }
    } else if (key === 'args') o.args = tomlArray(value) ?? []
    else if (key === 'env' || key === 'http_headers' || key === 'headers') o[key === 'env' ? 'env' : 'headers'] = tomlInline(value) ?? {}
    else {
      const val = tomlString(value)
      if (val !== undefined) o[key] = val
    }
  }
  const out: McpServerInput[] = []
  for (const [name, o] of servers) {
    const one = fromJson(name, o)
    if (one) out.push({ ...one, id: cleanId(name) ?? one.id })
  }
  return out
}

function sources(home: string): Source[] {
  return [
    { agent: 'claude', servers: jsonServers(readText(join(home, '.claude.json'))) },
    { agent: 'codex', servers: codexServers(readText(join(home, '.codex', 'config.toml'))) },
    { agent: 'gemini', servers: jsonServers(readText(join(home, '.gemini', 'settings.json'))) }
  ]
}

/** Lo mismo arrancado igual: misma orden y argumentos, o misma dirección. */
function sameServer(a: McpServerInput, b: McpServerInput): boolean {
  if (a.transport !== b.transport) return false
  if (a.transport === 'http') return (a.url ?? '') === (b.url ?? '')
  return [a.command, ...(a.args ?? [])].join('\u0000') === [b.command, ...(b.args ?? [])].join('\u0000')
}

/**
 * Los servidores de tus agentes que aún no están en kywai (por nombre ni por cómo se arrancan). Si el mismo está en
 * varios agentes, sale una vez con todos ellos.
 */
export function findAgentMcp(have: McpServerInput[], home = homedir()): Array<{ input: McpServerInput; from: McpAgentKind[] }> {
  const found: Array<{ input: McpServerInput; from: McpAgentKind[] }> = []
  for (const src of sources(home)) {
    for (const s of src.servers) {
      if (MCP_RESERVED_IDS.includes(s.id)) continue
      if (have.some((h) => h.id === s.id || sameServer(h, s))) continue
      const same = found.find((f) => f.input.id === s.id || sameServer(f.input, s))
      if (same) {
        if (!same.from.includes(src.agent)) same.from.push(src.agent)
      } else found.push({ input: s, from: [src.agent] })
    }
  }
  return found
}

/** Para la interfaz: sin los valores de las claves. */
export function publicFound(list: Array<{ input: McpServerInput; from: McpAgentKind[] }>): FoundAgentMcp[] {
  return list.map(({ input, from }) => ({
    id: input.id,
    transport: input.transport,
    ...(input.transport === 'http' ? { url: input.url } : { command: input.command, args: input.args ?? [] }),
    envNames: Object.keys(input.env ?? {}),
    headerNames: Object.keys(input.headers ?? {}),
    from
  }))
}

/** Vuelve a leerlo para traerlo a kywai (con sus claves); null si ya no está. */
export function agentMcpInput(id: string, have: McpServerInput[], home = homedir()): { input: McpServerInput; from: McpAgentKind[] } | null {
  return findAgentMcp(have, home).find((f) => f.input.id === id) ?? null
}
