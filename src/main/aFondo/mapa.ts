// El mapa del código de «Investigación»: junta los archivos en partes (las páginas que hablan de ellos y, lo que no cubre
// ninguna, por carpetas) y las coloca según quién usa a quién.
import { posix } from 'node:path'
import type { AFondoBloque, AFondoMapa, AFondoPagina } from '@shared/aFondo'
import type { ArchivoLeido } from './leerCodigo'

/** Carpetas que solo agrupan: su contenido se reparte un nivel más abajo. */
const AGRUPAN = new Set(['src', 'packages', 'apps', 'libs', 'lib', 'crates', 'modules', 'services', 'plugins', 'cmd', 'internal', 'pkg', 'app'])

/** La carpeta con la que se agrupa un archivo; '' si está en la raíz. */
export function carpetaDe(ruta: string): string {
  const dirs = ruta.split('/').slice(0, -1)
  let n = 1
  while (n < dirs.length && n < 3 && AGRUPAN.has(dirs[n - 1])) n++
  return dirs.slice(0, n).join('/')
}

export const cubre = (patron: string, ruta: string): boolean => patron === ruta || ruta.startsWith(`${patron.replace(/\/+$/, '')}/`)

/** La página a la que pertenece un archivo: la que lo nombra de forma más concreta. */
function paginaDe(ruta: string, paginas: readonly AFondoPagina[]): AFondoPagina | undefined {
  let mejor: AFondoPagina | undefined
  let largo = 0
  for (const p of paginas)
    for (const a of p.archivos)
      if (a.length > largo && cubre(a, ruta)) {
        mejor = p
        largo = a.length
      }
  return mejor
}

/** Las carpetas con código que no toca ninguna página, de más a menos líneas. */
export function sinCubrir(archivos: readonly ArchivoLeido[], paginas: readonly AFondoPagina[]): string[] {
  const lineas = new Map<string, number>()
  for (const a of archivos) if (a.codigo && !paginaDe(a.ruta, paginas)) lineas.set(carpetaDe(a.ruta), (lineas.get(carpetaDe(a.ruta)) ?? 0) + a.lineas)
  // Una carpeta de la que ya habla alguna página no está «sin cubrir» porque le quede un archivo suelto.
  const tocadas = new Set(archivos.filter((a) => paginaDe(a.ruta, paginas)).map((a) => carpetaDe(a.ruta)))
  // Con menos de 50 líneas no da para una página.
  return [...lineas].filter(([c, n]) => c && n >= 50 && !tocadas.has(c)).sort((a, b) => b[1] - a[1]).map(([c]) => c)
}

/** Los grupos de partes que se usan en círculo (Tarjan); una parte sin círculo es su propio grupo. */
function anillos(usa: ReadonlyMap<string, readonly string[]>): string[][] {
  const orden = new Map<string, number>()
  const bajo = new Map<string, number>()
  const pila: string[] = []
  const out: string[][] = []
  const ver = (id: string): void => {
    orden.set(id, orden.size)
    bajo.set(id, orden.get(id)!)
    pila.push(id)
    for (const x of usa.get(id)!) {
      if (!orden.has(x)) ver(x)
      if (pila.includes(x)) bajo.set(id, Math.min(bajo.get(id)!, bajo.get(x)!))
    }
    if (bajo.get(id) === orden.get(id)) out.push(pila.splice(pila.indexOf(id)))
  }
  for (const id of usa.keys()) if (!orden.has(id)) ver(id)
  return out
}

const PRUEBA = /(^|\/)(tests?|__tests__|__mocks__|fixtures|e2e|spec)\/|[._](test|spec)\.\w+$|(^|\/)test_[^/]+\.py$|_test\.(go|py|dart)$/

/**
 * De qué página es cada archivo: las que lo nombran y, para los que no nombra ninguna, la parte con la que más se junta
 * (los archivos que lo usan y los de su carpeta que usa él). Por rondas, para que las partes crezcan desde lo nombrado.
 */
function reparto(archivos: readonly ArchivoLeido[], paginas: readonly AFondoPagina[]): Map<string, AFondoPagina> {
  const de = new Map<string, AFondoPagina>()
  for (const a of archivos) {
    const p = paginaDe(a.ruta, paginas)
    if (p) de.set(a.ruta, p)
  }
  const vecinos = new Map<string, string[]>()
  const juntar = (a: string, b: string): void => void (vecinos.get(a) ?? vecinos.set(a, []).get(a)!).push(b)
  for (const a of archivos)
    for (const r of a.usa) {
      juntar(r, a.ruta)
      if (posix.dirname(r) === posix.dirname(a.ruta)) juntar(a.ruta, r)
    }
  for (let ronda = 0; ronda < 10; ronda++) {
    const nuevos: [string, AFondoPagina][] = []
    for (const a of archivos) {
      if (de.has(a.ruta)) continue
      const votos = new Map<AFondoPagina, number>()
      for (const v of vecinos.get(a.ruta) ?? []) {
        const p = de.get(v)
        if (p) votos.set(p, (votos.get(p) ?? 0) + 1)
      }
      const mejor = [...votos].sort((x, y) => y[1] - x[1])[0]
      if (mejor) nuevos.push([a.ruta, mejor[0]])
    }
    if (!nuevos.length) break
    for (const [r, p] of nuevos) de.set(r, p)
  }
  return de
}

export function hacerMapa(archivos: readonly ArchivoLeido[], paginas: readonly AFondoPagina[]): AFondoMapa {
  const codigo = archivos.filter((a) => a.codigo)
  // Las pruebas lo usan todo: con ellas, todo lo demás parecería la base.
  const sinPruebas = codigo.filter((a) => !PRUEBA.test(a.ruta))
  const vistos = sinPruebas.length ? sinPruebas : codigo.length ? codigo : archivos
  const suPagina = reparto(vistos, paginas)
  const bloques = new Map<string, AFondoBloque>()
  const de = new Map<string, string>()
  const veces = new Map<string, number>()
  for (const a of vistos) {
    const p = suPagina.get(a.ruta)
    const carpeta = carpetaDe(a.ruta)
    const id = p ? `p:${p.id}` : `c:${carpeta}`
    let b = bloques.get(id)
    if (!b) {
      b = { id, nombre: p?.titulo ?? carpeta, ...(p ? { pagina: p.id, descripcion: p.descripcion } : {}), lineas: 0, archivos: [], fila: 'aparte', usa: [], usadoPor: [] }
      bloques.set(id, b)
    }
    b.lineas += a.lineas
    b.archivos.push(a.ruta)
    de.set(a.ruta, id)
  }
  for (const a of vistos) {
    const desde = de.get(a.ruta)!
    for (const r of a.usa) {
      const hasta = de.get(r)
      if (!hasta || hasta === desde) continue
      veces.set(`${desde}>${hasta}`, (veces.get(`${desde}>${hasta}`) ?? 0) + 1)
      const x = bloques.get(desde)!
      const y = bloques.get(hasta)!
      if (!x.usa.includes(hasta)) x.usa.push(hasta)
      if (!y.usadoPor.includes(desde)) y.usadoPor.push(desde)
    }
  }
  // Un import suelto en contra de decenas no cambia quién se apoya en quién: para colocarlas, manda el sentido fuerte.
  const usa = new Map([...bloques.values()].map((b) => [b.id, b.usa.filter((x) => (veces.get(`${b.id}>${x}`) ?? 0) * 4 > (veces.get(`${x}>${b.id}`) ?? 0))]))
  for (const anillo of anillos(usa)) {
    const sale = anillo.some((x) => usa.get(x)!.some((y) => !anillo.includes(y)))
    const entra = [...usa].some(([x, ys]) => !anillo.includes(x) && ys.some((y) => anillo.includes(y)))
    // Las que se usan en círculo van juntas, en medio: ninguna es antes que otra.
    const fila = anillo.length > 1 || (sale && entra) ? 'medio' : sale ? 'empieza' : entra ? 'base' : 'aparte'
    for (const x of anillo) bloques.get(x)!.fila = fila
  }
  return {
    archivos: vistos.length,
    lineas: vistos.reduce((n, a) => n + a.lineas, 0),
    bloques: [...bloques.values()].sort((a, b) => b.lineas - a.lineas)
  }
}
