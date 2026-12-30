// Las habilidades de kywai servidas por MCP (extensión «io.modelcontextprotocol/skills», SEP-2640). Claude Code 2.1.332
// las carga como habilidades suyas («ai-cowork:nombre» en el menú «/») sin copiar nada a ~/.claude/skills. Las sigue
// recibiendo también por el encargo, así que un Claude más antiguo o sin la beta trabaja igual.
// Lo que viaja: skills/list y skills/get dan la ficha de cada una (su encabezado y la huella sha256 de cada archivo);
// el contenido va por resources/read, archivo a archivo, con direcciones skill://<nombre>/<archivo>.
// Las órdenes de terminal que una habilidad servida así quiera lanzar al cargarse las para el gancho
// PreSkillShellCommand de kywai (outputSqueeze.ts): pueden venir de una habilidad que se instaló sola.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import type { Skill } from './skills'

/** Solo nombres que valen tal cual en una dirección (el último trozo tiene que ser el «name» del encabezado). */
const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i
/** Archivos de apoyo por habilidad (además del SKILL.md) y su tamaño: el protocolo admite 512 y 16 MiB. */
const MAX_FILES = 32
const MAX_FILE = 1024 * 1024
const MAX_TOTAL = 4 * 1024 * 1024
const MAX_DEPTH = 3

export interface McpSkillResource {
  uri: string
  digest: string
  size: number
}

export interface McpSkillEntry {
  uri: string
  frontmatter: Record<string, string>
  resources: McpSkillResource[]
}

const sha = (b: Buffer): string => `sha256:${createHash('sha256').update(b).digest('hex')}`

/** El SKILL.md tal como se sirve: si no trae encabezado con su nombre, se le pone uno (el cliente lo exige). */
function skillMd(skill: Skill): Buffer | null {
  let text: string
  try {
    text = readFileSync(skill.file, 'utf8')
  } catch {
    return null
  }
  const head = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  const named = head && new RegExp(`^name\\s*:\\s*["']?${skill.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\s*$`, 'm').test(head[1])
  if (named && /^description\s*:/m.test(head[1])) return Buffer.from(text, 'utf8')
  const body = head ? text.slice(head[0].length).replace(/^\r?\n/, '') : text
  const desc = (skill.description || skill.name).replace(/\r?\n/g, ' ').replace(/"/g, "'")
  return Buffer.from(`---\nname: ${skill.name}\ndescription: "${desc}"\n---\n\n${body}`, 'utf8')
}

/** Los archivos de apoyo de una habilidad de carpeta (sin ocultos ni el propio SKILL.md), por ruta relativa. */
function supportFiles(skill: Skill): { rel: string; abs: string; size: number }[] {
  if (basename(skill.file) !== 'SKILL.md') return []
  const root = dirname(skill.file)
  const out: { rel: string; abs: string; size: number }[] = []
  let total = 0
  const walk = (dir: string, depth: number): void => {
    if (depth > MAX_DEPTH || out.length >= MAX_FILES) return
    let names: string[]
    try {
      names = readdirSync(dir).sort()
    } catch {
      return
    }
    for (const n of names) {
      if (out.length >= MAX_FILES) return
      if (n.startsWith('.') || n === 'node_modules' || n === '__pycache__') continue
      const abs = join(dir, n)
      let st
      try {
        st = statSync(abs)
      } catch {
        continue
      }
      if (st.isDirectory()) walk(abs, depth + 1)
      else if (st.isFile() && abs !== skill.file && st.size <= MAX_FILE && total + st.size <= MAX_TOTAL) {
        total += st.size
        out.push({ rel: relative(root, abs).split(sep).join('/'), abs, size: st.size })
      }
    }
  }
  walk(root, 1)
  return out
}

/** El encabezado del SKILL.md servido, solo las líneas «clave: valor» de primer nivel (lo que va en «frontmatter»). */
function headOf(md: Buffer): Record<string, string> {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(md.toString('utf8'))
  const out: Record<string, string> = {}
  if (!m) return out
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z][\w-]*)\s*:\s*(.+)$/.exec(line)
    if (kv) out[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  return out
}

const uriOf = (name: string, rel: string): string => `skill://${name}/${rel.split('/').map(encodeURIComponent).join('/')}`

/** La ficha de una habilidad, o null si no se puede servir (nombre raro o archivo que no se lee). */
export function mcpSkillEntry(skill: Skill): McpSkillEntry | null {
  if (!SLUG_RE.test(skill.name)) return null
  const md = skillMd(skill)
  if (!md) return null
  const resources: McpSkillResource[] = [{ uri: uriOf(skill.name, 'SKILL.md'), digest: sha(md), size: md.length }]
  for (const f of supportFiles(skill)) {
    try {
      const b = readFileSync(f.abs)
      resources.push({ uri: uriOf(skill.name, f.rel), digest: sha(b), size: b.length })
    } catch {
      /* se borró mientras tanto */
    }
  }
  return { uri: resources[0].uri, frontmatter: { ...headOf(md), name: skill.name, description: headOf(md).description || skill.description || skill.name }, resources }
}

/** Todas las que se pueden servir, sin repetir nombre (la primera gana: las tuyas van antes que las del paquete). */
export function mcpSkillList(skills: Skill[]): McpSkillEntry[] {
  const seen = new Set<string>()
  const out: McpSkillEntry[] = []
  for (const s of skills) {
    const k = s.name.toLowerCase()
    if (seen.has(k)) continue
    const e = mcpSkillEntry(s)
    if (!e) continue
    seen.add(k)
    out.push(e)
  }
  return out
}

/** «skill://nombre/ruta» → nombre y ruta relativa (null si no es una dirección de habilidad válida). */
function parseUri(uri: string): { name: string; rel: string } | null {
  const m = /^skill:\/\/([^/]+)\/(.+)$/.exec(uri)
  if (!m) return null
  try {
    const name = decodeURIComponent(m[1])
    const rel = m[2].split('/').map(decodeURIComponent).join('/')
    if (rel.split('/').some((p) => !p || p === '..' || p === '.')) return null
    return { name, rel }
  } catch {
    return null
  }
}

const find = (skills: Skill[], name: string): Skill | undefined => {
  const k = name.toLowerCase()
  return skills.find((s) => s.name.toLowerCase() === k && SLUG_RE.test(s.name))
}

/** skills/get: la ficha por la dirección de su SKILL.md. */
export function mcpSkillGet(skills: Skill[], uri: string): McpSkillEntry | null {
  const p = parseUri(uri)
  if (!p || p.rel !== 'SKILL.md') return null
  const s = find(skills, p.name)
  return s ? mcpSkillEntry(s) : null
}

const MIME: Record<string, string> = { md: 'text/markdown', txt: 'text/plain', json: 'application/json', py: 'text/x-python', js: 'text/javascript', ts: 'text/plain', sh: 'text/x-shellscript', yaml: 'text/yaml', yml: 'text/yaml', html: 'text/html', css: 'text/css', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', pdf: 'application/pdf' }
const TEXT_MIME = /^text\/|json|svg|yaml/

/** resources/read de un archivo de una habilidad (solo los que salen en su ficha: nada fuera de su carpeta). */
export function mcpSkillRead(skills: Skill[], uri: string): { uri: string; mimeType: string; text?: string; blob?: string } | null {
  const p = parseUri(uri)
  if (!p) return null
  const s = find(skills, p.name)
  if (!s) return null
  let data: Buffer | null = null
  if (p.rel === 'SKILL.md') data = skillMd(s)
  else {
    const f = supportFiles(s).find((x) => x.rel === p.rel)
    if (f) {
      try {
        data = readFileSync(f.abs)
      } catch {
        data = null
      }
    }
  }
  if (!data) return null
  const ext = (/\.([a-z0-9]+)$/i.exec(p.rel)?.[1] ?? '').toLowerCase()
  const mimeType = MIME[ext] ?? 'application/octet-stream'
  return TEXT_MIME.test(mimeType) ? { uri, mimeType, text: data.toString('utf8') } : { uri, mimeType, blob: data.toString('base64') }
}
