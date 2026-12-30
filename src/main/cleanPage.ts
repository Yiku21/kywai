// «Leer página limpia»: de una web, solo lo que importa (el artículo, la documentación, la ficha), en Markdown, sin
// menús, cabeceras, pies, anuncios ni comentarios. Lo hace Defuddle (kepano/defuddle, MIT, el de Obsidian Web
// Clipper) sobre un DOM de linkedom, sin navegador: funciona igual en el escritorio y en kywai cloud.
//
// Lo usan la herramienta «leer_pagina» de los agentes y del coordinador (coworkMcp.ts) y «fetch_url» de los
// modelos locales (agents/localTools.ts). Gasta muchos menos tokens que el HTML o el texto plano de la página entera.
//
// Defuddle y linkedom (con su lector de fórmulas y de CSS) pesan unos 2 MB: se cargan la primera vez que se limpia una
// página, no al arrancar el motor (están en su propio archivo de out/main/chunks).
import { fetchText, publicUrl, UA } from './agents/localTools'
import { renderBlood } from './blood'
import { renderPage } from './obscura'

type Readers = { parseHTML: typeof import('linkedom').parseHTML; Defuddle: typeof import('defuddle/node').Defuddle }
let readers: Promise<Readers> | null = null

function loadReaders(): Promise<Readers> {
  readers ??= Promise.all([import('linkedom'), import('defuddle/node')]).then(([l, d]) => ({ parseHTML: l.parseHTML, Defuddle: d.Defuddle }))
  // Si no cargan (no debería pasar), la próxima página lo vuelve a intentar.
  readers.catch(() => (readers = null))
  return readers
}

export interface CleanPage {
  url: string
  title: string
  /** Autor, web y fecha si la página los dice. */
  byline: string
  markdown: string
  words: number
}

/** Lo más que se devuelve de una página (unas 10 000 palabras); lo demás se corta y se avisa. */
export const MAX_PAGE_CHARS = 60_000

/** HTML → contenido limpio en Markdown. null si Defuddle no encuentra nada (la página es solo JavaScript, por ejemplo). */
export async function cleanHtml(html: string, url: string): Promise<CleanPage | null> {
  try {
    const { parseHTML, Defuddle } = await loadReaders()
    const { document } = parseHTML(html)
    const r = await Defuddle(document as unknown as Parameters<typeof Defuddle>[0], url, { markdown: true })
    const markdown = (r.content || '').trim()
    if (!markdown) return null
    const byline = [r.author, r.site, r.published ? r.published.slice(0, 10) : ''].filter((v) => v && v.trim()).join(' · ')
    return { url, title: (r.title || '').trim(), byline, markdown, words: r.wordCount || markdown.split(/\s+/).length }
  } catch (e) {
    console.warn('[cowork] Defuddle no pudo con la página', url, e)
    return null
  }
}

/** Menos palabras que estas en una página con JavaScript: seguramente es solo el armazón («Cargando…»). */
const FEW_WORDS = 40

/**
 * Limpia la página y, si sale vacía o casi y lleva JavaScript, la abre con Blood Browser (blood.ts) y, si sigue casi vacía,
 * con Obscura (obscura.ts). Se queda con lo que tenga más texto. Solo se llama con páginas que la web ya entregó: si la web nos rechaza, no se insiste con el navegador.
 */
export async function cleanOrRender(html: string, url: string, signal?: AbortSignal, renders = [renderBlood, renderPage]): Promise<CleanPage | null> {
  let page = await cleanHtml(html, url)
  if ((page && page.words >= FEW_WORDS) || !/<script\b/i.test(html)) return page
  for (const render of renders) {
    if (signal?.aborted) break
    const drawn = await render(url, UA, signal)
    const full = drawn ? await cleanHtml(drawn, url) : null
    if (full && full.words > (page?.words ?? 0)) page = full
    if (page && page.words >= FEW_WORDS) break
  }
  return page
}

/** Baja una web pública (nada de direcciones locales ni privadas) y la deja limpia, lista para el agente. */
export async function readCleanPage(rawUrl: string, signal: AbortSignal = new AbortController().signal): Promise<string> {
  const url = publicUrl(rawUrl.trim())
  const { text, type } = await fetchText(url, signal)
  if (!/html/i.test(type)) return `${url.href}\n\n${clipPage(text)}`
  const page = await cleanOrRender(text, url.href, signal)
  if (!page) {
    return `${url.href}\n\nNo encontré contenido en esta página: seguramente se dibuja con JavaScript. Ábrela con el navegador (navegador_ir y navegador_leer) si lo tienes.`
  }
  const head = [`# ${page.title || url.href}`, page.byline, url.href, `${page.words} palabras`].filter(Boolean).join('\n')
  const hint = hasAgentSearch(text) ? `\n\n${SEARCH_HINT}` : ''
  return `${head}\n\n${clipPage(page.markdown)}${hint}`
}

// Buscador para agentes de una web (Cloudflare «Search for Agents», 25 nov 2026; vigía ronda 7): la web publica
// GET /.well-known/search?q=… y devuelve en Markdown los trozos que responden, con su origen y su puntuación, sin
// generar respuesta. Así el agente no lee páginas enteras para encontrar una cosa: gasta muchos menos tokens.
export const AGENT_SEARCH_PATH = '/.well-known/search'
const SEARCH_HINT = 'Esta web tiene buscador para agentes: para encontrar algo dentro de ella, llama a leer_pagina con «buscar».'

/** ¿Anuncia la página su buscador para agentes? (Cloudflare pone `<meta name="agent:endpoint" …/.well-known/search…>`.) */
export function hasAgentSearch(html: string): boolean {
  return [...html.slice(0, 200_000).matchAll(/<meta\b[^>]*>/gi)].some((m) => /agent:endpoint/i.test(m[0]) && /\/\.well-known\/search/i.test(m[0]))
}

/**
 * Busca `query` con el buscador para agentes de la web de `rawUrl`. null si la web no lo tiene (no contesta, o contesta
 * con HTML: muchas webs devuelven su página de inicio para cualquier dirección).
 */
export async function searchSite(rawUrl: string, query: string, signal: AbortSignal = new AbortController().signal): Promise<string | null> {
  const base = publicUrl(rawUrl.trim())
  const q = query.replace(/\s+/g, ' ').trim().slice(0, 300)
  if (!q) return null
  const url = new URL(AGENT_SEARCH_PATH, base.origin)
  url.searchParams.set('q', q)
  let got: { text: string; type: string }
  try {
    got = await fetchText(url, signal)
  } catch {
    return null
  }
  const text = got.text.trim()
  if (!text || /html|json|xml/i.test(got.type) || /^\s*</.test(text)) return null
  return `# Búsqueda en ${base.host}: «${q}»\n(buscador para agentes de la web: trozos de sus páginas, no una respuesta)\n\n${clipPage(text)}`
}

function clipPage(text: string): string {
  if (text.length <= MAX_PAGE_CHARS) return text
  return `${text.slice(0, MAX_PAGE_CHARS)}\n\n[… cortado: la página sigue ${Math.round((text.length - MAX_PAGE_CHARS) / 1000)} mil caracteres más. Si necesitas lo de abajo, guárdala en un archivo y léela por partes.]`
}
