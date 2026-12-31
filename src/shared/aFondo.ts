// «Investigación» (24 dic 2026; al principio se llamó «A fondo» y el código conserva ese nombre): das un repositorio, una carpeta o un archivo y kywai lo explica por páginas, con enlaces a
// las líneas de donde sale cada cosa, diagramas, un mapa del código y preguntas. El motor está en main/aFondo/ y la
// pantalla en renderer/src/ui/aFondo/. Aquí, lo que comparten los dos.

export type AFondoTipo = 'tema' | 'proyecto' | 'repo' | 'carpeta' | 'archivo' | 'web' | 'documento'
export type AFondoEstado = 'leyendo' | 'indice' | 'escribiendo' | 'listo' | 'parado' | 'error'
export type AFondoPaginaEstado = 'pendiente' | 'escribiendo' | 'lista' | 'error'

export interface AFondoOrigen {
  tipo: AFondoTipo
  /** Lo que se quiere averiguar («tema»), la dirección del repositorio o de la web, la ruta de la carpeta, del archivo o del documento (o la dirección de la que se bajó); en un proyecto de kywai, su id. */
  valor: string
}

export interface AFondoPagina {
  id: string
  titulo: string
  /** Una frase: lo que se aprende en esta página. */
  descripcion: string
  /** Archivos y carpetas (rutas con «/», desde la raíz) de los que habla. */
  archivos: string[]
  estado: AFondoPaginaEstado
  /** Markdown con las citas como [[ruta:10-20]]. */
  texto?: string
  agente?: string
  error?: string
  /** Cuándo se leyó el código con el que está escrita. */
  en?: number
  /** Alguno de sus archivos ha cambiado desde entonces (solo en lo que pide la pantalla). */
  vieja?: boolean
  /** De un tema: la respuesta corta, que se escribe la última con lo que encontraron las demás. */
  resumen?: boolean
  /** De un tema: lo que se busca en internet para esta página. */
  busquedas?: string[]
  /** De un tema: quién la comprobó contra sus fuentes, cuántas cosas corrigió y lo que no pudo arreglar solo. */
  revisada?: string
  corregidas?: number
  dudas?: string[]
}

export interface AFondoPregunta {
  id: string
  pregunta: string
  respuesta?: string
  agente?: string
  error?: string
  en: number
}

/** Por dónde va la lectura de un documento: instalar el lector (solo la primera vez), bajarlo, sus páginas y las escaneadas. */
export interface AFondoAvance {
  fase: 'preparar' | 'bajar' | 'leer' | 'escaneo'
  hecho?: number
  total?: number
}

/** Lo justo para la lista. */
export interface AFondoResumen {
  id: string
  nombre: string
  origen: AFondoOrigen
  estado: AFondoEstado
  /** Quién lo escribió (o lo está escribiendo). */
  agente?: string
  /** El agente elegido; sin él, elige kywai. */
  agenteId?: string
  commit?: string
  creado: number
  actualizado: number
  error?: string
  paginas: number
  listas: number
  /** Mientras se lee un documento. */
  avance?: AFondoAvance
  /** De un documento: sus páginas, las que se pudieron leer y con qué (MinerU o el lector sencillo, sin tablas ni escaneos). */
  documento?: { total: number; leidas: number; lector: 'mineru' | 'sencillo' }
}

export interface AFondoDetalle extends Omit<AFondoResumen, 'paginas'> {
  paginas: AFondoPagina[]
  preguntas: AFondoPregunta[]
  /** Carpetas con código de las que no habla ninguna página. */
  sinCubrir: string[]
  /** De una web o un tema: la dirección de la que salió cada archivo. */
  direcciones?: Record<string, string>
  /** De una web: tiene más páginas de las que se leyeron. */
  webSigue?: boolean
}

/** Dónde queda una parte: nadie la usa y ella usa a otras, las dos cosas, solo la usan, o ninguna. Las que se usan en círculo van juntas. */
export type AFondoFila = 'empieza' | 'medio' | 'base' | 'aparte'
export const AFONDO_FILAS: readonly AFondoFila[] = ['empieza', 'medio', 'base', 'aparte']

export interface AFondoBloque {
  id: string
  nombre: string
  descripcion?: string
  /** La página que habla de esta parte (sin ella, es una carpeta suelta). */
  pagina?: string
  lineas: number
  archivos: string[]
  fila: AFondoFila
  /** Ids de los bloques que usa y de los que lo usan. */
  usa: string[]
  usadoPor: string[]
}

export interface AFondoMapa {
  archivos: number
  lineas: number
  bloques: AFondoBloque[]
}

export interface AFondoTrozo {
  ruta: string
  desde: number
  /** Líneas del archivo en total. */
  total: number
  lineas: string[]
}

export interface AFondoCita {
  ruta: string
  desde?: number
  hasta?: number
}

/** ¿Es algo que averiguar en internet, y no una dirección o una ruta mal escrita? */
export function esTema(valor: string): boolean {
  const x = valor.trim()
  if (!/\p{L}{2}/u.test(x) || /^(~|\.{1,2})?[\\/]|^[a-z]:[\\/]/i.test(x)) return false
  return /\s/.test(x) || !/[./\\:@~]/.test(x)
}

/** [[ruta]], [[ruta:12]] o [[ruta:12-30]]. */
export const CITA_RE = /\[\[([^[\]\n]+?)(?::L?(\d+)(?:\s*[-–]\s*L?(\d+))?)?\]\]/g

/** Cambia algo solo fuera de los bloques de código (```). */
export function fueraDeCodigo(texto: string, fn: (trozo: string) => string): string {
  return texto
    .split(/(^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\2[ \t]*$)/m)
    .flatMap((x, i) => (i % 3 === 2 ? [] : [i % 3 === 1 ? x : fn(x)]))
    .join('')
}

const PREFIJO = '#cita?'

/** Las citas como enlaces de Markdown que la pantalla convierte en su ficha de archivo. */
export function citasAEnlaces(texto: string): string {
  return fueraDeCodigo(texto, (x) =>
    x.replace(CITA_RE, (_todo, ruta: string, desde?: string, hasta?: string) => {
      const q = new URLSearchParams({ r: ruta.trim() })
      if (desde) q.set('l', hasta ? `${desde}-${hasta}` : desde)
      // Los paréntesis cerrarían el enlace antes de tiempo («app/(tabs)/index.tsx»).
      return `[·](${PREFIJO}${q.toString().replace(/\(/g, '%28').replace(/\)/g, '%29')})`
    })
  )
}

/** Lo contrario: qué cita lleva un enlace, o null si es un enlace normal. */
export function leerEnlaceCita(href: string | undefined): AFondoCita | null {
  if (!href?.startsWith(PREFIJO)) return null
  const q = new URLSearchParams(href.slice(PREFIJO.length))
  const ruta = q.get('r')
  if (!ruta) return null
  const [desde, hasta] = (q.get('l') ?? '').split('-').map(Number)
  return { ruta, ...(desde ? { desde, hasta: hasta || desde } : {}) }
}

export interface AFondoApartado {
  /** Con el número de su línea: `apartado-12`. */
  id: string
  titulo: string
}

/** Los apartados («## …») de una página, para «En esta página». */
export function apartados(texto: string): AFondoApartado[] {
  // El código se vacía sin mover las líneas: un «##» de dentro no es un apartado.
  const sinCodigo = texto.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm, (x) => x.replace(/[^\n]/g, ''))
  return sinCodigo.split('\n').flatMap((l, i) => {
    const m = /^##[ \t]+(.+?)[ \t]*#*$/.exec(l)
    return m ? [{ id: `apartado-${i + 1}`, titulo: m[1].replace(CITA_RE, '').replace(/[`*_]/g, '').trim() }] : []
  })
}
