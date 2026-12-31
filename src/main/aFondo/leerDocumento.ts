// «Investigación» de un documento (31 dic 2026): un PDF, un escaneo, un Word, un Excel o un PowerPoint se pasa a texto con
// MinerU (mineru.ts) y se deja en archivos .md, uno por página. A partir de ahí se explica igual que una web, con sus citas.
// Si MinerU no se puede usar en este equipo, se lee con el lector sencillo de «/aprende» (learnDocs.ts): solo el texto.
import { existsSync, mkdirSync, promises as fsp } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { tr } from '@shared/i18n'
import { publicUrl, UA } from '../agents/localTools'
import { readDocument } from '../learnDocs'
import { ensureUv } from '../voice'
import { partir } from './leerWeb'
import { leerConMineru, type Avance, type LeidoConMineru, type PaginaLeida } from './mineru'

/** Sin «.key» (Keynote): también es como se llaman las llaves privadas. */
const DOCUMENTO = /\.(pdf|ofd|docx?|rtf|pptx?|xlsx?|odt|ods|odp|wps|et|dps|pages|numbers|epub|png|jpe?g|webp|tiff?|bmp)$/i
const MAX_BYTES = 200 * 1024 * 1024
/** Más archivos no caben en el índice: en un documento largo, cada uno lleva varias páginas. */
const MAX_ARCHIVOS = 60
/** Un Word entero cuenta como una sola página: se parte por sus títulos. */
const LINEAS_POR_PARTE = 160
const TIPOS: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/epub+zip': '.epub'
}

export const esDocumento = (nombre: string): boolean => DOCUMENTO.test(nombre)

/** ¿Lleva esta dirección a un documento? Por su nombre o por su camino («arxiv.org/pdf/2409.18839»). */
export function documentoEnWeb(url: string): boolean {
  const { pathname } = new URL(url)
  return !/\.(png|jpe?g|webp|tiff?|bmp)$/i.test(pathname) && (esDocumento(pathname) || /\/pdf\/[^/]+\/?$/i.test(pathname))
}

export interface DocumentoLeido {
  /** Páginas que tiene y las que se han podido leer. */
  total: number
  leidas: number
  lector: 'mineru' | 'sencillo'
}

const cifras = (n: number): string => String(n).padStart(3, '0')

/** Parte un texto largo por sus títulos o, si no tiene, por líneas en blanco. */
function trocear(texto: string): string[] {
  const lineas = texto.split('\n')
  if (lineas.length <= LINEAS_POR_PARTE * 1.5) return [texto]
  const out: string[] = []
  let x: string[] = []
  for (const l of lineas) {
    const corta = /^#{1,3} /.test(l) ? x.length >= LINEAS_POR_PARTE / 2 : x.length >= LINEAS_POR_PARTE && !l.trim()
    if (corta || x.length >= LINEAS_POR_PARTE * 2) {
      out.push(x.join('\n'))
      x = []
    }
    x.push(l)
  }
  return [...out, x.join('\n')].map((p) => p.trim()).filter(Boolean)
}

/** Los archivos de un documento: `pagina-007.md`, `paginas-001-005.md` si es largo o `parte-002.md` si no tiene páginas. */
export function repartir(paginas: readonly PaginaLeida[], conPaginas = paginas.length > 1): { ruta: string; texto: string }[] {
  const partes = paginas.flatMap(({ n, texto }) => trocear(partir(texto.replace(/\0/g, ''))).map((t, i, xs) => ({ n, i, de: xs.length, t })))
  const juntas = Math.ceil(partes.length / MAX_ARCHIVOS)
  const out: { ruta: string; texto: string }[] = []
  for (let k = 0; k < partes.length; k += juntas) {
    const grupo = partes.slice(k, k + juntas)
    const [a, b] = [grupo[0], grupo[grupo.length - 1]]
    const trozo = a.de > 1 && a.n === b.n ? `-${a.i + 1}` : ''
    const base = !conPaginas ? `parte-${cifras(out.length + 1)}` : a.n === b.n ? `pagina-${cifras(a.n)}${trozo}` : `paginas-${cifras(a.n)}-${cifras(b.n)}`
    // Dos grupos pueden acabar y empezar en la misma página partida.
    const ruta = out.some((o) => o.ruta === `${base}.md`) ? `${base}-${out.length + 1}.md` : `${base}.md`
    out.push({ ruta, texto: `${grupo.map((p) => (conPaginas ? `[${tr('Página {n}', { n: p.n })}]\n\n${p.t}` : p.t)).join('\n\n')}\n` })
  }
  return out
}

/** Baja un documento de una web pública. null si lo que hay ahí es una página normal. */
export async function bajarDocumento(valor: string, carpeta: string, signal: AbortSignal, pedir: typeof fetch = fetch): Promise<string | null> {
  const s = AbortSignal.any([signal, AbortSignal.timeout(5 * 60_000)])
  let url = publicUrl(valor)
  let res: Response
  // Las redirecciones, una a una: ninguna puede llevar a la red de casa.
  for (let saltos = 0; ; saltos++) {
    res = await pedir(url, { headers: { 'user-agent': UA, accept: '*/*' }, redirect: 'manual', signal: s })
    const a = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!a) break
    await res.body?.cancel()
    if (saltos >= 8) throw new Error(tr('Esa dirección redirige demasiadas veces.'))
    url = publicUrl(new URL(a, url).href)
  }
  if (!res.ok || !res.body) throw new Error(tr('No se pudo bajar el documento: la web respondió {n}.', { n: res.status }))
  const tipo = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  const ext = TIPOS[tipo] ?? (/html/.test(tipo) || !esDocumento(url.pathname) ? '' : extname(url.pathname).toLowerCase())
  if (!ext) {
    await res.body.cancel()
    return null
  }
  mkdirSync(carpeta, { recursive: true })
  const destino = join(carpeta, `documento${ext}`)
  const archivo = await fsp.open(destino, 'w')
  try {
    let n = 0
    for await (const x of res.body as unknown as AsyncIterable<Uint8Array>) {
      n += x.length
      if (n > MAX_BYTES) throw new Error(tr('Ese documento pesa más de 200 MB.'))
      await archivo.write(x)
    }
  } finally {
    await archivo.close()
  }
  return destino
}

/** Lee el documento y deja su texto en `destino`. */
export async function leerDocumento(
  archivo: string,
  destino: string,
  signal: AbortSignal,
  avance: (a: Avance) => void,
  { mineru = leerConMineru, sencillo = leerSencillo }: { mineru?: typeof leerConMineru; sencillo?: typeof leerSencillo } = {}
): Promise<DocumentoLeido> {
  if (!existsSync(archivo)) throw new Error(tr('Ese documento ya no está donde estaba. Elígelo otra vez.'))
  if ((await fsp.stat(archivo)).size > MAX_BYTES) throw new Error(tr('Ese documento pesa más de 200 MB.'))
  const trabajo = `${destino}-trabajo`
  try {
    let leido: LeidoConMineru
    let lector: DocumentoLeido['lector'] = 'mineru'
    try {
      leido = await mineru(archivo, trabajo, signal, avance)
      if (!leido.paginas.length && leido.sinLeer.length) throw new Error(leido.motivo || 'sin texto')
    } catch (e) {
      signal.throwIfAborted()
      const motivo = e instanceof Error ? e.message : String(e)
      if (/password|encrypted/i.test(motivo)) throw new Error(tr('Ese documento tiene contraseña. Quítasela y vuelve a intentarlo.'))
      const texto = await sencillo(archivo, trabajo, signal).catch(() => '')
      signal.throwIfAborted()
      if (!texto) throw new Error(tr('No se pudo leer el documento: {error}', { error: motivo }))
      leido = { paginas: [{ n: 1, texto }], total: 1, sinLeer: [] }
      lector = 'sencillo'
    }
    const archivos = repartir(leido.paginas, lector === 'mineru' && leido.total > 1)
    if (!archivos.length) throw new Error(tr('Ese documento no tiene texto que leer.'))
    mkdirSync(destino, { recursive: true })
    for (const a of archivos) await fsp.writeFile(join(destino, a.ruta), a.texto, 'utf8')
    return { total: leido.total, leidas: leido.paginas.length, lector }
  } finally {
    await fsp.rm(trabajo, { recursive: true, force: true, maxRetries: 3 })
  }
}

async function leerSencillo(archivo: string, trabajo: string, signal: AbortSignal): Promise<string> {
  // De los demás formatos solo sacaría basura.
  if (!/\.(pdf|docx|pptx)$/i.test(archivo)) return ''
  if (/\.pdf$/i.test(archivo)) await ensureUv()
  return readDocument(archivo, basename(archivo), trabajo, signal)
}
