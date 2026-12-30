// Habilidades compartidas: procedimientos que el equipo reutiliza («cómo publicamos una versión», «nuestro estilo de
// informes»…). Cada una es una carpeta con su SKILL.md (el mismo formato que las skills de Claude: un encabezado con
// name y description, y el procedimiento debajo) dentro de la carpeta «habilidades» de la carpeta de trabajo. Las ven
// todos los agentes, sea cual sea su CLI: el encargo de cada tarea lista su nombre y para qué sirven, y la leen con
// la herramienta «leer_habilidad» de kywai (o abriendo el archivo).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { LearnedSkill } from '@shared/types'
import { isVideoExtension, VIDEO_SKILLS_FOLDER } from '@shared/videoExtensions'
import { seedBuiltinSkills } from './builtinSkills'
import { PACK_NAME, packRoot, packSourceDirs, packVersion } from './skillPack'

export interface Skill {
  name: string
  description: string
  /** Ruta absoluta del SKILL.md (o del .md suelto). */
  file: string
  /** La escribió un agente al terminar una tarea y el usuario aún no la ha confirmado («estado: provisional»). */
  provisional?: boolean
  /** Proyecto donde nació («proyecto: <id>»): mientras es provisional solo la ven los agentes de ese proyecto. */
  projectId?: string
  /** Quién la escribió y en qué tarea («origen: …»), para la pestaña Memoria. */
  origin?: string
  /** Viene del paquete «kywai default skills»: el nombre de su fuente (Superpowers, Impeccable…). */
  pack?: string
}

// Con plugins y catálogos se juntan muchas: se listan todas (hasta 150) con la descripción recortada.
const MAX_SKILLS = 150
const MAX_DESC_IN_PROMPT = 160
const MAX_SKILL_CHARS = 20_000
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u
/** Habilidades completas pegadas en cada encargo: así todos los agentes reciben el mismo texto, lean o no archivos. */
const MAX_FULL_SKILLS = 3
const MAX_FULL_CHARS = 15_000
const MAX_FULL_ONE = 10_000

let root = ''

const README = `# Habilidades compartidas de kywai

Cada habilidad es una carpeta con un archivo SKILL.md (o un .md suelto en esta carpeta):

\`\`\`
---
name: publicar-version
description: Cómo publicamos una versión nueva (cuándo usarla, en una línea).
---

1. Pasos del procedimiento…
\`\`\`

Todos los agentes del equipo ven el nombre y la descripción de cada una en su encargo y la leen cuando la necesitan.
Puedes copiar aquí las skills que ya tengas de Claude (~/.claude/skills): usan el mismo formato.
`

export function initSkills(workspaceRoot: string): void {
  root = join(workspaceRoot, 'habilidades')
  try {
    mkdirSync(root, { recursive: true })
    const readme = join(root, 'LEEME.md')
    if (!existsSync(readme)) writeFileSync(readme, README, 'utf8')
    // Las que trae kywai de serie (una vez; si borras una, no vuelve).
    seedBuiltinSkills(root)
  } catch {
    /* sin carpeta: no hay habilidades */
  }
}

export function skillsDir(): string {
  return root
}

/** Habilidades de vídeo (habilidades/video): solo las ve el agente que escribe el guion de un vídeo. */
export function videoSkillsDir(): string {
  return root ? join(root, VIDEO_SKILLS_FOLDER) : ''
}

/** Encabezado «--- name / description ---» (y lo que añade kywai a las aprendidas: estado, proyecto, origen). */
function frontmatter(text: string): { name?: string; description?: string; estado?: string; proyecto?: string; origen?: string } {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!m) return {}
  const out: Record<string, string> = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(name|description|estado|proyecto|origen)\s*:\s*(.*)$/.exec(line.trim())
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim()
  }
  return out
}

export function listSkills(dir = root): Skill[] {
  if (!dir) return []
  let names: string[]
  try {
    names = readdirSync(dir).sort((a, b) => a.localeCompare(b))
  } catch {
    return []
  }
  const out: Skill[] = []
  for (const n of names) {
    if (out.length >= MAX_SKILLS) break
    if (n.startsWith('.') || /^l[eé]eme\.md$/i.test(n) || /^readme\.md$/i.test(n)) continue
    const abs = join(dir, n)
    let file = ''
    try {
      if (statSync(abs).isDirectory()) file = existsSync(join(abs, 'SKILL.md')) ? join(abs, 'SKILL.md') : ''
      else if (/\.md$/i.test(n)) file = abs
    } catch {
      continue
    }
    if (!file) continue
    let text = ''
    try {
      text = readFileSync(file, 'utf8').slice(0, 4000)
    } catch {
      continue
    }
    const fm = frontmatter(text)
    const name = (fm.name || n.replace(/\.md$/i, '')).slice(0, 64)
    if (!NAME_RE.test(name)) continue
    const description = (fm.description || text.replace(/^---[\s\S]*?---/, '').trim().split(/\r?\n/).find((l) => l.trim()) || '').replace(/^#+\s*/, '').slice(0, 300)
    const provisional = /^provisional$/i.test(fm.estado ?? '')
    out.push({
      name,
      description,
      file,
      ...(provisional ? { provisional: true } : {}),
      ...(fm.proyecto ? { projectId: fm.proyecto } : {}),
      ...(fm.origen ? { origin: fm.origen.slice(0, 200) } : {})
    })
  }
  return out
}

const isVideoSkill = (s: Skill): boolean => isVideoExtension(s.name, s.description)

let packCache: { key: string; at: number; list: Skill[] } | null = null

/**
 * Las habilidades del paquete «kywai default skills» (todas, también las de vídeo), sin las que ya tienes con el
 * mismo nombre fuera de él. Se leen del disco como mucho cada 30 s o cuando el paquete cambia.
 */
export function packSkills(dir = root): Skill[] {
  if (!dir) return []
  const key = `${dir}|${packVersion()}`
  if (packCache && packCache.key === key && Date.now() - packCache.at < 30_000) return packCache.list
  const own = new Set(listSkills(dir).map((s) => s.name.toLowerCase()))
  const seen = new Set<string>()
  const list: Skill[] = []
  for (const { source, dir: d } of packSourceDirs(dir)) {
    for (const sk of listSkills(d)) {
      const k = sk.name.toLowerCase()
      if (own.has(k) || seen.has(k)) continue
      seen.add(k)
      list.push({ ...sk, pack: source.label })
    }
  }
  packCache = { key, at: Date.now(), list }
  return list
}

/** Las del paquete que van a las tareas normales (las de vídeo van al guion de los vídeos). */
function generalPackSkills(dir = root): Skill[] {
  return packSkills(dir).filter((s) => !isVideoSkill(s))
}

/** El texto de una habilidad por su nombre (sin distinguir mayúsculas), o null. */
export function readSkill(name: string, dir = root): { skill: Skill; text: string } | null {
  const key = name.trim().toLowerCase()
  const skill = listSkills(dir).find((s) => s.name.toLowerCase() === key) ?? packSkills(dir).find((s) => s.name.toLowerCase() === key)
  if (!skill) return null
  try {
    const text = readFileSync(skill.file, 'utf8')
    return { skill, text: text.length > MAX_SKILL_CHARS ? `${text.slice(0, MAX_SKILL_CHARS)}\n…(recortada)` : text }
  } catch {
    return null
  }
}

/** Una provisional solo la ven los agentes del proyecto donde nació; confirmada, todos. Sin proyecto, todas. */
export function visibleIn(s: Skill, projectId?: string): boolean {
  return !s.provisional || !projectId || !s.projectId || s.projectId === projectId
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Palabras que no dicen de qué va una habilidad. */
const STOP = new Set(
  'para como cuando donde esta este estos estas esto todo toda todos todas cualquier sobre desde hasta entre tarea tareas usar usa usalo usarla habilidad hacer hace with when that this from into your what usar cada otra otro otros otras sus con los las del una uno unos unas que por mas pero sin tambien'.split(' ')
)

/** Palabras con significado, por su raíz de 6 letras: «publica», «publicar» y «publicamos» cuentan igual. */
function words(text: string): Set<string> {
  return new Set(
    fold(text)
      .split(' ')
      .filter((w) => w.length >= 4 && !STOP.has(w))
      .map((w) => w.slice(0, 6))
  )
}

/**
 * Las habilidades que encajan con una tarea (como mucho 3, de más a menos). Gana la que se nombra tal cual
 * («publicar-version» o «publicar versión»); si no, la que comparte palabras de su nombre y de su
 * descripción con el texto de la tarea.
 */
export function relevantSkills(text: string, projectId?: string, dir = root): Skill[] {
  const folded = ` ${fold(text)} `
  const have = words(text)
  const scored: { s: Skill; score: number }[] = []
  for (const s of [...listSkills(dir), ...generalPackSkills(dir)]) {
    if (!visibleIn(s, projectId)) continue
    const name = fold(s.name)
    let score = name.length >= 4 && folded.includes(` ${name} `) ? 100 : 0
    if (!score) {
      const nameWords = [...words(s.name)]
      const nameHits = nameWords.filter((w) => have.has(w)).length
      const descWords = [...words(s.description)].filter((w) => !nameWords.includes(w))
      const descHits = descWords.filter((w) => have.has(w)).length
      // En un encargo largo, cuatro palabras corrientes coinciden con cualquier ficha («tarea», «datos», «lista»): a un
      // servicio de gastos le llegaba la de las GPU prestadas (29 dic 2026). Tiene que coincidir una buena parte.
      const descOk = descHits >= 4 && descHits * 3 >= Math.min(descWords.length, have.size)
      // Toda la palabra del nombre (si es una) o la mitad (si son varias), más algo de la descripción; o mucha descripción.
      const nameOk = nameWords.length > 0 && nameHits >= Math.max(1, Math.ceil(nameWords.length / 2))
      // Las del paquete (son muchas) solo si su nombre encaja: así no llegan enteras por casualidad.
      // Y entero: «review-contract» llegaba a un servicio de gastos por la palabra «contrato» (29 dic 2026).
      const packOk = nameHits === nameWords.length && descHits >= (nameWords.length > 1 ? 1 : 3)
      if ((nameOk && nameHits + descHits >= 2 && (!s.pack || packOk)) || (descOk && !s.pack)) score = nameHits * 3 + descHits
    }
    if (score) scored.push({ s, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name))
    .slice(0, MAX_FULL_SKILLS)
    .map((x) => x.s)
}

/**
 * Las habilidades que encajan con la tarea, enteras, para pegarlas en el encargo. Así las reciben igual Claude,
 * Codex, Gemini, Copilot, Qwen o Aider, trabajen en la carpeta o en una copia aparte (la carpeta «habilidades»
 * queda fuera de la del proyecto y no todos los CLI pueden o quieren abrirla). `names` dice cuáles recibió.
 */
export function fullSkillSections(text: string, projectId?: string, dir = root): { lines: string[]; names: string[] } {
  const lines: string[] = []
  const names: string[] = []
  let budget = MAX_FULL_CHARS
  for (const s of relevantSkills(text, projectId, dir)) {
    if (budget < 1500) break
    let body = ''
    try {
      body = readFileSync(s.file, 'utf8').replace(/^﻿/, '').trim()
    } catch {
      continue
    }
    const cap = Math.min(MAX_FULL_ONE, budget)
    if (body.length > cap) body = `${body.slice(0, cap)}\n…(recortada: la habilidad completa está en ${s.file})`
    budget -= body.length
    names.push(s.name)
    lines.push('', `### Habilidad «${s.name}»${s.provisional ? ' (provisional: la escribió un agente y el usuario aún no la ha revisado; compruébala antes de fiarte de ella)' : ''}`, body)
  }
  if (!names.length) return { lines: [], names: [] }
  return {
    lines: ['', '## Habilidades del equipo para esta tarea (completas)', 'Estas habilidades encajan con tu tarea. Léelas y síguelas: son lo que el equipo ya sabe hacer y no debes contradecirlo sin motivo.', ...lines],
    names
  }
}

/**
 * El paquete en el encargo, en pocas líneas: una por fuente con de qué va y cuántas trae (no cada habilidad, que
 * serían cientos de líneas en cada tarea). Las que encajan ya van enteras; las demás se buscan y se piden por nombre.
 */
export function packPromptLines(withTool: boolean, dir = root): string[] {
  const list = generalPackSkills(dir)
  if (!list.length) return []
  const groups = new Map<string, number>()
  for (const s of list) groups.set(s.pack!, (groups.get(s.pack!) ?? 0) + 1)
  const whats = new Map(packSourceDirs(dir).map(({ source }) => [source.label, source.what]))
  return [
    '',
    `## Paquete ${PACK_NAME} (${list.length} habilidades ya instaladas)`,
    withTool
      ? 'Más habilidades listas, por temas. Las que encajan con tu tarea ya te llegan enteras arriba. Si te falta una de estos temas, búscala con «leer_habilidad» ({"buscar": "dos o tres palabras"}) y léela por su nombre antes de empezar:'
      : `Más habilidades listas, por temas, en ${packRoot(dir)} (una carpeta por tema, cada habilidad con su SKILL.md). Las que encajan con tu tarea ya te llegan enteras arriba. Si te falta una de estos temas, búscala allí (por ejemplo grep -ril "palabra" en esa carpeta) y léela antes de empezar:`,
    ...[...groups].map(([label, n]) => `- ${label} (${n}): ${whats.get(label) ?? ''}`)
  ]
}

/** Las habilidades (tuyas y del paquete) que mejor encajan con unas palabras, para «leer_habilidad» con «buscar». */
export function searchSkills(query: string, dir = root, limit = 10): Skill[] {
  const have = words(query)
  if (!have.size) return []
  return [...listSkills(dir), ...generalPackSkills(dir)]
    .map((s) => {
      const nameWords = [...words(s.name)]
      const score = nameWords.filter((w) => have.has(w)).length * 3 + [...words(`${s.description} ${s.pack ?? ''}`)].filter((w) => have.has(w)).length
      return { s, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name))
    .slice(0, limit)
    .map((x) => x.s)
}

/** Sección del encargo con las habilidades disponibles (vacía si no hay ninguna). Sin las que ya van completas. */
export function skillPromptLines(withTool: boolean, dir = root, projectId?: string, skip: string[] = []): string[] {
  const list = listSkills(dir).filter((s) => visibleIn(s, projectId) && !skip.includes(s.name))
  const pack = packPromptLines(withTool, dir)
  if (!list.length) return pack
  return [
    '',
    skip.length ? '## Otras habilidades del equipo' : '## Habilidades del equipo',
    `Procedimientos que el equipo ya tiene escritos. Si uno encaja con tu tarea, léelo antes de empezar y síguelo${withTool ? ' (herramienta «leer_habilidad» de ai-cowork, con su nombre)' : ' (abre su archivo)'}:`,
    ...list.map((s) => {
      const d = s.description.length > MAX_DESC_IN_PROMPT ? `${s.description.slice(0, MAX_DESC_IN_PROMPT - 1)}…` : s.description
      return `- ${s.name}${s.provisional ? ' (provisional)' : ''}: ${d || '(sin descripción)'}${withTool ? '' : ` — ${s.file}`}`
    }),
    ...pack
  ]
}

// ---------- Habilidades que aprenden los agentes al terminar una tarea ----------

const NEW_SKILL_HEAD = /^\s{0,3}(?:#{1,4}\s*|\*\*)habilidad nueva\b[^\n]*\n/im

export interface TaskSkill {
  name: string
  description: string
  body: string
}

/** El nombre de una habilidad como carpeta: minúsculas, sin tildes, con guiones. */
export function skillSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/**
 * La sección «## Habilidad nueva» que un agente deja al final de su respuesta (un SKILL.md entero, a veces en un
 * bloque ```markdown). Devuelve la habilidad (o null si no la hay o no vale) y el texto sin esa sección.
 */
export function parseTaskSkill(text: string): { skill: TaskSkill | null; rest: string } {
  const m = NEW_SKILL_HEAD.exec(text ?? '')
  if (!m) return { skill: null, rest: text }
  let rest = text.slice(0, m.index).trimEnd()
  let t = text.slice(m.index + m[0].length).trim()
  // Si dejó «Para la memoria» detrás, eso no es de la habilidad (y sigue en el texto para la memoria).
  const memo = /^\s{0,3}(?:#{1,4}\s*|\*\*)para la memoria\b[\s\S]*$/im.exec(t)
  const after = memo ? memo[0].trim() : ''
  if (memo) t = t.slice(0, memo.index).trim()
  const fence = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```/.exec(t)
  if (fence) t = fence[1].trim()
  if (after) rest = `${rest}\n\n${after}`
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(t)
  if (!fm) return { skill: null, rest }
  const field = (k: string): string => (new RegExp(`^${k}\\s*:\\s*(.+)$`, 'mi').exec(fm[1])?.[1] ?? '').trim().replace(/^["']|["']$/g, '')
  const name = skillSlug(field('name'))
  const description = field('description').replace(/\s+/g, ' ').slice(0, 300)
  const body = fm[2].trim().slice(0, MAX_SKILL_CHARS)
  if (!name || !description || body.length < 80) return { skill: null, rest }
  return { skill: { name, description, body }, rest }
}

/**
 * Guarda la habilidad que aprendió un agente, provisional y solo para su proyecto hasta que el usuario la confirme.
 * Nunca pisa otra: si el nombre ya existe, queda como «<nombre>-mejora» (propuesta de mejora de la que había).
 */
export function saveTaskSkill(skill: TaskSkill, opts: { projectId: string; origin: string }, dir = root): { name: string; file: string; improves?: string } | null {
  if (!dir) return null
  const taken = new Set(listSkills(dir).map((s) => s.name.toLowerCase()))
  const exists = (n: string): boolean => taken.has(n) || existsSync(join(dir, n))
  let name = skill.name
  let improves: string | undefined
  if (exists(name)) {
    improves = skill.name
    name = `${skill.name}-mejora`
    for (let n = 2; exists(name); n++) name = `${skill.name}-mejora-${n}`
  }
  const file = join(dir, name, 'SKILL.md')
  const description = improves ? `Propuesta de mejora de «${improves}»: ${skill.description}` : skill.description
  try {
    mkdirSync(join(dir, name), { recursive: true })
    writeFileSync(
      file,
      `---\nname: ${name}\ndescription: ${description.replace(/\n/g, ' ')}\nestado: provisional\nproyecto: ${opts.projectId}\norigen: ${opts.origin.replace(/\n/g, ' ').slice(0, 200)}\n---\n\n${skill.body}\n`,
      'utf8'
    )
  } catch {
    return null
  }
  return { name, file, ...(improves ? { improves } : {}) }
}

/** Las habilidades que aprendieron los agentes de este proyecto (provisionales y confirmadas), para la pestaña Memoria. */
export function learnedSkills(projectId: string, dir = root): LearnedSkill[] {
  return listSkills(dir)
    .filter((s) => !!s.origin && s.projectId === projectId)
    .map((s) => {
      let text = ''
      let updatedAt = 0
      try {
        text = readFileSync(s.file, 'utf8').replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim().slice(0, MAX_SKILL_CHARS)
        updatedAt = statSync(s.file).mtimeMs
      } catch {
        /* sin texto */
      }
      return { name: s.name, description: s.description, origin: s.origin!, provisional: !!s.provisional, text, updatedAt }
    })
    .sort((a, b) => (a.provisional === b.provisional ? b.updatedAt - a.updatedAt : a.provisional ? -1 : 1))
}

function learned(name: unknown, dir: string): Skill {
  const s = typeof name === 'string' ? listSkills(dir).find((x) => x.name === name && !!x.origin) : undefined
  if (!s) throw new Error('Esa habilidad ya no está')
  return s
}

/** Confirmar una habilidad aprendida: deja de ser provisional y la ven los agentes de todos los proyectos. */
export function confirmLearnedSkill(name: unknown, dir = root): void {
  const s = learned(name, dir)
  const text = readFileSync(s.file, 'utf8')
  // Una propuesta de mejora («<nombre>-mejora») sustituye a la que mejora: la anterior queda en SKILL.anterior.md.
  const target = /^Propuesta de mejora de «([^»]+)»:\s*([\s\S]*)$/.exec(s.description)
  const old = target ? listSkills(dir).find((x) => x.name === target[1] && basename(x.file) === 'SKILL.md' && dirname(dirname(x.file)) === dir) : undefined
  if (target && old && basename(s.file) === 'SKILL.md' && dirname(dirname(s.file)) === dir) {
    const body = text.replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()
    const prev = readFileSync(old.file, 'utf8')
    writeFileSync(join(dirname(old.file), 'SKILL.anterior.md'), prev, 'utf8')
    const keep = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(prev)?.[1] ?? ''
    const extra = keep.split(/\r?\n/).filter((l) => l.trim() && !/^(name|description|estado|proyecto|origen)\s*:/i.test(l))
    writeFileSync(old.file, `---\nname: ${old.name}\ndescription: ${target[2].replace(/\n/g, ' ').trim() || old.description}\n${extra.map((l) => `${l}\n`).join('')}---\n\n${body}\n`, 'utf8')
    rmSync(dirname(s.file), { recursive: true, force: true })
    return
  }
  writeFileSync(s.file, text.replace(/^(﻿?---\r?\n[\s\S]*?)^estado\s*:\s*provisional\s*\r?\n/im, '$1'), 'utf8')
}

/** Borrar una habilidad aprendida (su carpeta entera). Solo las que escribió un agente. */
export function removeLearnedSkill(name: unknown, dir = root): void {
  const s = learned(name, dir)
  const folder = dirname(s.file)
  if (basename(s.file) === 'SKILL.md' && dirname(folder) === dir) rmSync(folder, { recursive: true, force: true })
  else if (dirname(s.file) === dir) rmSync(s.file, { force: true })
  else throw new Error('Datos no válidos')
}
