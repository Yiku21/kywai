// Apps directas (24 dic 2026: «conectar por web sin usar Composio»): apps con servidor MCP oficial en el que se
// inicia sesión en el navegador. kywai habla con la app sin intermediario, así que no gasta acciones de Composio. Lo que
// no tenga esta vía sigue en Composio. Aquí van el catálogo y los tipos que comparten el motor y la interfaz.

/**
 * Cómo se conecta: «navegador» (kywai se da de alta solo y la persona inicia sesión), «propia» (el servicio no deja que
 * las apps se den de alta solas: hace falta una app creada por la persona) o «clave» (un token de su cuenta).
 */
export type ModoDirecta = 'navegador' | 'propia' | 'clave'

export type CategoriaDirecta = 'documentos' | 'tareas' | 'diseno' | 'ventas' | 'reuniones' | 'pagos' | 'codigo' | 'datos'

export interface AppDirecta {
  slug: string
  name: string
  /** El servidor MCP oficial de la app. */
  url: string
  cat: CategoriaDirecta
  modo: ModoDirecta
  /** La misma app en Composio, para avisar de que hay vía directa. */
  composio?: string[]
  /**
   * Adónde deja volver tras iniciar sesión, si no vale cualquiera: «local», solo a este equipo (en la nube se pega la
   * dirección); «https», solo a una dirección https (solo se conecta en kywai Cloud).
   */
  vuelta?: 'local' | 'https'
  /** Dónde se crea la app o la clave («propia» y «clave»). */
  crear?: string
}

const nav = (slug: string, name: string, url: string, cat: CategoriaDirecta, composio: string[] = [slug], vuelta?: AppDirecta['vuelta']): AppDirecta => ({ slug, name, url, cat, modo: 'navegador', composio, ...(vuelta ? { vuelta } : {}) })
const propia = (slug: string, name: string, url: string, cat: CategoriaDirecta, crear: string, composio: string[] = [slug]): AppDirecta => ({ slug, name, url, cat, modo: 'propia', composio, crear })
const GOOGLE = 'https://console.cloud.google.com/auth/clients'

/**
 * Comprobadas el 24 dic 2026: las de «navegador» publican el alta automática de apps (RFC 7591) en sus metadatos o lo
 * dicen en su documentación (Linear, Supabase, Calendly). Las del segundo bloque, y a dónde deja volver cada una, salen del
 * catálogo de Friday (github.com/splashxmoon/friday-code, MIT, © 2026 Arun Dass), que las prueba contra cada servicio. Quedan
 * fuera, y siguen en Composio, las que solo dejan entrar a apps aprobadas (Figma) y las que van por SSE, el protocolo antiguo.
 */
export const APPS_DIRECTAS: readonly AppDirecta[] = [
  nav('notion', 'Notion', 'https://mcp.notion.com/mcp', 'documentos'),
  nav('airtable', 'Airtable', 'https://mcp.airtable.com/mcp', 'documentos'),
  { slug: 'github', name: 'GitHub', url: 'https://api.githubcopilot.com/mcp/', cat: 'codigo', modo: 'clave', composio: ['github'], crear: 'https://github.com/settings/personal-access-tokens/new' },
  nav('linear', 'Linear', 'https://mcp.linear.app/mcp', 'tareas'),
  nav('atlassian', 'Jira y Confluence', 'https://mcp.atlassian.com/v1/mcp', 'tareas', ['jira', 'confluence']),
  nav('clickup', 'ClickUp', 'https://mcp.clickup.com/mcp', 'tareas'),
  nav('monday', 'monday.com', 'https://mcp.monday.com/mcp', 'tareas'),
  nav('todoist', 'Todoist', 'https://ai.todoist.net/mcp', 'tareas'),
  nav('canva', 'Canva', 'https://mcp.canva.com/mcp', 'diseno'),
  nav('miro', 'Miro', 'https://mcp.miro.com/', 'diseno'),
  nav('webflow', 'Webflow', 'https://mcp.webflow.com/mcp', 'diseno'),
  nav('wix', 'Wix', 'https://mcp.wix.com/mcp', 'diseno'),
  nav('calendly', 'Calendly', 'https://mcp.calendly.com/', 'reuniones', ['calendly'], 'https'),
  nav('fireflies', 'Fireflies', 'https://api.fireflies.ai/mcp', 'reuniones'),
  nav('granola', 'Granola', 'https://mcp.granola.ai/mcp', 'reuniones'),
  nav('intercom', 'Intercom', 'https://mcp.intercom.com/mcp', 'ventas', ['intercom'], 'local'),
  nav('attio', 'Attio', 'https://mcp.attio.com/mcp', 'ventas'),
  nav('close', 'Close', 'https://mcp.close.com/mcp', 'ventas'),
  nav('apollo', 'Apollo', 'https://mcp.apollo.io/mcp', 'ventas'),
  nav('klaviyo', 'Klaviyo', 'https://mcp.klaviyo.com/mcp', 'ventas'),
  nav('zapier', 'Zapier', 'https://mcp.zapier.com/api/v1/connect', 'ventas'),
  nav('stripe', 'Stripe', 'https://mcp.stripe.com/', 'pagos'),
  nav('paypal', 'PayPal', 'https://mcp.paypal.com/mcp', 'pagos'),
  nav('square', 'Square', 'https://mcp.squareup.com/mcp', 'pagos', ['square'], 'local'),
  nav('ramp', 'Ramp', 'https://mcp.ramp.com/mcp', 'pagos'),
  nav('vercel', 'Vercel', 'https://mcp.vercel.com/', 'codigo', ['vercel'], 'local'),
  nav('netlify', 'Netlify', 'https://netlify-mcp.netlify.app/mcp', 'codigo'),
  nav('cloudflare', 'Cloudflare', 'https://bindings.mcp.cloudflare.com/mcp', 'codigo'),
  nav('railway', 'Railway', 'https://mcp.railway.com/', 'codigo'),
  nav('gitlab', 'GitLab', 'https://gitlab.com/api/v4/mcp', 'codigo'),
  nav('sentry', 'Sentry', 'https://mcp.sentry.dev/mcp', 'codigo'),
  nav('jam', 'Jam', 'https://mcp.jam.dev/mcp', 'codigo'),
  nav('huggingface', 'Hugging Face', 'https://huggingface.co/mcp', 'codigo', ['hugging_face', 'huggingface']),
  nav('supabase', 'Supabase', 'https://mcp.supabase.com/mcp', 'datos'),
  nav('neon', 'Neon', 'https://mcp.neon.tech/mcp', 'datos'),
  nav('prisma', 'Prisma', 'https://mcp.prisma.io/mcp', 'datos'),
  nav('posthog', 'PostHog', 'https://mcp.posthog.com/mcp', 'datos'),
  nav('amplitude', 'Amplitude', 'https://mcp.amplitude.com/mcp', 'datos'),
  // Del catálogo de Friday.
  nav('coda', 'Coda', 'https://coda.io/apis/mcp', 'documentos'),
  nav('craft', 'Craft', 'https://mcp.craft.do/my/mcp', 'documentos'),
  nav('jotform', 'Jotform', 'https://mcp.jotform.com/', 'documentos'),
  nav('pandadoc', 'PandaDoc', 'https://mcp.pandadoc.com/v1/mcp', 'documentos'),
  nav('sanity', 'Sanity', 'https://mcp.sanity.io', 'diseno'),
  nav('contentful', 'Contentful', 'https://mcp.contentful.com/mcp', 'diseno'),
  nav('fathom', 'Fathom', 'https://api.fathom.ai/mcp', 'reuniones'),
  nav('otter', 'Otter', 'https://mcp.otter.ai/mcp', 'reuniones'),
  nav('read-ai', 'Read AI', 'https://api.read.ai/mcp', 'reuniones'),
  nav('circleback', 'Circleback', 'https://circleback.ai/api/mcp', 'reuniones'),
  nav('fellow', 'Fellow', 'https://fellow.app/mcp', 'reuniones'),
  nav('make', 'Make', 'https://mcp.make.com', 'ventas'),
  nav('customer-io', 'Customer.io', 'https://mcp.customer.io/mcp', 'ventas'),
  nav('resend', 'Resend', 'https://mcp.resend.com/mcp', 'ventas'),
  nav('ahrefs', 'Ahrefs', 'https://api.ahrefs.com/mcp/mcp', 'ventas'),
  nav('similarweb', 'Similarweb', 'https://mcp.similarweb.com', 'ventas'),
  nav('mercury', 'Mercury', 'https://mcp.mercury.com/mcp', 'pagos'),
  nav('heroku', 'Heroku', 'https://mcp.heroku.com/mcp', 'codigo'),
  nav('postman', 'Postman', 'https://mcp.postman.com/mcp', 'codigo'),
  nav('datadog', 'Datadog', 'https://mcp.datadoghq.com/api/unstable/mcp-server/mcp', 'codigo'),
  nav('sourcegraph', 'Sourcegraph', 'https://sourcegraph.com/.api/mcp', 'codigo'),
  nav('buildkite', 'Buildkite', 'https://mcp.buildkite.com/mcp', 'codigo'),
  nav('replicate', 'Replicate', 'https://mcp.replicate.com/mcp', 'codigo'),
  nav('honeycomb', 'Honeycomb', 'https://mcp.honeycomb.io/mcp', 'codigo'),
  nav('axiom', 'Axiom', 'https://mcp.axiom.co/mcp', 'codigo'),
  nav('better-stack', 'Better Stack', 'https://mcp.betterstack.com', 'codigo'),
  nav('logfire', 'Logfire', 'https://logfire-us.pydantic.dev/mcp', 'codigo'),
  nav('incident-io', 'incident.io', 'https://mcp.incident.io/mcp', 'codigo'),
  nav('rootly', 'Rootly', 'https://mcp.rootly.com/mcp', 'codigo'),
  nav('launchdarkly', 'LaunchDarkly', 'https://mcp.launchdarkly.com/mcp/fm', 'codigo'),
  nav('statsig', 'Statsig', 'https://api.statsig.com/v1/mcp', 'codigo'),
  nav('workos', 'WorkOS', 'https://mcp.workos.com/mcp', 'codigo'),
  nav('stytch', 'Stytch', 'https://mcp.stytch.dev/mcp', 'codigo'),
  nav('port', 'Port', 'https://mcp.port.io/v1', 'codigo'),
  nav('octopus-deploy', 'Octopus Deploy', 'https://mcp.octopus.do/mcp', 'codigo'),
  nav('vanta', 'Vanta', 'https://mcp.vanta.com/mcp', 'codigo'),
  nav('clickhouse', 'ClickHouse', 'https://mcp.clickhouse.cloud/mcp', 'datos'),
  nav('planetscale', 'PlanetScale', 'https://mcp.pscale.dev/mcp/planetscale', 'datos'),
  nav('algolia', 'Algolia', 'https://mcp.algolia.com/mcp', 'datos'),
  nav('mixpanel', 'Mixpanel', 'https://mcp.mixpanel.com/mcp', 'datos'),
  nav('hex', 'Hex', 'https://app.hex.tech/mcp', 'datos'),
  nav('thoughtspot', 'ThoughtSpot', 'https://agent.thoughtspot.app/mcp', 'datos'),
  nav('apify', 'Apify', 'https://mcp.apify.com', 'datos'),
  nav('tavily', 'Tavily', 'https://mcp.tavily.com/mcp', 'datos'),
  nav('mapbox', 'Mapbox', 'https://mcp.mapbox.com/mcp', 'datos'),
  // Hace falta una app propia.
  propia('gmail', 'Gmail', 'https://gmailmcp.googleapis.com/mcp/v1', 'documentos', GOOGLE),
  propia('googlecalendar', 'Google Calendar', 'https://calendarmcp.googleapis.com/mcp/v1', 'reuniones', GOOGLE),
  propia('slack', 'Slack', 'https://mcp.slack.com/mcp', 'reuniones', 'https://api.slack.com/apps'),
  propia('asana', 'Asana', 'https://mcp.asana.com/v2/mcp', 'tareas', 'https://app.asana.com/0/my-apps'),
  propia('hubspot', 'HubSpot', 'https://mcp.hubspot.com/', 'ventas', 'https://app.hubspot.com/l/mcp-auth-apps/'),
  propia('box', 'Box', 'https://mcp.box.com/mcp', 'documentos', 'https://app.box.com/developers/console'),
  propia('pagerduty', 'PagerDuty', 'https://mcp.pagerduty.com/mcp', 'codigo', 'https://developer.pagerduty.com/')
]

export function appDirecta(slug: unknown): AppDirecta | null {
  return APPS_DIRECTAS.find((a) => a.slug === slug) ?? null
}

/** La vía directa de una app de Composio (solo las que se conectan iniciando sesión), o null. */
export function directaDeComposio(slug: string): AppDirecta | null {
  return APPS_DIRECTAS.find((a) => a.modo === 'navegador' && a.composio?.includes(slug)) ?? null
}

export interface DirectaConectada {
  slug: string
  /** active: funciona; broken: hay que volver a conectarla. */
  status: 'active' | 'broken'
  /** Los agentes también pueden crear y enviar (borrar está siempre bloqueado). */
  canAct: boolean
  /** Cuántas herramientas ofrece. */
  tools: number
}

export interface EstadoDirectas {
  connected: DirectaConectada[]
  /** La que espera a que se inicie sesión en el navegador. */
  waiting: { slug: string; url: string } | null
  /** Por qué falló la última conexión (ya traducido). */
  error: string | null
  /** La dirección de vuelta que hay que poner en una app propia. */
  redirect: string
}

export interface DatosDirecta {
  /** App propia. */
  clientId?: string
  clientSecret?: string
  /** Clave de la cuenta. */
  token?: string
}

/** El resultado de conectar: la página donde iniciar sesión, conectada ya (con una clave) o por qué no. */
export type ConectarDirecta = { url: string } | { ok: true } | { error: string }

// ---------- Qué puede hacer cada herramienta ----------

export interface HerramientaMcp {
  name: string
  description?: string
  inputSchema?: Record<string, unknown>
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }
}

const palabras = (name: string): string[] => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
const BORRAR = new Set(['delete', 'remove', 'destroy', 'trash', 'purge', 'erase', 'drop', 'wipe'])
const LEER = new Set(['get', 'list', 'search', 'fetch', 'read', 'find', 'describe', 'retrieve', 'lookup', 'view', 'show', 'count', 'whoami'])

/** Si una herramienta borra, escribe o solo lee. Lo que no se sabe cuenta como escribir. */
export function tipoDeHerramienta(h: Pick<HerramientaMcp, 'name' | 'annotations'>): 'leer' | 'escribir' | 'borrar' {
  const w = palabras(h.name)
  if (w.some((x) => BORRAR.has(x))) return 'borrar'
  if (h.annotations?.readOnlyHint === true) return 'leer'
  if (h.annotations?.readOnlyHint === false || h.annotations?.destructiveHint === true) return 'escribir'
  // Sin anotaciones: su verbo, que suele ir primero o tras el nombre de la app («notion-search», «get_issue»).
  return w.slice(0, 2).some((x) => LEER.has(x)) && !w.some((x) => /^(create|update|send|add|set|write|execute|run|post|edit|move|insert)$/.test(x)) ? 'leer' : 'escribir'
}

/** ¿Los datos llevan una orden de base de datos que borra (DELETE, DROP, TRUNCATE)? */
export function sqlQueBorra(datos: unknown): boolean {
  if (typeof datos === 'string') return /\b(drop\s+(table|database|schema|view|index|column|role|function|policy)|truncate\s|delete\s+from)\b/i.test(datos.replace(/\/\*[\s\S]*?\*\/|--[^\n]*/g, ' '))
  if (Array.isArray(datos)) return datos.some(sqlQueBorra)
  if (datos && typeof datos === 'object')
    return Object.entries(datos).some(([k, v]) => (typeof v === 'string' ? /sql|query|statement|command|migration/i.test(k) && sqlQueBorra(v) : sqlQueBorra(v)))
  return false
}
