// Las «señales visuales» de las fichas y los marcos de kywai Colab, como en el tablero de Miro del equipo: el estado de cada
// cosa en su color (hecho verde, en marcha azul, esperando ámbar, fallo rojo, idea violeta), los campos «**Estado:** …» como
// una etiqueta de color, «**Pendiente:** …» o «**Nota:** …» como un pósit amarillo dentro de la ficha y los enlaces que se
// pueden pulsar. Todo sale del texto que ya hay (sin pedirle nada al agente ni a quien escribe), así lo viejo también se ve
// mejor. Aquí solo hay cuentas (sin pantalla), para probarlas; PizarraItemView y PizarraView las pintan.

export type Tono = 'hecho' | 'marcha' | 'espera' | 'fallo' | 'idea' | 'info'

/** Los colores de cada tono (fijos: las fichas son papel blanco en todos los temas). `fuerte` para franjas y puntos, `suave` de fondo y `texto` encima del suave. */
export const COLORES_TONO: Record<Tono, { fuerte: string; suave: string; texto: string }> = {
  hecho: { fuerte: '#16a34a', suave: '#dcfce7', texto: '#14532d' },
  marcha: { fuerte: '#2563eb', suave: '#dbeafe', texto: '#1e3a8a' },
  espera: { fuerte: '#d97706', suave: '#fef3c7', texto: '#78350f' },
  fallo: { fuerte: '#dc2626', suave: '#fee2e2', texto: '#7f1d1d' },
  idea: { fuerte: '#7c3aed', suave: '#ede9fe', texto: '#4c1d95' },
  info: { fuerte: '#475569', suave: '#e2e8f0', texto: '#1e293b' }
}

const sinAcentos = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// El orden importa: «no funciona» es fallo aunque diga «funciona», y «esperando el sí» es espera aunque luego diga «hecho».
const REGLAS: Array<[Tono, RegExp]> = [
  ['fallo', /\b(fallo|fallos|falla|error|errores|roto|rota|bloquead[oa]|bug|bugs|no funciona|incidencia|cancelad[oa]|rechazad[oa]|failed|broken|blocked)\b/],
  ['espera', /\b(esperando|espera|pendiente|pendientes|por hacer|por revisar|en revision|sin empezar|falta|to do|waiting|pending|review)\b/],
  ['marcha', /\b(en marcha|en curso|haciendo|en proceso|abierto|abierta|borrador|probando|in progress|doing|wip|draft|open)\b/],
  ['hecho', /\b(hecho|hechos|hecha|terminad[oa]|completad[oa]|fusionad[oa]|publicad[oa]|resuelt[oa]|listo|cerrad[oa]|ok|done|merged|shipped|fixed|arreglad[oa])\b/],
  ['idea', /\b(idea|ideas|propuesta|propuestas|sugerencia|quizas|futuro|backlog|inspiracion)\b/]
]

/** El tono de un texto corto (un estado, un tipo o el nombre de un marco), o null si no dice nada claro. */
export function tonoDe(texto: string): Tono | null {
  const t = sinAcentos(texto.replace(/\*\*/g, ' '))
  if (!t.trim()) return null
  for (const [tono, re] of REGLAS) if (re.test(t)) return tono
  return null
}

/** Una línea «**Nombre:** valor» de una ficha (campo), o null. */
export function campoDeLinea(linea: string): { nombre: string; valor: string } | null {
  const m = linea.trim().match(/^\*\*([^*\n]{1,32}?):\*\*\s*(.*)$/) ?? linea.trim().match(/^\*\*([^*\n]{1,32}?)\*\*:\s*(.*)$/)
  if (!m) return null
  return { nombre: m[1].trim(), valor: m[2].trim() }
}

/** ¿El campo es de los que se pintan como etiqueta de color (el estado)? */
export const esCampoEstado = (nombre: string): boolean => /^(estado|status|state|etat|état|situacion|situación)$/i.test(nombre.trim())

/** ¿El campo es una nota que va como pósit amarillo (lo que falta, un aviso, una nota)? */
export const esCampoPosit = (nombre: string): boolean =>
  /^(pendiente|pendientes|falta|nota|notas|ojo|aviso|importante|recuerda|pending|note|todo|to do|warning)$/i.test(nombre.trim())

/**
 * El tono de una ficha entera (para su franja de color): primero su campo «Estado», si no el tipo de la línea gris
 * («_30 nov · Codex · arreglo_», la última parte) y si no nada. Un pendiente vacío o «nada» no cuenta.
 */
export function tonoDeFicha(md: string): Tono | null {
  let delTipo: Tono | null = null
  for (const cruda of md.split('\n')) {
    const linea = cruda.trim()
    const c = campoDeLinea(linea)
    if (c && esCampoEstado(c.nombre)) {
      const t = tonoDe(c.valor)
      if (t) return t
    }
    const meta = linea.match(/^_([^_].*[^_]|[^_])_$/)
    if (meta && !delTipo) {
      const partes = meta[1].split(/\s+·\s+/)
      delTipo = partes.length > 1 ? tonoDe(partes[partes.length - 1]) : null
    }
  }
  return delTipo
}

/** ¿El valor de un pósit dice que no falta nada («nada», «—», «ninguno»)? Entonces no se pinta como pósit. */
export const positVacio = (valor: string): boolean => /^(nada|ninguno|ninguna|-+|—|n\/a|none|nothing|no)\.?$/i.test(valor.trim()) || !valor.trim()

export interface Segmento {
  t: string
  negrita: boolean
  /** Si es un enlace, adónde lleva (solo http y https). */
  url?: string
}

const RE_ENLACE = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?»”])/g

/** Parte un trozo de texto (sin negritas) en texto normal y enlaces: «[texto](url)» y las direcciones sueltas. */
function partirEnlaces(s: string, negrita: boolean): Segmento[] {
  const out: Segmento[] = []
  let desde = 0
  for (const m of s.matchAll(RE_ENLACE)) {
    const i = m.index ?? 0
    if (i > desde) out.push({ t: s.slice(desde, i), negrita })
    if (m[1] && m[2]) out.push({ t: m[1], negrita, url: m[2] })
    else out.push({ t: m[3], negrita, url: m[3] })
    desde = i + m[0].length
  }
  if (desde < s.length) out.push({ t: s.slice(desde), negrita })
  return out
}

/** Negritas (**así**) y enlaces de una línea, en trozos. Un «**» sin cerrar se deja tal cual. */
export function segmentosRicos(s: string): Segmento[] {
  const partes = s.split('**')
  const cerrado = partes.length % 2 === 1
  return partes
    .map((t, i) => ({ t: cerrado || i < partes.length - 1 ? t : '**' + t, negrita: cerrado && i % 2 === 1 }))
    .filter((p) => p.t !== '')
    .flatMap((p) => partirEnlaces(p.t, p.negrita))
}

/** Solo se abren enlaces web (nunca file:, javascript: ni nada raro). */
export const enlaceSeguro = (url: string): boolean => /^https?:\/\/[^\s]+$/i.test(url)
