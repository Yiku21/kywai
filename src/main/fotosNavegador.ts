// Las fotos de páginas (htmlShot.ts) con el Edge o el Chrome del propio equipo, a través de
// playwright-core y sin descargar ningún navegador. Si no hay ninguno, todo devuelve null y quien llama sigue sin foto. Cada foto usa un contexto nuevo (sin cookies ni permisos) y lo cierra pase lo que pase.
import type { Browser, BrowserContext, BrowserContextOptions, Page } from 'playwright-core'

type Chromium = typeof import('playwright-core').chromium

/** En qué orden probar los navegadores del sistema: Edge viene con Windows; en el resto, Chrome primero. */
export function canalesNavegador(plataforma: NodeJS.Platform = process.platform): Array<'msedge' | 'chrome' | null> {
  // null = el Chromium de Playwright, si está instalado (KYWAI_CHROMIUM o la carpeta de Playwright).
  return plataforma === 'win32' ? ['msedge', 'chrome', null] : ['chrome', 'msedge', null]
}

let abierto: Promise<Browser | null> | null = null

async function chromium(): Promise<Chromium | null> {
  try {
    return (await import('playwright-core')).chromium
  } catch {
    return null
  }
}

/** El navegador compartido (se abre la primera vez y se reutiliza); null si no hay ninguno en el equipo. */
function navegador(): Promise<Browser | null> {
  abierto ??= (async () => {
    const c = await chromium()
    if (!c) return null
    for (const canal of canalesNavegador()) {
      try {
        const exe = canal ? undefined : process.env.KYWAI_CHROMIUM || undefined
        const b = await c.launch({ headless: true, ...(canal ? { channel: canal } : {}), ...(exe ? { executablePath: exe } : {}) })
        b.on('disconnected', () => {
          abierto = null
        })
        return b
      } catch {
        // Ese no está: el siguiente.
      }
    }
    console.warn('[cowork] fotos de páginas: no encuentro Edge ni Chrome en este equipo')
    return null
  })()
  const p = abierto
  // Si no hubo navegador, se vuelve a probar la próxima vez (puede que lo instalen).
  void p.then((b) => {
    if (!b && abierto === p) abierto = null
  })
  return p
}

/** Cierra el navegador compartido (al salir). */
export async function cerrarNavegador(): Promise<void> {
  const b = await abierto?.catch(() => null)
  abierto = null
  await b?.close().catch(() => undefined)
}

/** Abre una pestaña en un contexto aparte, hace `fn` y cierra el contexto. null si no hay navegador. */
export async function conPagina<T>(opts: BrowserContextOptions, fn: (page: Page) => Promise<T>): Promise<T | null> {
  const b = await navegador()
  if (!b) return null
  let ctx: BrowserContext | null = null
  try {
    ctx = await b.newContext({ acceptDownloads: false, ...opts })
    const page = await ctx.newPage()
    // Ventanas emergentes fuera (como setWindowOpenHandler → deny).
    page.on('popup', (p) => void p.close().catch(() => undefined))
    return await fn(page)
  } finally {
    await ctx?.close().catch(() => undefined)
  }
}

/** Solo deja navegar dentro de `host` (la página principal); lo demás de la página (imágenes, scripts) sí carga. */
export async function soloEnEsteSitio(page: Page, host: string): Promise<void> {
  await page.route('**/*', (route) => {
    const req = route.request()
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
      try {
        if (new URL(req.url()).host !== host) return route.abort()
      } catch {
        return route.abort()
      }
    }
    return route.continue()
  })
}
