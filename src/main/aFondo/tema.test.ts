import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { esTema } from '@shared/aFondo'
import { AFondo, type AFondoDeps } from '.'
import { readResults } from '../agents/localTools'
import { corregir, direccionesDe, leerPlan } from './tema'

describe('qué es un tema', () => {
  it.each(['qué apps compiten con esta y cuánto cuestan', 'compara https://a.com con https://b.com', '有哪些竞争产品', 'cafeína'])('sí: %s', (x) => expect(esTema(x)).toBe(true))
  it.each(['', '¿?', 'https://', 'http://192.168.1.4', './mi carpeta', 'C:\\Mis cosas\\app', '~/mis cosas', 'a/b', 'ejemplo.com', 'localhost:3000'])('no: %s', (x) => expect(esTema(x)).toBe(false))
})

describe('el plan', () => {
  it('la respuesta corta va delante; sin plan que sirva, una sola parte con el tema', () => {
    const ps = leerPlan('{"paginas":[{"titulo":"Precios","descripcion":"d","busquedas":["a precio","a precio","b"]},{"titulo":"Precios"},{"titulo":"Límites"}]}', 'apps')
    expect(ps.map((p) => [p.titulo, !!p.resumen, p.busquedas])).toEqual([['Respuesta', true, undefined], ['Precios', false, ['a precio', 'b']], ['Límites', false, ['Límites apps']]])
    expect(leerPlan('no sé', 'apps').map((p) => p.busquedas)).toEqual([undefined, ['apps']])
  })
  it('las direcciones que escribió la persona se leen; las de su red, no', () => {
    expect(direccionesDe('compara https://a.com/x), con http://127.0.0.1/ y (https://b.com).').map((u) => u.href)).toEqual(['https://a.com/x', 'https://b.com/'])
  })
})

describe('las correcciones', () => {
  it('se ponen las que encuentran su frase una vez; las demás quedan como dudas', () => {
    const r = corregir('Cuesta 10 $. [[a.md:1]]\n\n- Es el mejor.\n- Va bien. Va bien.', JSON.stringify({ correcciones: [
      { frase: 'Cuesta 10 $.', queda: 'Cuesta 12 $1.', motivo: 'precio' },
      { frase: 'Es el mejor.', queda: '', motivo: 'publicidad' },
      { frase: 'Va bien.', queda: 'Va.', motivo: 'repetida' },
      { frase: 'no está', queda: 'x', motivo: 'inventada' }
    ] }))
    expect(r).toEqual({ texto: 'Cuesta 12 $1. [[a.md:1]]\n\n- Va bien. Va bien.', corregidas: 2, dudas: ['repetida', 'inventada'] })
    expect(corregir('x', '{"correcciones":[]}')).toEqual({ texto: 'x', corregidas: 0, dudas: [] })
    expect(corregir('x', 'todo bien')).toBeNull()
  })
})

it('lee los resultados del buscador, sin anuncios', () => {
  const html = '<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fa.com%2Fp%3Fx%3D1&amp;rut=z">A &amp; B</a><a class="result__snippet">hola</a><a class="result__a" href="https://duckduckgo.com/y.js?ad=1">Anuncio</a>'
  expect(readResults(html)).toEqual([{ title: 'A & B', url: 'https://a.com/p?x=1', snippet: 'hola' }])
})

describe('investigar un tema', () => {
  let tmp: string
  beforeEach(() => void (tmp = mkdtempSync(join(tmpdir(), 'tema-'))))
  afterEach(() => rmSync(tmp, { recursive: true, force: true }))
  const web = (url: string): string => `Precio de ${url}: 10 dólares al mes. ${'Texto de relleno de la fuente. '.repeat(16)}`
  const plan = '{"paginas":[{"titulo":"Precios","descripcion":"cuánto cuestan","busquedas":["precio a","precio b"]},{"titulo":"Límites","descripcion":"qué no hacen","busquedas":["limites"]}]}'
  let pedidos: { x: string; o: Parameters<AFondoDeps['preguntar']>[1] }[]
  let bajar: ReturnType<typeof vi.fn<NonNullable<AFondoDeps['bajar']>>>
  let buscar: ReturnType<typeof vi.fn<NonNullable<AFondoDeps['buscar']>>>
  let contesta: (x: string) => string | null
  const nuevo = (): AFondo =>
    new AFondo({
      dir: () => join(tmp, 'guias'), proyecto: () => null, ruta: (x) => x, aLaVez: () => 2, cambio: () => undefined, buscar, bajar,
      preguntar: async (encargo, o) => {
        const x = await encargo(50_000)
        pedidos.push({ x, o })
        const quien = o.evitar ? 'Codex' : 'Claude'
        const propio = contesta(x)
        const texto = propio ?? (x.startsWith('Vas a preparar') ? plan : x.startsWith('Otro agente') ? '{"correcciones":[]}' : x.startsWith('Varios agentes') ? 'Cuestan 10. [[a.com/p.md:4]]' : 'Cuesta 10. [[a.com/p.md:4]] Mentira [[inventada.md:1]].')
        return { ok: true, texto, agente: quien, agenteId: quien.toLowerCase() }
      }
    })
  const hasta = (a: AFondo, id: string, estado: string): Promise<void> => vi.waitFor(async () => expect((await a.detalle(id)).estado).toBe(estado), 5000)
  beforeEach(() => {
    pedidos = []
    contesta = () => null
    buscar = vi.fn(async (q) => (q === 'precio b' ? [{ url: 'https://b.com/p' }, { url: 'http://10.0.0.1/' }] : [{ url: 'https://a.com/p' }, { url: 'https://rota.com/' }]))
    bajar = vi.fn(async (u) => {
      if (u.host === 'rota.com') throw new Error('404')
      return { text: web(u.href), type: 'text/plain', url: u.href }
    })
  })

  it('cada parte busca lo suyo, otro agente la comprueba y la respuesta corta sale al final', async () => {
    const a = nuevo()
    const { id, origen } = a.crear({ valor: 'qué apps compiten  con esta' })
    expect(origen).toEqual({ tipo: 'tema', valor: 'qué apps compiten con esta' })
    await hasta(a, id, 'listo')
    const d = await a.detalle(id)
    expect(d.paginas.map((p) => [p.titulo, p.estado, p.revisada])).toEqual([['Respuesta', 'lista', 'Codex'], ['Precios', 'lista', 'Codex'], ['Límites', 'lista', 'Codex']])
    expect(d.paginas[1]).toMatchObject({ archivos: ['a.com/p.md', 'b.com/p.md'], corregidas: 0, texto: 'Cuesta 10. [[a.com/p.md:4]] Mentira.' })
    expect(d.direcciones).toEqual({ 'a.com/p.md': 'https://a.com/p', 'b.com/p.md': 'https://b.com/p' })
    expect(d.sinCubrir).toEqual([])
    // La misma fuente para dos partes se baja una vez, y a la red de casa no se entra.
    expect(bajar.mock.calls.filter(([u]) => u.host === 'a.com')).toHaveLength(1)
    expect(bajar.mock.calls.some(([u]) => u.host === '10.0.0.1')).toBe(false)
    expect(pedidos.filter((p) => p.o.evitar === 'claude')).toHaveLength(3)
    const final = pedidos.findIndex((p) => p.x.startsWith('Varios agentes'))
    expect(pedidos.slice(final).filter((p) => p.x.startsWith('Escribe una parte'))).toEqual([])
    expect((await a.trozo(id, 'a.com/p.md')).lineas[1]).toBe('https://a.com/p')
    expect(a.crear({ valor: 'qué apps compiten con esta' }).id).toBe(id)
  })
  it('rehacer una parte rehace también la respuesta corta, y nada más', async () => {
    const a = nuevo()
    const { id } = a.crear({ valor: 'qué apps compiten' })
    await hasta(a, id, 'listo')
    const p = (await a.detalle(id)).paginas[2]
    pedidos = []
    a.reescribir(id, p.id)
    await vi.waitFor(() => expect(a.listar()[0].estado).toBe('listo'))
    expect(pedidos.filter((x) => !x.o.evitar).map((x) => x.x.slice(0, 14))).toEqual(['Escribe una pa', 'Varios agentes'])
  })
  it('si el buscador no contesta, busca un agente; kywai baja las webs', async () => {
    buscar.mockRejectedValue(new Error('403'))
    contesta = (x) => (x.startsWith('Busca en internet') ? '{"fuentes":[{"url":"https://a.com/p"},{"url":"file:///etc/passwd"}]}' : null)
    const a = nuevo()
    const { id } = a.crear({ valor: 'qué apps compiten' })
    await hasta(a, id, 'listo')
    expect((await a.detalle(id)).paginas[1].archivos).toEqual(['a.com/p.md'])
  })
  it('sin fuentes no se inventa: lo dice, y al seguir lo vuelve a intentar', async () => {
    const con = buscar.getMockImplementation()!
    buscar.mockResolvedValue([])
    const a = nuevo()
    const { id } = a.crear({ valor: 'qué apps compiten' })
    await hasta(a, id, 'error')
    expect((await a.detalle(id)).error).toContain('No se encontraron webs')
    expect(pedidos.some((p) => p.x.startsWith('Escribe una parte'))).toBe(false)
    buscar.mockImplementation(con)
    a.seguir(id)
    await hasta(a, id, 'listo')
    expect((await a.detalle(id)).listas).toBe(3)
  })
  it('si no le bastan las fuentes, busca otra vez una sola vez', async () => {
    contesta = (x) => (x.includes('BUSCAR:') ? 'BUSCAR: «precio b» | otra' : null)
    const a = nuevo()
    const { id } = a.crear({ valor: 'qué apps compiten' })
    await hasta(a, id, 'listo')
    expect(buscar).toHaveBeenCalledWith('precio b', expect.anything())
    expect((await a.detalle(id)).paginas[2].archivos).toEqual(['b.com/p.md', 'a.com/p.md'])
  })
  it('la corrección se guarda; si quien comprueba no contesta bien, la página sale sin comprobar', async () => {
    contesta = (x) => (!x.startsWith('Otro agente') ? null : x.includes('partes del informe') ? 'todo bien' : '{"correcciones":[{"frase":"Cuesta 10.","queda":"Cuesta 12.","motivo":"m"}]}')
    const a = nuevo()
    const { id } = a.crear({ valor: 'qué apps compiten' })
    await hasta(a, id, 'listo')
    const d = await a.detalle(id)
    expect(d.paginas[1]).toMatchObject({ texto: 'Cuesta 12. [[a.com/p.md:4]] Mentira.', corregidas: 1, revisada: 'Codex' })
    expect(d.paginas[0].revisada).toBeUndefined()
  })
  it('borrar se lleva las fuentes', async () => {
    const a = nuevo()
    const { id } = a.crear({ valor: 'qué apps compiten' })
    await hasta(a, id, 'listo')
    a.borrar(id)
    expect(existsSync(join(tmp, 'guias', id))).toBe(false)
  })
})
