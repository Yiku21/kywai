/**
 * Comprobador de entregas: lo que un agente DICE haber entregado frente a lo que hay de verdad en el disco.
 *
 * Lo pidió el equipo (21 nov 2026) tras un día de «ya está» sin nada detrás: una «otra versión» de una imagen que nunca se
 * dibujó y un vídeo que no se podía reproducir. La revisión por otro agente no lo veía: solo mira las tareas que
 * cambiaron archivos, y quien dice que entregó sin hacer nada no cambia ninguno (tampoco se revisan los mensajes
 * directos ni las peticiones a esfuerzo bajo). Esto no llama a ningún modelo, así que se mira siempre:
 *
 *  1. deliveryClaims: de la respuesta final, las frases que dicen entregar algo («aquí tienes la imagen», «lo guardé en
 *     informe.pdf»), con el archivo o el tipo de archivo.
 *  2. fileFault: el archivo existe, no está vacío y es lo que dice ser (la imagen abre, el vídeo se puede reproducir,
 *     el audio no es solo silencio, el PDF y el .docx están enteros).
 *  3. deliveryProblems: junta las dos cosas con los archivos que la tarea dejó de verdad.
 *
 * El motor (orchestrator.ts, deliveryGate) pide al agente una vez que lo haga de verdad o diga claro que no pudo; si
 * sigue sin estar, el resultado sale con el aviso a la vista en vez de un «hecho» falso.
 */
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, isAbsolute, join } from 'node:path'
import { tr } from '@shared/i18n'

export type DeliveryKind = 'image' | 'video' | 'audio' | 'document' | 'file'

/** Algo que la respuesta dice haber entregado. */
export interface DeliveryClaim {
  kind: DeliveryKind
  /** El archivo que nombra, tal como lo escribió (si nombra alguno). */
  path?: string
  /** La frase donde lo dice. */
  quote: string
}

/** missing: no existe · empty: 0 bytes · broken: no es lo que dice ser o está a medias · silent: audio en silencio. */
export type DeliveryFault = 'missing' | 'empty' | 'broken' | 'silent'

export interface DeliveryProblem {
  kind: DeliveryKind
  fault: DeliveryFault
  /** El archivo (como lo nombró el agente o su ruta en el proyecto). Sin él, lo que falta es «una imagen», «un vídeo»… */
  path?: string
  quote?: string
}

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif', 'heic', 'tif', 'tiff']
const VIDEO_EXT = ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi']
const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'ogg', 'opus', 'flac', 'aac']
const DOC_EXT = ['pdf', 'docx', 'xlsx', 'pptx', 'doc', 'xls', 'ppt', 'odt', 'ods', 'odp', 'epub', 'zip']
/** Texto y código: solo cuentan como archivo nombrado si van entre comillas invertidas o con carpeta delante. */
const TEXT_EXT = ['md', 'txt', 'html', 'htm', 'csv', 'json', 'xml', 'yml', 'yaml', 'ts', 'tsx', 'js', 'jsx', 'mjs', 'py', 'css', 'scss', 'sh', 'sql', 'srt', 'vtt', 'tex', 'log']

/** De qué tipo es un archivo por su extensión (lo que no es imagen, vídeo, audio ni documento es «archivo»). */
export function deliveryKindOf(name: string): DeliveryKind {
  const ext = extname(name).toLowerCase().slice(1)
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (VIDEO_EXT.includes(ext)) return 'video'
  if (AUDIO_EXT.includes(ext)) return 'audio'
  if (DOC_EXT.includes(ext)) return 'document'
  return 'file'
}

// ---------- 1. Lo que dice la respuesta ----------

/** Frases de entrega en pasado o presente («aquí tienes», «he guardado», «saved to»…), en los idiomas de la app. */
const DELIVERS = new RegExp(
  [
    // español
    'aqu[ií] (la |lo |las |los |te )?(tienes|dejo|va|van|est[aá]n?)',
    'te (la |lo |las |los )?(dejo|paso|adjunto|env[ií]o|mando)',
    '(he|hemos|ya he|ya est[aá]n?|queda|quedan|qued[oó]|quedaron|est[aá]n?) (cread|generad|guardad|dibujad|hech|escrit|exportad|renderizad|grabad|adjuntad|dejad|subid|preparad|list)[oa]s?',
    '(cre[eé]|gener[eé]|guard[eé]|dibuj[eé]|escrib[ií]|export[eé]|renderic[eé]|grab[eé]|adjunt[eé]|dej[eé]|sub[ií]|prepar[eé])(?![\\p{L}])',
    '(lo|la|los|las) (encontrar[aá]s|tienes) en',
    '(est[aá]n?|queda|quedan) en(?![\\p{L}])',
    'adjunt[oa]s?(?![\\p{L}])',
    // inglés
    "here(?:'s| is| are| you go)",
    "i(?:'ve| have)? (made|created|generated|drawn|attached|saved|written|wrote|exported|rendered|produced|recorded)",
    '(saved|written|exported|generated|created|rendered) (to|at|as|in|under)',
    '(is|are) (saved|available|ready|attached)',
    // portugués
    'aqui (est[aá]|est[aã]o|tem|vai)',
    '(criei|gerei|salvei|guardei|desenhei|escrevi|exportei|anexei|gravei)',
    '(salv|guardad|criad|gerad|exportad)[oa]s? em',
    // francés
    'voici',
    "j'ai (cr[eé][eé]|g[eé]n[eé]r[eé]|enregistr[eé]|dessin[eé]|[eé]crit|export[eé]|joint|sauvegard[eé])",
    '(enregistr[eé]|cr[eé][eé]|g[eé]n[eé]r[eé]|sauvegard[eé])e?s? (dans|sous)',
    'ci-joint',
    // chino e hindi
    '已(经)?(生成|创建|保存|导出|绘制|写入|完成)',
    '(这是|附上|保存(在|到|为))',
    '(यह रहा|यह रही|ये रहे|बना दिया|बना दी|सहेज दिया|सेव कर दिया|तैयार है)'
  ].join('|'),
  'iu'
)

/** No lo entregó, o lo dice en condicional o en pregunta: esa frase no promete nada. */
const NOT_DELIVERED = new RegExp(
  [
    'no (pude|he podido|puedo|se pudo|se ha podido|logr[eé]|fue posible|ha sido posible|tengo|est[aá]|existe|hay)',
    'sin poder',
    'imposible',
    'fall[oó]',
    'puedes|podr[ií]as|si quieres|quieres que|cuando (quieras|me digas)|tendr[ií]as que|deber[ií]as|habr[ií]a que',
    "(could|can|was|were|did|does|is|are|have|has)(n't| not)|cannot|unable|failed|couldn't",
    'you (can|could|should|will need)|if you (want|like)|would you|shall i|let me know',
    'n[aã]o (consegui|pude|foi poss[ií]vel|posso)',
    "n'ai pas|ne peux pas|impossible|vous pouvez|tu peux",
    '(无法|未能|不能|失败|没有)',
    'नहीं'
  ].join('|'),
  'iu'
)

/** Sustantivos que solo pueden ser un archivo (no algo que quepa escrito en la respuesta). */
const KIND_NOUNS: [DeliveryKind, RegExp][] = [
  ['image', /(?<![\p{L}])(im[aá]gen(es)?|fotos?|fotograf[ií]as?|dibujos?|ilustraci[oó]n(es)?|logos?|logotipos?|p[oó]sters?|carteles?|images?|pictures?|photos?|drawings?|illustrations?|posters?|imagens?|desenhos?|affiches?|dessins?)(?![\p{L}])|图片|图像|插图|चित्र|तस्वीर/iu],
  ['video', /(?<![\p{L}])(v[ií]deos?|reels?|clips?|pel[ií]culas?|videos?|movies?|vid[eé]os?)(?![\p{L}])|视频|वीडियो/iu],
  ['audio', /(?<![\p{L}])(audios?|canci[oó]n(es)?|narraci[oó]n|locuci[oó]n|podcasts?|mp3|wav|songs?|voice ?overs?|recordings?|[aá]udios?|m[uú]sicas?|chanson)(?![\p{L}])|音频|ऑडियो/iu],
  ['document', /(?<![\p{L}])(pdfs?|docx|xlsx|pptx|zip|excel|powerpoint|hoja de c[aá]lculo|spreadsheet|planilha)(?![\p{L}])/iu]
]

/** Nombres de tecnologías que parecen archivos («Next.js» no es un archivo). */
const NOT_A_FILE = /^(node|next|vue|react|three|express|nuxt|nest|d3|p5|ember|backbone|alpine|chart|socket|asp|vb|ado)\.(js|io|net|ts)$/i

const ALL_EXT = [...IMAGE_EXT, ...VIDEO_EXT, ...AUDIO_EXT, ...DOC_EXT, ...TEXT_EXT].join('|')
const MEDIA_EXT = [...IMAGE_EXT, ...VIDEO_EXT, ...AUDIO_EXT, ...DOC_EXT].join('|')
/** `ruta/archivo.ext` entre comillas invertidas o como destino de un enlace Markdown (pueden llevar espacios). */
const QUOTED_PATH = new RegExp(`\`([^\`\\n]{1,200}\\.(?:${ALL_EXT}))\`|\\]\\(([^)\\n]{1,200}\\.(?:${ALL_EXT}))\\)`, 'giu')
/** Un archivo suelto en la frase: con carpeta delante vale cualquier extensión conocida; sin ella, solo imagen/vídeo/audio/documento. */
const BARE_PATH = new RegExp(`(?<![\\p{L}\\p{N}_./\\\\~-])((?:[~.]?[/\\\\]|[A-Za-z]:[/\\\\])?(?:[\\p{L}\\p{N}_@.-]+[/\\\\])+[\\p{L}\\p{N}_@.-]+\\.(?:${ALL_EXT})|[\\p{L}\\p{N}_@-][\\p{L}\\p{N}_@.-]*\\.(?:${MEDIA_EXT}))(?![\\p{L}\\p{N}_-])`, 'giu')

/** La respuesta ya lleva la imagen o el archivo dentro (enlace a internet, SVG escrito): no hay archivo que buscar. */
function inlineDelivery(text: string, kind: DeliveryKind): boolean {
  if (kind === 'image' && (/!\[[^\]]*\]\((https?:|data:image\/)/i.test(text) || /<svg[\s>]/i.test(text))) return true
  const exts = kind === 'image' ? IMAGE_EXT : kind === 'video' ? VIDEO_EXT : kind === 'audio' ? AUDIO_EXT : DOC_EXT
  return new RegExp(`https?://[^\\s)]+\\.(?:${exts.join('|')})(?![\\p{L}\\p{N}])`, 'iu').test(text)
}

function cleanPath(raw: string): string {
  return raw
    .trim()
    .replace(/^file:\/\//i, '')
    .replace(/^["'«“]+|["'»”]+$/g, '')
    .trim()
}

/** Trozos de la respuesta que se miran uno a uno: líneas y frases, sin los bloques de código. */
function sentences(text: string): string[] {
  return text
    .replace(/```[\s\S]*?(```|$)/g, '\n')
    .split(/\n+|(?<=[.!?。！？])\s+(?=[\p{Lu}¿¡"«`*[])/u)
    .map((s) => s.trim())
    .filter(Boolean)
}

export interface ClaimOptions {
  /**
   * Cuántos caracteres, como mucho, entre «aquí tienes» y lo que dice entregar. Sin él vale toda la frase (la respuesta
   * de quien hizo la tarea); con él solo la promesa directa («aquí tienes otra versión de la imagen»), para el mensaje
   * de quien coordina, que habla de vídeos e imágenes al repartir sin estar entregando nada.
   */
  near?: number
}

/**
 * Lo que la respuesta dice haber entregado. Solo cuentan las frases que lo afirman («aquí tienes», «he guardado»,
 * «saved to»…), no las que lo niegan, lo proponen o lo preguntan. De cada una: los archivos que nombra o, si no nombra
 * ninguno, el tipo de archivo del que habla (imagen, vídeo, audio o un formato como PDF). Un «aquí tienes el informe»
 * con el informe escrito debajo no es una entrega de archivo: no cuenta.
 */
export function deliveryClaims(text: string, opts: ClaimOptions = {}): DeliveryClaim[] {
  const out: DeliveryClaim[] = []
  const seen = new Set<string>()
  const add = (c: DeliveryClaim): void => {
    const key = c.path ? `p:${c.path.toLowerCase()}` : `k:${c.kind}`
    if (seen.has(key)) return
    seen.add(key)
    out.push(c)
  }
  for (const s of sentences(text ?? '')) {
    const verb = DELIVERS.exec(s)
    if (!verb || NOT_DELIVERED.test(s) || /[?？]\s*$/.test(s)) continue
    const quote = s.replace(/\s+/g, ' ').slice(0, 160)
    const paths: string[] = []
    for (const m of s.matchAll(QUOTED_PATH)) paths.push(cleanPath(m[1] ?? m[2] ?? ''))
    // Lo que queda fuera de las comillas y de los enlaces.
    const rest = s.replace(QUOTED_PATH, ' ').replace(/https?:\/\/\S+/gi, ' ')
    for (const m of rest.matchAll(BARE_PATH)) paths.push(cleanPath(m[1]))
    const files = paths.filter((p) => p && !/^https?:/i.test(p) && !/^data:/i.test(p) && !NOT_A_FILE.test(basename(p)))
    if (files.length) {
      for (const p of files) add({ kind: deliveryKindOf(p), path: p, quote })
      continue
    }
    const where = opts.near == null ? s : s.slice(verb.index, verb.index + verb[0].length + opts.near)
    for (const [kind, re] of KIND_NOUNS) {
      if (!re.test(where)) continue
      if (!inlineDelivery(text, kind)) add({ kind, quote })
      break
    }
  }
  return out.slice(0, 12)
}

// ---------- 2. Lo que hay en el disco ----------

function readAt(fd: number, pos: number, len: number): Buffer {
  const buf = Buffer.alloc(len)
  const n = readSync(fd, buf, 0, len, Math.max(0, pos))
  return buf.subarray(0, Math.max(0, n))
}

const ascii = (b: Buffer, from: number, to: number): string => b.subarray(from, to).toString('latin1')

/** Cajas de primer nivel de un MP4/MOV: está entero si aparece «moov» (el índice que hace falta para reproducirlo). */
function mp4Fault(fd: number, size: number): DeliveryFault | null {
  let pos = 0
  for (let boxes = 0; pos + 8 <= size && boxes < 4096; boxes++) {
    const h = readAt(fd, pos, 16)
    if (h.length < 8) break
    let len = h.readUInt32BE(0)
    const type = ascii(h, 4, 8)
    if (!/^[\x20-\x7e]{4}$/.test(type)) break
    if (type === 'moov') return null
    if (len === 1 && h.length >= 16) len = Number(h.readBigUInt64BE(8))
    else if (len === 0) len = size - pos
    if (len < 8) break
    pos += len
  }
  // Sin cajas reconocibles no es un vídeo; con ellas pero sin «moov», se quedó a medias (un render cortado).
  return 'broken'
}

/** WAV sin sonido: todas las muestras de 16 bits (hasta 4 MB repartidos) por debajo de un susurro. */
function wavFault(fd: number, size: number): DeliveryFault | null {
  const head = readAt(fd, 0, 4096)
  if (ascii(head, 0, 4) !== 'RIFF' || ascii(head, 8, 12) !== 'WAVE') return 'broken'
  let pos = 12
  let bits = 0
  let format = 0
  let dataAt = -1
  let dataLen = 0
  while (pos + 8 <= size) {
    const h = readAt(fd, pos, 8 + 16)
    if (h.length < 8) break
    const id = ascii(h, 0, 4)
    const len = h.readUInt32LE(4)
    if (id === 'fmt ' && h.length >= 24) {
      format = h.readUInt16LE(8)
      bits = h.readUInt16LE(22)
    } else if (id === 'data') {
      dataAt = pos + 8
      dataLen = Math.min(len, size - dataAt)
      break
    }
    pos += 8 + len + (len % 2)
  }
  if (dataAt < 0) return 'broken'
  if (dataLen <= 0) return 'empty'
  // Solo se mide el PCM de 16 bits (lo que escriben las voces de kywai); lo demás se da por bueno.
  if (!(format === 1 || format === 0xfffe) || bits !== 16) return null
  const CHUNK = 1 << 20
  const spots = dataLen <= 4 * CHUNK ? [0] : [0, Math.floor(dataLen / 3), Math.floor((2 * dataLen) / 3), dataLen - CHUNK]
  for (const s of spots) {
    const from = dataAt + (s - (s % 2))
    const buf = readAt(fd, from, Math.min(dataLen <= 4 * CHUNK ? dataLen : CHUNK, 4 * CHUNK))
    for (let i = 0; i + 1 < buf.length; i += 2) if (Math.abs(buf.readInt16LE(i)) > 96) return null
  }
  return 'silent'
}

/** ¿Estos primeros bytes son de una imagen (PNG con sus medidas, JPEG, GIF, WebP, BMP, AVIF o HEIC)? */
export function isRasterImage(head: Buffer): boolean {
  const starts = (...bytes: number[]): boolean => bytes.every((b, i) => head[i] === b)
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return head.length >= 24 && head.readUInt32BE(16) > 0 && head.readUInt32BE(20) > 0
  if (starts(0xff, 0xd8, 0xff)) return true
  if (/^GIF8[79]a/.test(ascii(head, 0, 6))) return true
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP') return true
  if (ascii(head, 0, 2) === 'BM' && head.length >= 14) return true
  return ascii(head, 4, 8) === 'ftyp' && /^(avif|avis|heic|heix|hevc|mif1|msf1)$/.test(ascii(head, 8, 12))
}

/**
 * ¿Qué le pasa al archivo? null si existe y es lo que su extensión dice. Solo lee las cabeceras (y, en un WAV, unas
 * muestras): vale para archivos de varios GB. De lo que no sabe comprobar (texto, código) solo mira que exista; un
 * archivo vacío de esos puede ser a propósito (`__init__.py`), salvo que `claimed` diga que el agente lo dio por entregado.
 */
export function fileFault(path: string, claimed = false): DeliveryFault | null {
  let fd: number
  try {
    if (!statSync(path).isFile()) return 'missing'
    fd = openSync(path, 'r')
  } catch {
    return 'missing'
  }
  try {
    const size = fstatSync(fd).size
    const ext = extname(path).toLowerCase().slice(1)
    const kind = deliveryKindOf(path)
    if (size === 0) return kind !== 'file' || claimed ? 'empty' : null
    const head = readAt(fd, 0, 64)
    const tail = (n: number): Buffer => readAt(fd, size - n, Math.min(n, size))
    const starts = (...bytes: number[]): boolean => bytes.every((b, i) => head[i] === b)
    switch (ext) {
      // Una imagen vale si es una imagen de verdad, aunque no sea del formato de su extensión: los motores de imagen
      // dan a veces un JPEG y se guarda como .png, y abre igual en el chat y en cualquier visor.
      case 'png':
      case 'jpg':
      case 'jpeg':
      case 'gif':
      case 'webp':
      case 'bmp':
      case 'avif':
      case 'heic':
        return isRasterImage(head) ? null : 'broken'
      case 'svg':
        return /<svg[\s>]/i.test(readAt(fd, 0, 8192).toString('utf8')) ? null : 'broken'
      case 'mp4':
      case 'mov':
      case 'm4v':
      case 'm4a':
        return mp4Fault(fd, size)
      case 'webm':
      case 'mkv':
        return starts(0x1a, 0x45, 0xdf, 0xa3) ? null : 'broken'
      case 'avi':
        return ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 11) === 'AVI' ? null : 'broken'
      case 'wav':
        return wavFault(fd, size)
      case 'mp3':
        return size >= 256 && (ascii(head, 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) ? null : 'broken'
      case 'ogg':
      case 'opus':
        return ascii(head, 0, 4) === 'OggS' ? null : 'broken'
      case 'flac':
        return ascii(head, 0, 4) === 'fLaC' ? null : 'broken'
      case 'pdf':
        return ascii(head, 0, 5) === '%PDF-' && tail(2048).includes('%%EOF') ? null : 'broken'
      case 'zip':
      case 'docx':
      case 'xlsx':
      case 'pptx':
      case 'epub':
      case 'odt':
      case 'ods':
      case 'odp':
        // Un zip entero acaba con su índice («PK\x05\x06»); cortado a medias no lo tiene.
        return starts(0x50, 0x4b) && tail(65_557).includes(Buffer.from([0x50, 0x4b, 0x05, 0x06])) ? null : 'broken'
      default:
        return null
    }
  } catch {
    return 'broken'
  } finally {
    closeSync(fd)
  }
}

// ---------- 3. Las dos cosas juntas ----------

export interface DeliveryContext {
  /** Carpetas donde buscar un archivo nombrado: donde trabajó el agente, la del proyecto, la de adjuntos… */
  roots: string[]
  /** Archivos que la tarea creó o cambió (rutas absolutas). */
  changed: string[]
  /** Todos los archivos del proyecto (rutas absolutas), por si nombra uno solo por su nombre. Se pide solo si hace falta. */
  all?: () => Promise<string[]> | string[]
  /**
   * ¿Está en una carpeta de entregables (artifacts/, .ai-cowork/entregables/…)? Lo que la tarea deja ahí roto o vacío
   * se avisa aunque no lo nombre. En el resto del proyecto no: una imagen rota puede ser a propósito (una prueba).
   */
  isDeliverable?: (path: string) => boolean
}

/** Carpetas donde los agentes dejan lo que entregan (relativas a la del proyecto o a la de trabajo). */
export const DELIVERABLE_DIRS = /^(artifacts|\.ai-cowork[\\/](entregables|adjuntos)|attachments)[\\/]/i

const sameName = (a: string, b: string): boolean => basename(a).toLowerCase() === basename(b).toLowerCase()

/** Dónde está de verdad el archivo que nombra la respuesta, o null si no aparece. */
async function locate(named: string, ctx: DeliveryContext): Promise<string | null> {
  const p = named.replace(/^~(?=[/\\])/, homedir())
  if (isAbsolute(p)) return existsSync(p) ? p : (ctx.changed.find((c) => sameName(c, p)) ?? null)
  for (const root of ctx.roots) {
    const full = join(root, p)
    if (existsSync(full)) return full
  }
  const tailOf = p.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase()
  const byTail = (list: string[]): string | undefined =>
    list.find((c) => c.replace(/\\/g, '/').toLowerCase().endsWith(`/${tailOf}`)) ?? list.find((c) => sameName(c, p))
  return byTail(ctx.changed) ?? byTail(ctx.all ? await ctx.all() : []) ?? null
}

const CODE = /\.(?:[cm]?[jt]sx?|py|rb|php|go|rs|java|cs|sh|ps1)$/i

/**
 * El archivo de datos que crea el programa al usarlo («guarda los gastos en datos.json») no es una entrega: lo nombra el
 * código que dejó la tarea. Pedírselo al agente le hacía crear uno de mentira (29 dic 2026).
 */
function madeAtRuntime(named: string, changed: string[]): boolean {
  if (!/\.(?:json|jsonl|db|sqlite3?|log|csv|txt)$/i.test(named)) return false
  const name = basename(named.replace(/\\/g, '/'))
  return changed.filter((f) => CODE.test(f)).slice(0, 40).some((f) => {
    try {
      return statSync(f).size < 1_000_000 && readFileSync(f, 'utf8').includes(name)
    } catch {
      return false
    }
  })
}

/**
 * Lo que falta o está mal de lo que la respuesta dice entregar, más los archivos de imagen, vídeo, audio o documento
 * que la tarea dejó vacíos o rotos entre los entregables aunque no los nombre. [] si todo está y se puede abrir.
 */
export async function deliveryProblems(text: string, ctx: DeliveryContext, opts: ClaimOptions = {}): Promise<DeliveryProblem[]> {
  const out: DeliveryProblem[] = []
  const checked = new Set<string>()
  const check = (full: string, kind: DeliveryKind, shown: string, quote?: string): boolean => {
    if (checked.has(full)) return !out.some((o) => o.path === shown)
    checked.add(full)
    const fault = fileFault(full, true)
    if (fault) out.push({ kind, fault, path: shown, ...(quote ? { quote } : {}) })
    return !fault
  }
  for (const c of deliveryClaims(text, opts)) {
    if (c.path) {
      const full = await locate(c.path, ctx)
      if (!full) {
        if (!madeAtRuntime(c.path, ctx.changed)) out.push({ kind: c.kind, fault: 'missing', path: c.path, quote: c.quote })
      }
      else check(full, c.kind, c.path, c.quote)
      continue
    }
    // «Aquí tienes la imagen» sin decir cuál: vale si la tarea dejó alguna que se pueda abrir.
    const made = ctx.changed.filter((f) => deliveryKindOf(f) === c.kind)
    if (!made.length) out.push({ kind: c.kind, fault: 'missing', quote: c.quote })
    else if (!made.some((f) => !fileFault(f, true))) for (const f of made.slice(0, 3)) check(f, c.kind, basename(f), c.quote)
  }
  // Lo que dejó entre los entregables sin nombrarlo: un vídeo a medias o una imagen de 0 bytes tampoco se dan por buenos.
  for (const f of ctx.isDeliverable ? ctx.changed.filter(ctx.isDeliverable).slice(0, 80) : []) {
    const kind = deliveryKindOf(f)
    if (kind !== 'file' && !checked.has(f)) check(f, kind, basename(f))
  }
  return out.slice(0, 8)
}

// ---------- Cómo se cuenta ----------

const KIND_LABEL: Record<DeliveryKind, string> = { image: 'una imagen', video: 'un vídeo', audio: 'un audio', document: 'un documento', file: 'un archivo' }

/** Un problema en una frase para el usuario (en su idioma). */
export function describeProblem(p: DeliveryProblem): string {
  if (!p.path) return tr('dice que entrega {kind}, pero la tarea no ha dejado ningún archivo así', { kind: tr(KIND_LABEL[p.kind]) })
  if (p.fault === 'missing') return tr('«{path}» no existe', { path: p.path })
  if (p.fault === 'empty') return tr('«{path}» está vacío', { path: p.path })
  if (p.fault === 'silent') return tr('«{path}» solo contiene silencio', { path: p.path })
  return tr('«{path}» está dañado o a medias y no se puede abrir', { path: p.path })
}

const KIND_WORD: Record<DeliveryKind, string> = { image: 'imagen', video: 'vídeo', audio: 'audio', document: 'documento', file: 'archivo' }
const FAULT_WORD: Record<DeliveryFault, string> = { missing: 'no existe', empty: 'vacío', silent: 'solo silencio', broken: 'dañado o a medias' }

/** El problema sin el nombre del archivo, para el registro de salud (solo datos): «imagen: no existe». */
export function problemKind(p: DeliveryProblem): string {
  return `${KIND_WORD[p.kind]}: ${FAULT_WORD[p.fault] ?? p.fault}`
}

/** El aviso que sale bajo el resultado cuando, tras pedírselo otra vez, lo prometido sigue sin estar. */
export function deliveryLine(problems: DeliveryProblem[], agentName: string): string {
  return tr('⚠ kywai comprobó la entrega de {name} y hay algo que no está: {list}. No lo des por hecho.', { name: agentName, list: problems.map(describeProblem).join('; ') })
}

/**
 * Lo que se le dice al agente para que lo haga de verdad (va en su encargo, en español como el resto del encargo).
 * También le deja la salida honrada: si no puede, que lo diga claro en vez de repetir que está hecho.
 */
export function deliveryFixRequest(problems: DeliveryProblem[], outDir: string): string {
  const lines = problems.map((p) => {
    const what = p.path ? `«${p.path}»` : KIND_LABEL[p.kind]
    const why = p.fault === 'missing' ? (p.path ? 'no existe en el disco' : 'no hay ningún archivo así entre lo que dejaste') : p.fault === 'empty' ? 'está vacío (0 bytes)' : p.fault === 'silent' ? 'solo contiene silencio' : 'está dañado o a medias: no se puede abrir'
    return `- ${what}: ${why}${p.quote ? ` (dijiste: «${p.quote}»)` : ''}`
  })
  return [
    'kywai ha mirado el disco después de tu respuesta y lo que dices haber entregado no está:',
    ...lines,
    '',
    `Hazlo de verdad ahora: crea el archivo con tus herramientas, guárdalo en ${outDir} y comprueba que existe y se abre antes de contestar. Di en tu respuesta la ruta exacta.`,
    'Si no puedes hacerlo (no tienes una herramienta para eso, o falló), NO digas que está hecho ni «aquí tienes»: di con claridad qué no pudiste hacer, por qué, y qué alternativa hay. Una respuesta sincera vale; una entrega inventada, no.'
  ].join('\n')
}
