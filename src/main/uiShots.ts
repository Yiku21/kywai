// Capturas de la interfaz para el verificador: si una tarea tocó una web (HTML, CSS, componentes…), kywai la abre
// en el navegador del equipo a tamaño de escritorio y de móvil, guarda las capturas y apunta los errores de la
// consola. El verificador las recibe como imágenes: así comprueba cómo se ve de verdad, no solo cómo está escrito.
import { createServer, type Server } from 'node:http'
import { promises as fsp, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, relative, resolve, sep } from 'node:path'
import { AUDIT_PAGE, mergeProblems, outlineText, readGuion, stepsScript, type UiStep } from './uiAudit'
import { isPublicWebUrl, likeness, likenessVerdict, luma, sideBySide } from './likeness'
import { conPagina } from './fotosNavegador'
import { pixeles, pngDeRgba, recortarAlto } from './imagenes'

export interface UiShot {
  /** Ruta de la captura relativa a la carpeta de trabajo (así la reciben los CLI). */
  path: string
  /** Página capturada, relativa a la carpeta. */
  page: string
  /** «escritorio» o «móvil». */
  view: string
}

export interface UiShots {
  shots: UiShot[]
  /** Errores de consola, recursos que no cargaron y fallos de carga (sin repetir, como mucho 12). */
  errors: string[]
  /** Fallos medidos en la página (en blanco, más ancha que la pantalla, imágenes rotas…) y pasos del guion que fallaron. */
  problems?: string[]
  /** Esquema de la primera página a tamaño de escritorio (árbol de accesibilidad corto). */
  outline?: string
  /** Lo que la página pide a su servidor, que al abrirla suelta no está en marcha. */
  backend?: string[]
}

export interface CaptureOptions {
  /** Guion que se sigue antes de medir y fotografiar (si no, el de .ai-cowork/guion-pantalla.json). */
  steps?: UiStep[]
  /** Se puede abrir una web pública (el original que hay que igualar), no solo páginas de la carpeta o de este equipo. */
  remote?: boolean
}

/** Lo que cuenta como cambio de interfaz. Los .js/.ts solo si están en carpetas de interfaz. */
const UI_EXT = new Set(['.html', '.htm', '.css', '.scss', '.sass', '.less', '.jsx', '.tsx', '.vue', '.svelte', '.astro'])
const UI_DIR = /(^|\/)(src|app|pages|components|ui|public|static|assets|web|www|frontend|client)\//i
/** Dónde suele estar la página de entrada (lo ya compilado primero: un index.html de Vite sin compilar no se ve). */
const ENTRIES = ['dist/index.html', 'build/index.html', 'out/index.html', 'index.html', 'public/index.html', 'docs/index.html', 'www/index.html']
const VIEWS = [
  { view: 'escritorio', width: 1280, height: 800, mobile: false },
  { view: 'móvil', width: 390, height: 844, mobile: true }
]
const MAX_PAGES = 2
const LOAD_TIMEOUT_MS = 15_000
const SETTLE_MS = 900
export const SHOTS_DIR = '.ai-cowork/verificacion'

export function touchesUi(changed: string[]): boolean {
  return changed.some((f) => {
    const p = f.replace(/\\/g, '/')
    const ext = extname(p).toLowerCase()
    return UI_EXT.has(ext) || ((ext === '.js' || ext === '.ts' || ext === '.mjs') && UI_DIR.test(p))
  })
}

/** Las páginas que conviene abrir: las HTML que cambió la tarea o, si no, la entrada de la web del proyecto. */
export function pagesToShoot(dir: string, changed: string[]): string[] {
  if (!touchesUi(changed)) return []
  const html = changed
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => /\.html?$/i.test(f) && !f.startsWith('.ai-cowork/') && !f.includes('node_modules/') && existsSync(join(dir, f)))
    .sort((a, b) => Number(!/(^|\/)index\.html?$/i.test(a)) - Number(!/(^|\/)index\.html?$/i.test(b)) || a.length - b.length)
  if (html.length) return html.slice(0, MAX_PAGES)
  const entry = ENTRIES.find((e) => existsSync(join(dir, e)))
  return entry ? [entry] : []
}

/** La página de entrada de la web de la carpeta (lo ya compilado primero), o null. */
export function entryPage(dir: string): string | null {
  return ENTRIES.find((e) => existsSync(join(dir, e))) ?? null
}

type Capturer = (dir: string, pages: string[], outDir: string, tag: string, opts?: CaptureOptions) => Promise<UiShots | null>
let capturer: Capturer = browserCapture

/** Para las comprobaciones. */
export function __setUiCapturerForChecks(fn: Capturer | null): void {
  capturer = fn ?? browserCapture
}

/** Abre las páginas de la tarea y guarda sus capturas en .ai-cowork/verificacion. null si no hay nada que ver o no se pudo. */
export async function captureUi(dir: string, changed: string[], tag: string): Promise<UiShots | null> {
  const pages = pagesToShoot(dir, changed)
  if (!pages.length) return null
  return capturePages(dir, pages, tag)
}

/** Una dirección de la propia máquina (un servidor de desarrollo): lo único que se abre por URL. */
export function isLocalUrl(u: string): boolean {
  try {
    const url = new URL(u)
    return (url.protocol === 'http:' || url.protocol === 'https:') && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  } catch {
    return false
  }
}

/**
 * Abre unas páginas (rutas de la carpeta o direcciones locales), sigue el guion si lo hay, mide la página y guarda
 * las capturas en .ai-cowork/verificacion. null si no hay nada que ver o no se pudo.
 */
export async function capturePages(dir: string, pages: string[], tag: string, opts: CaptureOptions = {}): Promise<UiShots | null> {
  if (!pages.length) return null
  let steps = opts.steps
  let guionError: string | undefined
  if (!steps && !opts.remote) ({ steps, error: guionError } = readGuion(dir))
  steps ??= []
  try {
    const outDir = join(dir, SHOTS_DIR)
    await fsp.mkdir(outDir, { recursive: true })
    const extra: CaptureOptions = { ...(steps.length ? { steps } : {}), ...(opts.remote ? { remote: true } : {}) }
    const r = await capturer(dir, pages, outDir, tag.replace(/[^\w-]/g, '').slice(0, 24) || 'tarea', Object.keys(extra).length ? extra : undefined)
    if (r && guionError) r.problems = [`[guion] ${guionError}`, ...(r.problems ?? [])]
    return r && r.shots.length ? r : null
  } catch (e) {
    console.warn('[cowork] no se pudo capturar la interfaz', e)
    return null
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.txt': 'text/plain'
}

/** Servidor de solo lectura en 127.0.0.1 con raíz en la carpeta de la página (así las rutas «/assets/…» funcionan). */
function serveDir(root: string): Promise<{ server: Server; port: number }> {
  const base = resolve(root)
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x')
      let file = normalize(join(base, decodeURIComponent(url.pathname)))
      if (file !== base && !file.startsWith(base + sep)) return void res.writeHead(403).end()
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
      if (!existsSync(file)) return void res.writeHead(404).end()
      res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' })
      void fsp.readFile(file).then((b) => res.end(b), () => res.end())
    } catch {
      res.writeHead(400).end()
    }
  })
  return new Promise((ok, ko) => {
    server.once('error', ko)
    server.listen(0, '127.0.0.1', () => ok({ server, port: (server.address() as { port: number }).port }))
  })
}

const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

/** Una página servida (o la dirección local tal cual) para fotografiarla. */
async function servePage(dir: string, page: string, opts: CaptureOptions): Promise<{ served: { server: Server; port: number } | null; origin: string; url: string }> {
  const local = isLocalUrl(page) || (opts.remote === true && isPublicWebUrl(page))
  const served = local ? null : await serveDir(join(dir, page, '..'))
  const origin = local ? new URL(page).origin : `http://127.0.0.1:${served!.port}`
  const url = local ? page : `${origin}/${encodeURIComponent(page.split('/').pop()!)}`
  return { served, origin, url }
}

/** Una petición a una ruta sin extensión («/api/gastos») es a un servidor, no a un archivo que falte. */
export function isApiCall(url: string | undefined): boolean {
  try {
    const { pathname } = new URL(url ?? '')
    return pathname !== '/' && !extname(pathname)
  } catch {
    return false
  }
}

/** Las capturas, con el Edge o Chrome del equipo (fotosNavegador.ts). null si no hay navegador. */
async function browserCapture(dir: string, pages: string[], outDir: string, tag: string, opts: CaptureOptions = {}): Promise<UiShots | null> {
  const shots: UiShot[] = []
  const errors = new Set<string>()
  const measured: { view: string; problems: string[] }[] = []
  const backend = new Set<string>()
  let outline: string | undefined
  for (const [n, page] of pages.entries()) {
    const { served, origin, url } = await servePage(dir, page, opts)
    const short = (u: string): string => u.replace(origin + '/', '')
    try {
      for (const v of VIEWS) {
        const done = await conPagina({ viewport: { width: v.width, height: v.height }, ...(v.mobile ? { userAgent: MOBILE_UA, isMobile: true, hasTouch: true } : {}) }, async (p) => {
          // Solo se sale a la red local de la página: nada de navegar fuera (las ventanas nuevas las cierra conPagina).
          await p.route('**/*', (route) => {
            const req = route.request()
            if (req.isNavigationRequest() && req.frame() === p.mainFrame() && !req.url().startsWith(`${origin}/`)) return route.abort()
            return route.continue()
          })
          p.on('console', (m) => {
            if (m.type() !== 'error') return
            const loc = m.location()
            const source = loc.url ? short(loc.url) : ''
            // Sin su servidor, lo que la página le pide no está: no es un fallo suyo (se dice en `backend`).
            if (served && isApiCall(loc.url)) return
            errors.add(`[${v.view}] consola: ${m.text().slice(0, 300)}${source ? ` (${source}:${loc.lineNumber + 1})` : ''}`)
          })
          p.on('response', (r) => {
            if (served && r.status() === 404 && isApiCall(r.url())) return void backend.add(new URL(r.url()).pathname)
            if (r.status() >= 400 && r.url().startsWith(`${origin}/`)) errors.add(`[${v.view}] ${r.status()} al pedir ${short(r.url())}`)
          })
          p.on('crash', () => errors.add(`[${v.view}] la página se cerró: crashed`))
          await p.goto(url, { timeout: LOAD_TIMEOUT_MS }).catch((e: Error) => {
            if (!/timeout/i.test(e.message)) errors.add(`[${v.view}] no cargó ${short(url)}: ${e.message.split('\n')[0].slice(0, 200)}`)
          })
          await new Promise((r) => setTimeout(r, SETTLE_MS))
          const problems: string[] = []
          if (opts.steps?.length) {
            const fails = (await Promise.race([p.evaluate(stepsScript(opts.steps)).catch((e: Error) => [`el guion no se pudo seguir: ${e.message}`]), new Promise((r) => setTimeout(() => r(['el guion tardó más de 30 s']), 30_000))])) as string[]
            for (const f of fails ?? []) problems.push(`Guion: ${f}`)
          }
          const audit = (await p.evaluate(AUDIT_PAGE).catch(() => null)) as { problems: string[]; outline: string[] } | null
          if (audit) {
            problems.push(...audit.problems)
            if (!outline && !v.mobile) outline = outlineText(audit.outline)
          }
          measured.push({ view: pages.length > 1 ? `${v.view} ${n + 1}` : v.view, problems })
          const name = `${tag}-${n + 1}-${v.mobile ? 'movil' : 'escritorio'}.png`
          await fsp.writeFile(join(outDir, name), await p.screenshot({ type: 'png' }))
          shots.push({ path: relative(dir, join(outDir, name)).split(sep).join('/'), page, view: v.view })
          return true
        })
        if (done === null) return null
      }
    } finally {
      served?.server.close()
    }
  }
  return { shots, errors: [...errors].slice(0, 12), problems: mergeProblems(measured), ...(outline ? { outline } : {}), ...(backend.size ? { backend: [...backend].slice(0, 6) } : {}) }
}

export interface LikenessView {
  /** «escritorio» o «móvil». */
  view: string
  /** Parecido de 0 a 100. */
  score: number
  /** Las dos capturas lado a lado (original a la izquierda), relativa a la carpeta. */
  image: string
}

export interface LikenessReport {
  views: LikenessView[]
  /** Lo que midió revisar_pantalla en la versión nueva (fallos y errores de consola). */
  problems: string[]
  errors: string[]
}

type Comparer = (dir: string, original: string, copy: string, tag: string) => Promise<LikenessReport | null>
let comparer: Comparer = sharpCompare

/** Para las comprobaciones. */
export function __setComparerForChecks(fn: Comparer | null): void {
  comparer = fn ?? sharpCompare
}

/**
 * Compara la web nueva (`copy`: un .html de la carpeta o una dirección local) con la que tiene que igualar
 * (`original`: una web pública o una captura .png/.jpg de la carpeta), a tamaño de escritorio y de móvil.
 * Devuelve el parecido de cada vista y la imagen de las dos lado a lado. null si no se pudo.
 */
export async function compareWithOriginal(dir: string, original: string, copy: string, tag: string): Promise<LikenessReport | null> {
  try {
    return await comparer(dir, original, copy, tag.replace(/[^\w-]/g, '').slice(0, 24) || 'parecido')
  } catch (e) {
    console.warn('[cowork] no se pudo comparar con el original', e)
    return null
  }
}

/** Ancho al que se comparan (pequeño: mide disposición y contraste, no detalles) y al que se dibujan lado a lado. */
const SCORE_WIDTH = 160
const SHOW_WIDTH = 520

/** Las capturas de la web nueva y las del original (una imagen de la carpeta o la web pública). null si no se pudo. */
async function bothSides(dir: string, original: string, copy: string, tag: string): Promise<{ mine: UiShots; theirs: { view: string; file: string }[] } | null> {
  const mine = await capturePages(dir, [copy], `${tag}-nueva`)
  if (!mine) return null
  if (/\.(png|jpe?g|webp)$/i.test(original) && !/^https?:/i.test(original)) return { mine, theirs: [{ view: 'escritorio', file: join(dir, original) }] }
  const r = await capturePages(dir, [original], `${tag}-original`, { remote: true })
  return r ? { mine, theirs: r.shots.map((s) => ({ view: s.view, file: join(dir, s.path) })) } : null
}

/** El parecido, con los píxeles que da sharp (RGBA). */
async function sharpCompare(dir: string, original: string, copy: string, tag: string): Promise<LikenessReport | null> {
  const both = await bothSides(dir, original, copy, tag)
  if (!both) return null
  const views: LikenessView[] = []
  for (const shot of both.mine.shots) {
    const other = both.theirs.find((t) => t.view === shot.view)
    if (!other) continue
    // Mismo ancho y la misma altura (la menor de las dos): se compara lo que se ve al abrir.
    const scaled = async (w: number): Promise<[Uint8Array, Uint8Array, number] | null> => {
      const [a, b] = await Promise.all([pixeles(other.file, w), pixeles(join(dir, shot.path), w)])
      if (!a || !b) return null
      const h = Math.min(a.height, b.height)
      return [recortarAlto(a.data, w, h), recortarAlto(b.data, w, h), h]
    }
    const small = await scaled(SCORE_WIDTH)
    if (!small) continue
    const block = 8
    const h = small[2] - (small[2] % block)
    if (h < block) continue
    const score = likeness(luma(small[0], SCORE_WIDTH, h, 'rgba'), luma(small[1], SCORE_WIDTH, h, 'rgba'), SCORE_WIDTH, h, block)
    const big = await scaled(SHOW_WIDTH)
    if (!big) continue
    const png = await pngDeRgba(sideBySide(big[0], big[1], SHOW_WIDTH, big[2]), SHOW_WIDTH * 2 + 12, big[2])
    if (!png) continue
    const name = `${tag}-parecido-${shot.view === 'móvil' ? 'movil' : 'escritorio'}.png`
    const out = join(dir, SHOTS_DIR, name)
    await fsp.writeFile(out, png)
    views.push({ view: shot.view, score, image: relative(dir, out).split(sep).join('/') })
  }
  if (!views.length) return null
  return { views, problems: both.mine.problems ?? [], errors: both.mine.errors }
}

export { likenessVerdict }
