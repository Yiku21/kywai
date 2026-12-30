// La tienda de kywai (idea de Orca y OpenCognit, 7 dic 2026): habilidades, extensiones MCP y plugins de sus catálogos
// en una sola lista, con estrellas de GitHub, instalaciones y si es oficial. Funciones puras para la interfaz.
import type { McpCatalogItem, PluginCatalogItem, SkillCatalogItem } from '@shared/extensions'

export type StoreKind = 'skill' | 'mcp' | 'plugin'
export type StoreSort = 'featured' | 'stars' | 'installs' | 'recent' | 'name'

export interface StoreItem {
  key: string
  kind: StoreKind
  name: string
  description: string
  /** Dueño del repositorio o autor. */
  author: string
  /** dueño/nombre en GitHub (para las estrellas), en minúsculas. */
  repo?: string
  url?: string
  installs?: number
  stars?: number
  /** Último cambio en su repositorio (GitHub), para «Más recientes». */
  pushedAt?: number
  /** Categoría que trae el catálogo (plugins) y temas de GitHub: ayudan a clasificarlo. */
  tags?: string[]
  verified: boolean
  /** Se instala con un botón (sin claves que rellenar). */
  oneClick: boolean
  skill?: SkillCatalogItem
  mcp?: McpCatalogItem
  plugin?: PluginCatalogItem
}

const GH = /github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?]|$)/i

export function githubRepo(url?: string): string | undefined {
  const m = url ? GH.exec(url) : null
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : undefined
}

export function fromSkill(s: SkillCatalogItem): StoreItem {
  return {
    key: `skill:${s.source}:${s.skillId}`,
    kind: 'skill',
    name: s.name,
    description: s.description ?? '',
    author: s.source.split('/')[0],
    repo: s.source.toLowerCase(),
    url: s.url ?? `https://github.com/${s.source}`,
    installs: s.installs || undefined,
    verified: s.verified,
    oneClick: true,
    skill: s
  }
}

export function fromMcp(m: McpCatalogItem): StoreItem {
  const repo = githubRepo(m.repo) ?? githubRepo(m.website)
  return {
    key: `mcp:${m.name}`,
    kind: 'mcp',
    name: m.title || m.name,
    description: m.description,
    author: repo?.split('/')[0] ?? m.name.split('/')[0],
    repo,
    url: m.repo ?? m.website,
    verified: m.verified,
    oneClick: !!m.install && !m.needsEdit && !m.keys.some((k) => k.required),
    mcp: m
  }
}

export function fromPlugin(p: PluginCatalogItem): StoreItem {
  const repo = p.source?.repo?.toLowerCase() ?? githubRepo(p.homepage)
  return {
    key: `plugin:${p.marketplace}:${p.name}`,
    kind: 'plugin',
    name: p.title || p.name,
    description: p.description,
    author: p.author || p.marketplace.split('/')[0],
    tags: p.category ? [p.category] : undefined,
    repo,
    url: p.homepage ?? (repo ? `https://github.com/${repo}` : undefined),
    verified: p.verified,
    oneClick: !!p.source,
    plugin: p
  }
}

/** Ordena la lista: destacados (oficiales y con más estrellas primero), más estrellas, más instalados o por nombre. */
export function sortStore(items: StoreItem[], sort: StoreSort): StoreItem[] {
  const out = [...items]
  const stars = (i: StoreItem): number => i.stars ?? -1
  const installs = (i: StoreItem): number => i.installs ?? -1
  if (sort === 'name') return out.sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'stars') return out.sort((a, b) => stars(b) - stars(a) || a.name.localeCompare(b.name))
  if (sort === 'recent') return out.sort((a, b) => (b.pushedAt ?? 0) - (a.pushedAt ?? 0) || stars(b) - stars(a))
  if (sort === 'installs') return out.sort((a, b) => installs(b) - installs(a) || stars(b) - stars(a))
  return out.sort((a, b) => Number(b.verified) - Number(a.verified) || stars(b) - stars(a) || installs(b) - installs(a))
}

/** «Destacados»: los dos con más estrellas de cada tipo (como Orca: lo mejor de cada categoría). */
export function featured(items: StoreItem[], perKind = 2): StoreItem[] {
  const out: StoreItem[] = []
  for (const kind of ['skill', 'mcp', 'plugin'] as StoreKind[]) out.push(...sortStore(items.filter((i) => i.kind === kind && i.stars != null), 'stars').slice(0, perKind))
  return out
}

/** Quita repetidos (el mismo elemento puede salir en los destacados y en la búsqueda). */
export function uniqueItems(items: StoreItem[]): StoreItem[] {
  const seen = new Set<string>()
  return items.filter((i) => !seen.has(i.key) && (seen.add(i.key), true))
}

/** «12,3 k» */
export function compactCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)} k` : String(n)
}

/** Las categorías por área de la tienda (7 dic 2026): cada elemento va a todas las que encajan con lo que dice. */
export type StoreCategory =
  | 'ai'
  | 'programming'
  | 'design'
  | 'media'
  | 'marketing'
  | 'sales'
  | 'data'
  | 'docs'
  | 'web'
  | 'security'
  | 'productivity'
  | 'finance'
  | 'legal'

export const CATEGORY_WORDS: Record<StoreCategory, string[]> = {
  ai: ['agent', 'agente', 'llm', 'prompt', 'subagent', 'rag', 'embedding', 'claude', 'openai', 'gemini', 'memory', 'memoria', 'skill creator'],
  programming: ['code', 'coding', 'código', 'codigo', 'programa', 'tdd', 'debug', 'depurar', 'git', 'github', 'test', 'pruebas', 'refactor', 'api', 'typescript', 'javascript', 'python', 'react', 'developer', 'development', 'devops', 'docker', 'kubernetes', 'database', 'sql', 'ingeniería', 'engineering', 'compiler', 'binario', 'cli'],
  design: ['design', 'diseño', 'ui', 'ux', 'figma', 'interfaz', 'interfaces', 'css', 'frontend', 'tipograf', 'typography', 'brand', 'marca'],
  media: ['image', 'imagen', 'video', 'vídeo', 'photo', 'foto', 'ocr', 'audio', 'music', 'música', 'render', 'animation', 'animaci', '3d', 'cad', 'gsap', 'voice', 'voz'],
  marketing: ['marketing', 'seo', 'social', 'campaign', 'campaña', 'content', 'contenido', 'newsletter', 'ads', 'anuncio', 'brand', 'marca', 'email'],
  sales: ['sales', 'ventas', 'crm', 'lead', 'pipeline', 'outreach', 'salesforce', 'hubspot', 'deal'],
  data: ['data', 'datos', 'analytics', 'análisis', 'analysis', 'chart', 'gráfic', 'spreadsheet', 'excel', 'csv', 'dashboard', 'bigquery', 'graph', 'mapa'],
  docs: ['pdf', 'word', 'docx', 'document', 'documento', 'powerpoint', 'pptx', 'presentation', 'presentación', 'notion', 'notes', 'notas', 'markdown', 'escaneo'],
  web: ['browser', 'navegador', 'scraping', 'scrape', 'web', 'fetch', 'playwright', 'crawl', 'rastrear', 'chrome', 'html'],
  security: ['security', 'seguridad', 'security audit', 'vulnerab', 'pentest', 'secret', 'owasp', 'malware'],
  productivity: ['calendar', 'calendario', 'gmail', 'slack', 'task', 'tarea', 'productiv', 'todo', 'planificar', 'plan', 'workflow', 'automat'],
  finance: ['finance', 'finanzas', 'accounting', 'contabilidad', 'invoice', 'factura', 'stripe', 'payment', 'pago', 'tax', 'impuesto', 'equity', 'bank', 'banco'],
  legal: ['legal', 'contract', 'contrato', 'law', 'abogad', 'compliance', 'gdpr', 'license', 'licencia']
}

function matches(text: string, word: string): boolean {
  // Palabras cortas («ui», «api», «3d») solo como palabra entera, para no encontrarlas dentro de otras.
  if (word.length <= 3) return new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(text)
  return text.includes(word)
}

/** Las categorías de un elemento, por su nombre, su descripción, la categoría del catálogo y los temas de GitHub. */
export function categoriesOf(i: Pick<StoreItem, 'name' | 'description' | 'tags'>): StoreCategory[] {
  const text = [i.name, i.description, ...(i.tags ?? [])].join(' ').toLowerCase().replace(/[-_]/g, ' ')
  return (Object.keys(CATEGORY_WORDS) as StoreCategory[]).filter((c) => CATEGORY_WORDS[c].some((w) => matches(text, w)))
}

/** Cuántos hay en cada categoría (solo las que tienen alguno), de la que más tiene a la que menos. */
export function categoryCounts(items: StoreItem[]): Array<{ id: StoreCategory; n: number }> {
  const n = new Map<StoreCategory, number>()
  for (const i of items) for (const c of categoriesOf(i)) n.set(c, (n.get(c) ?? 0) + 1)
  return [...n].map(([id, count]) => ({ id, n: count })).sort((a, b) => b.n - a.n)
}
