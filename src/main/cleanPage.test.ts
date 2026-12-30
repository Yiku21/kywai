// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cleanHtml, readCleanPage } from './cleanPage'

const ARTICLE = `<!doctype html><html><head><title>Cómo regar un bonsái | Jardín</title>
<meta name="author" content="Ana Ruiz"></head><body>
<header><nav><a href="/">Inicio</a> · <a href="/tienda">Tienda</a> · <a href="/blog">Blog</a></nav></header>
<aside class="sidebar"><h3>Publicidad</h3><p>Compra macetas al 50 %</p></aside>
<main><article><h1>Cómo regar un bonsái</h1>
<p>El bonsái se riega cuando la capa de arriba de la tierra está seca al tacto, nunca por calendario fijo.</p>
<p>Riega despacio hasta que el agua salga por los agujeros de la maceta y repite a los pocos minutos para que toda la tierra quede húmeda.</p>
<h2>En verano</h2><p>Con calor puede necesitar agua todos los días, incluso dos veces si está al sol de la tarde.</p>
<ul><li>Agua sin cal si puedes.</li><li>Nunca lo dejes encharcado.</li></ul>
</article></main>
<footer><p>© 2026 Jardín. Aviso legal. Cookies.</p></footer>
<div class="comments"><h3>Comentarios</h3><p>¡Primero!</p></div>
</body></html>`

describe('leer página limpia (Defuddle)', () => {
  it('deja solo el artículo en Markdown, sin menú, anuncios ni pie', async () => {
    const page = await cleanHtml(ARTICLE, 'https://jardin.example/bonsai')
    expect(page).not.toBeNull()
    expect(page!.markdown).toContain('capa de arriba de la tierra')
    expect(page!.markdown).toMatch(/##\s+En verano/)
    expect(page!.markdown).toMatch(/[-*]\s+Agua sin cal/)
    expect(page!.markdown).not.toContain('Compra macetas')
    expect(page!.markdown).not.toContain('Aviso legal')
    expect(page!.title).toContain('bonsái')
  })

  it('no lee direcciones locales ni privadas', async () => {
    await expect(readCleanPage('http://127.0.0.1:8080/')).rejects.toThrow(/locales o privadas/)
    await expect(readCleanPage('http://192.168.1.10/panel')).rejects.toThrow(/locales o privadas/)
    await expect(readCleanPage('file:///etc/passwd')).rejects.toThrow(/http\(s\)/)
  })
})

describe('buscador para agentes de la web (/.well-known/search)', () => {
  it('ve si la página lo anuncia en sus etiquetas', async () => {
    const { hasAgentSearch } = await import('./cleanPage')
    expect(hasAgentSearch('<head><meta name="agent:endpoint" content="https://ej.com/.well-known/search?q={query}" /></head>')).toBe(true)
    expect(hasAgentSearch('<head><meta content="https://ej.com/.well-known/search?q={query}" name="agent:endpoint"></head>')).toBe(true)
    expect(hasAgentSearch(ARTICLE)).toBe(false)
  })

  it('pregunta al buscador y devuelve su Markdown; si contesta HTML, no hay buscador', async () => {
    const { searchSite } = await import('./cleanPage')
    const real = globalThis.fetch
    const asked: string[] = []
    try {
      globalThis.fetch = (async (u: URL | string) => {
        asked.push(String(u))
        if (String(u).startsWith('https://docs.ej.com/')) return new Response('# Search results for: "webhooks"\n\n## docs/webhooks.md (score: 0.95)\nFirma con HMAC.', { headers: { 'content-type': 'text/markdown; charset=utf-8' } })
        return new Response('<!doctype html><title>Inicio</title>', { headers: { 'content-type': 'text/html' } })
      }) as typeof fetch
      const got = await searchSite('https://docs.ej.com/guia/inicio', 'cómo firmar webhooks')
      expect(asked[0]).toBe('https://docs.ej.com/.well-known/search?q=c%C3%B3mo+firmar+webhooks')
      expect(got).toContain('Firma con HMAC')
      expect(got).toContain('docs.ej.com')
      expect(await searchSite('https://otra.ej.com/', 'algo')).toBeNull()
      await expect(searchSite('http://192.168.1.2/', 'algo')).rejects.toThrow(/locales o privadas/)
    } finally {
      globalThis.fetch = real
    }
  })
})
