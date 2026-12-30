// Ficha de estado de cada proyecto: lo puro (estados, filtros, reglas «no tocar» y el texto de «Continuar»). Sin disco ni
// git: lo que se lee del proyecto está en src/main/projectCard.ts y aquí solo se decide qué significa.

/** Cómo está un proyecto: activo (se toca esta semana), lento (este mes), dormido (más de un mes) o sin decidir (no hay de dónde saberlo). */
export type ProjectStatus = 'active' | 'slow' | 'dormant' | 'undecided'

export const STATUS_ORDER: ProjectStatus[] = ['active', 'slow', 'dormant', 'undecided']

/** Días sin movimiento hasta pasar de activo a lento y de lento a dormido. */
export const ACTIVE_DAYS = 7
export const SLOW_DAYS = 30
const DAY = 86_400_000

/** Una rama con trabajo que nunca llegó a la rama principal. */
export interface CardBranch {
  name: string
  /** Commits que tiene y la principal no. */
  ahead: number
  /** Último commit (ms). */
  lastAt: number
  /** Su último mensaje (recortado). */
  subject: string
  /** Su remoto ya no existe (GitHub lo borra al fusionar): casi seguro que ya se fusionó con «squash». */
  likelyMerged?: boolean
}

/** Una carpeta de trabajo extra del repositorio (git worktree). */
export interface CardFolder {
  path: string
  branch: string | null
  /** Todo lo de su rama ya está en la principal. */
  merged: boolean
  /** Sin cambios sin guardar. */
  clean: boolean
  /** Bloqueada con «git worktree lock»: nunca se ofrece limpiarla. */
  locked?: boolean
}

export interface ProjectCard {
  projectId: string
  name: string
  workDir?: string
  status: ProjectStatus
  /** Último movimiento conocido (ms): el último commit o la última vez que se usó el proyecto. */
  lastActivityAt: number | null
  /** De dónde sale ese movimiento. */
  lastActivityFrom: 'commit' | 'project' | null
  /** La carpeta es un repositorio git que se pudo leer. */
  isGit: boolean
  defaultBranch: string | null
  currentBranch: string | null
  /** Archivos con cambios sin guardar en la carpeta principal. */
  dirtyFiles: number
  /** Ramas con commits que no llegaron a la principal, la más reciente primero. */
  hanging: CardBranch[]
  /** Carpetas de trabajo extra de git. `cleanable` son solo las ya fusionadas, sin cambios y sin bloqueo. */
  folders: CardFolder[]
  cleanable: CardFolder[]
  /** Reglas de «no tocar» sacadas de AGENTS.md / CLAUDE.md / GEMINI.md. */
  rules: string[]
  rulesFrom: string[]
  /** Por qué no hay más datos (sin carpeta, sin git, carpeta que ya no existe…). */
  note?: 'no-folder' | 'missing' | 'no-git'
}

/** Estado según los días sin movimiento. Sin dato: sin decidir. */
export function statusFor(lastActivityAt: number | null, now: number): ProjectStatus {
  if (lastActivityAt == null || !Number.isFinite(lastActivityAt)) return 'undecided'
  const days = Math.max(0, now - lastActivityAt) / DAY
  if (days <= ACTIVE_DAYS) return 'active'
  if (days <= SLOW_DAYS) return 'slow'
  return 'dormant'
}

/** Ramas que de verdad cuentan como «a medias» (las que casi seguro ya se fusionaron no). */
export function openBranches(card: Pick<ProjectCard, 'hanging'>): CardBranch[] {
  return card.hanging.filter((b) => !b.likelyMerged)
}

/** ¿Tiene algo a medias? Ramas sin fusionar o cambios sin guardar. */
export function hasLoose(card: Pick<ProjectCard, 'hanging' | 'dirtyFiles'>): boolean {
  return openBranches(card).length > 0 || card.dirtyFiles > 0
}

export interface CardFilter {
  query: string
  /** Vacío = todos. */
  statuses: ProjectStatus[]
  /** Solo los que tienen algo a medias. */
  onlyLoose?: boolean
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Busca por nombre, ruta, rama o regla y filtra por estado; los más activos primero y, a igual estado, el más reciente. */
export function filterCards(cards: ProjectCard[], f: CardFilter): ProjectCard[] {
  const q = fold(f.query.trim())
  return cards
    .filter((c) => {
      if (f.statuses.length && !f.statuses.includes(c.status)) return false
      if (f.onlyLoose && !hasLoose(c)) return false
      if (!q) return true
      const hay = [c.name, c.workDir ?? '', c.currentBranch ?? '', ...c.hanging.map((b) => b.name), ...c.rules].map(fold)
      return hay.some((h) => h.includes(q))
    })
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0) || a.name.localeCompare(b.name))
}

/** Cuántos proyectos hay de cada estado (para los botones de filtro). */
export function countByStatus(cards: ProjectCard[]): Record<ProjectStatus, number> {
  const out: Record<ProjectStatus, number> = { active: 0, slow: 0, dormant: 0, undecided: 0 }
  for (const c of cards) out[c.status]++
  return out
}

// ---------- Reglas de «no tocar» ----------

const RULE_WORDS = /\b(nunca|jam[aá]s|no\s+(?:toques|toc(?:ar|ar[aá]s)|borres|borrar|subas|subir|uses|usar|cambies|cambiar|edites|editar|hagas|renombres|escribas|pongas|reinicies|despliegues|fusiones|empujes|pushees|modifiques|desactives)|prohibido|evita|sin\s+permiso|never|do not|don'?t|must not|forbidden|avoid)\b/i
const MAX_RULES = 6
const MAX_RULE_CHARS = 220

/** Una línea que parece un secreto (llave, token, contraseña, código de acceso, IP): no se enseña nunca. */
export function looksSecret(line: string): boolean {
  return (
    /\b(sk|pk|ghp|gho|github_pat|xox[abp]|AKIA|AIza|ya29|eyJ)[-_A-Za-z0-9]{16,}/.test(line) ||
    /[?&]t=[A-Za-z0-9_-]{8,}/.test(line) ||
    /\b(password|passwd|contrase[nñ]a|secret|token|api[_ -]?key|clave)\s*[:=]\s*\S{6,}/i.test(line) ||
    /\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(line) ||
    /[A-Za-z0-9+/_-]{40,}/.test(line)
  )
}

/** Quita el adorno de markdown (viñetas, negritas, enlaces) para que la regla se lea sola. */
function plain(line: string): string {
  return line
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Las reglas de «no tocar» de un AGENTS.md o CLAUDE.md: solo viñetas o frases que dicen «nunca», «no …», «prohibido»…
 * Sin bloques de código, sin títulos y sin nada que parezca un secreto. Pocas y cortas: es una ficha, no el archivo.
 */
export function extractRules(markdown: string): string[] {
  const out: string[] = []
  let fence = false
  for (const raw of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(raw)) {
      fence = !fence
      continue
    }
    if (fence || /^\s*#/.test(raw) || /^\s*\|/.test(raw)) continue
    const line = plain(raw)
    if (line.length < 12 || !RULE_WORDS.test(line) || looksSecret(line)) continue
    const text = line.length > MAX_RULE_CHARS ? `${line.slice(0, MAX_RULE_CHARS - 1).trimEnd()}…` : line
    if (out.some((r) => r.toLowerCase() === text.toLowerCase())) continue
    out.push(text)
    if (out.length >= MAX_RULES) break
  }
  return out
}

// ---------- «Continuar» ----------

type Tr = (key: string, vars?: Record<string, string | number>) => string

/** Hace cuánto, en palabras cortas (ya traducidas por `tr`). */
export function agoText(at: number | null, now: number, tr: Tr): string {
  if (at == null) return tr('sin movimiento conocido')
  const days = Math.floor(Math.max(0, now - at) / DAY)
  if (days < 1) return tr('hoy')
  if (days === 1) return tr('ayer')
  if (days < 60) return tr('hace {n} días', { n: days })
  return tr('hace {n} meses', { n: Math.round(days / 30) })
}

export function statusLabel(s: ProjectStatus, tr: Tr): string {
  return s === 'active' ? tr('Activo') : s === 'slow' ? tr('Lento') : s === 'dormant' ? tr('Dormido') : tr('Sin decidir')
}

/**
 * El mensaje con el que se abre un chat nuevo en el proyecto: dónde se quedó, lo que está a medias y las reglas que no
 * se tocan. Queda escrito en el cuadro, sin enviar: quien lo abre lo lee y lo manda (o lo cambia).
 */
export function continueText(card: ProjectCard, now: number, tr: Tr): string {
  const lines: string[] = [tr('Quiero seguir con «{name}».', { name: card.name }), '']
  lines.push(tr('Dónde se quedó: {status}, último movimiento {ago}.', { status: statusLabel(card.status, tr).toLowerCase(), ago: agoText(card.lastActivityAt, now, tr) }))
  if (card.currentBranch) lines.push(tr('Rama de la carpeta: {branch}.', { branch: card.currentBranch }))
  const open = openBranches(card)
  if (open.length) {
    lines.push(tr('Trabajo sin fusionar:'))
    for (const b of open.slice(0, 5)) lines.push(`- ${tr('{name}: {n} commits, el último {ago} («{subject}»)', { name: b.name, n: b.ahead, ago: agoText(b.lastAt, now, tr), subject: b.subject })}`)
  }
  if (card.dirtyFiles > 0) lines.push(tr('Hay {n} archivos con cambios sin guardar en la carpeta.', { n: card.dirtyFiles }))
  if (card.rules.length) {
    lines.push('', tr('Reglas del proyecto que no se tocan:'))
    for (const r of card.rules) lines.push(`- ${r}`)
  }
  lines.push('', tr('Antes de tocar nada, mira el estado con git y dime por dónde seguirías. No borres ni cambies carpetas sin preguntarme.'))
  return lines.join('\n')
}
