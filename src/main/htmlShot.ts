// Fotos de páginas con el Edge o Chrome del equipo (fotosNavegador.ts). Las usa el estudio de vídeo:
//  · htmlToPng: una página HTML hecha por kywai (portadas, rótulos, marcos de móvil) → PNG del tamaño exacto en
//    píxeles, también en pantallas de alta densidad, con fondo transparente si se pide (para ponerla encima de un vídeo).
//  · capturePage: una web cualquiera entera (de arriba abajo), en ordenador o en móvil, y lo que kywai necesita saber
//    de ella (título, descripción, secciones con su altura y el color de la marca). La usa «/demo».
// El móvil, a doble resolución (el ancho CSS sigue siendo el de un móvil).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { conPagina, soloEnEsteSitio } from './fotosNavegador'

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Espera a que estén las fuentes y las imágenes (como mucho 8 s) antes de la foto. */
const READY = 'Promise.race([Promise.all([document.fonts.ready, ...[...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))]), new Promise(r => setTimeout(r, 8000))]).then(() => true)'

/**
 * Una página HTML de kywai → PNG de `w`×`h` píxeles. Las imágenes se ponen con rutas absolutas (file://). Con
 * `transparent`, lo que no pinta la página queda transparente. Devuelve false si falla (o si no hay Edge ni Chrome en el equipo).
 */
export async function htmlToPng(html: string, size: { w: number; h: number }, out: string, opts: { transparent?: boolean } = {}): Promise<boolean> {
  const dir = mkdtempSync(join(tmpdir(), 'kywai-html-'))
  const file = join(dir, 'pagina.html')
  writeFileSync(file, html)
  try {
    const png = await conPagina({ viewport: { width: Math.round(size.w), height: Math.round(size.h) }, deviceScaleFactor: 1 }, async (page) => {
          await page.goto(pathToFileURL(file).href, { timeout: 20_000 }).catch(() => undefined)
          await page.evaluate(READY).catch(() => undefined)
          return page.screenshot({ type: 'png', omitBackground: opts.transparent === true })
        })
    if (!png?.length) return false
    writeFileSync(out, png)
    return true
  } catch (e) {
    console.warn('[cowork] no se pudo hacer la imagen', e)
    return false
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Un archivo HTML de kywai → PDF (A4, con los fondos y colores de la página). Lo usa «/manual» para el documento final.
 * Devuelve false si falla (o si no hay Edge ni Chrome en el equipo).
 */
export async function htmlFileToPdf(file: string, out: string): Promise<boolean> {
  try {
    const pdf = await conPagina({ viewport: { width: 900, height: 1200 } }, async (page) => {
          await page.goto(pathToFileURL(file).href, { timeout: 30_000 }).catch(() => undefined)
          await page.evaluate(READY).catch(() => undefined)
          return page.pdf({ printBackground: true, format: 'A4', margin: { top: '0', bottom: '0', left: '0', right: '0' }, preferCSSPageSize: true })
        })
    if (!pdf?.length) return false
    writeFileSync(out, pdf)
    return true
  } catch (e) {
    console.warn('[cowork] no se pudo hacer el PDF', e)
    return false
  }
}

/** Una sección de la web: dónde empieza y cuánto mide (px de la foto) y cómo se llama. */
export interface PageSection {
  y: number
  h: number
  label: string
}

export interface PageCapture {
  /** La foto entera de la página (PNG). */
  file: string
  w: number
  h: number
  title: string
  description: string
  sections: PageSection[]
  /** Color de la marca (el de sus botones o el theme-color), en #rrggbb. */
  color: string
  /** Color de fondo de la página, en #rrggbb. */
  background: string
}

/** Lo que se lee de la página (corre dentro de ella). */
const READ_PAGE = `(() => {
  const hex = (c) => { const m = /rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?/.exec(c || ''); if (!m || (m[4] !== undefined && +m[4] < 0.5)) return ''; return '#' + [m[1], m[2], m[3]].map((n) => (+n).toString(16).padStart(2, '0')).join('') }
  const grey = (h) => { if (!h) return true; const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) < 24 }
  let color = (document.querySelector('meta[name="theme-color"]') || {}).content || ''
  if (!/^#[0-9a-f]{6}$/i.test(color) || grey(color)) {
    color = ''
    for (const el of document.querySelectorAll('a, button, [class*="btn"], [class*="button"]')) {
      const c = hex(getComputedStyle(el).backgroundColor)
      if (c && !grey(c)) { color = c; break }
    }
  }
  const background = hex(getComputedStyle(document.body).backgroundColor) || hex(getComputedStyle(document.documentElement).backgroundColor) || '#ffffff'
  const seen = []
  for (const el of document.querySelectorAll('header, section, main > div, footer, h1, h2')) {
    const r = el.getBoundingClientRect()
    const y = Math.round(r.top + window.scrollY)
    const h = Math.round(r.height)
    if (h < 120 && !/^H[12]$/.test(el.tagName)) continue
    const label = ((el.matches('h1, h2') ? el : el.querySelector('h1, h2, h3')) || {}).innerText || el.getAttribute('aria-label') || el.tagName.toLowerCase()
    if (seen.some((s) => Math.abs(s.y - y) < 160)) continue
    seen.push({ y, h: Math.max(h, 400), label: String(label).replace(/\\s+/g, ' ').trim().slice(0, 80) })
  }
  seen.sort((a, b) => a.y - b.y)
  return {
    title: document.title || '',
    description: (document.querySelector('meta[name="description"], meta[property="og:description"]') || {}).content || '',
    h1: ((document.querySelector('h1') || {}).innerText || '').trim(),
    sections: seen.slice(0, 14),
    color, background,
    height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)
  }
})()`

/** Baja poco a poco hasta el final (las webs que cargan al hacer scroll) y vuelve arriba. */
const SCROLL_THROUGH = `(async () => {
  const step = Math.max(400, Math.round(innerHeight * 0.8))
  for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 20000); y += step) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)) }
  scrollTo(0, 0); await new Promise((r) => setTimeout(r, 400)); return true
})()`

/** Fija en píxeles lo que mide justo una pantalla de alto (los «100vh»): si no, crecería con la ventana. */
const FREEZE_VH = `(() => {
  const vh = innerHeight
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect()
    if (r.height >= vh * 0.9 && r.height <= vh * 1.1) { el.style.setProperty('height', r.height + 'px', 'important'); el.style.setProperty('min-height', '0', 'important') }
  }
  return true
})()`

/** Lo que lee READ_PAGE. */
interface PageInfo {
  title: string
  description: string
  h1: string
  sections: PageSection[]
  color: string
  background: string
  height: number
}

const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const FREEZE_ANIMATIONS = '*,*::before,*::after{animation-play-state:paused!important;transition:none!important} ::-webkit-scrollbar{display:none!important} html{scrollbar-width:none!important} [data-aos],[class*="reveal"],[class*="fade"]{opacity:1!important;transform:none!important}'

/** El resultado de capturePage a partir de lo leído (`h`: alto de la foto en px de CSS). */
export function pageCapture(file: string, info: PageInfo, m: { width: number; h: number; zoom: number; host: string }): PageCapture {
  const { width, h, zoom, host } = m
  return {
    file,
    w: width * zoom,
    h: h * zoom,
    title: (info.title || info.h1 || host).trim().slice(0, 120),
    description: (info.description || '').trim().slice(0, 300),
    sections: info.sections.filter((s) => s.y < h).map((s) => ({ y: s.y * zoom, h: Math.min(s.h, h - s.y) * zoom, label: s.label })),
    color: /^#[0-9a-f]{6}$/i.test(info.color) ? info.color.toLowerCase() : '',
    background: /^#[0-9a-f]{6}$/i.test(info.background) ? info.background.toLowerCase() : '#ffffff'
  }
}

async function fotografiar(url: string, out: string, o: { width: number; height: number; zoom: number; maxHeight: number; mobile: boolean }): Promise<PageCapture | null> {
  try {
    return await conPagina(
      { viewport: { width: o.width, height: o.height }, deviceScaleFactor: o.zoom, ...(o.mobile ? { userAgent: MOBILE_UA, isMobile: true, hasTouch: true } : {}) },
      async (page) => {
        await page.goto(url, { timeout: 30_000 }).catch(() => undefined)
        if (page.url() === 'about:blank') return null
        const host = new URL(page.url()).host
        await soloEnEsteSitio(page, host)
        await wait(1500)
        await Promise.race([page.evaluate(SCROLL_THROUGH).catch(() => undefined), wait(15_000)])
        await page.addStyleTag({ content: FREEZE_ANIMATIONS }).catch(() => undefined)
        await page.evaluate(FREEZE_VH).catch(() => undefined)
        const info = (await page.evaluate(READ_PAGE).catch(() => null)) as PageInfo | null
        if (!info) return null
        const h = Math.min(Math.max(o.height, info.height), o.maxHeight)
        await page.setViewportSize({ width: o.width, height: h })
        await wait(450)
        writeFileSync(out, await page.screenshot({ type: 'png' }))
        return pageCapture(out, info, { width: o.width, h, zoom: o.zoom, host })
      }
    )
  } catch (e) {
    console.warn('[cowork] no se pudo fotografiar la web', e)
    return null
  }
}

/**
 * La web entera (de arriba abajo, como mucho `maxHeight` px de CSS) en ordenador (1440 de ancho) o en móvil (390 de
 * ancho, a doble resolución). Solo se navega dentro de esa web. null si no carga (o si no hay Edge ni Chrome).
 */
export async function capturePage(url: string, out: string, opts: { mobile?: boolean; maxHeight?: number } = {}): Promise<PageCapture | null> {
  if (!/^https?:\/\//i.test(url)) return null
  const width = opts.mobile ? 390 : 1440
  const height = opts.mobile ? 844 : 900
  const zoom = opts.mobile ? 2 : 1
  const maxHeight = opts.maxHeight ?? (opts.mobile ? 2600 : 6000)
  return fotografiar(url, out, { width, height, zoom, maxHeight, mobile: opts.mobile === true })
}
