import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { archivoDe, leerWeb, MAX_PAGINAS_WEB, partir, permitido, webDe, type Bajar } from './leerWeb'

let tmp: string
beforeEach(() => void (tmp = mkdtempSync(join(tmpdir(), 'web-'))))
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

const hoja = (titulo: string, cuerpo: string): string => `<html><head><title>${titulo}</title></head><body><main><h1>${titulo}</h1><p>${`${cuerpo} `.repeat(15)}</p></main></body></html>`
/** Una web inventada: camino → HTML. Lo que no está, da 404. */
const web = (paginas: Record<string, string>, host = 'ejemplo.dev') => {
  const pedidas: string[] = []
  const bajar: Bajar = async (u) => {
    pedidas.push(u.href)
    const x = u.host.replace('www.', '') === host ? paginas[u.pathname] : undefined
    if (x === undefined) throw new Error('La web respondió 404')
    return { text: x, type: /\.(txt|xml)$/.test(u.pathname) ? 'text/plain' : 'text/html; charset=utf-8', url: u.href }
  }
  return { bajar, pedidas }
}
const libre = new AbortController().signal

describe('webDe', () => {
  it.each([
    ['https://agently.dev/', 'https://agently.dev/', 'agently.dev'],
    ['agently.dev', 'https://agently.dev/', 'agently.dev'],
    ['www.ejemplo.com/docs/#a', 'https://www.ejemplo.com/docs/', 'ejemplo.com/docs'],
    ['http://a.com/b?x=1', 'http://a.com/b?x=1', 'a.com/b']
  ])('%s', (x, url, nombre) => expect(webDe(x)).toEqual({ url, nombre }))
  it.each(['hola', 'dos palabras.com', 'http://localhost:3000', 'http://192.168.1.4/x', '127.0.0.1', 'file:///etc/passwd', 'https://u:p@a.com', 'ext::sh -c x', '../a'])('no vale: %s', (x) => expect(webDe(x)).toBeNull())
})

describe('leerWeb', () => {
  it('lee la portada y las páginas que enlaza, sin salir de la web', async () => {
    const { bajar, pedidas } = web({
      '/': hoja('Inicio', 'Hacemos agentes <a href="/precios">Precios</a> <a href="docs/intro.html#x">Docs</a> <a href="https://otra.com/x">Otra</a> <a href="/logo.png">Logo</a> <a href="/login">Entrar</a>'),
      '/precios': hoja('Precios', 'Cuesta diez euros'),
      '/docs/intro.html': hoja('Empezar', 'Instala el programa')
    })
    const r = await leerWeb('https://ejemplo.dev/', tmp, libre, bajar)
    expect(r).toEqual({ mas: false, direcciones: { 'inicio.md': 'https://ejemplo.dev/', 'precios.md': 'https://ejemplo.dev/precios', 'docs/intro.md': 'https://ejemplo.dev/docs/intro.html' } })
    const x = readFileSync(join(tmp, 'precios.md'), 'utf8').split('\n')
    expect(x[1]).toBe('https://ejemplo.dev/precios')
    expect(x.slice(3).join(' ')).toContain('Cuesta diez euros')
    expect(pedidas.some((p) => /otra\.com|logo|login/.test(p))).toBe(false)
  })
  it('con una dirección de dentro, solo esa página y las que cuelgan de ella', async () => {
    const { bajar } = web({ '/docs': hoja('Docs', 'Guía <a href="/docs/a">A</a> <a href="/blog">Blog</a> <a href="/docsviejos">V</a>'), '/docs/a': hoja('A', 'Parte a'), '/blog': hoja('Blog', 'b'), '/docsviejos': hoja('V', 'v') })
    expect(Object.keys((await leerWeb('https://ejemplo.dev/docs', tmp, libre, bajar)).direcciones)).toEqual(['docs.md', 'docs/a.md'])
  })
  it('respeta el robots.txt y usa el mapa de la web', async () => {
    const { bajar, pedidas } = web({ '/': hoja('Inicio', 'Hola <a href="/privado/x">X</a>'), '/robots.txt': 'User-agent: *\nDisallow: /privado/', '/sitemap.xml': '<loc>https://www.ejemplo.dev/guia</loc><loc>https://ejemplo.dev/privado/y</loc>', '/guia': hoja('Guía', 'Cómo va') })
    expect(Object.keys((await leerWeb('https://ejemplo.dev/', tmp, libre, bajar)).direcciones)).toEqual(['inicio.md', 'guia.md'])
    expect(pedidas.some((p) => p.includes('privado'))).toBe(false)
  })
  it('tiene tope, dice que hay más y no guarda dos veces lo mismo', async () => {
    const paginas: Record<string, string> = { '/': hoja('Inicio', Array.from({ length: 50 }, (_, i) => `<a href="/p${i}">${i}</a>`).join(' ')) }
    for (let i = 0; i < 50; i++) paginas[`/p${i}`] = hoja(`P${i}`, i < 3 ? 'igual' : `texto ${i}`)
    paginas['/p1'] = paginas['/p2'] = paginas['/p0']
    const { bajar, pedidas } = web(paginas)
    const r = await leerWeb('https://ejemplo.dev/', tmp, libre, bajar)
    expect(r.mas).toBe(true)
    expect(pedidas.filter((p) => !/robots|sitemap/.test(p))).toHaveLength(MAX_PAGINAS_WEB)
    expect(Object.keys(r.direcciones)).toHaveLength(MAX_PAGINAS_WEB - 2)
  })
  it('primero lo de más arriba; pocas noticias y un solo idioma', async () => {
    const mapa = [...Array.from({ length: 40 }, (_, i) => `/es/blog/n${i}`), '/en/precios', '/es/docs/uno/dos', '/es/precios']
    const paginas: Record<string, string> = { '/es': hoja('Inicio', 'Hola'), '/sitemap.xml': mapa.map((p) => `<loc>https://ejemplo.dev${p}</loc>`).join('') }
    for (const p of mapa) paginas[p] = hoja(p, `Texto ${p}`)
    const { bajar } = web(paginas)
    const r = await leerWeb('https://ejemplo.dev/', tmp, libre, (u, s) => bajar(u.pathname === '/' ? new URL('/es', u) : u, s))
    expect(Object.keys(r.direcciones).sort()).toEqual(['es.md', 'es/blog/n0.md', 'es/blog/n1.md', 'es/blog/n2.md', 'es/docs/uno/dos.md', 'es/precios.md'])
    expect(r.mas).toBe(true)
  })
  it('sigue a la web a la que lleva la dirección, y no a una página que lleva fuera', async () => {
    const bajar = vi.fn<Bajar>(async (u) => {
      if (u.pathname === '/fuera') return { text: hoja('Fuera', 'ajeno'), type: 'text/html', url: 'https://malo.example/' }
      if (/robots|sitemap/.test(u.pathname)) throw new Error('404')
      return { text: hoja(u.pathname, `Texto ${u.pathname} <a href="/fuera">F</a> <a href="/es/a">A</a>`), type: 'text/html', url: u.host === 'viejo.com' ? 'https://nuevo.com/es' : u.href }
    })
    expect(Object.values((await leerWeb('https://viejo.com/', tmp, libre, bajar)).direcciones)).toEqual(['https://nuevo.com/es', 'https://nuevo.com/es/a'])
  })
  it('si la web no abre o está vacía, lo dice', async () => {
    await expect(leerWeb('https://ejemplo.dev/', tmp, libre, web({}).bajar)).rejects.toThrow('404')
    await expect(leerWeb('https://ejemplo.dev/', tmp, libre, web({ '/': '<html><body></body></html>' }).bajar)).rejects.toThrow()
  })
})

it('nombres de archivo que valen en cualquier equipo', () => {
  const usados = new Set<string>()
  const de = (x: string): string => archivoDe(new URL(x, 'https://a.com'), usados)
  expect([de('/'), de('/build/con'), de('/a%20b/%C3%B1'), de('/A%20b/%C3%91'), de('/..%2f..%2fetc/passwd'), de('/%E0%A4%A')]).toEqual(['inicio.md', 'build_/con_.md', 'a-b/ñ.md', 'A-b/Ñ-2.md', 'etc/passwd.md', 'E0-A4-A.md'])
})
it('robots.txt: gana la regla más larga y solo cuenta la de todos', () => {
  const p = permitido('User-agent: GPTBot\nDisallow: /\n\nUser-agent: a\nUser-agent: *\nDisallow: /x\nAllow: /x/si\nDisallow: /*.php$\n')
  expect(['/', '/x/no', '/x/si/a', '/a.php', '/a.phpx'].map(p)).toEqual([true, false, true, false, true])
})
it('parte los párrafos largos, no el código', () => {
  const largo = 'palabra '.repeat(60).trim()
  const x = partir(`${largo}\n\`\`\`\n${largo}\n\`\`\``).split('\n')
  expect(Math.max(...x.slice(0, 3).map((l) => l.length))).toBeLessThanOrEqual(100)
  expect(x[x.length - 2]).toBe(largo)
})
