// «Estilos», «Traducir» y «Ocultar» de la barra de selección de kywai Colab, como en Miro: una paleta de 5 colores se reparte
// entre todo lo seleccionado de una vez (notas, formas, fichas, listas y textos), se puede quitar, y lo seleccionado se puede
// traducir (se lo pide al equipo de kywai) u ocultar a quien solo mira. Aquí solo hay cuentas (sin pantalla), para probarlas.
import type { PizarraItem } from '@shared/pizarraItems'
import { formaPorId, type FormaDef } from './pizarraFormas'

/** Las paletas (5 colores cada una), parecidas a las de Miro: tierras, pastel, vivas, frías… */
export const PALETAS: string[][] = [
  ['#2f3b1f', '#fbf8e7', '#6b7a3a', '#d9a55b', '#b86a2b'],
  ['#2b1d1f', '#9dbec6', '#c7c4bc', '#8f7b6c', '#5c4a3f'],
  ['#8a9a93', '#b8c7c2', '#d9dad4', '#a8ab9f', '#5f5b52'],
  ['#ef8fb0', '#dd4f87', '#f1d9e2', '#dcc3d1', '#f2d6b3'],
  ['#3b3a5a', '#5e64ad', '#a8a6cc', '#7a0f1c', '#f1eff0'],
  ['#ffd23f', '#14213d', '#fca5a5', '#4361ee', '#f25c7a'],
  ['#14a38b', '#ff6f91', '#3a86ff', '#f4c430', '#22223b'],
  ['#4361ee', '#ffd60a', '#f7aef8', '#ffb4a2', '#7bd389'],
  ['#0f9d58', '#ff6d00', '#9b5de5', '#f4a261', '#0033ff'],
  ['#e8a74a', '#d1495b', '#00798c', '#30638e', '#003d5b'],
  ['#c89f82', '#e3c9b3', '#e7dccb', '#b8b39a', '#9a9a80'],
  ['#8ecae6', '#219ebc', '#023047', '#fb8500', '#ffb703'],
  ['#0d6e6e', '#83c5be', '#edf6f9', '#ffddd2', '#e29578'],
  ['#e63946', '#f1faee', '#a8dadc', '#457b9d', '#1d3557'],
  ['#3a0ca3', '#7209b7', '#f72585', '#ff6b00', '#ffbe0b'],
  ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51']
]

/** Los colores de siempre, para «Quitar estilos». */
const COLOR_NOTA = '#fff3bf'
const COLOR_FORMA = '#207efe'
const COLOR_TEXTO = '#111827'

const FORMAS = ['rectangle', 'ellipse', 'rhombus', 'triangle', 'line', 'arrow', 'connector', 'freehand']

/** Qué parte de cada objeto pinta un estilo: el fondo de las notas, las fichas y las listas; el trazo de las formas; la letra del texto. */
function campoDeColor(it: PizarraItem): 'color' | 'fondo' | null {
  if (it.locked) return null
  if (it.kind === 'stickyNote' || it.kind === 'list' || FORMAS.includes(it.kind)) return 'color'
  if (it.kind === 'text') return it.data.documento === true ? 'fondo' : 'color'
  return null
}

/** Los cambios para aplicar una paleta a lo seleccionado: los colores se reparten en orden (de arriba abajo y de izquierda a derecha). */
export function cambiosDeEstilo(items: PizarraItem[], paleta: string[]): Array<{ id: string; data: Record<string, unknown> }> {
  if (!paleta.length) return []
  const orden = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const out: Array<{ id: string; data: Record<string, unknown> }> = []
  let k = 0
  for (const it of orden) {
    const campo = campoDeColor(it)
    if (!campo) continue
    out.push({ id: it.id, data: { ...it.data, [campo]: paleta[k % paleta.length] } })
    k++
  }
  return out
}

/** Los cambios para «Quitar estilos»: cada cosa vuelve a su color de siempre (las fichas, a papel blanco). */
export function cambiosSinEstilo(items: PizarraItem[]): Array<{ id: string; data: Record<string, unknown> }> {
  const out: Array<{ id: string; data: Record<string, unknown> }> = []
  for (const it of items) {
    const campo = campoDeColor(it)
    if (!campo) continue
    if (campo === 'fondo') {
      if (!('fondo' in it.data)) continue
      const { fondo: _f, ...resto } = it.data
      out.push({ id: it.id, data: resto })
      continue
    }
    if (it.kind === 'list') {
      if (!('color' in it.data)) continue
      const { color: _c, ...resto } = it.data
      out.push({ id: it.id, data: resto })
      continue
    }
    const base = it.kind === 'stickyNote' ? COLOR_NOTA : it.kind === 'text' ? COLOR_TEXTO : COLOR_FORMA
    if (it.data.color !== base) out.push({ id: it.id, data: { ...it.data, color: base } })
  }
  return out
}

/** Los colores que llevan ya los objetos (para enseñar «Estilo aplicado»), sin repetir y como mucho 5. */
export function coloresAplicados(items: PizarraItem[]): string[] {
  const vistos: string[] = []
  for (const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const campo = campoDeColor(it)
    const c = campo ? it.data[campo] : undefined
    if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) && !vistos.includes(c.toLowerCase())) vistos.push(c.toLowerCase())
    if (vistos.length >= 5) break
  }
  return vistos
}

/** ¿Están ocultos todos? (entonces el botón los vuelve a enseñar). */
export const todosOcultos = (items: PizarraItem[]): boolean => items.length > 0 && items.every((i) => i.data.oculto === true)

/** Los cambios para ocultar o enseñar lo seleccionado. */
export function cambiosOcultar(items: PizarraItem[], ocultar: boolean): Array<{ id: string; data: Record<string, unknown> }> {
  return items.map((it) => {
    if (ocultar) return { id: it.id, data: { ...it.data, oculto: true } }
    const { oculto: _o, ...resto } = it.data
    return { id: it.id, data: resto }
  })
}

/** Los idiomas de «Traducir» (con su nombre en su propio idioma, como en Miro). */
export const IDIOMAS_TRADUCIR: Array<{ id: string; nombre: string }> = [
  { id: 'inglés', nombre: 'English' },
  { id: 'español', nombre: 'Español' },
  { id: 'portugués', nombre: 'Português' },
  { id: 'francés', nombre: 'Français' },
  { id: 'alemán', nombre: 'Deutsch' },
  { id: 'italiano', nombre: 'Italiano' },
  { id: 'chino', nombre: '中文' },
  { id: 'hindi', nombre: 'हिन्दी' },
  { id: 'japonés', nombre: '日本語' },
  { id: 'coreano', nombre: '한국어' }
]

/** La petición al equipo de kywai para traducir lo seleccionado (los IDs ya van en el contexto del mensaje). */
export function peticionTraducir(idioma: string, n: number): string {
  return `Traduce al ${idioma} el texto de ${n === 1 ? 'el objeto seleccionado' : `los ${n} objetos seleccionados`}, cada uno en su sitio con colab_objeto_cambiar: conserva el formato (títulos, línea gris, campos en negrita, viñetas, enlaces) y no muevas, borres ni crees nada más.`
}

/** Las fuentes que se pueden elegir en la barra (como el selector de fuente de Miro), con la familia CSS de cada una. */
export const FUENTES: Record<string, string> = {
  sans: 'var(--font)',
  serif: "Georgia, 'Times New Roman', serif",
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  mano: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive",
  abril: "'Abril Fatface', serif",
  arial: "Arial, Helvetica, sans-serif",
  bangers: "'Bangers', cursive",
  caveat: "'Caveat', cursive",
  garamond: "'EB Garamond', serif",
  fredoka: "'Fredoka', sans-serif",
  georgia: "Georgia, 'Times New Roman', serif",
  graduate: "'Graduate', serif",
  gravitas: "'Gravitas One', serif",
  plexMono: "'IBM Plex Mono', monospace",
  plexSans: "'IBM Plex Sans', sans-serif",
  plexSerif: "'IBM Plex Serif', serif",
  nixie: "'Nixie One', serif",
  noto: "'Noto Sans', sans-serif",
  openSans: "'Open Sans', sans-serif",
  ptSans: "'PT Sans', sans-serif",
  ptNarrow: "'PT Sans Narrow', sans-serif",
  ptSerif: "'PT Serif', serif",
  marker: "'Permanent Marker', cursive",
  rammetto: "'Rammetto One', cursive",
  roboto: "'Roboto', sans-serif",
  robotoMono: "'Roboto Mono', monospace",
  robotoSlab: "'Roboto Slab', serif",
}

/** El nombre que se ve de cada fuente. */
export const NOMBRE_FUENTE: Record<string, string> = {
  sans: 'Inter',
  serif: 'Serif',
  mono: 'Mono',
  mano: 'A mano',
  abril: 'Abril Fatface',
  arial: 'Arial',
  bangers: 'Bangers',
  caveat: 'Caveat',
  garamond: 'EB Garamond',
  fredoka: 'Fredoka',
  georgia: 'Georgia',
  graduate: 'Graduate',
  gravitas: 'Gravitas One',
  plexMono: 'IBM Plex Mono',
  plexSans: 'IBM Plex Sans',
  plexSerif: 'IBM Plex Serif',
  nixie: 'Nixie One',
  noto: 'Noto Sans',
  openSans: 'Open Sans',
  ptSans: 'PT Sans',
  ptNarrow: 'PT Sans Narrow',
  ptSerif: 'PT Serif',
  marker: 'Permanent Marker',
  rammetto: 'Rammetto One',
  roboto: 'Roboto',
  robotoMono: 'Roboto Mono',
  robotoSlab: 'Roboto Slab',
}

/** Los tipos a los que se puede convertir un objeto con texto («Convertir en» de Miro). */
/** Los tipos de siempre a los que se puede convertir; además, cualquier forma de la biblioteca (pizarraFormas). */
export const CONVERTIBLES = ['documento', 'text', 'stickyNote', 'rectangle', 'ellipse', 'triangle', 'rhombus'] as const
export type Convertible = (typeof CONVERTIBLES)[number] | string

/** La forma de la biblioteca que lleva un rectángulo (data.silueta), o null. */
export function siluetaDe(it: { kind: string; data: Record<string, unknown> }): FormaDef | null {
  return it.kind === 'rectangle' ? formaPorId(it.data.silueta) : null
}

/** En qué se ve convertido ahora un objeto (para no ofrecer convertirlo en lo mismo). */
export function tipoConvertible(it: { kind: string; data: Record<string, unknown> }): string {
  if (it.kind === 'text' && it.data.documento === true) return 'documento'
  return siluetaDe(it)?.id ?? it.kind
}

const CONVERTIBLE_DESDE = ['stickyNote', 'text', 'rectangle', 'ellipse', 'rhombus', 'triangle']

/**
 * Convierte un objeto con texto en otro tipo conservando su texto y su formato: una ficha, un texto, una nota o una
 * forma (rectángulo, redondeado, elipse, triángulo, rombo, bocadillo, paralelogramo o estrella). El tamaño se ajusta a lo
 * mínimo razonable de cada tipo. Devuelve null si no se puede.
 */
export function convertir(it: PizarraItem, a: Convertible): { kind: string; w: number; h: number; data: Record<string, unknown> } | null {
  if (!CONVERTIBLE_DESDE.includes(it.kind) || it.locked) return null
  if (it.kind === 'text' && it.data.documento === true) return null
  if (tipoConvertible(it) === a) return null
  const { color: _c, relleno: _r, pegatina: _p, silueta: _s, icono: _i, ...resto } = it.data
  const w = Math.abs(it.w)
  const h = Math.abs(it.h)
  if (a === 'documento') {
    const txt = typeof resto.texto === 'string' ? resto.texto.trim() : ''
    const [primera = '', ...demas] = txt.split('\n')
    const cuerpo = (primera.startsWith('#') ? txt : `## ${primera || '…'}${demas.length ? '\n\n' + demas.join('\n') : ''}`)
    return { kind: 'text', w: Math.max(w, 320), h: Math.max(h, 160), data: { ...resto, texto: cuerpo, documento: true } }
  }
  if (a === 'stickyNote') return { kind: a, w: Math.max(w, 200), h: Math.max(h, 200), data: { ...resto, color: '#fff3bf' } }
  if (a === 'text') return { kind: a, w: Math.max(w, 160), h: Math.max(h, 40), data: { ...resto, color: '#111827' } }
  const forma = formaPorId(a)
  if (!forma && !(CONVERTIBLES as readonly string[]).includes(a)) return null
  const kind = forma ? 'rectangle' : a
  return {
    kind,
    w: Math.max(w, 120),
    h: Math.max(h, 90),
    data: {
      ...resto,
      ...(forma ? { silueta: forma.id } : {}),
      color: typeof it.data.color === 'string' && it.kind !== 'stickyNote' && it.kind !== 'text' ? it.data.color : '#207efe',
      ...(it.kind === 'stickyNote' && typeof it.data.color === 'string' ? { relleno: it.data.color } : typeof it.data.relleno === 'string' ? { relleno: it.data.relleno } : {})
    }
  }
}

/** Cuántos hay de cada tipo en la selección (el «Filtro» de Miro): para quedarse solo con un tipo. */
export function tiposEnSeleccion(items: PizarraItem[]): Array<{ kind: string; n: number }> {
  const m = new Map<string, number>()
  for (const i of items) m.set(i.kind === 'text' && i.data.documento === true ? 'documento' : i.kind, (m.get(i.kind === 'text' && i.data.documento === true ? 'documento' : i.kind) ?? 0) + 1)
  return Array.from(m, ([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n)
}

/** ¿El objeto es de ese tipo del filtro? (las fichas cuentan aparte de los textos). */
export const esDelTipo = (i: PizarraItem, kind: string): boolean => (kind === 'documento' ? i.kind === 'text' && i.data.documento === true : i.kind === kind && !(i.kind === 'text' && i.data.documento === true))
