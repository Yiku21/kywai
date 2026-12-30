// «Investigación» de una web (30 dic 2026: pegó la dirección de un producto y kywai solo aceptaba código): baja la
// página y las de su misma web, limpias, a archivos .md. A partir de ahí se explica igual que un código, con sus citas.
import { mkdirSync, promises as fsp } from 'node:fs'
import { dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import { fetchText, publicUrl } from '../agents/localTools'
import { cleanOrRender } from '../cleanPage'
import { SALTAR } from './leerCodigo'

export const MAX_PAGINAS_WEB = 30
const A_LA_VEZ = 4
/** Pasado este tiempo se explica con lo que ya se ha leído. */
const TIEMPO_MS = 3 * 60_000
const MAX_LETRAS = 200_000
/** Los párrafos salen en una sola línea; partidos, la cita señala la frase y no se cortan al dárselos al agente. */
const ANCHO = 100

export interface WebLeida {
  /** De qué dirección salió cada archivo. */
  direcciones: Record<string, string>
  /** La web tiene más páginas de las que se han leído. */
  mas: boolean
}
export type Bajar = (url: URL, signal: AbortSignal) => Promise<{ text: string; type: string; url?: string }>

/** La dirección de una web pública, escrita con o sin «https://»; null si no lo es. */
export function webDe(valor: string): { url: string; nombre: string } | null {
  const x = valor.trim()
  if (/\s/.test(x) || !(/^https?:\/\//i.test(x) || /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(:\d+)?([/?#]|$)/u.test(x))) return null
  try {
    const u = publicUrl(/^https?:\/\//i.test(x) ? x : `https://${x}`)
    if (u.username || u.password || !u.hostname.includes('.')) return null
    u.hash = ''
    return { url: u.href, nombre: `${casa(u)}${u.pathname.replace(/\/+$/, '')}`.slice(0, 120) }
  } catch {
    return null
  }
}

const casa = (u: URL): string => u.host.replace(/^www\./, '')
const legible = (x: string): string => {
  try {
    return decodeURIComponent(x)
  } catch {
    return x
  }
}
/** Misma página aunque cambien «www.», la barra final o lo de detrás de «?». */
const clave = (u: URL): string => `${casa(u)}${u.pathname.replace(/\/(index\.html?)?$/, '')}`

/** El archivo donde se guarda una página: su camino en la web, sin nada que moleste a Windows ni al lector de código. */
export function archivoDe(u: URL, usados: Set<string>): string {
  const partes = u.pathname.split('/').filter(Boolean).map((p) => {
    const x = legible(p).replace(/\.html?$/i, '').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 60) || 'pagina'
    return SALTAR.has(x) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x) ? `${x}_` : x
  })
  const base = partes.slice(-6).join('/') || 'inicio'
  let r = `${base}.md`
  for (let n = 2; usados.has(r.toLowerCase()); n++) r = `${base}-${n}.md`
  usados.add(r.toLowerCase())
  return r
}

/** Lo que el robots.txt de la web pide no recorrer a los programas («User-agent: *»). Gana la regla más larga. */
export function permitido(robots: string): (camino: string) => boolean {
  const reglas: { re: RegExp; largo: number; si: boolean }[] = []
  let mio = false
  let enReglas = false
  for (const l of robots.split(/\r?\n/)) {
    const m = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(l)
    if (!m) continue
    const campo = m[1].toLowerCase()
    const valor = m[2].trim()
    if (campo === 'user-agent') {
      if (enReglas) mio = false
      enReglas = false
      mio ||= valor === '*'
    } else if (campo === 'allow' || campo === 'disallow') {
      enReglas = true
      if (!mio || !valor || valor.length > 200) continue
      const fin = valor.endsWith('$')
      // Los asteriscos seguidos valen por uno: así una regla rara no puede eternizar la búsqueda.
      const re = valor.replace(/\$$/, '').split(/\*+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).slice(0, 6).join('.*')
      reglas.push({ re: new RegExp(`^${re}${fin ? '$' : ''}`), largo: valor.length, si: campo === 'allow' })
    }
  }
  return (camino) => {
    let mejor: { largo: number; si: boolean } | undefined
    for (const r of reglas) if ((!mejor || r.largo > mejor.largo || (r.largo === mejor.largo && r.si)) && r.re.test(camino)) mejor = r
    return mejor?.si ?? true
  }
}

const NO_ES_PAGINA = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|m?js|json|xml|rss|atom|pdf|zip|gz|tgz|dmg|exe|msi|deb|rpm|apk|mp[34]|webm|mov|wav|woff2?|ttf|csv|xlsx?|docx?|pptx?)$/i
/** Páginas que no explican nada de la web. */
const RELLENO = /\/(login|log-in|signin|sign-in|signup|sign-up|register|logout|cart|checkout|account|search|cdn-cgi|wp-admin|wp-login\.php|wp-json|feed|tag|tags|author)(\/|$)/i

/** Noticias y versiones: cuentan poco de qué es la web y son cientos. Unas pocas de cada sitio, y al final. */
const NOTICIAS = /\/(blog|news|noticias|posts?|articles?|changelog|releases?|archives?|versions?|press|events?)\/./i
const POCAS = 3
const IDIOMA = /^\/(ar|bn|ca|cs|da|de|el|en|es|fa|fi|fr|he|hi|hu|it|ja|ko|nl|no|pl|pt|ro|ru|sv|th|tr|uk|vi|zh)(-[a-z]{2,4})?(?=\/|$)/i
const idiomaDe = (u: URL): string => IDIOMA.exec(u.pathname)?.[0].toLowerCase() ?? ''

function enlaces(html: string, base: URL): URL[] {
  return [...html.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)].flatMap((m) => {
    try {
      const u = new URL((m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, '&').trim(), base)
      return /^https?:$/.test(u.protocol) ? [u] : []
    } catch {
      return []
    }
  })
}

/** Parte los párrafos largos por palabras; el código de dentro (```) se queda como está. */
export function partir(texto: string): string {
  let codigo = false
  return texto
    .split('\n')
    .flatMap((l) => {
      if (/^\s*(```|~~~)/.test(l)) codigo = !codigo
      if (codigo || l.length <= ANCHO) return [l]
      const out: string[] = []
      let x = ''
      for (const p of l.split(' ')) {
        if (x && x.length + p.length + 1 > ANCHO) {
          out.push(x)
          x = p
        } else x = x ? `${x} ${p}` : p
      }
      return [...out, x]
    })
    .join('\n')
}

/**
 * Lee la web y la deja en `destino`. Con la portada se lee la web entera; con una dirección de dentro, esa página y las que
 * cuelgan de ella. No sale de esa web ni entra donde su robots.txt pide que no se entre.
 */
export async function leerWeb(valor: string, destino: string, signal: AbortSignal, bajar: Bajar = fetchText): Promise<WebLeida> {
  const tiempo = AbortSignal.any([signal, AbortSignal.timeout(TIEMPO_MS)])
  const primera = new URL(valor)
  let casaDe = casa(primera)
  const entera = !primera.pathname.replace(/\/(index\.html?)?$/, '')
  let debajo = primera.pathname.replace(/\/+$/, '')
  const direcciones: Record<string, string> = {}
  const usados = new Set<string>()
  const textos = new Set<string>()
  const vistas = new Set([clave(primera)])
  const cola: { u: URL; nota: number }[] = []
  const noticias = new Map<string, number>()
  let idioma = ''
  let dejadas = false
  let puede: (camino: string) => boolean = () => true

  /** `lejos`: de menos a más importante, quién la nombra: la portada (0), otra página (1) o solo el mapa de la web (2). */
  const apuntar = (us: readonly URL[], lejos: number): void => {
    for (const u of us) {
      if (casa(u) !== casaDe || vistas.has(clave(u)) || cola.length >= 500) continue
      if (NO_ES_PAGINA.test(u.pathname) || RELLENO.test(u.pathname)) continue
      if (!entera && !u.pathname.startsWith(`${debajo}/`)) continue
      if (!puede(u.pathname)) continue
      vistas.add(clave(u))
      const suyo = idiomaDe(u)
      // La misma página en otro idioma no cuenta nada nuevo.
      if (entera && idioma && suyo && suyo !== idioma) continue
      const noticia = entera && NOTICIAS.test(u.pathname)
      if (noticia) {
        const sitio = u.pathname.slice(0, u.pathname.search(NOTICIAS) + 1) + NOTICIAS.exec(u.pathname)![1]
        noticias.set(sitio, (noticias.get(sitio) ?? 0) + 1)
        if (noticias.get(sitio)! > POCAS) {
          dejadas = true
          continue
        }
      }
      u.hash = ''
      u.search = ''
      cola.push({ u, nota: lejos * 2 + u.pathname.split('/').filter(Boolean).length + (noticia ? 50 : 0) + (suyo !== idioma ? 100 : 0) })
    }
  }
  const leer = async (u: URL, esPrimera = false): Promise<void> => {
    const { text, type, url } = await bajar(u, tiempo)
    const real = new URL(url || u.href)
    if (esPrimera) {
      // «ejemplo.com» puede llevar a «ejemplo.org» o a «/es»: la web es donde se acaba.
      casaDe = casa(real)
      debajo = real.pathname.replace(/\/+$/, '')
      idioma = idiomaDe(real)
      vistas.add(clave(real))
    } else {
      if (casa(real) !== casaDe || RELLENO.test(real.pathname) || !puede(real.pathname)) return
      if (clave(real) !== clave(u)) {
        if (vistas.has(clave(real))) return
        vistas.add(clave(real))
      }
    }
    let titulo = ''
    let texto = ''
    if (/html/i.test(type) || (!type && /<html\b/i.test(text))) {
      const p = await cleanOrRender(text, real.href, tiempo)
      titulo = p?.title ?? ''
      texto = p?.markdown ?? ''
      apuntar(enlaces(text, real), esPrimera ? 0 : 1)
      // Una web hecha con JavaScript no trae sus enlaces en el HTML, pero sí en lo que se dibujó.
      if (p) apuntar([...p.markdown.matchAll(/\]\((https?:\/\/[^\s)]+|\/[^\s)]*)/g)].flatMap((m) => (URL.canParse(m[1], real) ? [new URL(m[1], real)] : [])), esPrimera ? 0 : 1)
    } else if (/^text\/|json|markdown/i.test(type)) texto = text
    texto = partir(texto.replace(/\0/g, '').slice(0, MAX_LETRAS)).trim()
    // Muchas webs contestan lo mismo a cualquier dirección: con una basta.
    if (!texto || textos.has(texto) || signal.aborted) return
    textos.add(texto)
    const ruta = archivoDe(real, usados)
    const abs = join(destino, ruta)
    mkdirSync(dirname(abs), { recursive: true })
    await fsp.writeFile(abs, `# ${titulo.replace(/\s+/g, ' ') || real.href}\n${real.href}\n\n${texto}\n`, 'utf8')
    direcciones[ruta] = real.href
  }

  mkdirSync(destino, { recursive: true })
  try {
    await leer(primera, true)
  } catch (e) {
    if (signal.aborted) return { direcciones, mas: false }
    throw new Error(tr('No se pudo abrir esa web ({error}). Comprueba la dirección; si pide iniciar sesión, kywai no puede leerla.', { error: e instanceof Error ? e.message : String(e) }))
  }
  const deLaCasa = async (camino: string): Promise<string> => {
    const r = await bajar(new URL(camino, `${primera.protocol}//${casaDe}`), tiempo).catch(() => null)
    return r && !/html/i.test(r.type) ? r.text : ''
  }
  const [robots, mapa] = await Promise.all([deLaCasa('/robots.txt'), deLaCasa('/sitemap.xml')])
  puede = permitido(robots)
  // Lo que se apuntó antes de leer el robots.txt también pasa por él.
  cola.splice(0, cola.length, ...cola.filter(({ u }) => puede(u.pathname)))
  apuntar([...mapa.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].slice(0, 2000).flatMap((m) => (URL.canParse(m[1]) ? [new URL(m[1])] : [])), 2)

  let pedidas = 1
  const uno = async (): Promise<void> => {
    while (!tiempo.aborted && pedidas < MAX_PAGINAS_WEB) {
      // Primero lo que enseña la portada y lo que está más arriba en la web.
      const mejor = cola.reduce((m, x, i) => (x.nota < cola[m].nota ? i : m), 0)
      const [x] = cola.splice(mejor, 1)
      if (!x) return
      pedidas++
      // Una página suelta que falla no estropea las demás.
      await leer(x.u).catch(() => undefined)
    }
  }
  // Por tandas: una página puede traer enlaces cuando las demás ya habían acabado.
  while (cola.length && !tiempo.aborted && pedidas < MAX_PAGINAS_WEB) await Promise.all(Array.from({ length: A_LA_VEZ }, uno))
  if (!Object.keys(direcciones).length && !signal.aborted) throw new Error(tr('Esa web no enseña texto que se pueda leer: quizá pide iniciar sesión.'))
  return { direcciones, mas: dejadas || cola.length > 0 }
}
