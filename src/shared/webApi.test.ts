import { describe, expect, it } from 'vitest'
import { checkOwnExamples, cleanWebApiFields, explainLearnError, isPublicIp, ownCandidates, ownSiteName, parseOwnTrigger, readablePreview, webApiAllows, webApiHostOk } from './webApi'

describe('«Mis webs»: la dirección', () => {
  it('acepta una dirección https con {algo} y saca servidor, nombre y partes', () => {
    expect(parseOwnTrigger('https://lobste.rs/domains/{domain}')).toEqual({ host: 'lobste.rs', sitio: 'mia-lobste-rs', params: ['domain'] })
    expect(parseOwnTrigger('https://www.ejemplo.com/buscar?q={q}&pagina={n}')).toEqual({ host: 'www.ejemplo.com', sitio: 'mia-ejemplo-com', params: ['q', 'n'] })
  })

  it('rechaza lo que no es una web pública, https y con algo que cambie', () => {
    const malas = [
      'http://lobste.rs/domains/{d}',
      'https://lobste.rs/domains/lobsters',
      'https://{host}.com/x/{a}',
      'https://user:clave@lobste.rs/{a}',
      'https://lobste.rs:8443/{a}',
      'https://127.0.0.1/{a}',
      'https://169.254.169.254/latest/{a}',
      'https://localhost/{a}',
      'https://servidor.local/{a}',
      'https://intranet/{a}',
      'https://web.com/{a}/{b}/{c}',
      'https://web.com/ {a}',
      'https://web.com/{A}',
      ''
    ]
    for (const m of malas) expect(typeof parseOwnTrigger(m), m).toBe('string')
    expect(typeof parseOwnTrigger(7)).toBe('string')
  })

  it('no aprende redes sociales, buscadores, tiendas anti-bots, chats web ni kywai', () => {
    for (const h of ['www.linkedin.com', 'instagram.com', 'x.com', 'old.reddit.com', 'www.amazon.es', 'www.bing.com', 'www.google.com', 'maps.google.es', 'chat.deepseek.com', 'claude.ai', 'chatgpt.com', 'cuenta.kywai.app', 'www.facebook.com', 'ticketmaster.com'])
      expect(webApiHostOk(h), h).toBe(false)
    for (const h of ['lobste.rs', 'www.wikipedia.org', 'news.ycombinator.com', 'ejemplo.com'])
      expect(webApiHostOk(h), h).toBe(true)
  })

  it('el nombre sale del servidor y no choca con los de la lista', () => {
    expect(ownSiteName('WWW.Mi-Web.com')).toBe('mia-mi-web-com')
    expect(ownSiteName('a'.repeat(80) + '.com').length).toBeLessThanOrEqual(44)
  })
})

describe('«Mis webs»: ejemplos e IP', () => {
  it('pide tres ejemplos distintos y cortos para cada {algo}', () => {
    expect(checkOwnExamples(['q'], { q: ['a', 'b', 'c'] })).toBeUndefined()
    expect(checkOwnExamples(['q'], { q: ['a', 'b'] })).toMatch(/tres/)
    expect(checkOwnExamples(['q'], { q: ['a', 'A', 'c'] })).toMatch(/distintos/)
    expect(checkOwnExamples(['q'], { q: ['a', '', 'c'] })).toMatch(/1 a 60/)
    expect(checkOwnExamples(['q'], { q: ['a', 'x'.repeat(61), 'c'] })).toMatch(/1 a 60/)
    expect(checkOwnExamples(['q', 'n'], { q: ['a', 'b', 'c'] })).toMatch(/{n}/)
    expect(checkOwnExamples(['q'], null)).toMatch(/ejemplos/)
  })

  it('solo las IP de internet público valen', () => {
    for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) expect(isPublicIp(ip), ip).toBe(true)
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:10.0.0.1', '999.1.1.1', 'nada'])
      expect(isPublicIp(ip), ip).toBe(false)
    expect(isPublicIp('::ffff:8.8.8.8')).toBe(true)
  })

  it('las webs propias encendidas se llaman, las apagadas no', () => {
    const cfg = { aceptado: true, sitios: [], propias: [{ sitio: 'mia-a-com', host: 'a.com', plantilla: '', encendida: true, creada: '' }, { sitio: 'mia-b-com', host: 'b.com', plantilla: '', encendida: false, creada: '' }] }
    expect(webApiAllows(cfg, 'mia-a-com')).toBe(true)
    expect(webApiAllows(cfg, 'mia-b-com')).toBe(false)
    expect(webApiAllows({ ...cfg, aceptado: false }, 'mia-a-com')).toBe(false)
  })
})

describe('«Mis webs»: asistente de pegar la página', () => {
  it('encuentra lo que cambia en una búsqueda y devuelve una plantilla que vale', () => {
    const r = ownCandidates('https://lobste.rs/search?q=rust&what=stories&order=relevance')
    expect(Array.isArray(r)).toBe(true)
    const c = r as Exclude<typeof r, string>
    const q = c.find((x) => x.id === 'q:q')!
    expect(q).toMatchObject({ param: 'q', valor: 'rust', plantilla: 'https://lobste.rs/search?q={q}&what=stories&order=relevance' })
    expect(parseOwnTrigger(q.plantilla)).toMatchObject({ host: 'lobste.rs', params: ['q'] })
    expect(c.map((x) => x.param)).toEqual(['q', 'what', 'order'])
    // «page» es menos probable que la última parte de la ruta
    const t = ownCandidates('https://web.com/tag/rust/?page=2') as Exclude<ReturnType<typeof ownCandidates>, string>
    expect(t.map((x) => x.param)).toEqual(['valor', 'page'])
  })

  it('ofrece la última parte de la ruta y respeta una barra final y la consulta', () => {
    const a = ownCandidates('https://lobste.rs/domains/github.com') as Exclude<ReturnType<typeof ownCandidates>, string>
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ param: 'valor', valor: 'github.com', plantilla: 'https://lobste.rs/domains/{valor}' })
    const b = ownCandidates('https://web.com/tag/rust/?page=2') as Exclude<ReturnType<typeof ownCandidates>, string>
    expect(b.find((x) => x.id.startsWith('ruta:'))?.plantilla).toBe('https://web.com/tag/{valor}/?page=2')
    expect(b.find((x) => x.id === 'q:page')?.plantilla).toBe('https://web.com/tag/rust/?page={page}')
  })

  it('decodifica el valor y deduplica los nombres', () => {
    const r = ownCandidates('https://web.com/s?q=zapatos%20rojos&q=otro') as Exclude<ReturnType<typeof ownCandidates>, string>
    expect(r[0].valor).toBe('zapatos rojos')
    expect(new Set(r.map((x) => x.param)).size).toBe(r.length)
  })

  it('una página fija, sin nada que cambie, se explica en vez de inventar', () => {
    const r = ownCandidates('https://web.com/')
    expect(typeof r).toBe('string')
    expect(r).toMatch(/nada que cambie/)
  })

  it('rechaza lo que parseOwnTrigger también rechazaría', () => {
    for (const bad of ['', 'http://web.com/s?q=a', 'https://user:pw@web.com/s?q=a', 'https://web.com:8443/s?q=a', 'https://192.168.1.5/s?q=a', 'https://www.linkedin.com/search?q=a', 'https://web.com/s?q={x}', 'https://web.com/s q=a'])
      expect(typeof ownCandidates(bad)).toBe('string')
    expect(typeof ownCandidates(42)).toBe('string')
  })
})

describe('«Mis webs»: errores y vista legible', () => {
  it('traduce lo que dice el motor a algo que se entiende', () => {
    expect(explainLearnError('no request in run 1 carries the example values in an answer that could be read')).toMatch(/no entrega los datos/)
    expect(explainLearnError('blocked by Cloudflare challenge')).toMatch(/anti-bots/)
    expect(explainLearnError('operation timed out')).toMatch(/tardó demasiado/)
    expect(explainLearnError('page needs sign in')).toMatch(/iniciar sesión/)
    expect(explainLearnError('HTTP 404')).toMatch(/404/)
    expect(explainLearnError('algo raro')).toMatch(/No pude aprender/)
  })

  it('enseña campos, tres filas y el total, con las celdas cortas', () => {
    const data = Array.from({ length: 5 }, (_, i) => ({ title: `T${i}`, url: 'https://x.com/' + 'a'.repeat(200), n: i }))
    const p = readablePreview(data)
    expect(p.campos).toEqual(['title', 'url', 'n'])
    expect(p.filas).toHaveLength(3)
    expect(p.total).toBe(5)
    expect(p.filas[0].url.length).toBeLessThanOrEqual(80)
    expect(p.filas[1]).toMatchObject({ title: 'T1', n: '1' })
  })

  it('una sola cosa (no lista) cuenta como una fila; lo que no sirve da vacío', () => {
    expect(readablePreview({ precio: 10 })).toEqual({ campos: ['precio'], filas: [{ precio: '10' }], total: 1 })
    expect(readablePreview(null)).toEqual({ campos: [], filas: [], total: 0 })
    expect(readablePreview('texto')).toEqual({ campos: [], filas: [], total: 0 })
  })

  it('limpia la lista de campos que se guarda', () => {
    expect(cleanWebApiFields(['title', 'title', '', 5, 'x'.repeat(41), 'url'])).toEqual(['title', 'url'])
    expect(cleanWebApiFields('no')).toEqual([])
  })
})
