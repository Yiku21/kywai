import { mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AFondoPagina } from '@shared/aFondo'
import { AFondo, repoDe, type AFondoDeps } from '.'
import { leerIndice, limpiarPagina } from './encargos'
import { enlazar, leerCodigo, leerTexto, sirve, type ArchivoLeido } from './leerCodigo'
import { hacerMapa, sinCubrir } from './mapa'
import { setRutasPrivadas } from '../rutasPrivadas'

let tmp: string
let raiz: string
const poner = (ruta: string, texto: string): void => {
  mkdirSync(dirname(join(raiz, ruta)), { recursive: true })
  writeFileSync(join(raiz, ruta), texto)
}
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'afondo-'))
  raiz = join(tmp, 'codigo')
  poner('README.md', '# Tienda\n')
  poner('src/index.ts', "import { cobrar } from './pagos/cobrar'\ncobrar()\n")
  poner('src/pagos/cobrar.ts', 'export const cobrar = () => 1\n')
  poner('.env', 'CLAVE=1\n')
})
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

const pagina = (id: string, archivos: string[]): AFondoPagina => ({ id, titulo: id, descripcion: '', archivos, estado: 'lista' })
const archivo = (ruta: string, usa: string[] = [], lineas = 100): ArchivoLeido => ({ ruta, lineas, codigo: true, usa })

describe('leer el código', () => {
  it('saca archivos, líneas y quién usa a quién, sin claves', async () => {
    const xs = await leerCodigo(raiz)
    expect(xs.map((a) => a.ruta)).toEqual(['README.md', 'src/index.ts', 'src/pagos/cobrar.ts'])
    expect(xs[1]).toMatchObject({ lineas: 2, usa: ['src/pagos/cobrar.ts'] })
    expect(['.env', '.env.local', 'a/id_rsa', 'cert.pem', 'package-lock.json'].some(sirve)).toBe(false)
    expect(sirve('.env.example')).toBe(false)
  })
  it.skipIf(process.platform === 'win32')('no sale de la carpeta, ni con un enlace simbólico', async () => {
    writeFileSync(join(tmp, 'secreto.ts'), 'x')
    symlinkSync(join(tmp, 'secreto.ts'), join(raiz, 'enlace.ts'))
    expect(await leerTexto(raiz, 'enlace.ts')).toBeNull()
    expect(await leerTexto(raiz, '../secreto.ts')).toBeNull()
  })
  it('lo privado de kywai no se lee ni pidiendo su carpeta de datos o la de encima', async () => {
    poner('datos/config.json', '{"codigo":"x"}')
    poner('datos/workspace/p1/a.ts', 'export {}\n')
    setRutasPrivadas({ data: join(raiz, 'datos'), workspaces: [join(raiz, 'datos', 'workspace')] })
    try {
      expect(await leerTexto(join(raiz, 'datos'), 'config.json')).toBeNull()
      expect((await leerCodigo(raiz)).map((a) => a.ruta).filter((r) => r.startsWith('datos/'))).toEqual(['datos/workspace/p1/a.ts'])
    } finally {
      setRutasPrivadas(null)
    }
  })
  it('sigue los import de varios lenguajes', () => {
    const de = (x: Record<string, string>, ruta: string): string[] => enlazar(new Map(Object.entries(x))).get(ruta) ?? []
    expect(de({ 'tsconfig.json': '{"compilerOptions":{"paths":{"@/*":["src/*"]}}, /* x */}', 'src/a.ts': "import '@/b.js'", 'src/b.ts': '' }, 'src/a.ts')).toEqual(['src/b.ts'])
    expect(de({ 'app/main.py': 'from .db import guardar\n', 'app/db.py': '', 'app/__init__.py': '' }, 'app/main.py')).toEqual(['app/db.py'])
    expect(de({ 'go.mod': 'module x.io/t\n', 'main.go': 'import "x.io/t/db"\n', 'db/db.go': 'package db' }, 'main.go')).toEqual(['db/db.go'])
    expect(de({ 'popup.html': '<script src="popup.js"></script>', 'popup.js': '' }, 'popup.html')).toEqual(['popup.js'])
    expect(de({ 'fondo.js': "importScripts('lib/reglas.js')", 'lib/reglas.js': '' }, 'fondo.js')).toEqual(['lib/reglas.js'])
  })
})

describe('el mapa', () => {
  it('coloca cada parte: dónde empieza, en medio, la base y aparte', () => {
    const m = hacerMapa([archivo('cli/a.ts', ['motor/b.ts']), archivo('motor/b.ts', ['datos/c.ts']), archivo('datos/c.ts'), archivo('sola/d.ts')], [])
    expect(Object.fromEntries(m.bloques.map((b) => [b.nombre, b.fila]))).toEqual({ cli: 'empieza', motor: 'medio', datos: 'base', sola: 'aparte' })
  })
  it('las que se usan en círculo van juntas, en medio, y las pruebas no cuentan', () => {
    const m = hacerMapa([archivo('a/x.ts', ['b/x.ts']), archivo('b/x.ts', ['a/x.ts']), archivo('test/x.test.ts', ['a/x.ts'])], [])
    expect(m.bloques.map((b) => b.fila)).toEqual(['medio', 'medio'])
  })
  it('un archivo que no nombra ninguna página va con la parte que lo usa; una carpeta suelta sigue sin explicar', () => {
    const xs = [archivo('src/pagos/cobrar.ts', ['src/pagos/iva.ts']), archivo('src/pagos/iva.ts'), archivo('robots/r.ts')]
    const ps = [pagina('Pagos', ['src/pagos/cobrar.ts'])]
    expect(hacerMapa(xs, ps).bloques[0]).toMatchObject({ pagina: 'Pagos', lineas: 200 })
    expect(sinCubrir(xs, ps)).toEqual(['robots'])
  })
})

describe('lo que contesta el agente', () => {
  const xs = [archivo('src/pagos/cobrar.ts', [], 40), archivo('README.md', [], 5)]
  it('el índice solo se queda con rutas que existen', () => {
    expect(leerIndice('Aquí va:\n{"paginas":[{"titulo":"Pagos","descripcion":"x","archivos":["./src/pagos/cobrar.ts","inventado.ts"]}]}', xs)![0].archivos).toEqual(['src/pagos/cobrar.ts'])
    expect(leerIndice('no sé', xs)).toBeNull()
  })
  it('una cita que no existe se quita, una a medias se completa y las líneas no se pasan del final', () => {
    expect(limpiarPagina('# Título\n\nUno [[cobrar.ts:3-900]]. Dos [[nada.ts:1]]. Tres `[[tienda/README.md:2]]`. Cuatro [[README.md:99]].', xs)).toBe('Uno [[src/pagos/cobrar.ts:3-40]]. Dos. Tres [[README.md:2]]. Cuatro [[README.md]].')
  })
})

describe('repoDe', () => {
  it.each([
    ['Yiku21/kywai', 'https://github.com/Yiku21/kywai.git'],
    ['https://github.com/a/b/tree/main/src?x=1', 'https://github.com/a/b.git'],
    ['github.com/a/b.git', 'https://github.com/a/b.git'],
    ['git@gitlab.com:g/s/r.git', 'https://gitlab.com/g/s/r.git']
  ])('%s', (x, url) => expect(repoDe(x)?.url).toBe(url))
  it.each(['hola', '--upload-pack=x/y', 'file:///etc/x', 'ext::sh -c x/y', '../a', 'http://a.com/b/c'])('no vale: %s', (x) => expect(repoDe(x)).toBeNull())
})

describe('AFondo', () => {
  const indice = '{"paginas":[{"titulo":"General","descripcion":"d","archivos":["README.md"]},{"titulo":"Pagos","descripcion":"d","archivos":["src/pagos"]}]}'
  let preguntar: ReturnType<typeof vi.fn<AFondoDeps['preguntar']>>
  const nuevo = (mas: Partial<AFondoDeps> = {}): AFondo =>
    new AFondo({ dir: () => join(tmp, 'guias'), proyecto: () => ({ nombre: 'Tienda', raiz }), ruta: (x) => x, preguntar, aLaVez: () => 2, cambio: () => undefined, ...mas })
  const hasta = (a: AFondo, id: string, estado: string): Promise<void> => vi.waitFor(async () => expect((await a.detalle(id)).estado).toBe(estado))
  beforeEach(() => {
    preguntar = vi.fn(async (encargo) => {
      const x = await encargo(50_000)
      expect(x).not.toContain('CLAVE=1')
      return { ok: true, texto: x.includes('Responde ÚNICAMENTE') ? indice : 'Esto cobra. [[src/pagos/cobrar.ts:1]]', agente: 'Claude' }
    })
  })

  it('un proyecto: índice, páginas, aviso y guardado; al reabrir sigue ahí', async () => {
    const lista = vi.fn()
    const a = nuevo({ lista })
    const { id } = a.crear({ projectId: 'p1' })
    await hasta(a, id, 'listo')
    const d = await a.detalle(id)
    expect(d.paginas.map((p) => [p.titulo, p.estado])).toEqual([['General', 'lista'], ['Pagos', 'lista']])
    expect(lista).toHaveBeenCalledOnce()
    expect(a.crear({ projectId: 'p1' }).id).toBe(id)
    expect((await nuevo().detalle(id)).listas).toBe(2)
    expect((await a.trozo(id, 'src/pagos/cobrar.ts')).total).toBe(1)
    await expect(a.trozo(id, '.env')).rejects.toThrow()
    await expect(a.trozo(id, '../../etc/passwd')).rejects.toThrow()
  })
  it('dice qué página se ha quedado vieja', async () => {
    const a = nuevo()
    const { id } = a.crear({ projectId: 'p1' })
    await hasta(a, id, 'listo')
    const luego = Date.now() / 1000 + 60
    utimesSync(join(raiz, 'src/pagos/cobrar.ts'), luego, luego)
    expect((await a.detalle(id)).paginas.map((p) => !!p.vieja)).toEqual([false, true])
  })
  it('lo de fuera se explica con el agente en una carpeta vacía; un proyecto propio, en la suya', async () => {
    const a = nuevo()
    await hasta(a, a.crear({ valor: raiz }).id, 'listo')
    expect(preguntar.mock.calls.every(([, o]) => o.cwd === undefined)).toBe(true)
    preguntar.mockClear()
    await hasta(a, a.crear({ projectId: 'p1' }).id, 'listo')
    expect(preguntar.mock.calls.every(([, o]) => o.cwd === raiz)).toBe(true)
  })
  it('se para, y al seguir solo escribe lo que faltaba', async () => {
    let soltar: () => void = () => undefined
    const normal = preguntar.getMockImplementation()!
    preguntar.mockImplementation(async (encargo, o) => {
      if ((await encargo(50_000)).includes('Página: «Pagos»')) await new Promise<void>((r) => ((soltar = r), o.signal.addEventListener('abort', () => r())))
      return normal(encargo, o)
    })
    const a = nuevo()
    const { id } = a.crear({ projectId: 'p1' })
    await vi.waitFor(async () => expect((await a.detalle(id)).listas).toBe(1))
    expect(() => a.reescribir(id)).toThrow()
    a.parar(id)
    await hasta(a, id, 'parado')
    preguntar.mockClear()
    a.seguir(id)
    await vi.waitFor(() => expect(preguntar).toHaveBeenCalled())
    await vi.waitFor(() => (soltar(), expect(a.listar()[0].estado).toBe('listo')))
    expect(preguntar).toHaveBeenCalledOnce()
  })
  it('borrar mientras escribe quita solo lo de A fondo y no revive', async () => {
    const a = nuevo()
    const { id } = a.crear({ valor: raiz })
    a.borrar(id)
    await new Promise((r) => setTimeout(r, 60))
    expect(a.listar()).toEqual([])
    expect(existsSync(join(tmp, 'guias', id))).toBe(false)
    expect(existsSync(join(raiz, 'README.md'))).toBe(true)
  })
  it('un repositorio se descarga una vez; si falla, lo dice', async () => {
    const a = nuevo({ clonar: async (_url, destino) => (mkdirSync(destino, { recursive: true }), writeFileSync(join(destino, 'a.ts'), 'x\n')) })
    const { id } = a.crear({ valor: 'dueno/repo' })
    await hasta(a, id, 'listo')
    const b = nuevo({ dir: () => join(tmp, 'otras'), clonar: async () => Promise.reject(new Error('es privado')) })
    const r = b.crear({ valor: 'dueno/repo' })
    await hasta(b, r.id, 'error')
    expect((await b.detalle(r.id)).error).toBe('es privado')
    expect(() => b.crear({ valor: './cualquier cosa' })).toThrow()
  })
  it('una web se explica con sus páginas; si contesta git, es un repositorio', async () => {
    const leerWeb = vi.fn(async (_url: string, destino: string) => {
      mkdirSync(destino, { recursive: true })
      writeFileSync(join(destino, 'inicio.md'), '# Agently\nhttps://agently.dev/\n\nHace agentes.\n')
      return { direcciones: { 'inicio.md': 'https://agently.dev/' }, mas: true }
    })
    preguntar.mockImplementation(async (encargo) => {
      const x = await encargo(50_000)
      expect(x).toContain('la web de «agently.dev')
      return { ok: true, texto: x.includes('Responde ÚNICAMENTE') ? '{"paginas":[{"titulo":"General","descripcion":"d","archivos":["inicio.md"]}]}' : 'Hace agentes. [[inicio.md:4]]', agente: 'Claude' }
    })
    const esGit = vi.fn(async (url: string) => url.includes('git.casa.com'))
    const a = nuevo({ leerWeb, esGit, clonar: async (_u, destino) => (mkdirSync(destino, { recursive: true }), writeFileSync(join(destino, 'a.ts'), 'x\n')) })
    const { id } = a.crear({ valor: 'https://agently.dev/' })
    await hasta(a, id, 'listo')
    expect(esGit).not.toHaveBeenCalled()
    const d = await a.detalle(id)
    expect(d).toMatchObject({ nombre: 'agently.dev', origen: { tipo: 'web' }, webSigue: true, direcciones: { 'inicio.md': 'https://agently.dev/' }, sinCubrir: [] })
    expect(d.commit).toBeUndefined()
    expect(d.paginas[0]).toMatchObject({ texto: 'Hace agentes. [[inicio.md:4]]' })
    expect(a.crear({ valor: 'agently.dev' }).id).toBe(id)
    expect(a.listar()[0]).not.toHaveProperty('direcciones')
    preguntar.mockResolvedValue({ ok: true, texto: indice, agente: 'Claude' })
    const g = a.crear({ valor: 'https://git.casa.com/equipo/app' })
    await hasta(a, g.id, 'listo')
    expect((await a.detalle(g.id)).origen).toEqual({ tipo: 'repo', valor: 'https://git.casa.com/equipo/app.git' })
    expect(a.crear({ valor: 'https://git.casa.com/equipo/app' }).id).toBe(g.id)
    expect(a.crear({ valor: 'https://github.com/a/b' }).origen.tipo).toBe('repo')
  })
  it('contesta preguntas, guarda el fallo si lo hay y se pueden borrar', async () => {
    const a = nuevo()
    const { id } = a.crear({ projectId: 'p1' })
    await hasta(a, id, 'listo')
    expect((await a.preguntar(id, { pregunta: '¿Dónde se cobra?' })).respuesta).toContain('[[src/pagos/cobrar.ts:1]]')
    preguntar.mockResolvedValueOnce({ ok: false, error: 'sin cuota' })
    const mala = await a.preguntar(id, { pregunta: '¿Y ahora?' })
    expect(mala.error).toBe('sin cuota')
    a.olvidarPregunta(id, mala.id)
    expect((await a.detalle(id)).preguntas).toHaveLength(1)
  })
})
