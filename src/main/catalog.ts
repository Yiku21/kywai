// Catálogo de Extensiones (⚙ → Ajustes → Extensiones → Catálogo): de dónde salen los servidores MCP y las habilidades
// que se instalan con un clic.
//   - Servidores MCP: el registro oficial de MCP (registry.modelcontextprotocol.io), el directorio abierto del
//     estándar. Cada ficha dice cómo se instala (paquete npm o Python, imagen de Docker o servidor remoto). Cualquiera
//     puede publicar en él: los de un dominio comprobado (com.empresa/…) salen como verificados y primero.
//     Al buscar, también la lista abierta Awesome MCP Servers (punkpeye/awesome-mcp-servers, MIT): miles más, sin
//     verificar y sin orden de instalación (se enlaza su página para añadirlo a mano).
//   - Habilidades: el buscador de skills.sh (el directorio grande de skills, el mismo formato para Claude, Codex y
//     Gemini) y cualquier repositorio de GitHub con carpetas que tengan su SKILL.md. Se copian a la carpeta
//     «habilidades» de kywai, que ya ven todos los agentes.
// Lo que llega de fuera son datos: nada de aquí se ejecuta al buscar, y al instalar un servidor se enseña antes la
// orden y sus claves para revisarlas.
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { mcpIdFrom, type McpCatalogItem, type McpServerInput, type SkillCatalogItem, type SkillInfo } from '@shared/extensions'
import { listSkills, skillsDir, videoSkillsDir } from './skills'
import { isVideoExtension } from '@shared/videoExtensions'
import { tr } from '@shared/i18n'
import { blockedMessage, cautionMessage, scanSkillFolder } from './skillScan'

export const MCP_REGISTRY = 'https://registry.modelcontextprotocol.io/v0/servers'
export const AWESOME_MCP_LIST = 'https://raw.githubusercontent.com/punkpeye/awesome-mcp-servers/main/README.md'
export const SKILLS_SEARCH = 'https://skills.sh/api/search'

/** Fuentes de habilidades conocidas: salen como verificadas y primero. */
export const TRUSTED_SKILL_SOURCES = [
  'anthropics/skills', 'openai/skills', 'obra/superpowers', 'pbakaus/impeccable', 'cloudflare/security-audit-skill', 'heygen-com/hyperframes',
  'vercel-labs/agent-skills', 'anthropics/knowledge-work-plugins', 'dietrichgebert/ponytail', 'googlechrome/modern-web-guidance', 'addyosmani/agent-skills',
  'alibaba/open-code-review', 'google-labs-code/stitch-skills', 'vercel-labs/agent-browser', 'nutlope/hallmark', 'morluto/rea', 'blader/humanizer',
  'mvanhorn/last30days-skill', 'graphify-labs/graphify', 'cathrynlavery/diagram-design', 'bangtutorial/bang-motion', 'd4vinci/scrapling',
  'kalil0321/reverse-api-engineer', 'rohitg00/agentmemory', 'mukul975/anthropic-cybersecurity-skills',
  'k-dense-ai/scientific-agent-skills'
]

const MAX_SKILL_FILES = 40
const MAX_SKILL_BYTES = 400_000
/**
 * Las de fuentes conocidas pueden ser grandes (un motor en Python, plantillas, fuentes, imágenes): se copian enteras,
 * con estos topes.
 */
const BIG_SKILL_FILES = 400
const BIG_SKILL_FILE_BYTES = 3_000_000
const BIG_SKILL_TOTAL_BYTES = 40_000_000

/** Cómo se copia una habilidad: los topes y, si su SKILL.md tiene otro nombre, dónde está y qué carpetas lleva. */
export interface SkillCopyOptions {
  /** De una fuente conocida: más archivos y más grandes (también binarios). */
  big?: boolean
  /** Su SKILL.md con otro nombre o en otro sitio (p. ej. «graphify/skill.md»): se copia como SKILL.md y nada más de su carpeta. */
  md?: string
  /** Carpetas del repositorio que van dentro de la habilidad: { «ruta/en/el/repo»: «carpeta/en/la/habilidad» }. */
  extra?: Record<string, string>
}
const MAX_SKILLS_PER_REPO = 40

type Fetch = typeof fetch
let fetcher: Fetch = (...a) => fetch(...a)

/** Para las pruebas: otra forma de descargar. */
export function __setFetchForTests(f: Fetch | null): void {
  fetcher = f ?? ((...a) => fetch(...a))
}

async function getJson(url: string, timeoutMs = 20_000): Promise<unknown> {
  const r = await fetcher(url, { headers: { accept: 'application/json', 'user-agent': 'kywai' }, signal: AbortSignal.timeout(timeoutMs) })
  if (!r.ok) throw new Error(tr('El catálogo respondió con un error ({code})', { code: r.status }))
  return r.json()
}

// ---------- Servidores MCP (registro oficial) ----------

interface RegArg {
  type?: string
  name?: string
  value?: string
  default?: string
  isRequired?: boolean
  valueHint?: string
}
interface RegVar {
  name?: string
  description?: string
  isRequired?: boolean
  isSecret?: boolean
  default?: string
}
interface RegPackage {
  registryType?: string
  identifier?: string
  version?: string
  runtimeHint?: string
  transport?: { type?: string }
  runtimeArguments?: RegArg[]
  packageArguments?: RegArg[]
  environmentVariables?: RegVar[]
}
interface RegRemote {
  type?: string
  url?: string
  headers?: RegVar[]
}
interface RegServer {
  name?: string
  title?: string
  description?: string
  version?: string
  websiteUrl?: string
  repository?: { url?: string }
  packages?: RegPackage[]
  remotes?: RegRemote[]
  _meta?: Record<string, { title?: string } | undefined>
}

/**
 * Publicadores conocidos (su espacio de nombres en el registro está comprobado: su dominio o su cuenta de GitHub).
 * Cualquiera puede publicar en el registro, así que «verificado» es solo para estos; el resto sale después.
 */
export const TRUSTED_MCP_PUBLISHERS = [
  'com.microsoft', 'io.github.microsoft', 'com.github', 'io.github.github', 'io.github.modelcontextprotocol', 'com.notion', 'com.atlassian',
  'com.stripe', 'com.cloudflare', 'com.vercel', 'com.supabase', 'com.figma', 'app.linear', 'com.linear', 'io.sentry', 'com.sentry',
  'com.google', 'com.googleapis', 'io.github.googleapis', 'com.upstash', 'io.github.upstash', 'com.mongodb', 'co.elastic', 'com.redis',
  'com.postman', 'com.browserbase', 'ai.exa', 'com.brave', 'com.paypal', 'com.shopify', 'com.hubspot', 'com.zapier', 'com.canva',
  'com.asana', 'com.monday', 'com.wix', 'com.netlify', 'com.neon', 'tech.neon', 'com.prisma', 'io.prisma', 'com.docker', 'io.github.docker',
  'com.apify', 'com.firecrawl', 'dev.firecrawl', 'com.anthropic', 'com.openai', 'com.huggingface', 'co.huggingface', 'com.gitlab', 'com.box', 'com.dropbox'
]

export function verifiedName(name: string): boolean {
  const ns = name.split('/')[0]?.toLowerCase() ?? ''
  return TRUSTED_MCP_PUBLISHERS.some((p) => ns === p || ns.startsWith(`${p}.`))
}

function argsOf(list: RegArg[] | undefined): { args: string[]; missing: boolean } {
  const args: string[] = []
  let missing = false
  for (const a of list ?? []) {
    const v = a.value ?? a.default
    if (a.type === 'named' && a.name) {
      if (v !== undefined) args.push(`${a.name}=${v}`)
      else if (a.isRequired) {
        args.push(`${a.name}=<${a.valueHint ?? a.name.replace(/^-+/, '')}>`)
        missing = true
      } else if (!a.valueHint) args.push(a.name)
    } else if (v !== undefined) args.push(v)
    else if (a.isRequired) {
      args.push(`<${a.valueHint ?? a.name ?? 'valor'}>`)
      missing = true
    }
  }
  return { args, missing }
}

/** Cómo se instala una ficha del registro: la orden (o la dirección) y sus claves, para revisarlas antes de guardar. */
export function catalogItemOf(s: RegServer): McpCatalogItem | null {
  const name = typeof s.name === 'string' ? s.name : ''
  if (!name) return null
  const meta = s._meta?.['io.modelcontextprotocol.registry/publisher-provided']
  // Si su nombre corto no dice nada («mcp», «server»), el del publicador: com.notion/mcp → Notion.
  const short = name.split('/').pop() || name
  const owner = (name.split('/')[0] ?? '').split('.').pop() ?? ''
  const generic = /^(mcp|server|mcp[-_]server|remote|api)$/i.test(short) && owner
  const title = s.title || meta?.title || (generic ? owner.charAt(0).toUpperCase() + owner.slice(1) : short)
  const base = {
    name,
    title: String(title).slice(0, 80),
    description: String(s.description ?? '').slice(0, 300),
    version: String(s.version ?? ''),
    verified: verifiedName(name),
    ...(s.repository?.url ? { repo: s.repository.url } : {}),
    ...(s.websiteUrl ? { website: s.websiteUrl } : {})
  }
  const id = mcpIdFrom(name.split('/').pop() ?? name)
  const help = (vars: RegVar[] | undefined): McpCatalogItem['keys'] =>
    (vars ?? []).filter((v) => v.name).map((v) => ({ name: v.name!, description: String(v.description ?? '').slice(0, 200), required: !!v.isRequired, secret: !!v.isSecret }))
  // Primero un paquete local que sepamos arrancar; si no, un servidor remoto.
  for (const p of s.packages ?? []) {
    const ident = p.identifier ?? ''
    if (!ident || (p.transport?.type && p.transport.type !== 'stdio')) continue
    const ver = p.version && p.version !== 'latest' ? p.version : ''
    const rt = argsOf(p.runtimeArguments)
    const pk = argsOf(p.packageArguments)
    let command = ''
    let args: string[] = []
    if (p.registryType === 'npm') {
      command = 'npx'
      args = [...(rt.args.includes('-y') || rt.args.includes('--yes') ? [] : ['-y']), ...rt.args, ver ? `${ident}@${ver}` : ident, ...pk.args]
    } else if (p.registryType === 'pypi') {
      command = 'uvx'
      args = [...rt.args, ver ? `${ident}==${ver}` : ident, ...pk.args]
    } else if (p.registryType === 'oci') {
      command = 'docker'
      const envs = (p.environmentVariables ?? []).flatMap((v) => (v.name ? ['-e', v.name] : []))
      args = ['run', '-i', '--rm', ...envs, ...rt.args, ver && !ident.includes(':') ? `${ident}:${ver}` : ident, ...pk.args]
    } else continue
    const env = Object.fromEntries((p.environmentVariables ?? []).filter((v) => v.name).map((v) => [v.name!, v.default ?? '']))
    const install: McpServerInput = { id, title: base.title, transport: 'stdio', command, args, ...(Object.keys(env).length ? { env } : {}) }
    return { ...base, kind: 'stdio', install, keys: help(p.environmentVariables), needsEdit: rt.missing || pk.missing }
  }
  for (const r of s.remotes ?? []) {
    if (!r.url || (r.type && r.type !== 'streamable-http')) continue
    const headers = Object.fromEntries((r.headers ?? []).filter((h) => h.name).map((h) => [h.name!, '']))
    const install: McpServerInput = { id, title: base.title, transport: 'http', url: r.url, ...(Object.keys(headers).length ? { headers } : {}) }
    return { ...base, kind: 'http', install, keys: help(r.headers), needsEdit: /[{}]/.test(r.url) }
  }
  const sse = (s.remotes ?? []).some((r) => r.type === 'sse')
  return { ...base, kind: 'http', install: null, keys: [], needsEdit: false, unsupported: sse ? tr('Solo funciona por SSE, que kywai aún no admite') : tr('No dice cómo instalarlo en este equipo') }
}

// ---------- Servidores MCP (lista Awesome MCP Servers) ----------

/** Lo que tiene la lista de cada servidor: nombre, enlace, si es remoto y para qué sirve. */
export interface AwesomeMcpEntry {
  name: string
  url: string
  cloud: boolean
  official: boolean
  description: string
}

/**
 * Lee las líneas de la lista: «- [dueño/repo](enlace) [insignia] 📇 ☁ 🏠 🍎 - Para qué sirve.». Solo enlaces https y
 * nombres razonables; el resto se ignora. Lo que llega son datos: no se ejecuta nada.
 */
export function parseAwesomeMcp(md: string): AwesomeMcpEntry[] {
  const out: AwesomeMcpEntry[] = []
  const seen = new Set<string>()
  for (const line of md.split('\n')) {
    const m = /^\s*[-*]\s+\[([^\]]{1,120})\]\((https:\/\/[^)\s]{1,300})\)(.*)$/.exec(line)
    if (!m) continue
    const name = m[1].trim()
    if (!/^[\w.@-][\w.@ /-]*$/.test(name)) continue
    // Fuera las insignias ([![…](…)](…)); lo que queda son los iconos y, tras « - », la descripción.
    const rest = m[3].replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, ' ')
    const dash = rest.search(/\s[-–—]\s/)
    if (dash < 0) continue
    const tags = rest.slice(0, dash)
    const description = rest.slice(dash).replace(/^\s[-–—]\s/, '').replace(/\s+/g, ' ').trim().slice(0, 300)
    const key = m[2].toLowerCase().replace(/\/+$/, '')
    if (!description || seen.has(key)) continue
    seen.add(key)
    out.push({ name, url: m[2], cloud: tags.includes('☁') && !tags.includes('🏠'), official: tags.includes('🎖'), description })
  }
  return out
}

/** Una línea de la lista como ficha del catálogo: sin orden de instalación (la lista no la da), con su página. */
export function awesomeItemOf(e: AwesomeMcpEntry): McpCatalogItem {
  const short = e.name.split('/').pop() || e.name
  return {
    name: e.name,
    title: short.slice(0, 80),
    description: e.description,
    version: '',
    verified: false,
    ...(/^https:\/\/github\.com\//i.test(e.url) ? { repo: e.url } : { website: e.url }),
    kind: e.cloud ? 'http' : 'stdio',
    install: null,
    keys: [],
    needsEdit: false,
    from: 'awesome',
    unsupported: tr('De la lista Awesome MCP Servers, sin verificar: mira en su página cómo se arranca y añádelo con «Añadir a mano»')
  }
}

const AWESOME_TTL = 6 * 3600_000
let awesome: { at: number; items: AwesomeMcpEntry[] } | null = null

/** La lista, guardada 6 horas en memoria (pesa más de 1 MB). Si no se puede leer, vacía. */
async function awesomeList(): Promise<AwesomeMcpEntry[]> {
  if (awesome && Date.now() - awesome.at < AWESOME_TTL) return awesome.items
  const md = await getText(AWESOME_MCP_LIST)
  if (md == null) return awesome?.items ?? []
  awesome = { at: Date.now(), items: parseAwesomeMcp(md) }
  return awesome.items
}

/** Para las pruebas: olvida la lista guardada. */
export function resetAwesomeCache(): void {
  awesome = null
}

/** Las de la lista que tienen todas las palabras buscadas (en el nombre o en la descripción); las oficiales primero. */
export function matchAwesome(entries: AwesomeMcpEntry[], query: string, limit = 25): AwesomeMcpEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1)
  if (!words.length) return []
  const hits = entries.filter((e) => {
    const hay = `${e.name} ${e.description}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
  hits.sort((a, b) => Number(b.official) - Number(a.official))
  return hits.slice(0, limit)
}

const repoKey = (u: string | undefined): string => (u ?? '').toLowerCase().replace(/\.git$/, '').replace(/\/+$/, '')

/**
 * Busca en el registro oficial (solo la última versión de cada uno; los verificados primero) y, en la primera página
 * de una búsqueda, añade detrás los de la lista Awesome MCP Servers que el registro no trae. Si uno de los dos falla,
 * vale con el otro.
 */
export async function searchMcpCatalog(query: string, cursor?: string): Promise<{ items: McpCatalogItem[]; next?: string }> {
  const q = query.trim().slice(0, 100)
  const url = new URL(MCP_REGISTRY)
  url.searchParams.set('limit', '40')
  url.searchParams.set('version', 'latest')
  if (q) url.searchParams.set('search', q)
  if (cursor) url.searchParams.set('cursor', cursor.slice(0, 300))
  const [reg, list] = await Promise.allSettled([
    getJson(url.toString()) as Promise<{ servers?: Array<{ server?: RegServer }>; metadata?: { nextCursor?: string } }>,
    q && !cursor ? awesomeList() : Promise.resolve([] as AwesomeMcpEntry[])
  ])
  const extra = list.status === 'fulfilled' ? matchAwesome(list.value, q) : []
  if (reg.status === 'rejected' && !extra.length) throw reg.reason
  const data = reg.status === 'fulfilled' ? reg.value : {}
  const seen = new Set<string>()
  const repos = new Set<string>()
  const items: McpCatalogItem[] = []
  for (const row of data.servers ?? []) {
    const item = row?.server ? catalogItemOf(row.server) : null
    if (!item || seen.has(item.name)) continue
    seen.add(item.name)
    if (item.repo) repos.add(repoKey(item.repo))
    items.push(item)
  }
  items.sort((a, b) => Number(b.verified) - Number(a.verified))
  for (const e of extra) {
    if (repos.has(repoKey(e.url)) || seen.has(e.name)) continue
    seen.add(e.name)
    items.push(awesomeItemOf(e))
  }
  return { items, ...(data.metadata?.nextCursor ? { next: data.metadata.nextCursor } : {}) }
}

// ---------- Habilidades (skills.sh y GitHub) ----------

// dueño/repositorio (sin «.» ni «..» como nombre, que harían otra dirección).
const REPO_RE = /^[\w-][\w.-]*\/(?!\.\.?$)[\w.-]+$/
const SKILL_ID_RE = /^[\w.-]{1,64}$/

export async function searchSkillCatalog(query: string): Promise<SkillCatalogItem[]> {
  const q = query.trim().slice(0, 100)
  if (q.length < 2) return []
  const data = (await getJson(`${SKILLS_SEARCH}?q=${encodeURIComponent(q)}`)) as { skills?: Array<{ source?: string; skillId?: string; name?: string; installs?: number }> }
  const items: SkillCatalogItem[] = []
  for (const s of data.skills ?? []) {
    if (!s.source || !REPO_RE.test(s.source) || !s.skillId || !SKILL_ID_RE.test(s.skillId)) continue
    items.push({ source: s.source, skillId: s.skillId, name: String(s.name ?? s.skillId).slice(0, 64), installs: Number(s.installs) || 0, verified: TRUSTED_SKILL_SOURCES.includes(s.source.toLowerCase()) })
  }
  items.sort((a, b) => Number(b.verified) - Number(a.verified))
  return items.slice(0, 40)
}

/** «https://github.com/dueño/repo[/tree/rama/carpeta]» → sus partes (o null). */
export function parseGithubUrl(text: string): { repo: string; ref: string; path: string } | null {
  const t = text.trim().replace(/\.git$/, '').replace(/\/+$/, '')
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?$/i.exec(t) ?? /^([\w.-]+)\/([\w.-]+)$/.exec(t)
  if (!m) return null
  const path = (m[4] ?? '').replace(/\/?SKILL\.md$/i, '')
  if (path.split('/').includes('..') || !REPO_RE.test(`${m[1]}/${m[2]}`)) return null
  return { repo: `${m[1]}/${m[2]}`, ref: m[3] ?? 'HEAD', path }
}

const raw = (repo: string, ref: string, path: string): string => `https://raw.githubusercontent.com/${repo}/${ref}/${path.split('/').map(encodeURIComponent).join('/')}`

async function getText(url: string): Promise<string | null> {
  try {
    const r = await fetcher(url, { headers: { 'user-agent': 'kywai' }, signal: AbortSignal.timeout(20_000) })
    if (!r.ok) return null
    const t = await r.text()
    return t.length > MAX_SKILL_BYTES ? null : t
  } catch {
    return null
  }
}

/** Los archivos de un repositorio (null si la API no responde). `truncated`: GitHub cortó la lista (repos enormes). */
async function repoTree(repo: string, ref: string, maxBytes = MAX_SKILL_BYTES): Promise<(string[] & { truncated?: boolean }) | null> {
  try {
    const data = (await getJson(`https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`)) as { tree?: Array<{ path?: string; type?: string; size?: number }>; truncated?: boolean }
    const files: string[] & { truncated?: boolean } = (data.tree ?? []).filter((x) => x.type === 'blob' && typeof x.path === 'string' && (x.size ?? 0) <= maxBytes).map((x) => x.path!)
    if (data.truncated) files.truncated = true
    return files
  } catch {
    return null
  }
}

/** Dónde suelen estar las skills dentro de un repositorio. */
const SKILL_DIRS = (id: string): string[] => [`skills/${id}`, `.claude/skills/${id}`, `plugin/skills/${id}`, `.agents/skills/${id}`, `skills/.curated/${id}`, id, '']

/** Rutas relativas que cita un SKILL.md (scripts/x.py, references/y.md…), para traerlas sin la API de GitHub. */
export function referencedFiles(text: string): string[] {
  const out = new Set<string>()
  // En enlaces y `código`, o sueltas como «see REFERENCE.md» o «scripts/fill.py».
  const re = /(?:\]\(|`)((?:\.\/)?[\w.-]+(?:\/[\w.-]+)*\.[a-z0-9]{1,6})(?:\)|`)|(?<![\w/.:@-])((?:[\w-]+\/)*[\w-]+\.(?:md|py|sh|js|mjs|cjs|ts|json|txt|yaml|yml|html|css|xsd))\b/gi
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const p = (m[1] ?? m[2]).replace(/^\.\//, '')
    if (!/^https?:/i.test(p) && !p.split('/').includes('..') && p !== 'SKILL.md') out.add(p)
  }
  return [...out].slice(0, MAX_SKILL_FILES)
}

/** Un archivo tal cual (texto o binario), o null si no llega o pasa de `max` bytes. */
async function getBytes(url: string, max: number): Promise<Buffer | null> {
  try {
    const r = await fetcher(url, { headers: { 'user-agent': 'kywai' }, signal: AbortSignal.timeout(60_000) })
    if (!r.ok) return null
    const b = Buffer.from(await r.arrayBuffer())
    return b.length > max ? null : b
  } catch {
    return null
  }
}

function safeJoin(root: string, rel: string): string | null {
  const abs = normalize(join(root, rel))
  const r = relative(root, abs)
  return !r || r.startsWith('..') || r.includes(`..${sep}`) ? null : abs
}

/** Copia una skill (su carpeta) a habilidades/<nombre>. Devuelve el nombre con el que quedó. */
async function copySkill(skillsDir: string, repo: string, ref: string, dir: string, files: string[] | null, opts: SkillCopyOptions = {}): Promise<string> {
  const skillMd = opts.md ?? (dir ? `${dir}/SKILL.md` : 'SKILL.md')
  const main = await getText(raw(repo, ref, skillMd))
  if (main === null || !/^﻿?---/.test(main)) throw new Error(tr('No se encontró su SKILL.md'))
  const fm = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(main)?.[1] ?? ''
  const declared = /^name\s*:\s*["']?([^"'\r\n]+)/m.exec(fm)?.[1]?.trim()
  const name = (declared ?? dir.split('/').pop() ?? repo.split('/')[1]).replace(/[^\p{L}\p{N} ._-]/gu, '-').replace(/^[\s.]+/, '').slice(0, 64) || 'habilidad'
  const target = safeJoin(skillsDir, name)
  if (!target) throw new Error(tr('Nombre de habilidad no válido'))
  const prefix = dir ? `${dir}/` : ''
  // [en el repositorio, en la habilidad]
  const rest: [string, string][] = opts.md
    ? []
    : (files ? files.filter((f) => f.startsWith(prefix) && f !== skillMd && (dir || !f.includes('/'))).map((f) => f.slice(prefix.length)) : referencedFiles(main)).map((rel) => [prefix + rel, rel])
  for (const [from, to] of Object.entries(opts.extra ?? {})) {
    const fp = `${from.replace(/\/+$/, '')}/`
    for (const f of files ?? []) if (f.startsWith(fp)) rest.push([f, `${to.replace(/\/+$/, '')}/${f.slice(fp.length)}`])
  }
  const maxFiles = opts.big ? BIG_SKILL_FILES : MAX_SKILL_FILES
  const maxBytes = opts.big ? BIG_SKILL_FILE_BYTES : MAX_SKILL_BYTES
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })
  writeFileSync(join(target, 'SKILL.md'), main, 'utf8')
  let count = 0
  let total = 0
  for (const [from, rel] of rest) {
    if (count >= maxFiles || (opts.big && total >= BIG_SKILL_TOTAL_BYTES)) break
    const abs = safeJoin(target, rel)
    if (!abs) continue
    const bytes = await getBytes(raw(repo, ref, from), maxBytes)
    if (bytes === null) continue
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, bytes)
    count++
    total += bytes.length
  }
  return name
}

/** Instala una skill del buscador (su repositorio y su nombre). */
export async function installSkill(skillsDir: string, repo: string, skillId: string, opts: SkillCopyOptions = {}): Promise<string[]> {
  if (!REPO_RE.test(repo) || !SKILL_ID_RE.test(skillId)) throw new Error(tr('Datos no válidos'))
  const files = await repoTree(repo, 'HEAD', opts.big ? BIG_SKILL_FILE_BYTES : MAX_SKILL_BYTES)
  // Con su SKILL.md en un sitio fijo (otro nombre): directamente.
  if (opts.md) return [await copySkill(skillsDir, repo, 'HEAD', dirname(opts.md) === '.' ? '' : dirname(opts.md), files, opts)]
  if (files) {
    const md = files.filter((f) => f === 'SKILL.md' || f.endsWith('/SKILL.md'))
    const dir = md.map((f) => f.replace(/\/?SKILL\.md$/, '')).find((d) => d.split('/').pop() === skillId) ?? (md.length === 1 ? md[0].replace(/\/?SKILL\.md$/, '') : undefined)
    if (dir !== undefined) return [await copySkill(skillsDir, repo, 'HEAD', dir, files, opts)]
    // El repositorio se lee bien pero no la tiene (la quitaron o la renombraron; skills.sh puede ir con retraso).
    if (md.length && !files.truncated) {
      const names = md.map((f) => f.replace(/\/?SKILL\.md$/, '').split('/').pop() || repo.split('/')[1]).slice(0, 12)
      throw new Error(tr('«{name}» ya no está en {repo}. Tiene: {list}', { name: skillId, repo, list: names.join(', ') }))
    }
  }
  // Sin la API de GitHub: en los sitios de siempre, con los archivos que cita su SKILL.md.
  for (const dir of SKILL_DIRS(skillId)) {
    try {
      return [await copySkill(skillsDir, repo, 'HEAD', dir, null, opts)]
    } catch {
      /* el siguiente sitio */
    }
  }
  throw new Error(tr('No se encontró «{name}» en {repo}', { name: skillId, repo }))
}

/** Instala las skills de un enlace de GitHub: una carpeta con su SKILL.md o todas las de un repositorio. */
export async function installSkillsFromUrl(skillsDir: string, url: string): Promise<string[]> {
  const g = parseGithubUrl(url)
  if (!g) throw new Error(tr('Pega un enlace de GitHub (https://github.com/dueño/repositorio)'))
  const files = await repoTree(g.repo, g.ref)
  if (!files) {
    // Sin la API: al menos una carpeta concreta (o la raíz) con su SKILL.md.
    return [await copySkill(skillsDir, g.repo, g.ref, g.path, null)]
  }
  const base = g.path ? `${g.path}/` : ''
  const dirs = files
    .filter((f) => (f === `${base}SKILL.md` || (f.startsWith(base) && f.endsWith('/SKILL.md'))))
    .map((f) => f.replace(/\/?SKILL\.md$/, ''))
    // Ni las de ejemplo de las pruebas ni las de node_modules.
    .filter((d) => !/(^|\/)(node_modules|test|tests|__tests__|fixtures)(\/|$)/.test(d))
  if (!dirs.length) throw new Error(tr('Ese enlace no tiene ninguna carpeta con SKILL.md'))
  // Las de una carpeta dentro de otra skill son parte de ella.
  const top = dirs.filter((d) => !dirs.some((o) => o !== d && (o === '' || d.startsWith(`${o}/`))))
  const names: string[] = []
  for (const d of top.slice(0, MAX_SKILLS_PER_REPO)) names.push(await copySkill(skillsDir, g.repo, g.ref, d, files))
  return names
}

/** Quita una habilidad (su carpeta o su .md suelto) de la carpeta de habilidades. */
export function removeSkillFiles(skillsDir: string, file: string): void {
  const r = relative(skillsDir, file)
  if (!r || r.startsWith('..')) throw new Error(tr('Datos no válidos'))
  const first = r.split(sep)[0]
  const abs = safeJoin(skillsDir, first)
  if (!abs) throw new Error(tr('Datos no válidos'))
  rmSync(abs, { recursive: true, force: true })
}

/** Servidores destacados (los de siempre, con su orden comprobada) para cuando aún no has buscado nada. */
/** Texto de la ficha de Google Colab: honesto, no es «GPU gratis». */
export const COLAB_DESCRIPTION =
  'Tus agentes ejecutan código en un cuaderno de Google Colab abierto en tu navegador, con su GPU. Usa las unidades de cómputo de tu plan de Google (o el nivel gratuito de Colab si no te quedan): no es GPU gratis, y la sesión gasta mientras está abierta, así que apágala al terminar. Necesita uv y la pestaña de Colab abierta en este equipo; la GPU se elige en Colab (Entorno de ejecución → Cambiar tipo). Google lo da por compatible con Claude y Gemini.'
/** Los destacados que solo sirven en el escritorio (necesitan algo abierto en este equipo): no salen en kywai Cloud. */
export const DESKTOP_ONLY_MCP = ['colab']

export const FEATURED_MCP: McpCatalogItem[] = [
  {
    name: 'microsoft/playwright-mcp',
    title: 'Playwright',
    description: 'Abrir webs, hacer clic, rellenar formularios y sacar capturas con un navegador de verdad.',
    version: '',
    verified: true,
    repo: 'https://github.com/microsoft/playwright-mcp',
    kind: 'stdio',
    install: { id: 'playwright', title: 'Playwright', transport: 'stdio', command: 'npx', args: ['-y', '@playwright/mcp@latest', '--headless', '--isolated'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'ChromeDevTools/chrome-devtools-mcp',
    title: 'Chrome DevTools',
    description: 'Las herramientas de desarrollo de Chrome para el agente: consola, peticiones de red, rendimiento y capturas de una web, para encontrar por qué falla o va lenta (oficial de Chrome).',
    version: '',
    verified: true,
    repo: 'https://github.com/ChromeDevTools/chrome-devtools-mcp',
    kind: 'stdio',
    install: { id: 'chrome-devtools', title: 'Chrome DevTools', transport: 'stdio', command: 'npx', args: ['-y', 'chrome-devtools-mcp@latest', '--headless', '--isolated'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'github/github-mcp-server',
    title: 'GitHub',
    description: 'Issues, pull requests, código y acciones de tus repositorios (servidor remoto oficial de GitHub).',
    version: '',
    verified: true,
    repo: 'https://github.com/github/github-mcp-server',
    kind: 'http',
    install: { id: 'github', title: 'GitHub', transport: 'http', url: 'https://api.githubcopilot.com/mcp/', headers: { Authorization: '' } },
    keys: [{ name: 'Authorization', description: 'Bearer y un token de GitHub (github.com/settings/tokens)', required: true, secret: true }],
    needsEdit: false
  },
  {
    name: 'upstash/context7',
    title: 'Context7',
    description: 'Documentación al día de miles de librerías, para que el código use su versión actual.',
    version: '',
    verified: true,
    repo: 'https://github.com/upstash/context7',
    kind: 'stdio',
    install: { id: 'context7', title: 'Context7', transport: 'stdio', command: 'npx', args: ['-y', '@upstash/context7-mcp'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'cognition/deepwiki',
    title: 'DeepWiki',
    description: 'Preguntas sobre cualquier repositorio público de GitHub, con su documentación generada.',
    version: '',
    verified: true,
    website: 'https://deepwiki.com',
    kind: 'http',
    install: { id: 'deepwiki', title: 'DeepWiki', transport: 'http', url: 'https://mcp.deepwiki.com/mcp' },
    keys: [],
    needsEdit: false
  },
  {
    name: 'modelcontextprotocol/fetch',
    title: 'Fetch',
    description: 'Leer páginas web y convertirlas a texto (necesita uv/uvx en este equipo).',
    version: '',
    verified: true,
    repo: 'https://github.com/modelcontextprotocol/servers',
    kind: 'stdio',
    install: { id: 'fetch', title: 'Fetch', transport: 'stdio', command: 'uvx', args: ['mcp-server-fetch'] },
    keys: [],
    needsEdit: false
  },
  {
    // Colab MCP oficial de Google (15 dic 2026): los agentes usan la GPU de Colab con las unidades del plan de la
    // persona. Solo escritorio (hace de puente con la pestaña de Colab abierta en este equipo): no sale en kywai Cloud.
    // Como todas, se instala sin ningún agente encendido. La pareja es la habilidad de serie «gpu-prestada».
    name: 'googlecolab/colab-mcp',
    title: 'Google Colab',
    description: COLAB_DESCRIPTION,
    version: '',
    verified: true,
    website: 'https://github.com/googlecolab/colab-mcp',
    repo: 'https://github.com/googlecolab/colab-mcp',
    kind: 'stdio',
    install: { id: 'colab', title: 'Google Colab', transport: 'stdio', command: 'uvx', args: ['git+https://github.com/googlecolab/colab-mcp'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'modelcontextprotocol/sequential-thinking',
    title: 'Sequential Thinking',
    description: 'Pensar paso a paso los problemas difíciles, revisando y corrigiendo el razonamiento.',
    version: '',
    verified: true,
    repo: 'https://github.com/modelcontextprotocol/servers',
    kind: 'stdio',
    install: { id: 'sequential-thinking', title: 'Sequential Thinking', transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-sequential-thinking'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'firecrawl/firecrawl-mcp-server',
    title: 'Firecrawl',
    description: 'Leer y rastrear webs enteras, buscar en internet y sacar datos ordenados de cualquier página (pide clave de firecrawl.dev, con capa gratis).',
    version: '',
    verified: true,
    repo: 'https://github.com/firecrawl/firecrawl-mcp-server',
    kind: 'stdio',
    install: { id: 'firecrawl', title: 'Firecrawl', transport: 'stdio', command: 'npx', args: ['-y', 'firecrawl-mcp'], env: { FIRECRAWL_API_KEY: '' } },
    keys: [{ name: 'FIRECRAWL_API_KEY', description: 'Clave de API de Firecrawl (firecrawl.dev/app/api-keys)', required: true, secret: true }],
    needsEdit: false
  },
  {
    name: 'context-dot-dev/blood-browser',
    title: 'Blood Browser',
    description: 'El navegador por defecto de los agentes para webs públicas (MIT): sin ventana, abre webs con JavaScript, las lee en Markdown, saca enlaces, hace capturas, y pulsa y escribe. kywai ya lo trae puesto; añádelo aquí solo si quieres sus herramientas MCP. No abre direcciones de tu red y se presenta con su nombre. Es muy nuevo (fase «pre-alfa», sin auditoría de seguridad). Linux, Mac con chip de Apple y Windows.',
    version: '',
    verified: true,
    website: 'https://bloodbrowser.context.dev',
    repo: 'https://github.com/context-dot-dev/blood-browser',
    kind: 'stdio',
    install: { id: 'blood-browser', title: 'Blood Browser', transport: 'stdio', command: 'blood-browser', args: ['mcp'], env: {} },
    keys: [],
    needsEdit: false
  },
  {
    name: 'h4ckf0r0day/obscura',
    title: 'Obscura',
    description: 'Navegador sin ventana hecho para agentes (Rust, Apache-2.0): abre webs con JavaScript, las lee en Markdown, saca enlaces y datos, rellena formularios y hace capturas y PDF. Gasta unos 35 MB frente a los más de 200 de Chrome; también lo usa Hermes al coordinar. Mac, Linux y Windows. Va sin modo sigilo: úsalo en webs que lo permitan.',
    version: '',
    verified: true,
    website: 'https://github.com/h4ckf0r0day/obscura',
    repo: 'https://github.com/h4ckf0r0day/obscura',
    kind: 'stdio',
    install: { id: 'obscura', title: 'Obscura', transport: 'stdio', command: 'obscura', args: ['mcp'], env: {} },
    keys: [],
    needsEdit: false
  },
  {
    name: 'anomalyco/browse',
    title: 'browse (tu Chrome de verdad)',
    description: 'Deja a los agentes usar TU navegador (Chrome, Edge, Brave, Arc…) con tus pestañas y tus sesiones abiertas: abren pestañas aparte, leen, pulsan, escriben y hacen capturas, y cuando toca algo tuyo (entrar, un código, un pago) te devuelven la pestaña y siguen al pulsar «Continue». También lo usa Hermes al coordinar. MIT, de OpenCode. La primera vez: añade la extensión «browse» de la Chrome Web Store y empareja con «npx -y @opencode/browse pair» (da un código para sus Opciones). Si el navegador está en otro equipo (kywai en el Mac mini), mira el MANUAL.',
    version: '0.1.5',
    verified: true,
    website: 'https://opencode.ai/product/browse',
    repo: 'https://github.com/anomalyco/browse',
    kind: 'stdio',
    install: { id: 'browse', title: 'browse', transport: 'stdio', command: 'npx', args: ['-y', '@opencode/browse@0.1.5', 'mcp'], env: {} },
    keys: [],
    needsEdit: false
  },
  {
    name: 'perplexityai/modelcontextprotocol',
    title: 'Perplexity',
    description: 'Búsquedas e investigación a fondo en internet con fuentes y datos al día (de pago: pide clave de la API de Perplexity).',
    version: '',
    verified: true,
    repo: 'https://github.com/perplexityai/modelcontextprotocol',
    kind: 'stdio',
    install: { id: 'perplexity', title: 'Perplexity', transport: 'stdio', command: 'npx', args: ['-y', '@perplexity-ai/mcp-server'], env: { PERPLEXITY_API_KEY: '' } },
    keys: [{ name: 'PERPLEXITY_API_KEY', description: 'Clave de la API de Perplexity (perplexity.ai/account/api)', required: true, secret: true }],
    needsEdit: false
  },
  {
    name: 'pixellab-code/pixellab-mcp',
    title: 'PixelLab',
    description: 'Pixel art para juegos: personajes en 4 u 8 direcciones, animaciones, tilesets y objetos (servidor remoto oficial de PixelLab; lo usa «/sprite»).',
    version: '',
    verified: true,
    website: 'https://www.pixellab.ai/vibe-coding',
    repo: 'https://github.com/pixellab-code/pixellab-mcp',
    kind: 'http',
    install: { id: 'pixellab', title: 'PixelLab', transport: 'http', url: 'https://api.pixellab.ai/mcp', headers: { Authorization: '' } },
    keys: [{ name: 'Authorization', description: 'Bearer y tu token de PixelLab (pixellab.ai/account)', required: true, secret: true }],
    needsEdit: false
  },
  {
    name: 'PostHog/posthog-mcp',
    title: 'PostHog',
    description: 'La analítica de tu web o app: visitas, embudos, errores y dónde se van los usuarios (servidor remoto oficial de PostHog).',
    version: '',
    verified: true,
    website: 'https://posthog.com/docs/model-context-protocol',
    kind: 'http',
    install: { id: 'posthog', title: 'PostHog', transport: 'http', url: 'https://mcp.posthog.com/mcp', headers: { Authorization: '' } },
    keys: [{ name: 'Authorization', description: 'Bearer y una clave personal de PostHog (Ajustes → Claves de API personales)', required: true, secret: true }],
    needsEdit: false
  },
  {
    name: 'D4Vinci/Scrapling',
    title: 'Scrapling',
    description: 'Leer y rastrear webs difíciles gratis y en este equipo: peticiones que pasan por un navegador normal, páginas con JavaScript y arañas en paralelo (BSD-3, sin clave; para las páginas con navegador, ejecuta una vez «scrapling install»). Respeta las condiciones de cada web.',
    version: '',
    verified: true,
    website: 'https://scrapling.readthedocs.io/en/latest/ai/mcp-server.html',
    repo: 'https://github.com/D4Vinci/Scrapling',
    kind: 'stdio',
    install: { id: 'scrapling', title: 'Scrapling', transport: 'stdio', command: 'uvx', args: ['--from', 'scrapling[ai]', 'scrapling', 'mcp'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'browser-use/browser-use',
    title: 'Browser Use',
    description: 'Un navegador para el agente: el agente escribe Python contra tu Chrome de verdad (con tus sesiones) o, si no hay, uno propio sin ventana, y hace flujos enteros solo: pulsar, rellenar, leer y capturar (MIT, sin clave; versión fija 1.0.8 y sin estadísticas de uso). Para sus navegadores en la nube usa la herramienta browser_login; esos se pagan aparte.',
    version: '1.0.8',
    verified: true,
    website: 'https://docs.browser-use.com/open-source/mcp.md',
    repo: 'https://github.com/browser-use/browser-use',
    kind: 'stdio',
    install: { id: 'browser-use', title: 'Browser Use', transport: 'stdio', command: 'uvx', args: ['--from', 'browser-use==1.0.8', 'browser-use', '--cli-mcp'], env: { ANONYMIZED_TELEMETRY: 'false' } },
    keys: [],
    needsEdit: false
  },
  {
    name: 'rohitg00/agentmemory',
    title: 'agentmemory',
    description: 'Memoria que dura entre tareas y entre agentes: lo que uno aprende (decisiones, errores, cómo se hace algo) lo encuentran después los demás en vez de empezar de cero (Apache-2.0, sin clave, guarda en este equipo; versión fija 0.9.33). Va con sus 17 habilidades «agentmemory».',
    version: '0.9.33',
    verified: true,
    website: 'https://github.com/rohitg00/agentmemory#mcp-server',
    repo: 'https://github.com/rohitg00/agentmemory',
    kind: 'stdio',
    install: { id: 'agentmemory', title: 'agentmemory', transport: 'stdio', command: 'npx', args: ['-y', '@agentmemory/mcp@0.9.33'] },
    keys: [],
    needsEdit: false
  },
  {
    name: 'dgtlmoon/changedetection.io',
    title: 'changedetection.io',
    description: 'Si ya usas changedetection.io (Apache-2.0) para vigilar webs, los agentes leen sus cambios, crean vigilancias nuevas y te las resumen. Sin él, «/vigilar» lo hace con los agentes de kywai.',
    version: '',
    verified: true,
    website: 'https://changedetection.io/MCP',
    repo: 'https://github.com/dgtlmoon/changedetection.io',
    kind: 'http',
    install: { id: 'changedetection', title: 'changedetection.io', transport: 'http', url: 'http://localhost:5000/mcp/v1', headers: { 'x-api-key': '' } },
    keys: [{ name: 'x-api-key', description: 'El token de MCP de tu changedetection.io (Ajustes → API). Cambia la dirección si no está en este equipo', required: true, secret: true }],
    needsEdit: false
  },
  {
    name: 'PaddlePaddle/PaddleOCR',
    title: 'PaddleOCR (leer escaneos)',
    description: 'Saca el texto de fotos, capturas y PDF escaneados (más de 100 idiomas, también tablas) sin internet y sin gastar tokens del agente (Apache-2.0). Opcional: la primera vez descarga cerca de 1 GB.',
    version: '',
    verified: true,
    website: 'https://www.paddleocr.ai/latest/en/version3.x/integrations/mcp_server.html',
    repo: 'https://github.com/PaddlePaddle/PaddleOCR',
    kind: 'stdio',
    install: { id: 'paddleocr', title: 'PaddleOCR', transport: 'stdio', command: 'uvx', args: ['--from', 'paddleocr-mcp[local-cpu]', 'paddleocr_mcp'], env: { PADDLEOCR_MCP_MODEL: 'PP-OCRv5', PADDLEOCR_MCP_PPOCR_SOURCE: 'local' } },
    keys: [],
    needsEdit: false
  },
  {
    name: 'Remocn/remocn',
    title: 'remocn',
    description: 'Busca entre unas 800 piezas de vídeo para Remotion (animaciones, transiciones, fondos), lee cómo se usan y convierte una idea en un guion plano a plano. Gratis y sin clave (MIT). Va con las habilidades «remocn».',
    version: '',
    verified: true,
    website: 'https://remocn.dev/docs/getting-started/mcp-server',
    repo: 'https://github.com/Remocn/remocn',
    kind: 'http',
    install: { id: 'remocn', title: 'remocn', transport: 'http', url: 'https://remocn.dev/mcp' },
    keys: [],
    needsEdit: false
  },
  {
    name: 'google/stitch',
    title: 'Stitch',
    description: 'Diseña pantallas con Google Stitch desde el agente y pásalas a código. Va con las habilidades «Stitch Skills».',
    version: '',
    verified: true,
    website: 'https://stitch.withgoogle.com/docs/mcp/setup/',
    kind: 'http',
    install: { id: 'stitch', title: 'Stitch', transport: 'http', url: 'https://stitch.googleapis.com/mcp', headers: { 'X-Goog-Api-Key': '' } },
    keys: [{ name: 'X-Goog-Api-Key', description: 'Tu clave de Stitch (stitch.withgoogle.com → Ajustes → Clave de API)', required: true, secret: true }],
    needsEdit: false
  }
]

/** Habilidades destacadas (de fuentes conocidas). */
export const FEATURED_SKILLS: Array<SkillCatalogItem & { description: string; url: string; /** Solo las de esta carpeta del repositorio (con skillId vacío). */ folder?: string } & Pick<SkillCopyOptions, 'big' | 'md' | 'extra'>> = [
  { source: 'obra/superpowers', skillId: '', name: 'Superpowers', installs: 0, verified: true, description: 'Planificar, TDD, depurar con método y revisar código (todas sus habilidades).', url: 'https://github.com/obra/superpowers' },
  { source: 'pbakaus/impeccable', skillId: 'impeccable', name: 'Impeccable', installs: 0, verified: true, description: 'Diseño de interfaces que no parecen hechas por IA.', url: 'https://github.com/pbakaus/impeccable' },
  { source: 'DietrichGebert/ponytail', skillId: 'ponytail', name: 'Ponytail', installs: 0, verified: true, description: 'El código mínimo que resuelve la tarea: reutilizar antes que escribir, sin extras que nadie pidió (MIT).', url: 'https://github.com/DietrichGebert/ponytail' },
  { source: 'cloudflare/security-audit-skill', skillId: '', name: 'Auditoría de seguridad', installs: 0, verified: true, description: 'Revisión de seguridad del código antes de publicar (Cloudflare).', url: 'https://github.com/cloudflare/security-audit-skill' },
  { source: 'anthropics/skills', skillId: '', name: 'Skills de Anthropic', installs: 0, verified: true, description: 'PDF, Word, Excel, PowerPoint, diseño, pruebas de webs… (las oficiales de Claude).', url: 'https://github.com/anthropics/skills' },
  { source: 'heygen-com/hyperframes', skillId: '', name: 'HyperFrames', installs: 0, verified: true, description: 'Vídeos a partir de HTML (con el que se hizo la presentación de kywai).', url: 'https://github.com/heygen-com/hyperframes' },
  { source: 'GoogleChrome/modern-web-guidance', skillId: 'modern-web-guidance', name: 'Modern Web Guidance', installs: 0, verified: true, description: 'Lo último de HTML, CSS y JavaScript que recomiendan Chrome, Edge, Firefox y MDN, para que las webs no salgan con código viejo.', url: 'https://github.com/GoogleChrome/modern-web-guidance' },
  { source: 'addyosmani/agent-skills', skillId: '', name: 'Agent Skills (Addy Osmani)', installs: 0, verified: true, description: 'Ingeniería para producción: planificar, ir por partes, probar, revisar, medir y lanzar (todas sus habilidades).', url: 'https://github.com/addyosmani/agent-skills' },
  { source: 'alibaba/open-code-review', skillId: 'open-code-review-delegate', name: 'Open Code Review', installs: 0, verified: true, description: 'Revisión de código a fondo sin saltarse archivos y con la línea exacta, con tu propio agente (sin clave aparte; instala el programa ocr).', url: 'https://github.com/alibaba/open-code-review' },
  { source: 'vercel-labs/agent-browser', skillId: 'agent-browser', name: 'agent-browser', installs: 0, verified: true, description: 'Un Chrome que el agente maneja desde la terminal gastando poco: sirve a cualquier agente, también a Hermes (instala el programa agent-browser).', url: 'https://github.com/vercel-labs/agent-browser' },
  { source: 'google-labs-code/stitch-skills', skillId: '', name: 'Stitch Skills', installs: 0, verified: true, description: 'Diseñar pantallas con Google Stitch y convertirlas en React, shadcn o Remotion (necesita el servidor Stitch de la pestaña MCP).', url: 'https://github.com/google-labs-code/stitch-skills' },
  { source: 'Nutlope/hallmark', skillId: 'hallmark', name: 'Hallmark', installs: 0, verified: true, description: 'Webs y páginas nuevas que parecen diseñadas, no generadas por IA (MIT).', url: 'https://github.com/Nutlope/hallmark' },
  // Solo la ficha: se baja del repositorio oficial cuando la persona la instala. No va en TRUSTED_SKILL_SOURCES para que kywai
  // nunca la instale sola (tiene parte de pago). «big» porque trae más de 40 archivos.
  { source: 'Jakubantalik/transitions.dev', skillId: 'transitions-dev', name: 'transitions.dev', installs: 0, verified: false, big: true, description: 'Transiciones CSS listas para menús, ventanas, listas y avisos, de Jakub Antalik. La parte gratuita se puede usar en productos comerciales; la Pro es de pago y no viene aquí. Se baja de su repositorio oficial: su licencia no deja volver a publicar la colección.', url: 'https://github.com/Jakubantalik/transitions.dev' },
  { source: 'blader/humanizer', skillId: 'humanizer', name: 'Humanizer', installs: 0, verified: true, description: 'Quita a los textos las señales de que los escribió una IA: para publicaciones, correos y guiones (MIT).', url: 'https://github.com/blader/humanizer' },
  { source: 'mvanhorn/last30days-skill', skillId: 'last30days', name: '/last30days', installs: 0, verified: true, description: 'Qué se ha dicho de un tema en los últimos 30 días en Reddit, X, YouTube, TikTok y Hacker News, resumido con fuentes (MIT; pide Python 3.12).', url: 'https://github.com/mvanhorn/last30days-skill' },
  { source: 'Graphify-Labs/graphify', skillId: 'graphify', name: 'Graphify', installs: 0, verified: true, description: 'Convierte un proyecto (código, documentos, PDF) en un mapa que los agentes consultan en vez de leerlo todo: menos tokens en repositorios grandes (Apache-2.0; se instala solo con uv).', url: 'https://github.com/Graphify-Labs/graphify', md: 'graphify/skill.md', extra: { 'graphify/skills/claude/references': 'references' } },
  { source: 'cathrynlavery/diagram-design', skillId: 'diagram-design', name: 'Diagram Design', installs: 0, verified: true, description: 'Diagramas cuidados con los colores de tu marca: arquitectura, flujos, secuencias, líneas de tiempo… 45 tipos (MIT).', url: 'https://github.com/cathrynlavery/diagram-design' },
  { source: 'morluto/rea', skillId: 'reverse-engineer-anything', name: 'REA', installs: 0, verified: true, description: 'Averigua cómo está hecha una función de cualquier app, web o programa, desde lo que se ve hasta el binario (MIT).', url: 'https://github.com/morluto/rea' },
  { source: 'kalil0321/reverse-api-engineer', skillId: 'reverse-api-engineer', name: 'Reverse API Engineer', installs: 0, verified: true, description: 'Convierte una web en una API: graba lo que la web pide por detrás mientras la usas y escribe un programa que lo repite sin navegador (MIT; instala el programa reverse-api-engineer con uv). Úsalo solo con tus propias herramientas o con webs que lo permitan: en LinkedIn, Instagram o Reddit va contra sus normas.', url: 'https://github.com/kalil0321/reverse-api-engineer' },
  { source: 'D4Vinci/Scrapling', skillId: 'scrapling-official', name: 'Scrapling', installs: 0, verified: true, description: 'Cómo leer, rastrear y sacar datos de webs con Scrapling desde la terminal, con ejemplos (BSD-3; va con el servidor Scrapling de la pestaña MCP).', url: 'https://github.com/D4Vinci/Scrapling', md: 'agent-skill/Scrapling-Skill/SKILL.md', extra: { 'agent-skill/Scrapling-Skill/references': 'references', 'agent-skill/Scrapling-Skill/examples': 'examples' } },
  { source: 'rohitg00/agentmemory', skillId: '', name: 'agentmemory', installs: 0, verified: true, description: 'Las 17 habilidades de agentmemory: guardar y recordar lo aprendido, retomar donde lo dejó otro agente y olvidar lo que sobra (Apache-2.0; necesitan el servidor agentmemory de la pestaña MCP).', url: 'https://github.com/rohitg00/agentmemory', folder: 'plugin/skills' },
  { source: 'bangtutorial/bang-motion', skillId: 'bang-motion', name: 'Bang Motion', installs: 0, verified: true, description: 'Motion graphics para vídeo en el navegador: aperturas, promos, tipografía animada y explicaciones en un solo HTML (MIT). Va al estudio de vídeo.', url: 'https://github.com/bangtutorial/bang-motion' },
  { source: 'anthropics/skills', skillId: 'skill-creator', name: 'Skill Creator', installs: 0, verified: true, description: 'Crear y mejorar habilidades con método: descripción que se activa cuando toca, pruebas y medida de si funcionan (Anthropic, Apache-2.0).', url: 'https://github.com/anthropics/skills/tree/main/skills/skill-creator' },
  { source: 'remotion-dev/skills', skillId: '', name: 'Remotion Skills', installs: 0, verified: true, description: 'Las oficiales de Remotion para hacer vídeos con React: crear, subtítulos, mapas, multimedia y render. Van al estudio de vídeo. Remotion es gratis para personas y empresas pequeñas; las grandes pagan licencia.', url: 'https://github.com/remotion-dev/skills', folder: 'skills' },
  { source: 'Remocn/remocn', skillId: 'remocn', name: 'remocn', installs: 0, verified: true, description: 'Unas 800 animaciones, transiciones, fondos y plantillas listas para vídeos de Remotion (MIT). Van al estudio de vídeo; mejor con el servidor remocn de la pestaña MCP.', url: 'https://github.com/Remocn/remocn' }
]

// ---------- Lo que llama la interfaz ----------

export async function mcpCatalog(query: unknown, cursor?: unknown): Promise<{ items: McpCatalogItem[]; next?: string }> {
  const q = typeof query === 'string' ? query.trim() : ''
  if (!q && !cursor) {
    const cloud = process.env.KYWAI_CLOUD === '1'
    return { items: cloud ? FEATURED_MCP.filter((m) => !DESKTOP_ONLY_MCP.includes(m.install?.id ?? '')) : FEATURED_MCP }
  }
  return searchMcpCatalog(q, typeof cursor === 'string' ? cursor : undefined)
}

export async function skillCatalog(query: unknown): Promise<SkillCatalogItem[]> {
  const q = typeof query === 'string' ? query.trim() : ''
  return q ? searchSkillCatalog(q) : FEATURED_SKILLS
}

export function installedSkills(): SkillInfo[] {
  return [
    ...listSkills().map((s) => ({ name: s.name, description: s.description })),
    ...listSkills(videoSkillsDir()).map((s) => ({ name: s.name, description: s.description, video: true }))
  ]
}

/**
 * Las habilidades de vídeo recién instaladas pasan a la carpeta del estudio de vídeo (habilidades/video): las lee el
 * agente que escribe el guion de cada vídeo y no ocupan el encargo de las demás tareas.
 */
export function routeVideoSkills(names: string[]): void {
  const root = skillsDir()
  const vdir = videoSkillsDir()
  if (!root || !vdir) return
  for (const s of listSkills(root)) {
    if (!names.includes(s.name) || !isVideoExtension(s.name, s.description)) continue
    const rel = relative(root, s.file).split(sep)[0]
    const from = safeJoin(root, rel)
    const to = safeJoin(vdir, rel)
    if (!from || !to) continue
    try {
      mkdirSync(vdir, { recursive: true })
      if (existsSync(to)) rmSync(to, { recursive: true, force: true })
      renameSync(from, to)
    } catch {
      /* se queda donde estaba */
    }
  }
}

/**
 * Pasa las recién instaladas por SkillSpector (si está en el equipo): las que no recomienda se borran y la
 * instalación falla con el motivo; las de «con cuidado» se quedan y vuelven como avisos. Con `strict` (instalación
 * automática) solo se queda la que SkillSpector da por segura.
 */
export async function guardInstalledSkills(dir: string, names: string[], strict = false): Promise<string[]> {
  const warnings: string[] = []
  const blocked: string[] = []
  for (const name of names) {
    const abs = safeJoin(dir, name)
    if (!abs || !existsSync(abs)) continue
    const scan = await scanSkillFolder(abs)
    // Estricta (instalación automática, sin que nadie la elija): solo se queda si SkillSpector la revisó y la da por
    // segura. Sin revisar o «con cuidado», se borra y la decides tú en la tarjeta (lección de las 341 skills
    // maliciosas de ClawHub, la tienda de OpenClaw).
    if (strict && scan?.verdict !== 'safe') {
      rmSync(abs, { recursive: true, force: true })
      blocked.push(scan ? cautionMessage(name, scan) : tr('«{name}» no se instaló sola porque no se pudo revisar (falta SkillSpector, en Extensiones).', { name }))
      continue
    }
    if (!scan) continue
    if (scan.verdict === 'block') blocked.push(blockedMessage(name, scan))
    else if (scan.verdict === 'caution') warnings.push(cautionMessage(name, scan))
    if (scan.verdict === 'block') rmSync(abs, { recursive: true, force: true })
  }
  if (blocked.length) throw new Error(blocked.join(' '))
  return warnings
}

type SkillInstallResult = { installed: string[]; skills: SkillInfo[]; warnings?: string[] }

/** Instala una del catálogo (sin carpeta: todas las de su repositorio). Devuelve lo instalado y la lista nueva. */
export async function installCatalogSkill(source: unknown, skillId: unknown, strict = false): Promise<SkillInstallResult> {
  const dir = skillsDir()
  if (!dir) throw new Error(tr('Las habilidades no están disponibles'))
  if (typeof source !== 'string' || typeof skillId !== 'string') throw new Error(tr('Datos no válidos'))
  const featured = FEATURED_SKILLS.find((f) => f.source.toLowerCase() === source.toLowerCase() && f.skillId === skillId)
  const opts: SkillCopyOptions = { big: featured?.big ?? TRUSTED_SKILL_SOURCES.includes(source.toLowerCase()), ...(featured?.md ? { md: featured.md } : {}), ...(featured?.extra ? { extra: featured.extra } : {}) }
  const installed = skillId
    ? await installSkill(dir, source, skillId, opts)
    : await installSkillsFromUrl(dir, `https://github.com/${source}${featured?.folder ? `/tree/HEAD/${featured.folder}` : ''}`)
  const warnings = await guardInstalledSkills(dir, installed, strict)
  routeVideoSkills(installed)
  return { installed, skills: installedSkills(), ...(warnings.length ? { warnings } : {}) }
}

export async function installSkillLink(url: unknown): Promise<SkillInstallResult> {
  const dir = skillsDir()
  if (!dir) throw new Error(tr('Las habilidades no están disponibles'))
  if (typeof url !== 'string') throw new Error(tr('Datos no válidos'))
  const installed = await installSkillsFromUrl(dir, url)
  const warnings = await guardInstalledSkills(dir, installed)
  routeVideoSkills(installed)
  return { installed, skills: installedSkills(), ...(warnings.length ? { warnings } : {}) }
}

export function removeSkill(name: unknown): SkillInfo[] {
  const s = listSkills().find((x) => x.name === name)
  const v = s ? undefined : listSkills(videoSkillsDir()).find((x) => x.name === name)
  if (!s && !v) throw new Error(tr('Esa habilidad ya no está'))
  if (s) removeSkillFiles(skillsDir(), s.file)
  else removeSkillFiles(videoSkillsDir(), v!.file)
  return installedSkills()
}

// ---------- Estrellas de GitHub (la tienda: «Más estrellas») ----------

const STARS_TTL = 12 * 3600_000
const starsCache = new Map<string, { at: number; stars: number | null; pushedAt?: number; topics?: string[] }>()

/**
 * Estrellas de GitHub de unos repositorios (dueño/nombre), para ordenar la tienda por «Más estrellas». Se guardan 12 h
 * en memoria (sin sesión, GitHub deja 60 consultas a la hora). Lo que falla queda sin estrellas, sin error.
 */
/** Lo que la tienda sabe de un repositorio de GitHub: estrellas, último cambio y sus temas (para las categorías). */
export interface RepoInfo {
  stars: number
  pushedAt?: number
  topics?: string[]
}

/** Como repoStars, con la fecha del último cambio y los temas del repositorio (misma caché). */
export async function repoInfo(repos: unknown): Promise<Record<string, RepoInfo>> {
  const stars = await repoStars(repos)
  const out: Record<string, RepoInfo> = {}
  for (const [r, n] of Object.entries(stars)) {
    const c = starsCache.get(r)
    out[r] = { stars: n, ...(c?.pushedAt ? { pushedAt: c.pushedAt } : {}), ...(c?.topics?.length ? { topics: c.topics } : {}) }
  }
  return out
}

export async function repoStars(repos: unknown): Promise<Record<string, number>> {
  const list = [...new Set((Array.isArray(repos) ? repos : []).filter((r): r is string => typeof r === 'string' && REPO_RE.test(r)).map((r) => r.toLowerCase()))].slice(0, 60)
  const now = Date.now()
  const todo = list.filter((r) => (starsCache.get(r)?.at ?? 0) < now - STARS_TTL)
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(
      todo.slice(i, i + 6).map(async (repo) => {
        try {
          const data = (await getJson(`https://api.github.com/repos/${repo}`, 10_000)) as { stargazers_count?: unknown; pushed_at?: unknown; topics?: unknown }
          const pushed = typeof data.pushed_at === 'string' ? Date.parse(data.pushed_at) : NaN
          const topics = Array.isArray(data.topics) ? data.topics.filter((x): x is string => typeof x === 'string').slice(0, 20) : []
          starsCache.set(repo, {
            at: now,
            stars: typeof data.stargazers_count === 'number' ? data.stargazers_count : null,
            ...(Number.isFinite(pushed) ? { pushedAt: pushed } : {}),
            ...(topics.length ? { topics } : {})
          })
        } catch {
          // Límite de GitHub o sin red: se vuelve a probar dentro de un rato, no ahora mismo.
          starsCache.set(repo, { at: now - STARS_TTL + 10 * 60_000, stars: starsCache.get(repo)?.stars ?? null })
        }
      })
    )
  }
  const out: Record<string, number> = {}
  for (const r of list) {
    const s = starsCache.get(r)?.stars
    if (s != null) out[r] = s
  }
  return out
}
