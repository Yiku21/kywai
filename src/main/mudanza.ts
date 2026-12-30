// Pasar de una instalación propia (self host) a kywai Cloud sin perder nada. Aquí está lo que no depende del sistema
// ni de la red, y lo usan los dos lados:
//
// - La self host junta lo que hay que llevar (collectMove), lo escribe como un paquete (packRecords), lo parte en
//   trozos y cifra cada trozo con una clave de un solo uso que le da el espacio (sealPart).
// - El espacio descifra cada trozo (openPart), lo deshace en una carpeta aparte (PackReader) comprobando la huella
//   SHA-256 de cada archivo, y al reiniciar lo coloca en su sitio (placeMove), reescribe las rutas y cuenta lo que
//   llegó (countWorkspace + compareCounts) para el informe «Todo llegó».
//
// Paquete: una lista de registros [4 bytes con el largo de la cabecera][cabecera JSON {p, s}][s bytes][32 bytes de
// SHA-256 de esos bytes] y uno final {end: true}. Las rutas del paquete empiezan siempre por una de estas raíces:
//   datos/…      carpeta de datos de kywai (solo lo de LISTA_DATOS)
//   ajustes/config.json
//   workspace/…  proyectos, chats, memoria, habilidades, rutinas…
//   trabajo/<id>/… la carpeta de trabajo de un proyecto
//   hermes/…     memoria, SOUL.md y skills de Hermes
//   secretos/<archivo> claves y secretos, ya descifrados en la self host (solo viajan dentro del paquete cifrado)
// Nunca van: el código de acceso, los equipos emparejados, la llave del móvil, el registro de accesos ni las cachés.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { promises as fsp } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

/** Tamaño de cada trozo que se sube (antes de cifrar). */
export const PART_SIZE = 16 * 1024 * 1024

/** Archivos sueltos de la carpeta de datos que se llevan tal cual. */
export const LISTA_DATOS = [
  'ajustes-interfaz.json',
  'novedades-vistas.json',
  'voz-en-vivo.json',
  'instagram.json',
  'tiktok.json',
  'plugins.json',
  'templates.json',
  'mods.json',
  'tablero.json'
]
/** Carpetas de la carpeta de datos que se llevan enteras. */
export const CARPETAS_DATOS = ['plugins', 'mods']
/** Cifrados con la llave del equipo: se descifran en la self host y el espacio los vuelve a cifrar con la suya. */
export const SELLADOS = ['agent-keys.json', 'secretos-proyectos.json', 'mcp-servers.json']
/** Lo que nunca se copia, esté donde esté. */
const SIEMPRE_FUERA = new Set(['node_modules', '.venv', 'venv', '__pycache__', '.cache', '.DS_Store', 'Thumbs.db', '.Trash'])
/** De la carpeta de proyectos: llaves antiguas y lo que el estudio de vídeo vuelve a instalar solo. */
const FUERA_DEL_WORKSPACE = new Set([
  'config.json',
  'mobile-key',
  'web-cert',
  'estudio-video/piper',
  'estudio-video/chatterbox',
  'estudio-video/ming',
  'estudio-video/voz-mac',
  'estudio-video/pruebas-aspecto',
  'estudio-video/lectura',
  'estudio-video/muestras-voz',
  'estudio-video/.instalacion-automatica.json',
  'estudio-video/instalacion.log'
])
/** De Hermes solo lo que es tuyo: lo que sabe de ti y sus skills (no su configuración ni sus claves). */
const DE_HERMES = ['memories', 'SOUL.md', 'skills']

export interface MoveProject {
  id: string
  name: string
  /** La carpeta de trabajo del proyecto, si tiene (un repo, una carpeta del disco). */
  workDir?: string
}

export interface MoveSource {
  platform: NodeJS.Platform
  home: string
  userData: string
  /** Donde vive config.json (la carpeta de proyectos por defecto). */
  configDir: string
  workspace: string
  hermes: string | null
  projects: MoveProject[]
}

export interface MoveEntry {
  pack: string
  abs: string
  size: number
}

export interface WorkDirInfo {
  projectId: string
  name: string
  dir: string
  bytes: number
  files: number
  /** Por qué no se puede llevar (su carpeta es la de usuario, la raíz del disco…). */
  blocked?: string
}

export interface MoveScan {
  entries: MoveEntry[]
  /** Bytes y archivos de lo que va siempre (sin carpetas de trabajo). */
  bytes: number
  files: number
  workDirs: WorkDirInfo[]
  /** Las entradas de cada carpeta de trabajo, por proyecto. */
  workEntries: Record<string, MoveEntry[]>
}

const toPosix = (p: string): string => p.split(sep).join('/').replace(/\\/g, '/')

function insideOrSame(child: string, parent: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** Recorre una carpeta (sin seguir enlaces) y devuelve sus archivos con la ruta del paquete. */
async function walk(root: string, packRoot: string, skip: (rel: string) => boolean = () => false, seen?: (size: number) => void): Promise<MoveEntry[]> {
  const out: MoveEntry[] = []
  const go = async (dir: string): Promise<void> => {
    let items: import('node:fs').Dirent[]
    try {
      items = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const it of items) {
      if (SIEMPRE_FUERA.has(it.name)) continue
      const abs = join(dir, it.name)
      const rel = toPosix(relative(root, abs))
      if (skip(rel)) continue
      if (it.isDirectory()) await go(abs)
      else if (it.isFile()) {
        try {
          const st = await fsp.stat(abs)
          out.push({ pack: `${packRoot}/${rel}`, abs, size: st.size })
          seen?.(st.size)
        } catch {
          /* se borró mientras se miraba */
        }
      }
    }
  }
  await go(root)
  return out
}

async function fileEntry(abs: string, pack: string): Promise<MoveEntry | null> {
  try {
    const st = await fsp.stat(abs)
    return st.isFile() ? { pack, abs, size: st.size } : null
  } catch {
    return null
  }
}

/** Por qué una carpeta de trabajo no se puede llevar, o null si se puede. */
export function workDirProblem(dir: string, src: Pick<MoveSource, 'home' | 'userData' | 'workspace'>): string | null {
  const d = resolve(dir)
  if (d === resolve(dir, '/') || /^[A-Za-z]:\\?$/.test(dir)) return 'Es la raíz del disco'
  if (d === resolve(src.home)) return 'Es tu carpeta de usuario entera'
  if (insideOrSame(src.userData, d) || insideOrSame(src.workspace, d)) return 'Contiene los datos de kywai'
  return null
}

export interface CollectOptions {
  /** Carpetas de trabajo (por id de proyecto) que no se van a llevar: no se recorren, que pueden ser muchos GB. */
  skipWork?: string[]
  /** Cada archivo encontrado, para enseñar «Preparando: N archivos» mientras se mira. */
  onFile?: (size: number) => void
}

/** Todo lo que se lleva, con su tamaño. Las carpetas de trabajo van aparte para que se puedan quitar. */
export async function collectMove(src: MoveSource, opts: CollectOptions = {}): Promise<MoveScan> {
  const seen = opts.onFile
  const entries: MoveEntry[] = []
  // Con cientos de miles de archivos, entries.push(...lista) revienta la pila («Maximum call stack size exceeded»): se
  // añaden uno a uno (1.30.61).
  const add = (list: MoveEntry[]): void => {
    for (const e of list) entries.push(e)
  }
  const one = async (abs: string, pack: string): Promise<MoveEntry | null> => {
    const e = await fileEntry(abs, pack)
    if (e) seen?.(e.size)
    return e
  }
  for (const name of LISTA_DATOS) {
    const e = await one(join(src.userData, name), `datos/${name}`)
    if (e) entries.push(e)
  }
  for (const dir of CARPETAS_DATOS) add(await walk(join(src.userData, dir), `datos/${dir}`, undefined, seen))
  const config = await one(join(src.configDir, 'config.json'), 'ajustes/config.json')
  if (config) entries.push(config)
  add(
    await walk(
      src.workspace,
      'workspace',
      (rel) => {
        if (FUERA_DEL_WORKSPACE.has(rel)) return true
        // config.json solo está fuera si es el de los ajustes (va como ajustes/config.json).
        return false
      },
      seen
    )
  )
  if (resolve(src.configDir) !== resolve(src.workspace)) {
    // Con la carpeta de proyectos en otro sitio, config.json de esa carpeta (si lo hay) sí es un archivo más.
    const extra = await one(join(src.workspace, 'config.json'), 'workspace/config.json')
    if (extra) entries.push(extra)
  }
  if (src.hermes) {
    for (const part of DE_HERMES) {
      const abs = join(src.hermes, part)
      const file = await one(abs, `hermes/${part}`)
      if (file) entries.push(file)
      else add(await walk(abs, `hermes/${part}`, undefined, seen))
    }
  }
  const workDirs: WorkDirInfo[] = []
  const workEntries: Record<string, MoveEntry[]> = {}
  for (const p of src.projects) {
    if (!p.workDir) continue
    // Dentro de la carpeta de proyectos ya va con ella.
    if (insideOrSame(p.workDir, src.workspace)) continue
    const blocked = workDirProblem(p.workDir, src)
    const list = blocked || opts.skipWork?.includes(p.id) ? [] : await walk(p.workDir, `trabajo/${p.id}`, undefined, seen)
    workEntries[p.id] = list
    workDirs.push({ projectId: p.id, name: p.name, dir: p.workDir, bytes: list.reduce((n, e) => n + e.size, 0), files: list.length, ...(blocked ? { blocked } : {}) })
  }
  return { entries, bytes: entries.reduce((n, e) => n + e.size, 0), files: entries.length, workDirs, workEntries }
}

// ---------- Secretos ----------

export interface Sealer {
  available(): boolean
  encrypt(plain: string): string
  decrypt(sealed: string): string | null
}

const isSealed = (v: unknown): v is { value: string; encrypted: boolean } =>
  !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { value?: unknown }).value === 'string' && typeof (v as { encrypted?: unknown }).encrypted === 'boolean'

/**
 * Descifra cada {value, encrypted: true} de un JSON (claves de agentes, secretos de proyectos, extensiones). Lo que
 * no se puede descifrar se quita y se cuenta en `lost`.
 */
export function unsealTree(data: unknown, cipher: Pick<Sealer, 'decrypt'>): { data: unknown; count: number; lost: number } {
  let count = 0
  let lost = 0
  const go = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(go)
    if (!v || typeof v !== 'object') return v
    if (isSealed(v)) {
      if (!v.encrypted) {
        count++
        return { ...v }
      }
      const plain = cipher.decrypt(v.value)
      if (plain === null) {
        lost++
        return undefined
      }
      count++
      return { ...v, value: plain, encrypted: false }
    }
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) {
      const y = go(x)
      if (y !== undefined) out[k] = y
    }
    return out
  }
  return { data: go(data), count, lost }
}

/** Vuelve a cifrar con la llave de este equipo cada {value, encrypted: false} de un JSON. */
export function sealTree(data: unknown, cipher: Pick<Sealer, 'available' | 'encrypt'>): unknown {
  const can = cipher.available()
  const go = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(go)
    if (!v || typeof v !== 'object') return v
    if (isSealed(v)) return !v.encrypted && can ? { ...v, value: cipher.encrypt(v.value), encrypted: true } : { ...v }
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) out[k] = go(x)
    return out
  }
  return go(data)
}

/** Cuántos valores cifrados de un JSON se pueden descifrar (y cuántos hay). */
export function checkSealed(data: unknown, cipher: Pick<Sealer, 'decrypt'>): { total: number; ok: number } {
  let total = 0
  let ok = 0
  const go = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(go)
    if (!v || typeof v !== 'object') return
    if (isSealed(v)) {
      total++
      if (!v.encrypted || cipher.decrypt(v.value) !== null) ok++
      return
    }
    Object.values(v).forEach(go)
  }
  go(data)
  return { total, ok }
}

/** Junta un archivo sellado que llega con el que ya tiene el espacio. Lo de la nube («cloud:…») se queda como está. */
export function mergeSealed(name: string, here: unknown, incoming: unknown): unknown {
  const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
  if (name === 'mcp-servers.json') {
    const list = (v: unknown): Array<{ id?: unknown }> => {
      const s = obj(v)['servers']
      return Array.isArray(s) ? (s as Array<{ id?: unknown }>) : []
    }
    const byId = new Map<unknown, { id?: unknown }>()
    for (const s of list(here)) byId.set(s.id, s)
    for (const s of list(incoming)) byId.set(s.id, s)
    return { ...obj(here), servers: [...byId.values()] }
  }
  if (name === 'secretos-proyectos.json') {
    const out: Record<string, unknown> = { ...obj(here) }
    for (const [project, secrets] of Object.entries(obj(incoming))) out[project] = { ...obj(out[project]), ...obj(secrets) }
    return out
  }
  const out: Record<string, unknown> = { ...obj(here) }
  for (const [k, v] of Object.entries(obj(incoming))) if (!k.startsWith('cloud:') || !(k in out)) out[k] = v
  return out
}

// ---------- Paquete ----------

export interface PackItem {
  pack: string
  abs?: string
  size?: number
  data?: Buffer
}

export interface ManifestFile {
  p: string
  s: number
  h: string
}

/**
 * Escribe el paquete registro a registro. Rellena `manifest` con la huella de cada archivo a medida que lo lee.
 *
 * Una mudanza grande tarda horas y la self host sigue viva mientras tanto: un archivo puede borrarse, encogerse o no
 * dejarse leer (macOS sin permiso, iCloud sin descargar) entre que se miró y que le toca. Antes eso paraba toda la
 * subida a mitad con un error; ahora (1.30.61) el tamaño se toma justo al abrirlo, lo que no se puede abrir se salta y
 * se apunta en `skipped`, y si encoge mientras se lee se completa con ceros (y también se apunta).
 */
export async function* packRecords(
  items: PackItem[],
  manifest: ManifestFile[],
  skipped: string[] = [],
  from = 0,
  onRecord?: (item: number) => void
): AsyncGenerator<Buffer> {
  const header = (p: string, s: number): Buffer => {
    const head = Buffer.from(JSON.stringify({ p, s }), 'utf8')
    const len = Buffer.alloc(4)
    len.writeUInt32BE(head.length)
    return Buffer.concat([len, head])
  }
  for (let i = from; i < items.length; i++) {
    const item = items[i]!
    const hash = createHash('sha256')
    if (item.data) {
      onRecord?.(i)
      yield header(item.pack, item.data.length)
      hash.update(item.data)
      yield item.data
      const digest = hash.digest()
      manifest.push({ p: item.pack, s: item.data.length, h: digest.toString('hex') })
      yield digest
      continue
    }
    let fh: import('node:fs/promises').FileHandle
    let size: number
    try {
      fh = await fsp.open(item.abs!, 'r')
    } catch {
      skipped.push(item.pack)
      continue
    }
    try {
      try {
        const st = await fh.stat()
        if (!st.isFile()) throw new Error('no es un archivo')
        size = st.size
      } catch {
        skipped.push(item.pack)
        continue
      }
      onRecord?.(i)
      yield header(item.pack, size)
      let read = 0
      let cut = false
      const buf = Buffer.allocUnsafe(1024 * 1024)
      while (read < size) {
        let n = 0
        try {
          n = (await fh.read(buf, 0, Math.min(buf.length, size - read), read)).bytesRead
        } catch {
          n = 0
        }
        if (n === 0) {
          cut = true
          break
        }
        const b = Buffer.from(buf.subarray(0, n))
        read += n
        hash.update(b)
        yield b
      }
      if (cut) {
        // Encogió o dejó de leerse a mitad: el registro ya dijo su tamaño, así que se completa con ceros.
        skipped.push(item.pack)
        const zeros = Buffer.alloc(Math.min(1024 * 1024, size - read))
        while (read < size) {
          const b = zeros.subarray(0, Math.min(zeros.length, size - read))
          read += b.length
          hash.update(b)
          yield b
        }
      }
    } finally {
      await fh.close().catch(() => undefined)
    }
    const digest = hash.digest()
    manifest.push({ p: item.pack, s: size, h: digest.toString('hex') })
    yield digest
  }
  const end = Buffer.from(JSON.stringify({ end: true }), 'utf8')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(end.length)
  onRecord?.(items.length)
  yield Buffer.concat([len, end])
}

/** Dónde empieza un trozo dentro del paquete: en qué archivo de la lista y cuántos había ya en `manifest`. */
export interface PartMark {
  item: number
  manifest: number
}

/**
 * Como partsOf, pero cada trozo pasado de la mitad se corta justo antes del archivo siguiente: así casi todos los trozos
 * empiezan con un archivo entero y la subida puede seguir desde ahí tras un corte aunque algo haya cambiado en el equipo
 * (1.30.63). `mark` dice dónde empieza el trozo, o null si empieza a mitad de un archivo grande. Con `from` se empieza en
 * ese archivo de la lista (para seguir); `manifest` ya trae lo de antes.
 */
export async function* markedParts(
  items: PackItem[],
  manifest: ManifestFile[],
  skipped: string[] = [],
  from = 0,
  size = PART_SIZE
): AsyncGenerator<{ part: Buffer; mark: PartMark | null }> {
  let held: Buffer[] = []
  let n = 0
  let mark: PartMark | null = null
  let next = null as PartMark | null
  for await (const b of packRecords(items, manifest, skipped, from, (i) => (next = { item: i, manifest: manifest.length }))) {
    if (next) {
      const at: PartMark = next
      next = null
      if (n >= size / 2) {
        yield { part: Buffer.concat(held), mark }
        held = []
        n = 0
      }
      if (n === 0) mark = at
    }
    let rest = b
    while (rest.length) {
      const take = Math.min(size - n, rest.length)
      held.push(rest.subarray(0, take))
      n += take
      rest = rest.subarray(take)
      if (n === size) {
        yield { part: Buffer.concat(held), mark }
        held = []
        n = 0
        mark = null
      }
    }
  }
  if (n) yield { part: Buffer.concat(held), mark }
}

/** Un trozo mandado que empieza con un archivo entero, con la huella de la lista de archivos hasta ahí. */
export interface ResumeMark extends PartMark {
  prefix: string
}

/** Lleva la huella de los nombres de la lista hasta cada posición, avanzando (las posiciones pedidas, de menor a mayor). */
export function listPrefix(items: PackItem[]): (i: number) => string {
  const h = createHash('sha256')
  let at = 0
  return (i) => {
    for (; at < i; at++) h.update(items[at]!.pack + '\0')
    return h.copy().digest('hex')
  }
}

/** La huella de los nombres de la lista de archivos antes de cada posición pedida: si coincide, lo de antes es lo mismo. */
function prefixes(items: PackItem[], at: number[]): Map<number, string> {
  const want = new Set(at)
  const out = new Map<number, string>()
  const h = createHash('sha256')
  for (let i = 0; i <= items.length && out.size < want.size; i++) {
    if (want.has(i)) out.set(i, h.copy().digest('hex'))
    if (i < items.length) h.update(items[i]!.pack + '\0')
  }
  return out
}

/**
 * Desde qué trozo se sigue: el último que empieza con un archivo entero, no pasa del primero que falta en el espacio y
 * tiene delante la misma lista de archivos que cuando se mandó. Lo que cambió en el equipo después ya no obliga a
 * empezar de cero (antes, cualquier archivo cambiado tiraba el paso y se volvían a subir todos los GB).
 */
export function resumePoint(step: { marks: Array<ResumeMark | null> }, have: Set<number>, items: PackItem[]): number {
  let k = 0
  while (have.has(k)) k++
  k = Math.min(k, step.marks.length)
  const cands: number[] = []
  for (let j = k; j > 0; j--) {
    const m = step.marks[j]
    if (m && m.item <= items.length) cands.push(j)
  }
  const pre = prefixes(items, cands.map((j) => step.marks[j]!.item))
  for (const j of cands) if (pre.get(step.marks[j]!.item) === step.marks[j]!.prefix) return j
  return 0
}

/** Agrupa lo que sale del paquete en trozos de `size` bytes (el último, el que quede). */
export async function* partsOf(stream: AsyncIterable<Buffer>, size = PART_SIZE): AsyncGenerator<Buffer> {
  let held: Buffer[] = []
  let n = 0
  for await (const b of stream) {
    let rest = b
    while (rest.length) {
      const take = Math.min(size - n, rest.length)
      held.push(rest.subarray(0, take))
      n += take
      rest = rest.subarray(take)
      if (n === size) {
        yield Buffer.concat(held)
        held = []
        n = 0
      }
    }
  }
  if (n) yield Buffer.concat(held)
}

/** Cifra un trozo con AES-256-GCM: [12 bytes de iv][cifrado][16 bytes de etiqueta]. */
export function sealPart(key: Buffer, plain: Buffer): Buffer {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv)
  return Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()])
}

export function openPart(key: Buffer, sealed: Buffer): Buffer {
  if (sealed.length < 28) throw new Error('Trozo incompleto')
  const d = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12))
  d.setAuthTag(sealed.subarray(sealed.length - 16))
  return Buffer.concat([d.update(sealed.subarray(12, sealed.length - 16)), d.final()])
}

export const sha256 = (b: Buffer): string => createHash('sha256').update(b).digest('hex')

const PACK_PATH = /^(datos|workspace|hermes|ajustes|secretos|trabajo\/[\w-]{1,80})\/[^\0]+$/

/** Si una ruta del paquete es aceptable: una raíz conocida y sin «..», «.» ni rutas absolutas. */
export function safePackPath(p: unknown): p is string {
  if (typeof p !== 'string' || p.length > 1024 || !PACK_PATH.test(p) || p.includes('\\')) return false
  return p.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..' && !/^[A-Za-z]:$/.test(seg))
}

/**
 * Deshace el paquete en `target` (con la misma estructura que sus rutas) comprobando la huella de cada archivo. Los
 * secretos no se escriben aquí: van a `onSecret`, que decide qué hacer con ellos.
 */
export class PackReader {
  private buf: Buffer = Buffer.alloc(0)
  private head: { p: string; s: number } | null = null
  private left = 0
  private file: import('node:fs/promises').FileHandle | null = null
  private secret: Buffer[] | null = null
  private hash = createHash('sha256')
  readonly files: ManifestFile[] = []
  done = false

  constructor(
    private readonly target: string,
    private readonly onSecret: (name: string, data: Buffer) => void
  ) {}

  async push(chunk: Buffer): Promise<void> {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk
    for (;;) {
      if (this.done) {
        if (this.buf.length) throw new Error('Hay datos después del final del paquete')
        return
      }
      if (!this.head) {
        if (this.buf.length < 4) return
        const len = this.buf.readUInt32BE(0)
        if (len > 4096) throw new Error('Cabecera del paquete no válida')
        if (this.buf.length < 4 + len) return
        const h = JSON.parse(this.buf.subarray(4, 4 + len).toString('utf8')) as { p?: unknown; s?: unknown; end?: unknown }
        this.buf = this.buf.subarray(4 + len)
        if (h.end === true) {
          this.done = true
          continue
        }
        if (!safePackPath(h.p) || typeof h.s !== 'number' || !Number.isSafeInteger(h.s) || h.s < 0) throw new Error('Registro del paquete no válido')
        this.head = { p: h.p, s: h.s }
        this.left = h.s
        this.hash = createHash('sha256')
        if (h.p.startsWith('secretos/')) {
          if (h.s > 4 * 1024 * 1024) throw new Error('Secretos demasiado grandes')
          this.secret = []
        } else {
          const abs = join(this.target, ...h.p.split('/'))
          await fsp.mkdir(dirname(abs), { recursive: true })
          this.file = await fsp.open(abs, 'w', 0o600)
        }
      }
      if (this.left > 0) {
        if (!this.buf.length) return
        const take = Math.min(this.left, this.buf.length)
        const piece = this.buf.subarray(0, take)
        this.hash.update(piece)
        if (this.secret) this.secret.push(Buffer.from(piece))
        else await this.file!.write(piece)
        this.left -= take
        this.buf = this.buf.subarray(take)
        if (this.left > 0) return
      }
      if (this.buf.length < 32) return
      const expected = this.buf.subarray(0, 32).toString('hex')
      this.buf = this.buf.subarray(32)
      const got = this.hash.digest('hex')
      if (got !== expected) throw new Error(`La huella de ${this.head.p} no coincide`)
      if (this.secret) {
        this.onSecret(this.head.p.slice('secretos/'.length), Buffer.concat(this.secret))
        this.secret = null
      } else {
        await this.file!.close()
        this.file = null
      }
      this.files.push({ p: this.head.p, s: this.head.s, h: got })
      this.head = null
    }
  }

  async close(): Promise<void> {
    if (this.file) await this.file.close().catch(() => undefined)
    this.file = null
  }
}

/** Qué falta o no coincide entre lo que dijo la self host y lo que se deshizo aquí. Vacío = todo llegó. */
export function missingFiles(manifest: ManifestFile[], got: ManifestFile[]): string[] {
  const have = new Map(got.map((f) => [f.p, f]))
  return manifest.filter((f) => {
    const g = have.get(f.p)
    return !g || g.s !== f.s || g.h !== f.h
  }).map((f) => f.p)
}

// ---------- Recuento ----------

export interface ProjectCount {
  name: string
  conversations: Record<string, number>
  attachments: number
  memory: number
  routines: number
}

export interface MoveCounts {
  projects: Record<string, ProjectCount>
  skills: number
  agents: number
}

async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'))
  } catch {
    return null
  }
}

async function countFiles(dir: string): Promise<number> {
  let n = 0
  const go = async (d: string): Promise<void> => {
    let items: import('node:fs').Dirent[]
    try {
      items = await fsp.readdir(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const it of items) {
      if (it.isDirectory()) await go(join(d, it.name))
      else if (it.isFile()) n++
    }
  }
  await go(dir)
  return n
}

/** Lo que hay en una carpeta de proyectos y su config.json: proyectos, chats y mensajes, adjuntos, memoria… */
export async function countWorkspace(workspace: string, configFile: string): Promise<MoveCounts> {
  const projects: Record<string, ProjectCount> = {}
  let ids: string[] = []
  try {
    ids = (await fsp.readdir(join(workspace, 'projects'), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
  } catch {
    /* sin proyectos */
  }
  for (const id of ids) {
    const dir = join(workspace, 'projects', id)
    const raw = (await readJson(join(dir, 'project.json'))) as { name?: unknown; memory?: unknown; routines?: unknown } | null
    if (!raw) continue
    const conversations: Record<string, number> = {}
    let names: string[] = []
    try {
      names = (await fsp.readdir(join(dir, 'conversaciones'))).filter((n) => n.endsWith('.json'))
    } catch {
      /* sin chats */
    }
    for (const n of names) {
      const c = (await readJson(join(dir, 'conversaciones', n))) as { id?: unknown; messages?: unknown } | null
      if (c && typeof c.id === 'string') conversations[c.id] = Array.isArray(c.messages) ? c.messages.length : 0
    }
    projects[id] = {
      name: typeof raw.name === 'string' ? raw.name : id,
      conversations,
      attachments: await countFiles(join(dir, 'attachments')),
      memory: Array.isArray(raw.memory) ? raw.memory.length : 0,
      routines: Array.isArray(raw.routines) ? raw.routines.length : 0
    }
  }
  let skills = 0
  try {
    skills = (await fsp.readdir(join(workspace, 'habilidades'), { withFileTypes: true })).filter((d) => d.isDirectory()).length
  } catch {
    /* sin habilidades */
  }
  const cfg = (await readJson(configFile)) as { agents?: unknown } | null
  return { projects, skills, agents: Array.isArray(cfg?.agents) ? cfg.agents.length : 0 }
}

export interface CountRow {
  what: 'projects' | 'chats' | 'messages' | 'attachments' | 'memory' | 'routines' | 'skills' | 'agents' | 'secrets' | 'files'
  before: number
  after: number
  ok: boolean
}

/**
 * Compara lo que había en la self host con lo que hay ahora en el espacio, mirando SOLO lo que venía de allí (lo que
 * el espacio ya tenía no tapa una pérdida). Cada fila está bien si no falta nada.
 */
export function compareCounts(
  before: MoveCounts,
  after: MoveCounts,
  extra: { secrets: { before: number; after: number }; files: { before: number; after: number } }
): CountRow[] {
  let chatsB = 0
  let chatsA = 0
  let msgsB = 0
  let msgsA = 0
  let attB = 0
  let attA = 0
  let memB = 0
  let memA = 0
  let rouB = 0
  let rouA = 0
  let projA = 0
  let lostMessages = false
  for (const [id, p] of Object.entries(before.projects)) {
    const q = after.projects[id]
    if (q) projA++
    attB += p.attachments
    memB += p.memory
    rouB += p.routines
    attA += q ? Math.min(q.attachments, p.attachments) : 0
    memA += q ? Math.min(q.memory, p.memory) : 0
    rouA += q ? Math.min(q.routines, p.routines) : 0
    for (const [cid, n] of Object.entries(p.conversations)) {
      chatsB++
      msgsB += n
      const m = q?.conversations[cid]
      if (m !== undefined) chatsA++
      msgsA += Math.min(m ?? 0, n)
      if ((m ?? -1) < n) lostMessages = true
    }
  }
  const row = (what: CountRow['what'], b: number, a: number, ok = a >= b): CountRow => ({ what, before: b, after: a, ok })
  return [
    row('projects', Object.keys(before.projects).length, projA),
    row('chats', chatsB, chatsA),
    row('messages', msgsB, msgsA, !lostMessages),
    row('attachments', attB, attA),
    row('memory', memB, memA),
    row('routines', rouB, rouA),
    row('skills', before.skills, Math.min(after.skills, before.skills)),
    row('agents', before.agents, Math.min(after.agents, before.agents)),
    row('secrets', extra.secrets.before, extra.secrets.after),
    row('files', extra.files.before, extra.files.after)
  ]
}

// ---------- Colocar ----------

export interface MovePaths {
  userData: string
  configDir: string
  workspace: string
  hermes: string | null
}

/**
 * Qué hacer con lo que el espacio ya tenía (25 nov 2026):
 * - fusionar: llega todo lo de la self host y se queda lo que ya había en la nube (si un archivo está en los dos
 *   sitios, gana el que llega y el de la nube va a la copia previa).
 * - reemplazar: antes de colocar, todo lo que una mudanza llevaría se aparta del espacio a la copia previa, y queda
 *   solo lo que llega.
 */
export type MoveMode = 'fusionar' | 'reemplazar'

export interface MovePlan {
  id: string
  platform: NodeJS.Platform
  /** Sin él (pasos de antes de la 1.30.64), fusionar. */
  mode?: MoveMode
  from: MovePaths & { workDirs: Record<string, string> }
  to: MovePaths & { workDirs: Record<string, string> }
}

/** Nombre de carpeta seguro y único para la carpeta de trabajo de un proyecto en el espacio. */
export function workDirName(name: string, taken: Set<string>): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w.-]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 60) || 'proyecto'
  let n = base
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base}-${i}`
  taken.add(n.toLowerCase())
  return n
}

interface Rule {
  from: string
  to: string
  win: boolean
}

function rules(plan: MovePlan): Rule[] {
  const win = plan.platform === 'win32'
  const list: Rule[] = []
  const add = (from: string | null | undefined, to: string | null | undefined): void => {
    if (from && to) list.push({ from: from.replace(/[\\/]+$/, ''), to: to.replace(/\/+$/, ''), win })
  }
  for (const [id, dir] of Object.entries(plan.from.workDirs)) add(dir, plan.to.workDirs[id])
  add(plan.from.workspace, plan.to.workspace)
  add(plan.from.configDir, plan.to.configDir)
  add(plan.from.hermes, plan.to.hermes)
  add(plan.from.userData, plan.to.userData)
  // La más larga primero: una carpeta de trabajo dentro de la de datos gana a la de datos.
  return list.sort((a, b) => b.from.length - a.from.length)
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const compiled = new WeakMap<Rule[], RegExp>()

/**
 * Cambia las rutas de la self host por las del espacio dentro de un texto (una ruta sola o metida en un mensaje). Con
 * rutas de Windows, sin distinguir mayúsculas y con las barras del resto de la ruta pasadas a «/».
 */
export function rewritePath(s: string, list: Rule[]): string {
  if (!list.length || !s) return s
  // Una ruta sola (un campo «workDir», «path»…): entera, aunque tenga espacios.
  if (!/[\r\n]/.test(s)) {
    for (const r of list) {
      const head = s.slice(0, r.from.length)
      const next = s.charAt(r.from.length)
      if ((r.win ? head.toLowerCase() === r.from.toLowerCase() : head === r.from) && (next === '' || next === '/' || (r.win && next === '\\')) && !/\s[A-Za-z]:\\|\s\//.test(s)) {
        const rest = s.slice(r.from.length)
        return r.to + (r.win ? rest.replace(/\\/g, '/') : rest)
      }
    }
  }
  let re = compiled.get(list)
  if (re === undefined) {
    const win = list.some((r) => r.win)
    re = new RegExp(`(${list.map((r) => escapeRe(r.from)).join('|')})(?=$|[\\\\/\\s"'\`)\\]<>,;])([\\\\/][^\\s"'\`)\\]<>,;]*)?`, win ? 'gi' : 'g')
    compiled.set(list, re)
  }
  return s.replace(re, (_all, head: string, rest: string | undefined) => {
    const rule = list.find((r) => (r.win ? r.from.toLowerCase() === head.toLowerCase() : r.from === head))
    if (!rule) return _all
    const tail = rest ? (rule.win ? rest.replace(/\\/g, '/') : rest) : ''
    return rule.to + tail
  })
}

export function rewriteJson(value: unknown, list: Rule[]): unknown {
  if (typeof value === 'string') return rewritePath(value, list)
  if (Array.isArray(value)) return value.map((v) => rewriteJson(v, list))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = rewriteJson(v, list)
    return out
  }
  return value
}

/** Los ajustes que llegan, con lo que es de este espacio (acceso, carpeta de proyectos, cara) intacto. */
export function mergeMovedConfig(here: unknown, incoming: unknown): Record<string, unknown> {
  const h = here && typeof here === 'object' && !Array.isArray(here) ? (here as Record<string, unknown>) : {}
  const i = incoming && typeof incoming === 'object' && !Array.isArray(incoming) ? (incoming as Record<string, unknown>) : {}
  const out: Record<string, unknown> = { ...i }
  for (const k of ['webAccess', 'workspaceRoot', 'face']) {
    if (k in h) out[k] = h[k]
    else delete out[k]
  }
  out['setupDone'] = i['setupDone'] === true || h['setupDone'] === true
  return out
}

async function exists(p: string): Promise<boolean> {
  return fsp
    .stat(p)
    .then(() => true)
    .catch(() => false)
}

async function moveFile(from: string, to: string): Promise<void> {
  await fsp.mkdir(dirname(to), { recursive: true })
  try {
    await fsp.rename(from, to)
  } catch {
    await fsp.copyFile(from, to)
    await fsp.rm(from, { force: true })
  }
}

/** Mueve una ruta (archivo o carpeta) a otra; si no está en el mismo disco, la copia y borra la de origen. */
async function moveAside(from: string, to: string): Promise<void> {
  await fsp.mkdir(dirname(to), { recursive: true })
  try {
    await fsp.rename(from, to)
  } catch {
    await fsp.cp(from, to, { recursive: true, force: true })
    await fsp.rm(from, { recursive: true, force: true })
  }
}

/** Archivo que deja clearForReplace en la copia previa al terminar: si kywai se reinicia colocando, no se repite. */
export const MARCA_REEMPLAZO = 'reemplazo.json'

/**
 * «Reemplazar»: aparta a `backup` todo lo que una mudanza llevaría y el espacio ya tenía (los archivos de datos de
 * LISTA_DATOS y CARPETAS_DATOS, las claves selladas, la carpeta de proyectos menos lo que es del propio espacio, lo
 * tuyo de Hermes y las carpetas de trabajo de ~/proyectos), para que después solo quede lo que llega. Los ajustes no
 * se apartan: se copian, porque guardan el acceso y la cara del espacio, y al colocar los de la self host los
 * sustituyen (mergeMovedConfig). Nada se borra: todo queda en la copia previa con las mismas raíces del paquete.
 */
export async function clearForReplace(backup: string, plan: MovePlan, projectsHome: string | null): Promise<{ moved: number }> {
  if (await exists(join(backup, MARCA_REEMPLAZO))) return { moved: 0 }
  const guard = resolve(backup)
  // Nunca se aparta una carpeta que contenga la propia copia previa (ni el paso que se está colocando).
  const safe = (p: string): boolean => !insideOrSame(guard, resolve(p))
  let moved = 0
  const aside = async (from: string, to: string): Promise<void> => {
    if (!safe(from) || !(await exists(from))) return
    await moveAside(from, to)
    moved++
  }
  const to = plan.to
  for (const name of [...LISTA_DATOS, ...CARPETAS_DATOS]) await aside(join(to.userData, name), join(backup, 'datos', name))
  for (const name of SELLADOS) await aside(join(to.userData, name), join(backup, 'secretos', name))
  // La carpeta de proyectos, menos lo que nunca viaja (config.json si es la de los ajustes, llaves, instalaciones).
  const keep = new Set(FUERA_DEL_WORKSPACE)
  if (resolve(to.configDir) !== resolve(to.workspace)) keep.delete('config.json')
  const walkAside = async (dir: string, rel: string): Promise<void> => {
    let names: string[] = []
    try {
      names = await fsp.readdir(dir)
    } catch {
      return
    }
    for (const n of names) {
      const r = rel ? `${rel}/${n}` : n
      if (keep.has(r)) continue
      if ([...keep].some((k) => k.startsWith(`${r}/`))) await walkAside(join(dir, n), r)
      else await aside(join(dir, n), join(backup, 'workspace', ...r.split('/')))
    }
  }
  await walkAside(to.workspace, '')
  if (to.hermes) for (const part of DE_HERMES) await aside(join(to.hermes, part), join(backup, 'hermes', part))
  if (projectsHome) {
    const incoming = new Set(Object.values(to.workDirs).map((d) => resolve(d)))
    let names: string[] = []
    try {
      names = await fsp.readdir(projectsHome)
    } catch {
      /* aún no hay carpetas de trabajo */
    }
    for (const n of names) if (!incoming.has(resolve(projectsHome, n))) await aside(join(projectsHome, n), join(backup, 'proyectos', n))
  }
  const config = join(to.configDir, 'config.json')
  if (await exists(config)) {
    await fsp.mkdir(join(backup, 'ajustes'), { recursive: true })
    await fsp.copyFile(config, join(backup, 'ajustes', 'config.json'))
  }
  await fsp.mkdir(backup, { recursive: true })
  await fsp.writeFile(join(backup, MARCA_REEMPLAZO), JSON.stringify({ at: Date.now(), moved }), 'utf8')
  return { moved }
}

/**
 * Coloca lo deshecho en `tree` en su sitio. Lo que el espacio ya tenía en esa ruta se guarda antes en `backup`
 * (nada se pierde). Reescribe las rutas de los JSON y apunta cada proyecto a su carpeta de trabajo nueva.
 * Los secretos llegan ya cifrados con la llave de aquí (secretos/<archivo>) y se juntan con los que hubiera.
 */
export async function placeMove(tree: string, backup: string, plan: MovePlan): Promise<{ placed: number }> {
  const list = rules(plan)
  let placed = 0
  const all = await walk(tree, '')
  for (const e of all) {
    const rel = e.pack.slice(1)
    const [root, ...restParts] = rel.split('/')
    let rest = restParts.join('/')
    let dest: string | null = null
    if (root === 'datos') dest = join(plan.to.userData, rest)
    else if (root === 'workspace') dest = join(plan.to.workspace, rest)
    else if (root === 'ajustes' && rest === 'config.json') dest = join(plan.to.configDir, 'config.json')
    else if (root === 'hermes' && plan.to.hermes) dest = join(plan.to.hermes, rest)
    else if (root === 'trabajo') {
      const [pid, ...inner] = restParts
      rest = inner.join('/')
      const wd = pid ? plan.to.workDirs[pid] : undefined
      if (wd) dest = join(wd, rest)
    } else if (root === 'secretos' && SELLADOS.includes(rest)) dest = join(plan.to.userData, rest)
    if (!dest) continue
    if (await exists(dest)) {
      const keep = join(backup, ...rel.split('/'))
      await fsp.mkdir(dirname(keep), { recursive: true })
      await fsp.copyFile(dest, keep)
    }
    const isJson = dest.endsWith('.json') && root !== 'trabajo' && root !== 'hermes'
    if (root === 'secretos') {
      const incoming = await readJson(e.abs)
      const here = await readJson(dest)
      await writeJsonFile(dest, mergeSealed(rest, here, incoming))
      await fsp.rm(e.abs, { force: true })
    } else if (root === 'ajustes') {
      const incoming = rewriteJson(await readJson(e.abs), list)
      const here = await readJson(dest)
      await writeJsonFile(dest, mergeMovedConfig(here, incoming))
      await fsp.rm(e.abs, { force: true })
    } else if (isJson) {
      const parsed = await readJson(e.abs)
      if (parsed === null) await moveFile(e.abs, dest)
      else {
        let data = rewriteJson(parsed, list) as Record<string, unknown>
        if (root === 'workspace' && /^projects\/[^/]+\/project\.json$/.test(rest)) data = projectWorkDir(data, rest.split('/')[1]!, plan)
        await writeJsonFile(dest, data)
        await fsp.rm(e.abs, { force: true })
      }
    } else await moveFile(e.abs, dest)
    placed++
  }
  return { placed }
}

/** El proyecto apunta a su carpeta de trabajo en el espacio; si no se llevó, usa la suya propia. */
function projectWorkDir(data: Record<string, unknown>, id: string, plan: MovePlan): Record<string, unknown> {
  if (!data || typeof data !== 'object' || typeof data['workDir'] !== 'string') return data
  const to = plan.to.workDirs[id]
  if (to) return { ...data, workDir: to }
  if (data['workDir'].startsWith(plan.to.workspace)) return data
  const { workDir: _drop, ...rest } = data
  return rest
}

async function writeJsonFile(file: string, data: unknown): Promise<void> {
  await fsp.mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.mudanza.tmp`
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
  await fsp.rename(tmp, file)
}
