// Las herramientas de kywai (pizarra, Colab, calendario, el equipo, Mis agentes…) para los agentes de catálogo.
// Cada CLI las lee por un sitio distinto (CliAgentSpec.mcp): un archivo de la carpeta de trabajo, un argumento con un
// archivo solo de esta tarea o una variable. Aquí se prepara eso para una tarea y se deja todo como estaba al terminar.
// (13 dic 2026: «cualquier agente dentro de kywai tiene acceso a todo lo que tiene kywai».)
import { createHash, randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import type { AgentConfig, CliMcpSpec } from '@shared/types'
import { catalogEntry } from '@shared/agentCatalog'
import { quoteArg } from './spawn'

/** Un servidor MCP por stdio. */
export interface StdioServer {
  command: string
  args: string[]
  env: Record<string, string>
}
export type StdioServers = Record<string, StdioServer>

type Format = NonNullable<CliMcpSpec['format']>

/** Solo rutas relativas dentro de la carpeta (nada de «..» ni rutas absolutas). */
function safeRel(file: string | undefined): string | null {
  if (!file || /^([\\/]|[A-Za-z]:)/.test(file) || file.split(/[\\/]/).includes('..')) return null
  return file
}

/**
 * Cómo recibe servidores MCP este agente de catálogo, o null si no recibe ninguno. Mira también su entrada del
 * catálogo: los agentes añadidos antes de que lo supiéramos no lo llevan guardado.
 */
export function cliMcpSpec(agent: Pick<AgentConfig, 'provider' | 'cli'>): CliMcpSpec | null {
  if (agent.provider !== 'cli' || !agent.cli) return null
  const spec = agent.cli.mcp ?? (agent.cli.presetId ? catalogEntry(agent.cli.presetId)?.cli?.mcp : undefined)
  if (!spec) return null
  if (spec.file !== undefined && !safeRel(spec.file)) return null
  if (!spec.file && !spec.args?.length && !spec.env) return null
  return spec
}

/** Un servidor con la forma de cada programa. */
function entry(format: Format, s: StdioServer): Record<string, unknown> {
  if (format === 'copilot') return { type: 'local', command: s.command, args: s.args, env: s.env, tools: ['*'] }
  if (format === 'crush') return { type: 'stdio', command: s.command, args: s.args, env: s.env }
  return { command: s.command, args: s.args, env: s.env }
}

/** Dónde van los servidores dentro del JSON (null: en la raíz). */
function slot(format: Format): string | null {
  return format === 'bare' ? null : format === 'crush' ? 'mcp' : 'mcpServers'
}

const toml = (v: string): string => JSON.stringify(v)
const VIBE_START = '# --- kywai: herramientas de esta tarea (se quita sola al terminar) ---'
const VIBE_END = '# --- kywai: fin ---'

/** Los servidores como bloques [[mcp_servers]] de Mistral Vibe, entre marcas para poder quitarlos. */
export function vibeBlock(servers: StdioServers): string {
  const lines = [VIBE_START]
  for (const [name, s] of Object.entries(servers)) {
    lines.push('[[mcp_servers]]', `name = ${toml(name)}`, 'transport = "stdio"', `command = ${toml(s.command)}`, `args = [${s.args.map(toml).join(', ')}]`)
    lines.push(`env = { ${Object.entries(s.env).map(([k, v]) => `${toml(k)} = ${toml(v)}`).join(', ')} }`)
  }
  lines.push(VIBE_END)
  return lines.join('\n')
}

function removeVibeBlock(text: string): string {
  const a = text.indexOf(VIBE_START)
  const b = text.indexOf(VIBE_END)
  if (a < 0 || b < a) return text
  return (text.slice(0, a).replace(/\n+$/, '\n') + text.slice(b + VIBE_END.length).replace(/^\n+/, '')).replace(/^\n+$/, '')
}

/** El archivo completo con solo los servidores de kywai (el de «{mcpFile}», que es nuevo en cada tarea). */
export function mcpDocument(format: Format, servers: StdioServers): string {
  if (format === 'vibe') return vibeBlock(servers) + '\n'
  const map = Object.fromEntries(Object.entries(servers).map(([n, s]) => [n, entry(format, s)]))
  const key = slot(format)
  return JSON.stringify(key ? { [key]: map } : map, null, 2)
}

// ───────── Lo que se deja puesto en la carpeta mientras dura la tarea ─────────
// Varias tareas pueden compartir archivo (misma carpeta): solo la última que acaba lo deja como estaba. Cada archivo se
// apunta en la carpeta de datos antes de tocarlo, para quitarlo al arrancar si kywai se cerró de golpe a mitad.

/** Un archivo puesto por kywai en una carpeta del usuario. Es lo que se apunta (sin los servidores ni su token). */
interface Apunte {
  path: string
  /** Un archivo solo de una tarea («{mcpFile}»): se borra entero. */
  propio?: boolean
  format: Format
  hadFile: boolean
  hadDir: boolean
  /** Cómo estaba (null: no existía) y la huella de lo último que escribió kywai: si nadie más lo cambió, vuelve igual. */
  before: string | null
  wrote: string
  names: string[]
  /** La línea que se añadió a `.git/info/exclude` (solo si el archivo es nuevo). */
  exclude?: { file: string; line: string }
}
interface Puesto extends Apunte {
  users: StdioServers[]
}

const puestos = new Map<string, Puesto>()
let apuntes = ''

const huella = (s: string): string => createHash('sha256').update(s).digest('hex')

function guardarApuntes(): void {
  if (!apuntes) return
  try {
    if (!puestos.size) return rmSync(apuntes, { force: true })
    const list = [...puestos.values()].map(({ users: _users, ...a }) => a)
    const tmp = `${apuntes}.tmp`
    writeFileSync(tmp, JSON.stringify(list), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, apuntes)
  } catch (e) {
    console.warn('[mcp] no se pudo apuntar lo que hay puesto en las carpetas', e)
  }
}

/** Al arrancar, antes de lanzar nada: quita lo que quedó en las carpetas si kywai se cerró a mitad de una tarea. */
export function recoverCliMcp(dataDir: string): void {
  apuntes = join(dataDir, 'mcp-en-carpetas.json')
  puestos.clear()
  let list: Apunte[] = []
  try {
    const v = JSON.parse(readFileSync(apuntes, 'utf8')) as unknown
    if (Array.isArray(v)) list = v as Apunte[]
  } catch {
    return // nada pendiente
  }
  for (const a of list) {
    if (typeof a?.path !== 'string' || !Array.isArray(a.names)) continue
    retirar(a)
    if (a.exclude) quitarExclusion(a.exclude)
  }
  rmSync(apuntes, { force: true })
}

/** La carpeta `info/exclude` del repositorio donde está `path` (también en una copia de trabajo) y su raíz. */
function repoDe(path: string): { root: string; exclude: string } | null {
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    const dot = join(dir, '.git')
    try {
      if (statSync(dot).isDirectory()) return { root: dir, exclude: join(dot, 'info', 'exclude') }
      // Copia de trabajo (git worktree): «gitdir: …», y las exclusiones son las del repositorio común.
      const m = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(dot, 'utf8'))
      if (!m) return null
      const gitDir = resolve(dir, m[1])
      const common = join(gitDir, 'commondir')
      const base = existsSync(common) ? resolve(gitDir, readFileSync(common, 'utf8').trim()) : gitDir
      return { root: dir, exclude: join(base, 'info', 'exclude') }
    } catch {
      /* no está aquí: se mira más arriba */
    }
    if (dirname(dir) === dir) return null
  }
}

/**
 * Que git no vea un archivo que pone kywai: así un «git add -A» del agente no se lo lleva (con su token) a un commit. Va
 * en `.git/info/exclude`, que es de este equipo. Devuelve la línea para quitarla al terminar, o undefined si no hizo falta.
 */
function excluir(path: string): Apunte['exclude'] {
  try {
    const repo = repoDe(path)
    if (!repo) return undefined
    const line = `/${relative(repo.root, path).split(sep).join('/').replace(/[\\*?[\]]/g, '\\$&')}`
    if (/[\r\n]/.test(line)) return undefined
    const mine = { file: repo.exclude, line }
    const text = existsSync(repo.exclude) ? readFileSync(repo.exclude, 'utf8') : ''
    if (text.split(/\r?\n/).includes(line)) {
      // Ya estaba: o es del usuario (no se toca) o la puso otra tarea en marcha en otra copia del mismo repositorio.
      return [...puestos.values()].some((p) => p.exclude?.file === mine.file && p.exclude.line === line) ? mine : undefined
    }
    mkdirSync(dirname(repo.exclude), { recursive: true })
    appendFileSync(repo.exclude, `${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`)
    return mine
  } catch {
    return undefined // sin permiso: la tarea sigue
  }
}

function quitarExclusion(x: NonNullable<Apunte['exclude']>): void {
  // Otra tarea en marcha en otra copia del mismo repositorio la sigue necesitando.
  if ([...puestos.values()].some((p) => p.exclude?.file === x.file && p.exclude.line === x.line)) return
  try {
    const text = readFileSync(x.file, 'utf8')
    const at = `\n${text}`.indexOf(`\n${x.line}\n`)
    if (at >= 0) writeFileSync(x.file, text.slice(0, at) + text.slice(at + x.line.length + 1))
  } catch {
    /* ya no está el repositorio */
  }
}

type Json = Record<string, unknown>
const objeto = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)

function leerJson(path: string): Json | null {
  if (!existsSync(path)) return {}
  try {
    return objeto(JSON.parse(readFileSync(path, 'utf8') || '{}'))
  } catch {
    return null
  }
}

/** El texto del archivo con estos servidores puestos. null si no se entiende lo que hay. */
function conServidores(path: string, format: Format, servers: StdioServers): string | null {
  if (format === 'vibe') {
    const now = removeVibeBlock(existsSync(path) ? readFileSync(path, 'utf8') : '')
    return `${now.replace(/\n*$/, now.trim() ? '\n\n' : '')}${vibeBlock(servers)}\n`
  }
  const base = leerJson(path)
  if (!base) return null
  const key = slot(format)
  const mine = Object.fromEntries(Object.entries(servers).map(([n, s]) => [n, entry(format, s)]))
  const merged = { ...(key ? objeto(base[key]) : base), ...mine }
  return JSON.stringify(key ? { ...base, [key]: merged } : merged, null, 2)
}

/** Quita de un archivo lo de kywai. Si nadie más lo cambió, vuelve a ser exactamente el de antes. */
function retirar(a: Apunte): void {
  const cleanDir = (): void => {
    if (a.hadDir) return
    try {
      rmdirSync(dirname(a.path))
    } catch {
      /* tiene otras cosas: se queda */
    }
  }
  const borrar = (): void => {
    rmSync(a.path, { force: true })
    cleanDir()
  }
  const escribir = (text: string): void => writeFileSync(a.path, text, { encoding: 'utf8', mode: 0o600 })
  try {
    if (a.propio) return rmSync(a.path, { force: true })
    if (!existsSync(a.path)) return
    const text = readFileSync(a.path, 'utf8')
    if (huella(text) === a.wrote) return a.before === null ? borrar() : escribir(a.before)
    // El agente (o tú) lo cambió mientras tanto: se quita solo lo de kywai.
    if (a.format === 'vibe') {
      const now = removeVibeBlock(text)
      return !a.hadFile && !now.trim() ? borrar() : escribir(now)
    }
    const now = leerJson(a.path)
    if (!now) return
    const key = slot(a.format)
    const left = { ...(key ? objeto(now[key]) : now) }
    for (const name of a.names) delete left[name]
    let rest: Json = key ? { ...now, [key]: left } : left
    if (key && !Object.keys(left).length) {
      rest = { ...now }
      delete rest[key]
    }
    if (!a.hadFile && !Object.keys(rest).length) borrar()
    else escribir(JSON.stringify(rest, null, 2))
  } catch {
    /* no se pudo limpiar: el token ya no sirve al acabar la tarea */
  }
}

function soltar(p: Puesto): void {
  puestos.delete(p.path)
  retirar(p)
  if (p.exclude) quitarExclusion(p.exclude)
  guardarApuntes()
}

/**
 * Pone los servidores en un archivo de la carpeta (sin quitar lo que ya tenga el usuario) y devuelve con qué dejarlo
 * como estaba. Si otra tarea en marcha usa el mismo archivo, se queda hasta que acabe la última.
 * Devuelve null si el archivo existe pero no se entiende (no se toca).
 */
export function putFileMcp(cwd: string, file: string, servers: StdioServers, format: Format = 'mcpServers'): (() => void) | null {
  const path = resolve(cwd, file)
  const text = conServidores(path, format, servers)
  if (text === null) return null
  let p = puestos.get(path)
  if (!p) {
    const hadFile = existsSync(path)
    p = { path, format, hadFile, hadDir: existsSync(dirname(path)), before: hadFile ? readFileSync(path, 'utf8') : null, wrote: '', names: [], users: [] }
    puestos.set(path, p)
    if (!hadFile) p.exclude = excluir(path)
  }
  const mine = p
  const poner = (t: string): void => {
    mine.names = [...new Set([...mine.names, ...mine.users.flatMap((u) => Object.keys(u))])]
    // Si alguien lo cambió desde la última vez, ya no vale volver al de antes: que lo decida `retirar` por partes.
    const intacto = !mine.wrote || (existsSync(path) && huella(readFileSync(path, 'utf8')) === mine.wrote)
    mine.wrote = intacto ? huella(t) : 'cambiado'
    guardarApuntes()
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, t, { encoding: 'utf8', mode: 0o600 })
  }
  mine.users.push(servers)
  try {
    poner(text)
  } catch (e) {
    mine.users.pop()
    if (!mine.users.length) soltar(mine)
    throw e
  }
  let done = false
  return () => {
    if (done) return
    done = true
    mine.users.splice(mine.users.indexOf(servers), 1)
    const last = mine.users[mine.users.length - 1]
    if (!last) return soltar(mine)
    // Queda otra tarea con este archivo: que tenga lo suyo y no lo de la que acaba.
    try {
      const t = conServidores(path, format, last)
      if (t !== null) poner(t)
    } catch {
      /* no se pudo: ya lo leyó al arrancar */
    }
  }
}

/** Un archivo de kywai solo de esta tarea (sus herramientas con su token, su encargo). Devuelve con qué borrarlo. */
export function ponerPropio(path: string, text: string): () => void {
  const p: Puesto = { path: resolve(path), propio: true, format: 'bare', hadFile: false, hadDir: true, before: null, wrote: '', names: [], users: [] }
  p.exclude = excluir(path)
  puestos.set(p.path, p)
  guardarApuntes()
  try {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text, { encoding: 'utf8', mode: 0o600 })
  } catch (e) {
    soltar(p)
    throw e
  }
  return () => soltar(p)
}

/** Un servidor como lo pide «goose run --with-extension»: «VAR=valor orden argumentos». */
export function gooseExtension(s: StdioServer): string {
  // Con «/» en vez de «\\» (Windows las admite): la consola no deja pasar la barra invertida.
  const q = (v: string): string => v.replace(/\\/g, '/')
  return [...Object.entries(s.env).map(([k, v]) => `${k}=${q(v)}`), q(s.command), ...s.args.map(q)].join(' ')
}

export interface CliMcpLaunch {
  /** Argumentos que añadir al programa. */
  args: string[]
  /** Variables para el programa (las de los servidores también, por si no pasa las del archivo a sus servidores). */
  env: Record<string, string>
  /** Lo deja todo como estaba. */
  undo: () => void
}

/**
 * Prepara las herramientas de kywai para una tarea de un agente de catálogo. null si no las recibe o no se pudo
 * (entonces la tarea va como siempre, sin ellas). Las rutas van relativas a la carpeta y con «/»: así pasan por la
 * consola sin comillas raras (quoteArg).
 */
export function prepareCliMcp(spec: CliMcpSpec, cwd: string, servers: StdioServers): CliMcpLaunch | null {
  const format: Format = spec.format ?? 'mcpServers'
  const undos: Array<() => void> = []
  const undo = (): void => {
    for (const u of undos.reverse()) u()
  }
  try {
    if (spec.file) {
      const u = putFileMcp(cwd, spec.file, servers, format)
      if (!u) return null
      undos.push(u)
    }
    let mcpFile = ''
    const needsFile = [...(spec.args ?? []), ...Object.values(spec.env ?? {})].some((a) => a.includes('{mcpFile}'))
    if (needsFile) {
      const rel = `.ai-cowork/mcp/${randomUUID()}.${format === 'vibe' ? 'toml' : 'json'}`
      undos.push(ponerPropio(resolve(cwd, rel), mcpDocument(format, servers)))
      mcpFile = rel
    }
    const first = Object.values(servers)[0]
    const fill = (a: string): string => a.replace(/\{mcpFile\}/g, mcpFile).replace(/\{gooseExt\}/g, first ? gooseExtension(first) : '')
    const args = (spec.args ?? []).map(fill)
    // Si algún argumento no pasa por la consola sin peligro, mejor sin herramientas que una tarea que no arranca.
    for (const a of args) quoteArg(a)
    const env = Object.fromEntries(Object.entries(spec.env ?? {}).map(([k, v]) => [k, fill(v)]))
    return { args, env: { ...Object.assign({}, ...Object.values(servers).map((s) => s.env)), ...env }, undo }
  } catch {
    undo()
    return null
  }
}

/** Los servidores como los pide ACP en «session/new» (kywai Cloud, con el programa siempre encendido). */
export function acpServers(servers: StdioServers): Array<{ name: string; command: string; args: string[]; env: Array<{ name: string; value: string }> }> {
  return Object.entries(servers).map(([name, s]) => ({ name, command: s.command, args: s.args, env: Object.entries(s.env).map(([n, value]) => ({ name: n, value })) }))
}
