// «Webs como API» (solo kywai Cloud, 1.38.0): lectura rápida de webs que no tienen API (vuelos, valoraciones, menciones,
// precios…) con API Anything (https://github.com/goodnight000/api-anything, licencia MIT, © 2026 Tianjun Zheng). Los
// agentes llaman a una operación de solo lectura y reciben JSON, sin conducir un navegador. Aquí va lo que comparten el
// motor (src/main/webApi.ts) y la interfaz (Ajustes → Conectores): qué webs hay, su semáforo y lo que guarda cada cuenta.
//
// El semáforo es de kywai, no de API Anything, y no sustituye a leer las condiciones de cada web:
// - verde: datos abiertos o públicos. Se encienden al aceptar el aviso.
// - ámbar: webs comerciales o de contenido, cuyas condiciones suelen limitar el acceso automático. Se encienden una a una.
// - rojo: redes sociales, buscadores y tiendas con anti-bots, o webs que piden tu sesión. kywai no las ofrece nunca.

export type WebApiLevel = 'verde' | 'ambar'

/** Las webs que kywai ofrece (todas de API Anything, ya incluidas en su paquete). */
export const WEBAPI_VERDES = [
  'wikipedia', 'wikidata', 'arxiv', 'hacker-news', 'github', 'pypi', 'crates', 'huggingface', 'musicbrainz', 'openlibrary', 'openstreetmap', 'ecb',
  'usgs-earthquakes', 'weathergov', 'federalregister', 'clinicaltrials', 'nasa-images', 'mdn', 'ietf', 'bluesky', 'mastodon', 'archive', 'courtlistener'
] as const

export const WEBAPI_AMBARES = [
  'google-flights', 'booking', 'airbnb', 'ikea', 'nike', 'steam', 'goodreads', 'imdb', 'rottentomatoes', 'metacritic', 'tmdb', 'justwatch', 'youtube',
  'spotify', 'appstore', 'google-play', 'eventbrite', 'bbc', 'guardian', 'cnn', 'allrecipes', 'coursera', 'tradingview', 'yahoo-finance'
] as const

/** Las que kywai no ofrece nunca, aunque API Anything las traiga (se enseñan en la lista, apagadas y sin interruptor). */
export const WEBAPI_ROJAS = [
  'linkedin', 'instagram', 'tiktok', 'x', 'reddit', 'pinterest', 'amazon', 'bing', 'google-maps', 'netflix', 'disneyplus', 'ticketmaster'
] as const

/** El paquete de API Anything que usa kywai (versión exacta, MIT). */
export const WEBAPI_PACKAGE = 'api-anything@0.5.0'
export const WEBAPI_REPO = 'https://github.com/goodnight000/api-anything'

/** Llamadas por día y por cuenta (la IP del servidor la comparten todos los espacios: mejor no abusar de ninguna web). */
export const WEBAPI_DAILY_CAP = 300

export function webApiLevelOf(site: string): WebApiLevel | 'rojo' | null {
  if ((WEBAPI_VERDES as readonly string[]).includes(site)) return 'verde'
  if ((WEBAPI_AMBARES as readonly string[]).includes(site)) return 'ambar'
  if ((WEBAPI_ROJAS as readonly string[]).includes(site)) return 'rojo'
  return null
}

/** Una web que la persona enseñó a kywai con «Mis webs» (1.39.0). Se llama `mia-<servidor>`. */
export interface WebApiOwn {
  sitio: string
  host: string
  /** La dirección con {algo} que se aprendió. */
  plantilla: string
  encendida: boolean
  creada: string
  /** El valor real con el que se aprendió (para el botón «Probar»). */
  ejemplo?: Record<string, string>
  /** Los campos que se quedan de lo que devuelve la web (vacío o sin poner: todos). */
  campos?: string[]
}

/** Lo que guarda cada cuenta: si aceptó el aviso, qué webs de la lista encendió y las suyas. */
export interface WebApiSettings {
  aceptado: boolean
  sitios: string[]
  propias: WebApiOwn[]
}

/** Lo que enseña la interfaz. */
export interface WebApiStatus extends WebApiSettings {
  /** Solo kywai Cloud: en otra instalación no hay nada que enseñar. */
  cloud: boolean
  /** Llamadas de hoy y el tope diario. */
  usoHoy: number
  tope: number
  /** ¿Hay un Chromium en este espacio para aprender webs nuevas? */
  navegador: boolean
  /** Webs aprendidas hoy y su tope. */
  aprendidasHoy: number
  topeAprender: number
  /** Una web que se está aprendiendo ahora mismo. */
  aprendiendo?: { host: string; desde: string }
  /** Cómo acabó la última vez que se aprendió una (solo hasta que se reinicie el programa). */
  ultimo?: WebApiLearnResult
}

export interface WebApiLearnResult {
  ok: boolean
  host: string
  /** Lo que se le dice a la persona. */
  texto: string
  /** Un trozo de lo que devolvió la lectura de prueba. */
  muestra?: string
  sitio?: string
  /** Lo que dijo el motor, tal cual, por si la persona quiere enseñárselo a alguien (solo si falló). */
  detalle?: string
  /** Lo que devolvió la lectura de prueba, legible: los campos, las primeras filas y cuántas hay. */
  campos?: string[]
  filas?: Array<Record<string, string>>
  total?: number
}

/** Lo que devuelve el botón «Probar» de una web enseñada. */
export interface WebApiTryResult {
  ok: boolean
  texto: string
  campos?: string[]
  filas?: Array<Record<string, string>>
  total?: number
}

/** Lo que pide la persona al enseñar una web: la dirección con {algo} y tres valores de ejemplo para cada {algo}. */
export interface WebApiLearnInput {
  plantilla: string
  /** nombre del {algo} → tres valores distintos */
  ejemplos: Record<string, string[]>
}

/** Webs enseñadas por la persona: un máximo para que la lista y la carpeta no crezcan sin fin. */
export const WEBAPI_OWN_MAX = 20
/** Webs nuevas que se aprenden al día y por cuenta (cada una abre un navegador unos segundos). */
export const WEBAPI_LEARN_DAILY_CAP = 8

/** Solo webs verdes o ámbar que existen, sin repetir y en el orden de la lista. */
export function cleanWebApiSites(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  const asked = new Set(list.filter((x): x is string => typeof x === 'string'))
  return [...WEBAPI_VERDES, ...WEBAPI_AMBARES].filter((s) => asked.has(s))
}

/** ¿Puede un agente llamar a esta web ahora? Aceptado el aviso y encendida por la persona (de la lista o suya). */
export function webApiAllows(cfg: WebApiSettings, site: string): boolean {
  return cfg.aceptado && (cfg.sitios.includes(site) || cfg.propias.some((p) => p.sitio === site && p.encendida))
}

// --- «Mis webs»: enseñar una web nueva (solo kywai Cloud, 1.39.0) -------------------------------------------------------

/** Webs que kywai no enseña ni ofrece nunca, aunque la persona pegue su dirección: las rojas, la familia Meta, los chats web y kywai. */
const BLOCKED_HOSTS: RegExp[] = [
  /(^|\.)(linkedin|instagram|tiktok|reddit|pinterest|bing|netflix|disneyplus|facebook|fb|whatsapp|threads|snapchat|discord|messenger|twitter|x)\.[a-z.]+$/,
  /(^|\.)amazon\.[a-z.]+$/,
  /(^|\.)ticketmaster\.[a-z.]+$/,
  // Google entero: buscador, Maps, Gemini, cuentas… (YouTube y sus datos abiertos siguen en la lista de webs).
  /(^|\.)google\.[a-z.]+$/,
  /(^|\.)(googleapis|gstatic|googleusercontent|goo\.gl)\.com$/,
  /(^|\.)(openai|chatgpt|anthropic|claude|deepseek|qwen|kimi|moonshot|mistral|z)\.(com|ai|org)$/,
  /(^|\.)kywai\.(app|com|dev|io)$/
]

/** Lo que pesa el nombre de una web enseñada: `mia-` y el servidor sin puntos. */
export function ownSiteName(host: string): string {
  const slug = host
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `mia-${slug || 'web'}`
}

const PRIVATE_SUFFIXES = ['.local', '.localhost', '.internal', '.localdomain', '.lan', '.home', '.corp', '.intranet', '.private', '.test', '.invalid', '.example']

/** ¿Es un nombre de servidor de internet público (no una IP, ni uno de la red de casa, ni de uno de los bloqueados)? */
export function webApiHostOk(host: string): boolean {
  const h = host.toLowerCase()
  if (h.length < 4 || h.length > 253 || !h.includes('.')) return false
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h)) return false
  if (/^[0-9.]+$/.test(h)) return false
  if (/\.[0-9]+$/.test(h)) return false
  if (PRIVATE_SUFFIXES.some((x) => h.endsWith(x))) return false
  return !BLOCKED_HOSTS.some((r) => r.test(h))
}

/** ¿Es una dirección IP de internet público? (No loopback, privada, de enlace local, CGNAT, multicast ni reservada.) */
export function isPublicIp(ip: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    if ([a, b, Number(v4[3]), Number(v4[4])].some((n) => n > 255)) return false
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && (b === 168 || b === 0)) return false
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false
    if (a === 203 && b === 0) return false
    return true
  }
  const v6 = ip.toLowerCase()
  if (!v6.includes(':')) return false
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6)
  if (mapped) return isPublicIp(mapped[1])
  if (v6 === '::' || v6 === '::1' || v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb')) return false
  if (v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('ff') || v6.startsWith('2001:db8')) return false
  return true
}

export interface OwnTrigger {
  host: string
  sitio: string
  /** Los {algo} de la dirección, en orden y sin repetir. */
  params: string[]
}

/** Comprueba la dirección con {algo} que pegó la persona. */
export function parseOwnTrigger(plantilla: unknown): OwnTrigger | string {
  if (typeof plantilla !== 'string') return 'Pega la dirección de la página.'
  const t = plantilla.trim()
  if (t.length < 12 || t.length > 300) return 'La dirección es muy corta o muy larga.'
  if (/[\s\u0000-\u001f]/.test(t)) return 'La dirección no puede llevar espacios.'
  const names = [...t.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1])
  if (names.some((n) => !/^[a-z][a-z0-9_]{0,19}$/.test(n))) return 'Cada nombre entre llaves se escribe en minúsculas y sin espacios, por ejemplo {busqueda}.'
  const params = [...new Set(names)]
  if (params.length < 1) return 'Pon entre llaves la parte de la dirección que cambia, por ejemplo https://web.com/buscar?q={busqueda}.'
  if (params.length > 2) return 'Como mucho dos partes que cambian por dirección.'
  if (!/^https:\/\//i.test(t)) return 'Solo se aprenden páginas con https://.'
  const authority = t.slice(8).split(/[/?#]/)[0] ?? ''
  if (authority.includes('{') || authority.includes('}')) return 'Lo que cambia tiene que estar en la ruta o después del ?, no en el nombre del servidor.'
  if (authority.includes('@')) return 'La dirección no puede llevar usuario ni contraseña.'
  if (authority.includes(':')) return 'La dirección no puede llevar un puerto.'
  let url: URL
  try {
    url = new URL(t.replace(/\{[^{}]*\}/g, 'x'))
  } catch {
    return 'Esa dirección no se entiende.'
  }
  const host = url.hostname.toLowerCase()
  if (!webApiHostOk(host)) return 'kywai no aprende esa web: es de una red social, un buscador, un chat, una tienda con defensas anti-bots o no es una web pública.'
  return { host, sitio: ownSiteName(host), params }
}

/** Comprueba los tres valores de ejemplo de cada {algo}. Devuelve el texto de un error, o undefined si está bien. */
export function checkOwnExamples(params: string[], ejemplos: unknown): string | undefined {
  if (!ejemplos || typeof ejemplos !== 'object') return 'Faltan los ejemplos.'
  const e = ejemplos as Record<string, unknown>
  for (const p of params) {
    const v = e[p]
    if (!Array.isArray(v) || v.length !== 3 || v.some((x) => typeof x !== 'string')) return `Pon tres ejemplos distintos para {${p}}.`
    const vals = (v as string[]).map((x) => x.trim())
    if (vals.some((x) => x.length < 1 || x.length > 60 || /[\u0000-\u001f]/.test(x))) return `Los ejemplos de {${p}} tienen de 1 a 60 caracteres.`
    if (new Set(vals.map((x) => x.toLowerCase())).size !== 3) return `Los tres ejemplos de {${p}} tienen que ser distintos.`
  }
  return undefined
}

// --- Asistente de «Mis webs» (1.121.0): pegar la página como se ve en el navegador y tocar lo que cambia ----------------

export interface OwnCandidate {
  /** `q:rust` o `ruta:github.com`: para pintar y comparar. */
  id: string
  /** Cómo se lo enseñamos a la persona: «q = rust» o «la última parte de la dirección = github.com». */
  etiqueta: string
  param: string
  valor: string
  /** La dirección con {param} en lugar del valor, lista para `parseOwnTrigger`. */
  plantilla: string
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v.replace(/\+/g, ' '))
  } catch {
    return v
  }
}

function paramName(k: string, taken: Set<string>): string {
  let n = k.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '')
  if (!/^[a-z]/.test(n)) n = `v${n}`
  n = n.slice(0, 20)
  let out = n
  for (let i = 2; taken.has(out); i++) out = `${n.slice(0, 17)}${i}`
  taken.add(out)
  return out
}

/**
 * La persona pega una página tal como la ve en el navegador (con un ejemplo real: una búsqueda, un código, un nombre).
 * Devuelve las partes que podrían ser «lo que cambia», o el texto de por qué no vale. Nada de llaves ni de plantillas.
 */
export function ownCandidates(pasted: unknown): OwnCandidate[] | string {
  if (typeof pasted !== 'string') return 'Pega la dirección de la página.'
  const raw = pasted.trim().replace(/#.*$/, '')
  if (raw.length < 12 || raw.length > 300) return 'La dirección es muy corta o muy larga.'
  if (/[\s\u0000-\u001f{}]/.test(raw)) return 'Pega la dirección tal cual la ves en el navegador, sin espacios.'
  if (!/^https:\/\//i.test(raw)) return 'Solo se aprenden páginas con https://.'
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return 'Esa dirección no se entiende.'
  }
  if (url.username || url.password) return 'La dirección no puede llevar usuario ni contraseña.'
  if (url.port) return 'La dirección no puede llevar un puerto.'
  if (!webApiHostOk(url.hostname.toLowerCase())) return 'kywai no aprende esa web: es de una red social, un buscador, un chat, una tienda con defensas anti-bots o no es una web pública.'

  const qi = raw.indexOf('?')
  const pathPart = qi === -1 ? raw : raw.slice(0, qi)
  const queryPart = qi === -1 ? '' : raw.slice(qi + 1)
  const taken = new Set<string>()
  const out: OwnCandidate[] = []

  const pairs = queryPart ? queryPart.split('&') : []
  pairs.forEach((pair, i) => {
    const eq = pair.indexOf('=')
    if (eq < 1) return
    const k = safeDecode(pair.slice(0, eq))
    const rawVal = pair.slice(eq + 1)
    const valor = safeDecode(rawVal).trim()
    if (!valor || valor.length > 60 || /[\u0000-\u001f]/.test(valor)) return
    const param = paramName(k, taken)
    const newPairs = pairs.map((x, j) => (j === i ? `${pair.slice(0, eq + 1)}{${param}}` : x))
    out.push({ id: `q:${k}`, etiqueta: `${k} = ${valor}`, param, valor, plantilla: `${pathPart}?${newPairs.join('&')}` })
  })

  const afterHost = pathPart.slice(8 + url.host.length)
  const segs = afterHost.split('/').filter(Boolean)
  const last = segs[segs.length - 1]
  // Con una consulta (?q=…), una última parte como «search» o «buscar» es el nombre de la página, no lo que cambia.
  const endpoint = out.length > 0 && /^(search|buscar|busqueda|find|results?|resultados?|query|list|lista|s|api|index)$/i.test(last ?? '')
  if (last && !endpoint && segs.length >= 1 && last.length <= 60 && !/\.(html?|php|aspx?|xml|json|txt|pdf)$/i.test(last)) {
    const valor = safeDecode(last).trim()
    if (valor && !/[\u0000-\u001f]/.test(valor)) {
      const param = paramName('valor', taken)
      const head = pathPart.slice(0, pathPart.length - last.length - (pathPart.endsWith('/') ? 1 : 0))
      const tail = pathPart.endsWith('/') ? '/' : ''
      const plantilla = `${head}{${param}}${tail}${queryPart ? `?${queryPart}` : ''}`
      out.push({ id: `ruta:${valor}`, etiqueta: `la última parte de la dirección = ${valor}`, param, valor, plantilla })
    }
  }
  // El más probable primero (el que la persona casi siempre querrá): «q», «query», «name»… antes que «page» u «order».
  const likely = /^(q|query|search|s|term|terms|keyword|keywords|text|name|id|domain|user|username|ticker|symbol|slug|city|title|valor)$/
  const unlikely = /^(page|p|order|sort|what|lang|limit|offset|per_page|size|type)$/
  const score = (c: OwnCandidate): number => (likely.test(c.param) && !c.id.startsWith('ruta:') ? 0 : c.id.startsWith('ruta:') ? 2 : unlikely.test(c.param) ? 3 : 1)
  const valid = out
    .filter((c) => typeof parseOwnTrigger(c.plantilla) !== 'string')
    .map((c, i) => ({ c, i }))
    .sort((a, b) => score(a.c) - score(b.c) || a.i - b.i)
    .map((x) => x.c)
    .slice(0, 6)
  if (valid.length === 0) {
    return 'En esa página no veo nada que cambie (una búsqueda, un código, un nombre). kywai aprende páginas donde tú eliges un valor, por ejemplo https://web.com/buscar?q=zapatos. Para una página fija, pídele a tu agente que la lea.'
  }
  return valid
}

/** Los motores de API Anything hablan en inglés: aquí se pasan a un texto que dice qué probar. */
export function explainLearnError(raw: string): string {
  const r = raw.toLowerCase()
  if (/challenge|cloudflare|captcha|blocked|bot detection|anti-?bot|access denied|forbidden|\b403\b/.test(r)) return 'Esa web tiene defensas anti-bots y no deja leerla de forma automática. kywai no intenta saltárselas.'
  if (/no request in run/.test(r)) return 'Esa página no entrega los datos al abrirla: puede que salgan con un clic, que pidan iniciar sesión o que los ejemplos no den resultados. Prueba con otros valores o con otra página.'
  if (/args is empty|no example|missing arg/.test(r)) return 'Faltan los valores de ejemplo.'
  if (/timeout|timed out|sigkill|killed/.test(r)) return 'La página tardó demasiado en cargar. Prueba otra vez en un rato.'
  if (/login|sign.?in|signed in|session|cookie/.test(r)) return 'Esa página pide iniciar sesión: kywai solo lee páginas públicas, sin tu cuenta.'
  if (/rate.?limit|429|too many/.test(r)) return 'La web dijo que ya se le pidieron demasiadas cosas. Espera un rato y prueba otra vez.'
  if (/not found|\b404\b/.test(r)) return 'Esa página no existe (error 404). Revisa la dirección y el ejemplo.'
  return 'No pude aprender esa página. Prueba con una dirección cuya página muestre los datos al abrirla y con ejemplos que den resultados distintos.'
}

const PREVIEW_ROWS = 3
const PREVIEW_CELL = 80

/** Los campos y las primeras filas de lo que devolvió una lectura, para enseñarlo sin JSON. */
export function readablePreview(data: unknown): { campos: string[]; filas: Array<Record<string, string>>; total: number } {
  const rows: unknown[] = Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : []
  const objs = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r))
  const campos: string[] = []
  for (const o of objs.slice(0, 20)) for (const k of Object.keys(o)) if (!campos.includes(k) && campos.length < 30) campos.push(k)
  const cell = (v: unknown): string => {
    const t = typeof v === 'string' ? v : v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    const one = t.replace(/\s+/g, ' ').trim()
    return one.length > PREVIEW_CELL ? `${one.slice(0, PREVIEW_CELL - 1)}…` : one
  }
  const filas = objs.slice(0, PREVIEW_ROWS).map((o) => Object.fromEntries(campos.map((k) => [k, cell(o[k])])))
  return { campos, filas, total: objs.length }
}

/** Deja solo campos con forma de nombre (para guardarlos como filtro de una web enseñada). */
export function cleanWebApiFields(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  const out: string[] = []
  for (const x of list) if (typeof x === 'string' && x.length >= 1 && x.length <= 40 && !/[\u0000-\u001f]/.test(x) && !out.includes(x) && out.length < 30) out.push(x)
  return out
}
