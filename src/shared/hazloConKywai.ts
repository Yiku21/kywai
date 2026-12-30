// «Hazlo con kywai»: apps de pago que un equipo de agentes puede construir en tu equipo para que dejes de pagarlas.
// Los datos (hazloConKywai.json: 156 apps con veredicto «sí», su precio, qué construye, qué pierdes y el encargo
// completo) vienen de Can I Vibecode It (https://canivibecodeit.com, licencia MIT, © 2026 Rob Hallam), sacados de su
// repositorio (commit en el propio JSON). Se ponen al día volviendo a generar el JSON; el código no cambia.

export type BuildTime = 'sitting' | 'weekend' | 'days'

export interface BuildApp {
  slug: string
  name: string
  domain: string
  category: string
  /** Una línea: qué es la app (en inglés, como en la fuente). */
  tagline: string
  /** Lo que cuesta al mes, en dólares (null si varía). */
  price: number | null
  time: BuildTime
  /** Qué hace la versión propia (en inglés). */
  builds: string
  needs: string[]
  lose: string[]
  /** El encargo completo para los agentes (en inglés). */
  prompt: string
}

export interface BuildData {
  source: string
  license: string
  commit: string
  apps: BuildApp[]
}

/** Nombre de cada categoría en español (las que no estén salen tal cual). */
export const BUILD_CATEGORIES: Record<string, string> = {
  'ai-writing': 'Escritura con IA',
  analytics: 'Analítica',
  'audio-video': 'Audio y vídeo',
  automation: 'Automatización',
  bookmarks: 'Marcadores',
  career: 'Trabajo y CV',
  cron: 'Tareas programadas',
  design: 'Diseño',
  'dev-tools': 'Programación',
  diagrams: 'Diagramas',
  documents: 'Documentos',
  'finance-accounting': 'Facturas y contabilidad',
  forms: 'Formularios',
  home: 'Casa',
  'link-in-bio': 'Enlace en la bio',
  'meeting-notes': 'Notas de reuniones',
  newsletter: 'Boletines',
  'notes-knowledge': 'Notas',
  'personal-finance': 'Finanzas personales',
  'photo-editing': 'Fotos',
  podcasting: 'Pódcast',
  presentations: 'Presentaciones',
  'productivity-utilities': 'Utilidades',
  publishing: 'Publicar',
  'qr-codes': 'Códigos QR',
  'read-it-later': 'Leer después',
  reading: 'Lectura',
  'rss-research': 'RSS e investigación',
  'sales-outreach': 'Ventas',
  scheduling: 'Citas y agenda',
  'screen-recording': 'Grabar pantalla',
  screenshots: 'Capturas',
  security: 'Seguridad',
  'seo-marketing': 'SEO y marketing',
  'social-media': 'Redes sociales',
  tasks: 'Tareas',
  testimonials: 'Testimonios',
  'time-tracking': 'Control de horas',
  uptime: 'Webs caídas',
  'user-research': 'Investigación de usuarios',
  'voice-dictation': 'Dictado',
  waitlists: 'Listas de espera',
  'website-builder': 'Webs',
  wellness: 'Bienestar',
  whiteboard: 'Pizarras',
  'writing-assistant': 'Ayuda para escribir'
}

export const BUILD_TIME: Record<BuildTime, string> = {
  sitting: 'Una sentada',
  weekend: 'Un fin de semana',
  days: 'Varios días'
}

const fold = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Busca por nombre, web, categoría (también en español) o lo que hace; «cat» filtra por categoría. */
export function findApps(apps: BuildApp[], query: string, cat = ''): BuildApp[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return apps.filter((a) => {
    if (cat && a.category !== cat) return false
    if (!words.length) return true
    const text = fold([a.name, a.domain, a.category, BUILD_CATEGORIES[a.category] ?? '', a.tagline, a.builds].join(' '))
    return words.every((w) => text.includes(w))
  })
}

/** Lo que ahorras al año si dejas de pagarlas (las de precio conocido). */
export function yearlySaving(apps: BuildApp[]): number {
  return Math.round(apps.reduce((sum, a) => sum + (a.price ?? 0), 0) * 12)
}

/** El encargo que se manda al equipo: en tu idioma, en su propia carpeta y con el encargo original detrás. */
export function buildPrompt(a: BuildApp): string {
  const folder = a.slug.replace(/[^a-z0-9-]/g, '') || 'mi-app'
  return [
    `Hazme mi propia versión de ${a.name}${a.domain ? ` (${a.domain})` : ''} para dejar de pagarla, en la carpeta «${folder}» de este proyecto.`,
    'Sigue el encargo de abajo (de canivibecodeit.com, en inglés). Háblame en mi idioma y, al terminar, dime en pocas líneas cómo abrirla y usarla, qué claves o cuentas hacen falta y qué no hace que la de pago sí.',
    '',
    a.prompt
  ].join('\n')
}
