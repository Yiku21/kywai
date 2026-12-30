// El almacén de los vectores de la búsqueda por significado (semanticSearch.ts), en un solo archivo compacto: una
// cabecera de 8 bytes y, por cada trozo de texto, su huella (20 letras) y su vector (SEMANTIC_DIMS bytes), todo seguido.
// Sustituye al .jsonl con cada vector en base64: ocupa una cuarta parte menos y se abre sin interpretar línea a línea.
import { closeSync, existsSync, ftruncateSync, mkdirSync, openSync, rmSync, writeSync } from 'node:fs'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { SEMANTIC_DIMS, fromBase64 } from '@shared/semantic'

export const HASH_CHARS = 20
const HEADER = Buffer.from('KYVEC1\n\0', 'latin1')
const RECORD = HASH_CHARS + SEMANTIC_DIMS

export class VectorStore {
  private readonly map = new Map<string, Int8Array>()
  /** Fichas escritas en el archivo: cada tanda va detrás de la última completa, aunque una anterior se cortara. */
  private rows = 0

  private constructor(private readonly file: string) {}

  /**
   * Abre el almacén. Si aún está en el formato de antes (`old`, .jsonl), lo convierte y borra el viejo. Con más de `max`
   * vectores se queda con los últimos. Un archivo que no se entiende empieza de cero: se vuelve a calcular.
   */
  static async open(file: string, max: number, old?: string): Promise<VectorStore> {
    const s = new VectorStore(file)
    const raw = await readFile(file).catch(() => null)
    if (raw?.subarray(0, HEADER.length).equals(HEADER)) {
      s.rows = Math.floor((raw.length - HEADER.length) / RECORD)
      for (let i = Math.max(0, s.rows - max); i < s.rows; i++) {
        const at = HEADER.length + i * RECORD
        const v = at + HASH_CHARS
        s.map.set(raw.toString('latin1', at, v), new Int8Array(raw.buffer, raw.byteOffset + v, SEMANTIC_DIMS))
      }
      if (s.rows > max) await s.rewrite(Math.floor(max * 0.8))
    } else if (old && existsSync(old)) {
      for (const line of (await readFile(old, 'utf8')).split('\n')) {
        try {
          const j = JSON.parse(line) as { h?: string; v?: string }
          const v = j.h?.length === HASH_CHARS && j.v ? fromBase64(j.v) : null
          if (v) s.map.set(j.h!, v)
        } catch {
          /* línea cortada */
        }
      }
      await s.rewrite(max)
    }
    if (old) rmSync(old, { force: true })
    return s
  }

  get size(): number {
    return this.map.size
  }

  has(hash: string): boolean {
    return this.map.has(hash)
  }

  get(hash: string): Int8Array | undefined {
    return this.map.get(hash)
  }

  add(entries: [string, Int8Array][]): void {
    if (!entries.length) return
    for (const [h, v] of entries) this.map.set(h, v)
    const isNew = this.rows === 0
    if (isNew) mkdirSync(dirname(this.file), { recursive: true })
    const fd = openSync(this.file, isNew ? 'w' : 'r+')
    try {
      if (isNew) writeSync(fd, HEADER, 0, HEADER.length, 0)
      const at = HEADER.length + this.rows * RECORD
      const block = pack(entries)
      ftruncateSync(fd, at)
      writeSync(fd, block, 0, block.length, at)
      this.rows += entries.length
    } finally {
      closeSync(fd)
    }
  }

  /** Vuelve a escribir el archivo con los `keep` últimos (a un lado y luego en su sitio: nunca queda a medias). */
  private async rewrite(keep: number): Promise<void> {
    const entries = [...this.map].slice(-keep)
    this.map.clear()
    for (const [h, v] of entries) this.map.set(h, v)
    mkdirSync(dirname(this.file), { recursive: true })
    await writeFile(`${this.file}.tmp`, Buffer.concat([HEADER, pack(entries)]))
    await rename(`${this.file}.tmp`, this.file)
    this.rows = entries.length
  }
}

function pack(entries: [string, Int8Array][]): Buffer {
  const out = Buffer.alloc(entries.length * RECORD)
  entries.forEach(([h, v], i) => {
    out.write(h, i * RECORD, HASH_CHARS, 'latin1')
    out.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), i * RECORD + HASH_CHARS)
  })
  return out
}
