import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AFondo, type AFondoDeps } from '.'
import { bajarDocumento, documentoEnWeb, esDocumento, leerDocumento, repartir } from './leerDocumento'
import { entornoMineru, leerAviso, type LeidoConMineru } from './mineru'

let tmp: string
const signal = new AbortController().signal
const nada = (): void => undefined
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'documento-'))
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(tmp, { recursive: true, force: true })
})
const leido = (textos: string[], mas: Partial<LeidoConMineru> = {}): LeidoConMineru => ({ paginas: textos.map((texto, i) => ({ n: i + 1, texto })), total: textos.length, sinLeer: [], ...mas })

describe('qué es un documento', () => {
  it('por su nombre, y nunca una llave privada', () => {
    expect(['a.pdf', 'B.DOCX', 'c.xlsx', 'd.pptx', 'foto.jpg'].every(esDocumento)).toBe(true)
    expect(['a.ts', 'server.key', 'README.md', 'pdf'].some(esDocumento)).toBe(false)
  })
  it('en una dirección', () => {
    expect(documentoEnWeb('https://a.com/informe.pdf?x=1')).toBe(true)
    expect(documentoEnWeb('https://arxiv.org/pdf/2409.18839')).toBe(true)
    expect(documentoEnWeb('https://a.com/pdf/')).toBe(false)
    expect(documentoEnWeb('https://a.com/foto.png')).toBe(false)
  })
})

describe('repartir', () => {
  it('un archivo por página, con su número', () => {
    const xs = repartir([{ n: 1, texto: 'Uno' }, { n: 7, texto: 'Siete' }])
    expect(xs.map((x) => x.ruta)).toEqual(['pagina-001.md', 'pagina-007.md'])
    expect(xs[1].texto).toBe('[Página 7]\n\nSiete\n')
  })
  it('un documento largo junta páginas y no pierde ninguna', () => {
    const xs = repartir(Array.from({ length: 300 }, (_, i) => ({ n: i + 1, texto: `texto ${i + 1}` })))
    expect(xs.length).toBeLessThanOrEqual(60)
    expect(xs[0].ruta).toBe('paginas-001-005.md')
    expect(xs.map((x) => x.texto).join('').match(/\[Página \d+\]/g)).toHaveLength(300)
  })
  it('un Word sin páginas se parte por sus títulos', () => {
    const xs = repartir([{ n: 1, texto: Array.from({ length: 6 }, (_, i) => `# Parte ${i}\n${'línea\n'.repeat(120)}`).join('\n') }])
    expect(xs.length).toBeGreaterThan(2)
    expect(xs[0].ruta).toBe('parte-001.md')
    expect(new Set(xs.map((x) => x.ruta)).size).toBe(xs.length)
    expect(xs.every((x) => x.texto.startsWith('# Parte'))).toBe(true)
  })
})

describe('bajarDocumento', () => {
  const con = (...res: Response[]): typeof fetch => vi.fn(async () => res.shift()!) as never
  it('sigue la redirección y guarda el archivo por su tipo', async () => {
    const pedir = con(new Response(null, { status: 302, headers: { location: '/x/2' } }), new Response('%PDF-1', { headers: { 'content-type': 'application/pdf' } }))
    const r = await bajarDocumento('https://ejemplo.com/pdf/1', tmp, signal, pedir)
    expect(r).toBe(join(tmp, 'documento.pdf'))
    expect(readFileSync(r!, 'utf8')).toBe('%PDF-1')
  })
  it('una redirección no puede llevar a la red de casa', async () => {
    const pedir = con(new Response(null, { status: 302, headers: { location: 'http://192.168.1.1/a.pdf' } }))
    await expect(bajarDocumento('https://ejemplo.com/a.pdf', tmp, signal, pedir)).rejects.toThrow()
    expect(pedir).toHaveBeenCalledOnce()
  })
  it('si es una página normal, no es un documento', async () => {
    expect(await bajarDocumento('https://ejemplo.com/a.pdf', tmp, signal, con(new Response('<html>', { headers: { 'content-type': 'text/html' } })))).toBeNull()
  })
  it('dice qué contestó la web', async () => {
    await expect(bajarDocumento('https://ejemplo.com/a.pdf', tmp, signal, con(new Response('', { status: 404 })))).rejects.toThrow('404')
  })
})

describe('leerDocumento', () => {
  const archivo = (): string => (writeFileSync(join(tmp, 'a.pdf'), 'x'), join(tmp, 'a.pdf'))
  it('deja las páginas en archivos y recoge lo suyo', async () => {
    const r = await leerDocumento(archivo(), join(tmp, 'doc'), signal, nada, { mineru: async () => leido(['Uno', 'Dos'], { total: 3, sinLeer: [3] }) })
    expect(r).toEqual({ total: 3, leidas: 2, lector: 'mineru' })
    expect(readdirSync(join(tmp, 'doc'))).toEqual(['pagina-001.md', 'pagina-002.md'])
    expect(existsSync(join(tmp, 'doc-trabajo'))).toBe(false)
  })
  it('si MinerU no puede, lo lee el lector sencillo; si tampoco, dice por qué', async () => {
    const mineru = async (): Promise<never> => Promise.reject(new Error('sin internet'))
    expect(await leerDocumento(archivo(), join(tmp, 'doc'), signal, nada, { mineru, sencillo: async () => 'Hola' })).toEqual({ total: 1, leidas: 1, lector: 'sencillo' })
    await expect(leerDocumento(archivo(), join(tmp, 'doc'), signal, nada, { mineru, sencillo: async () => '' })).rejects.toThrow('sin internet')
  })
  it('con contraseña lo dice y no prueba más', async () => {
    const sencillo = vi.fn(async () => 'x')
    await expect(leerDocumento(archivo(), join(tmp, 'doc'), signal, nada, { mineru: async () => Promise.reject(new Error('Incorrect password error')), sencillo })).rejects.toThrow('contraseña')
    expect(sencillo).not.toHaveBeenCalled()
  })
})

describe('MinerU', () => {
  it('corre sin las claves del entorno y sin enviar datos de uso', () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'secreta')
    vi.stubEnv('KYWAI_TOKEN', 'secreta')
    const env = entornoMineru()
    expect(Object.values(env)).not.toContain('secreta')
    expect(env).toMatchObject({ MINERU_TELEMETRY_DISABLED: '1', MINERU_MODEL_SOURCE: 'huggingface' })
    // En la nube los modelos ya están: no baja nada.
    expect(entornoMineru(true).MINERU_MODEL_SOURCE).toBe('local')
  })
  it('solo entiende sus propios avisos', () => {
    expect(leerAviso('KYWAI {"fase":"escaneo","hecho":2,"total":9}')).toEqual({ fase: 'escaneo', hecho: 2, total: 9 })
    expect(leerAviso('KYWAI {roto')).toBeNull()
    expect(leerAviso('Downloading 40%')).toBeNull()
  })
})

describe('una guía de un documento', () => {
  const nuevo = (mas: Partial<AFondoDeps> = {}): AFondo =>
    new AFondo({
      dir: () => join(tmp, 'guias'),
      proyecto: () => null as never,
      ruta: (x) => x,
      aLaVez: () => 2,
      cambio: nada,
      preguntar: async (encargo) => ({
        ok: true,
        agente: 'Claude',
        texto: (await encargo(50_000)).includes('Responde ÚNICAMENTE') ? '{"paginas":[{"titulo":"General","descripcion":"d","archivos":["pagina-001.md"]}]}' : 'Vende pan. [[pagina-001.md:3]]'
      }),
      leerDocumento: async (_de, destino, _s, avance) => {
        avance({ fase: 'leer', hecho: 1, total: 2 })
        mkdirSync(destino, { recursive: true })
        writeFileSync(join(destino, 'pagina-001.md'), '[Página 1]\n\nVende pan.\n')
        return { total: 1, leidas: 1, lector: 'mineru' }
      },
      ...mas
    })
  const listo = (a: AFondo, id: string): Promise<void> => vi.waitFor(async () => expect((await a.detalle(id)).estado).toBe('listo'))
  it('lo soltado se guarda en la guía, con su nombre, y se puede volver a leer', async () => {
    const paso = join(tmp, 'paso-123.pdf')
    writeFileSync(paso, 'pdf')
    const a = nuevo({ dePaso: (r) => r === paso })
    const { id } = a.crear({ valor: paso, nombre: 'Contrato.pdf' })
    rmSync(paso)
    await listo(a, id)
    const d = await a.detalle(id)
    expect(d).toMatchObject({ nombre: 'Contrato.pdf', origen: { tipo: 'documento' }, documento: { lector: 'mineru' } })
    expect(d.avance).toBeUndefined()
    expect(d.paginas[0].texto).toBe('Vende pan. [[pagina-001.md:3]]')
    expect(readFileSync(d.origen.valor, 'utf8')).toBe('pdf')
    a.reescribir(id)
    await listo(a, id)
  })
  it('la dirección de un documento se baja; si era una página, se lee como web', async () => {
    const bajarDocumento = vi.fn(async () => join(tmp, 'x.pdf') as string | null)
    const a = nuevo({ bajarDocumento, leerWeb: async (_u, destino) => (mkdirSync(destino, { recursive: true }), writeFileSync(join(destino, 'pagina-001.md'), 'web\n'), { direcciones: {}, mas: false }) })
    const uno = a.crear({ valor: 'https://ejemplo.com/a.pdf' })
    await listo(a, uno.id)
    expect((await a.detalle(uno.id)).origen).toEqual({ tipo: 'documento', valor: 'https://ejemplo.com/a.pdf' })
    expect(a.crear({ valor: 'https://ejemplo.com/a.pdf' }).id).toBe(uno.id)
    bajarDocumento.mockResolvedValue(null)
    const dos = a.crear({ valor: 'https://ejemplo.com/b.pdf' })
    await listo(a, dos.id)
    expect((await a.detalle(dos.id)).origen.tipo).toBe('web')
  })
})
