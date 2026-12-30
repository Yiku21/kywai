// Recibe una copia de kywai y la coloca: comprueba cada archivo antes de tocar nada y guarda lo que se pisa.
// Lo usan «Cargar copia de seguridad» (copiaLocalApp.ts) y, en kywai Cloud, el paso desde una self host (mudanzaNube.ts).
import { promises as fsp, existsSync, readdirSync, readFileSync, statfsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import {
  PART_SIZE,
  SELLADOS,
  PackReader,
  checkSealed,
  compareCounts,
  countWorkspace,
  missingFiles,
  openPart,
  placeMove,
  clearForReplace,
  sealTree,
  sha256,
  workDirName,
  type CountRow,
  type ManifestFile,
  type MoveCounts,
  type MovePaths,
  type MovePlan,
  type Sealer
} from './mudanza'

export type MoveState = 'subiendo' | 'comprobando' | 'colocando' | 'listo' | 'error'

export interface MoveStatus {
  id: string
  state: MoveState
  error?: string
  missing?: string[]
  report?: { rows: CountRow[]; at: number; backup: boolean }
}

interface Pending {
  plan: MovePlan
  counts: MoveCounts
  secrets: { before: number; after: number }
  files: number
}

export interface ReceiverDeps {
  root: string
  /** Dónde va cada cosa en este espacio. */
  here: MovePaths
  /** Donde se crean las carpetas de trabajo de los proyectos. */
  projectsHome: string
  cipher: Sealer
  /** Bytes libres en el disco del espacio. */
  freeBytes(): number
  /** Reinicia kywai (el contenedor lo vuelve a arrancar y entonces se coloca todo). */
  restart(): void
}

const ID_RE = /^[a-f0-9]{24}$/
/** Un paso abierto que no recibe nada en este tiempo ya no cuenta como «en marcha» para las actualizaciones. */
const MOVE_IDLE_MS = 15 * 60_000

/** El paso ya no existe en este kywai (se reinició a mitad): la self host vuelve a empezar sola (1.30.35). */
function lostStep(): Error {
  const e = new Error('Este paso ya no está abierto: vuelve a empezar') as Error & { status?: number }
  e.status = 410
  return e
}

function safeId(id: string): string {
  if (!ID_RE.test(id)) throw new Error('Paso no válido')
  return id
}

const str = (v: unknown, max = 4096): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)

export class MoveReceiver {
  /** Las claves de cada paso: solo en memoria (si kywai se reinicia a mitad de la subida, se empieza de nuevo). */
  private keys = new Map<string, Buffer>()
  private busy = new Set<string>()
  /** Cuándo llegó lo último de cada paso abierto (para decirle al despliegue que no reinicie el espacio). */
  private seen = new Map<string, number>()

  constructor(private readonly d: ReceiverDeps) {}

  private dir(id: string): string {
    return join(this.d.root, safeId(id))
  }

  private async setState(id: string, status: Omit<MoveStatus, 'id'>): Promise<void> {
    await fsp.mkdir(this.dir(id), { recursive: true })
    await fsp.writeFile(join(this.dir(id), 'estado.json'), JSON.stringify({ id, ...status }), 'utf8')
  }

  status(id: string): MoveStatus | null {
    try {
      return JSON.parse(readFileSync(join(this.dir(id), 'estado.json'), 'utf8')) as MoveStatus
    } catch {
      return null
    }
  }

  async start(body: unknown): Promise<{ id: string; key: string; partSize: number }> {
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const bytes = Number(b['bytes'])
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error('Tamaño no válido')
    // Si ya hay una mudanza comprobándose o colocándose, abrir otra la borraría a medias (1.31.1).
    if (this.inProgress()) {
      const e = new Error('Tu espacio aún está terminando la mudanza anterior. Espera a que acabe.') as Error & { status?: number }
      e.status = 409
      throw e
    }
    // Antes (1.30.57) el espacio se ponía al día solo antes de abrir el paso, reiniciándose. Ya no: el espacio solo se
    // reinicia si su dueño pulsa «Actualizar ahora» (25 nov). El paso se abre con la versión que tenga.
    // Hace falta sitio para los trozos y para lo deshecho a la vez solo un trozo: cada trozo se borra al deshacerlo.
    const need = bytes + 2 * PART_SIZE + 64 * 1024 * 1024
    if (this.d.freeBytes() < need) {
      const e = new Error('No cabe en tu espacio') as Error & { status?: number; need?: number; free?: number }
      e.status = 507
      e.need = need
      e.free = this.d.freeBytes()
      throw e
    }
    const from = (b['from'] && typeof b['from'] === 'object' ? b['from'] : {}) as Record<string, unknown>
    const platform = str(b['platform'], 16)
    const userData = str(from['userData'])
    const workspace = str(from['workspace'])
    const configDir = str(from['configDir'])
    if (!platform || !userData || !workspace || !configDir) throw new Error('Faltan las carpetas de origen')
    const fromWork: Record<string, string> = {}
    const toWork: Record<string, string> = {}
    const taken = new Set<string>()
    try {
      for (const n of readdirSync(this.d.projectsHome)) taken.add(n.toLowerCase())
    } catch {
      /* aún no hay carpeta de proyectos */
    }
    const work = Array.isArray(b['workDirs']) ? (b['workDirs'] as unknown[]) : []
    for (const w of work.slice(0, 500)) {
      const o = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>
      const id = str(o['projectId'], 80)
      const dir = str(o['dir'])
      if (!id || !/^[\w-]+$/.test(id) || !dir) continue
      fromWork[id] = dir
      if (o['bring'] === true) toWork[id] = join(this.d.projectsHome, workDirName(str(o['name'], 200) ?? id, taken))
    }
    const id = await this.begin()
    const plan: MovePlan = {
      id,
      platform: platform as NodeJS.Platform,
      // «Reemplazar» solo si se pide así; cualquier otra cosa (o nada, una self host de antes) es fusionar.
      mode: b['mode'] === 'reemplazar' ? 'reemplazar' : 'fusionar',
      from: { userData, workspace, configDir, hermes: str(from['hermes']), workDirs: fromWork },
      to: { ...this.d.here, workDirs: toWork }
    }
    await fsp.mkdir(join(this.dir(id), 'partes'), { recursive: true })
    await fsp.writeFile(join(this.dir(id), 'plan.json'), JSON.stringify(plan), 'utf8')
    await this.setState(id, { state: 'subiendo' })
    const key = randomBytes(32)
    this.keys.clear()
    this.seen.clear()
    this.keys.set(id, key)
    this.seen.set(id, Date.now())
    // La clave también se guarda en el disco del espacio, cifrada con su llave: si kywai se reinicia a mitad (una
    // actualización, un corte), el paso sigue abierto y la self host continúa desde el último trozo (1.30.56).
    await fsp.writeFile(join(this.dir(id), 'clave.json'), JSON.stringify({ k: this.d.cipher.encrypt(key.toString('base64')) }), { encoding: 'utf8', mode: 0o600 })
    return { id, key: key.toString('base64'), partSize: PART_SIZE }
  }

  /** Hay un paso subido entero que se está comprobando o espera a colocarse. */
  inProgress(): boolean {
    if (this.busy.size) return true
    try {
      return readdirSync(this.d.root)
        .filter((n) => ID_RE.test(n))
        .some((id) => {
          const st = this.status(id)?.state
          return (st === 'comprobando' && this.busy.has(id)) || (st === 'colocando' && existsSync(join(this.dir(id), 'colocar.json')))
        })
    } catch {
      return false
    }
  }

  /** Un paso nuevo: limpia lo que quedó a medias y devuelve su id. */
  async begin(): Promise<string> {
    await this.tidy()
    const id = randomBytes(12).toString('hex')
    await fsp.mkdir(this.dir(id), { recursive: true })
    return id
  }

  /** La carpeta donde se deshace el paquete de un paso. */
  treeOf(id: string): string {
    return join(this.dir(id), 'arbol')
  }

  /** El último paso que terminó (para enseñar su informe), o null. */
  latest(): MoveStatus | null {
    let best: { at: number; st: MoveStatus } | null = null
    try {
      for (const n of readdirSync(this.d.root).filter((x) => ID_RE.test(x))) {
        const st = this.status(n)
        const at = st?.report?.at ?? 0
        if (st && (st.state === 'listo' || st.state === 'error') && at >= (best?.at ?? 0)) best = { at, st }
      }
    } catch {
      /* aún no hay pasos */
    }
    return best?.st ?? null
  }

  /**
   * Con el paquete ya deshecho en treeOf(id): comprueba que no falta nada, vuelve a cifrar los secretos con la llave
   * de aquí y lo deja listo para colocarse al arrancar. Devuelve false (y el estado de error) si falta algo.
   */
  async ready(id: string, plan: MovePlan, manifest: ManifestFile[], got: ManifestFile[], secrets: Array<[string, Buffer]>, counts: MoveCounts, secretsBefore: number): Promise<boolean> {
    const dir = this.dir(id)
    const tree = this.treeOf(id)
    const files = manifest.filter((f) => f && typeof f.p === 'string' && !f.p.startsWith('secretos/'))
    const missing = missingFiles(files, got)
    if (missing.length) {
      await fsp.rm(join(this.dir(id), 'clave.json'), { force: true })
      this.keys.delete(id)
      await this.setState(id, { state: 'error', error: 'Faltan archivos o no coinciden', missing: missing.slice(0, 20) })
      return false
    }
    // Los secretos se vuelven a cifrar con la llave de este equipo antes de tocar el disco.
    let after = 0
    for (const [name, data] of secrets) {
      if (!SELLADOS.includes(name)) continue
      const sealed = sealTree(JSON.parse(data.toString('utf8')), this.d.cipher)
      after += checkSealed(sealed, this.d.cipher).ok
      await fsp.mkdir(join(tree, 'secretos'), { recursive: true })
      await fsp.writeFile(join(tree, 'secretos', name), JSON.stringify(sealed), { encoding: 'utf8', mode: 0o600 })
    }
    const pending: Pending = { plan, counts, secrets: { before: secretsBefore, after }, files: files.length }
    await fsp.writeFile(join(dir, 'colocar.json'), JSON.stringify(pending), 'utf8')
    await this.setState(id, { state: 'colocando' })
    return true
  }

  /** Marca un paso como fallido (lo deshecho se borra en el próximo). */
  async fail(id: string, error: string): Promise<void> {
    await fsp.rm(join(this.dir(id), 'clave.json'), { force: true })
    await fsp.rm(join(this.dir(id), 'partes'), { recursive: true, force: true })
    await fsp.rm(join(this.dir(id), 'lista'), { recursive: true, force: true })
    this.keys.delete(id)
    await this.setState(id, { state: 'error', error: error.slice(0, 300) })
  }

  /** Lo que quedó a medias de pasos anteriores se borra; la copia previa de un paso hecho se guarda. */
  private async tidy(): Promise<void> {
    let ids: string[] = []
    try {
      ids = readdirSync(this.d.root).filter((n) => ID_RE.test(n))
    } catch {
      return
    }
    for (const old of ids) {
      const dir = this.dir(old)
      await fsp.rm(join(dir, 'partes'), { recursive: true, force: true })
      await fsp.rm(join(dir, 'lista'), { recursive: true, force: true })
      await fsp.rm(join(dir, 'arbol'), { recursive: true, force: true })
      await fsp.rm(join(dir, 'colocar.json'), { force: true })
      if (!existsSync(join(dir, 'copia-previa')) && this.status(old)?.state !== 'listo') await fsp.rm(dir, { recursive: true, force: true })
    }
  }

  /**
   * Cuántos pasos están en marcha ahora (subiendo con algo recibido hace poco, o comprobándose). Va a ocupado.json para
   * que una actualización de la nube no reinicie el espacio a mitad: la clave del paso solo vive en memoria y se perdería.
   */
  active(now = Date.now()): number {
    let n = this.busy.size
    for (const [id, at] of this.seen) if (!this.busy.has(id) && this.keys.has(id) && now - at < MOVE_IDLE_MS) n++
    return n
  }

  /**
   * La clave de un paso que sigue abierto: de la memoria o, tras un reinicio, del disco del espacio. null si el paso ya
   * terminó, falló o no existe.
   */
  keyOf(id: string): Buffer | null {
    const mem = this.keys.get(id)
    if (mem) return mem
    const st = this.status(id)?.state
    if (st !== 'subiendo' && st !== 'comprobando') return null
    try {
      const j = JSON.parse(readFileSync(join(this.dir(id), 'clave.json'), 'utf8')) as { k?: unknown }
      const plain = typeof j.k === 'string' ? this.d.cipher.decrypt(j.k) : null
      if (!plain) return null
      const key = Buffer.from(plain, 'base64')
      if (key.length !== 32) return null
      this.keys.set(id, key)
      return key
    } catch {
      return null
    }
  }

  /** Los trozos que ya tiene un paso abierto (para que la self host siga desde ahí). */
  received(id: string): number[] {
    if (!this.keyOf(id)) throw lostStep()
    this.seen.set(id, Date.now())
    try {
      return readdirSync(join(this.dir(id), 'partes'))
        .map((n) => /^(\d+)\.bin$/.exec(n)?.[1])
        .filter((n): n is string => !!n)
        .map(Number)
        .sort((a, b) => a - b)
    } catch {
      return []
    }
  }

  async part(id: string, n: number, body: Buffer, hash: string): Promise<void> {
    if (!this.keyOf(id)) throw lostStep()
    this.seen.set(id, Date.now())
    if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000) throw new Error('Trozo no válido')
    if (sha256(body) !== hash) throw new Error('La huella del trozo no coincide')
    const file = join(this.dir(id), 'partes', `${n}.bin`)
    await fsp.writeFile(`${file}.tmp`, body)
    await fsp.rename(`${file}.tmp`, file)
  }

  /**
   * Un trozo de la lista de archivos (1.31.0): con muchísimos archivos la lista no cabe en una sola petición «terminar»,
   * así que llega a trozos como el paquete y «terminar» solo dice cuántos son.
   */
  async listPart(id: string, n: number, body: Buffer): Promise<void> {
    if (!this.keyOf(id)) throw lostStep()
    this.seen.set(id, Date.now())
    if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000) throw new Error('Trozo de la lista no válido')
    const items = JSON.parse(body.toString('utf8') || 'null') as unknown
    if (!Array.isArray(items)) throw new Error('Trozo de la lista no válido')
    const dir = join(this.dir(id), 'lista')
    await fsp.mkdir(dir, { recursive: true })
    await fsp.writeFile(join(dir, `${n}.json.tmp`), body)
    await fsp.rename(join(dir, `${n}.json.tmp`), join(dir, `${n}.json`))
  }

  /** La lista de archivos que llegó a trozos, en orden. */
  private async readList(id: string, count: number): Promise<ManifestFile[]> {
    const out: ManifestFile[] = []
    for (let i = 0; i < count; i++) {
      let items: unknown
      try {
        items = JSON.parse(await fsp.readFile(join(this.dir(id), 'lista', `${i}.json`), 'utf8'))
      } catch {
        throw new Error(`Falta el trozo ${i + 1} de la lista de archivos`)
      }
      if (!Array.isArray(items)) throw new Error(`Falta el trozo ${i + 1} de la lista de archivos`)
      for (const f of items as ManifestFile[]) out.push(f)
    }
    return out
  }

  /** Comprueba y deja todo listo para colocarse; responde enseguida y sigue por detrás. */
  async finish(id: string, body: unknown): Promise<void> {
    const key = this.keyOf(id)
    if (!key) throw lostStep()
    this.seen.set(id, Date.now())
    if (this.busy.has(id)) return
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const parts = Number(b['parts'])
    const listParts = Number(b['listParts'])
    const manifest = Array.isArray(b['manifest']) ? (b['manifest'] as ManifestFile[]) : Number.isSafeInteger(listParts) && listParts > 0 ? await this.readList(id, listParts) : null
    const counts = b['counts'] as MoveCounts | undefined
    if (!Number.isSafeInteger(parts) || parts < 1 || !manifest || !counts || typeof counts.projects !== 'object') throw new Error('Faltan datos para terminar')
    for (let i = 0; i < parts; i++) if (!existsSync(join(this.dir(id), 'partes', `${i}.bin`))) throw new Error(`Falta el trozo ${i + 1}`)
    this.busy.add(id)
    const secrets = Number(b['secrets']) || 0
    // Lo necesario para volver a comprobar si el espacio se reinicia mientras tanto (ver resumeChecks).
    await fsp.writeFile(join(this.dir(id), 'terminar.json'), JSON.stringify({ parts, manifest, counts, secrets }), 'utf8')
    await this.setState(id, { state: 'comprobando' })
    void this.check(id, key, parts, manifest, counts, secrets).finally(() => this.busy.delete(id))
  }

  /**
   * Al arrancar: un paso que se quedó «comprobando» porque kywai se reinició a mitad se vuelve a comprobar si siguen todos
   * sus trozos y su clave; si no, queda en error con un motivo claro (la self host lo enseña en vez de esperar callada).
   */
  async resumeChecks(): Promise<void> {
    let ids: string[] = []
    try {
      ids = readdirSync(this.d.root).filter((n) => ID_RE.test(n))
    } catch {
      return
    }
    for (const id of ids) {
      if (this.status(id)?.state !== 'comprobando' || this.busy.has(id)) continue
      const key = this.keyOf(id)
      let saved: { parts: number; manifest: ManifestFile[]; counts: MoveCounts; secrets: number } | null = null
      try {
        saved = JSON.parse(await fsp.readFile(join(this.dir(id), 'terminar.json'), 'utf8'))
      } catch {
        saved = null
      }
      const whole = !!saved && Number.isSafeInteger(saved.parts) && Array.from({ length: saved.parts }, (_, i) => existsSync(join(this.dir(id), 'partes', `${i}.bin`))).every(Boolean)
      if (!key || !saved || !whole) {
        await this.fail(id, 'Tu espacio se reinició mientras comprobaba lo subido. Vuelve a intentarlo.')
        continue
      }
      this.busy.add(id)
      void this.check(id, key, saved.parts, saved.manifest, saved.counts, saved.secrets).finally(() => this.busy.delete(id))
    }
  }

  private async check(id: string, key: Buffer, parts: number, manifest: ManifestFile[], counts: MoveCounts, secretsBefore: number): Promise<void> {
    const dir = this.dir(id)
    const secrets: Array<[string, Buffer]> = []
    // Se empieza con el árbol vacío (si es una segunda comprobación tras un reinicio, lo de la primera no vale).
    await fsp.rm(this.treeOf(id), { recursive: true, force: true })
    const reader = new PackReader(this.treeOf(id), (name, data) => secrets.push([name, data]))
    // Si cabe, los trozos se guardan hasta el final: así, si el espacio se reinicia a mitad, se vuelve a comprobar sin
    // subir nada otra vez. Si no cabe, cada trozo se borra en cuanto se deshace (como antes).
    let partsBytes = 0
    for (let i = 0; i < parts; i++) partsBytes += (await fsp.stat(join(dir, 'partes', `${i}.bin`)).catch(() => ({ size: 0 }))).size
    const keep = this.d.freeBytes() > partsBytes + 1024 * 1024 * 1024
    try {
      for (let i = 0; i < parts; i++) {
        const file = join(dir, 'partes', `${i}.bin`)
        await reader.push(openPart(key, await fsp.readFile(file)))
        if (!keep) await fsp.rm(file, { force: true })
      }
      await fsp.rm(join(dir, 'partes'), { recursive: true, force: true })
      await fsp.rm(join(dir, 'lista'), { recursive: true, force: true })
      await reader.close()
      if (!reader.done) throw new Error('El paquete llegó incompleto')
      const plan = JSON.parse(await fsp.readFile(join(dir, 'plan.json'), 'utf8')) as MovePlan
      if (!(await this.ready(id, plan, manifest, reader.files, secrets, counts, secretsBefore))) return
      await fsp.rm(join(dir, 'clave.json'), { force: true })
      this.keys.delete(id)
      this.seen.delete(id)
      setTimeout(() => this.d.restart(), 1500)
    } catch (e) {
      await reader.close()
      this.seen.delete(id)
      await this.fail(id, (e as Error).message)
    }
  }

  /** Al arrancar, antes de cargar proyectos y ajustes: coloca lo que quedó comprobado y escribe el informe. */
  async placePending(): Promise<void> {
    let ids: string[] = []
    try {
      ids = readdirSync(this.d.root).filter((n) => ID_RE.test(n))
    } catch {
      return
    }
    for (const id of ids) {
      const dir = this.dir(id)
      if (!existsSync(join(dir, 'colocar.json')) || this.status(id)?.state !== 'colocando') continue
      try {
        const pending = JSON.parse(readFileSync(join(dir, 'colocar.json'), 'utf8')) as Pending
        const backup = join(dir, 'copia-previa')
        // «Reemplazar»: lo que el espacio tenía se aparta a la copia previa antes de colocar (solo una vez).
        if (pending.plan.mode === 'reemplazar') await clearForReplace(backup, pending.plan, this.d.projectsHome)
        await placeMove(join(dir, 'arbol'), backup, pending.plan)
        const here = pending.plan.to
        const now = await countWorkspace(here.workspace, join(here.configDir, 'config.json'))
        const rows = compareCounts(pending.counts, now, { secrets: pending.secrets, files: { before: pending.files, after: pending.files } })
        await fsp.rm(join(dir, 'arbol'), { recursive: true, force: true })
        await fsp.rm(join(dir, 'partes'), { recursive: true, force: true })
        await fsp.rm(join(dir, 'colocar.json'), { force: true })
        await this.setState(id, { state: rows.every((r) => r.ok) ? 'listo' : 'error', report: { rows, at: Date.now(), backup: existsSync(backup) }, ...(rows.every((r) => r.ok) ? {} : { error: 'El recuento no coincide' }) })
      } catch (e) {
        await this.setState(id, { state: 'error', error: (e as Error).message.slice(0, 300) })
      }
    }
  }
}

export function freeBytesAt(dir: string): number {
  try {
    const s = statfsSync(dir)
    return Number(s.bavail) * Number(s.bsize)
  } catch {
    return Number.MAX_SAFE_INTEGER
  }
}
