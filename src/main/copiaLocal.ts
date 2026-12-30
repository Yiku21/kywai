// Copia de seguridad local: un archivo .kywai con todo lo de este equipo (lo mismo que se lleva a kywai cloud, ver
// mudanza.ts) para guardarlo donde quieras y volver a cargarlo si algo va mal.
//
// Archivo: «KYWAICOPIA1\n», [4 bytes de largo][cabecera JSON] y luego bloques [1 byte de tipo][4 bytes de largo][datos
// cifrados con AES-256-GCM]. Tipo 1 = un trozo del paquete (mudanza.ts), tipo 2 = el cierre: lista de archivos con su
// huella, recuento, carpetas de origen y carpetas de trabajo. Sin el cierre la copia está incompleta y no se carga.
//
// Con contraseña, la clave sale de la contraseña (scrypt) y las claves y secretos van dentro (descifrados solo en
// memoria y vueltos a cifrar con la llave de este equipo al cargar). Sin contraseña, la clave va en la cabecera
// (sirve para comprobar que nada se ha estropeado) y las claves y secretos NO van.
import { randomBytes, scryptSync } from 'node:crypto'
import { createReadStream, promises as fsp } from 'node:fs'
import { dirname } from 'node:path'
import { PackReader, openPart, packRecords, partsOf, sealPart, type ManifestFile, type MoveCounts, type MovePaths, type PackItem } from './mudanza'

export const BACKUP_MAGIC = Buffer.from('KYWAICOPIA1\n', 'utf8')
export const BACKUP_EXT = 'kywai'
/** Trozos más pequeños que al subir: el archivo se lee y escribe en el disco. */
const BACKUP_PART = 4 * 1024 * 1024
const MAX_BLOCK = BACKUP_PART + 1024 * 1024
const KDF = { N: 2 ** 15, r: 8, p: 1 }

export interface BackupHeader {
  v: 1
  created: number
  platform: NodeJS.Platform
  host: string
  /** Bytes de lo que va dentro (sin cifrar). */
  bytes: number
  files: number
  /** Con contraseña: la sal de scrypt. */
  kdf?: { salt: string; N: number; r: number; p: number }
  /** Sin contraseña: la clave, solo para comprobar que nada se estropeó. */
  key?: string
  secrets: boolean
}

export interface BackupWorkDir {
  projectId: string
  name: string
  dir: string
}

export interface BackupTrailer {
  manifest: ManifestFile[]
  counts: MoveCounts
  from: MovePaths
  workDirs: BackupWorkDir[]
  secrets: number
}

export class BadPassword extends Error {
  constructor() {
    super('La contraseña no es la de esta copia')
  }
}

function deriveKey(password: string, kdf: NonNullable<BackupHeader['kdf']>): Buffer {
  return scryptSync(password.normalize('NFC'), Buffer.from(kdf.salt, 'base64'), 32, { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: 128 * kdf.N * kdf.r * 2 })
}

function block(type: number, body: Buffer): Buffer {
  const head = Buffer.alloc(5)
  head.writeUInt8(type, 0)
  head.writeUInt32BE(body.length, 1)
  return Buffer.concat([head, body])
}

export interface WriteBackupInput {
  file: string
  items: PackItem[]
  password?: string
  platform: NodeJS.Platform
  host: string
  bytes: number
  counts: MoveCounts
  from: MovePaths
  workDirs: BackupWorkDir[]
  secrets: number
  onProgress?: (done: number) => void
  stopped?: () => boolean
}

/** Escribe la copia (primero a un .tmp, que se renombra al terminar: una copia a medias nunca pisa a otra). */
export async function writeBackup(input: WriteBackupInput): Promise<{ bytes: number; files: number }> {
  const withPassword = !!input.password
  const kdf = withPassword ? { salt: randomBytes(16).toString('base64'), ...KDF } : undefined
  const key = kdf ? deriveKey(input.password!, kdf) : randomBytes(32)
  const items = withPassword ? input.items : input.items.filter((i) => !i.pack.startsWith('secretos/'))
  const header: BackupHeader = {
    v: 1,
    created: Date.now(),
    platform: input.platform,
    host: input.host.slice(0, 80),
    bytes: input.bytes,
    files: items.filter((i) => !i.pack.startsWith('secretos/')).length,
    ...(kdf ? { kdf } : { key: key.toString('base64') }),
    secrets: withPassword
  }
  await fsp.mkdir(dirname(input.file), { recursive: true })
  const tmp = `${input.file}.${process.pid}.tmp`
  const out = await fsp.open(tmp, 'w', 0o600)
  try {
    const head = Buffer.from(JSON.stringify(header), 'utf8')
    const len = Buffer.alloc(4)
    len.writeUInt32BE(head.length)
    await out.write(Buffer.concat([BACKUP_MAGIC, len, head]))
    const manifest: ManifestFile[] = []
    let done = 0
    for await (const part of partsOf(packRecords(items, manifest), BACKUP_PART)) {
      if (input.stopped?.()) throw new Error('Cancelado')
      await out.write(block(1, sealPart(key, part)))
      done += part.length
      input.onProgress?.(Math.min(done, input.bytes))
    }
    const trailer: BackupTrailer = { manifest, counts: input.counts, from: input.from, workDirs: input.workDirs, secrets: withPassword ? input.secrets : 0 }
    await out.write(block(2, sealPart(key, Buffer.from(JSON.stringify(trailer), 'utf8'))))
    await out.sync()
    await out.close()
    await fsp.rename(tmp, input.file)
    return { bytes: input.bytes, files: header.files }
  } catch (e) {
    await out.close().catch(() => undefined)
    await fsp.rm(tmp, { force: true })
    throw e
  }
}

/** Lee el archivo bloque a bloque. */
async function* blocks(file: string, offset: number): AsyncGenerator<{ type: number; body: Buffer }> {
  let buf: Buffer = Buffer.alloc(0)
  for await (const chunk of createReadStream(file, { start: offset, highWaterMark: 1024 * 1024 })) {
    buf = buf.length ? Buffer.concat([buf, chunk as Buffer]) : (chunk as Buffer)
    for (;;) {
      if (buf.length < 5) break
      const type = buf.readUInt8(0)
      const len = buf.readUInt32BE(1)
      if ((type !== 1 && type !== 2) || len > MAX_BLOCK) throw new Error('La copia está dañada')
      if (buf.length < 5 + len) break
      yield { type, body: buf.subarray(5, 5 + len) }
      buf = buf.subarray(5 + len)
    }
  }
  if (buf.length) throw new Error('La copia está incompleta')
}

/** La cabecera de una copia (sin descifrar nada). */
export async function readBackupHeader(file: string): Promise<{ header: BackupHeader; offset: number }> {
  const fh = await fsp.open(file, 'r')
  try {
    const first = Buffer.alloc(BACKUP_MAGIC.length + 4)
    const { bytesRead } = await fh.read(first, 0, first.length, 0)
    if (bytesRead < first.length || !first.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)) throw new Error('No es una copia de seguridad de kywai')
    const len = first.readUInt32BE(BACKUP_MAGIC.length)
    if (len > 64 * 1024) throw new Error('La copia está dañada')
    const head = Buffer.alloc(len)
    await fh.read(head, 0, len, first.length)
    const header = JSON.parse(head.toString('utf8')) as BackupHeader
    if (header.v !== 1) throw new Error('Esta copia es de una versión más nueva de kywai: actualiza kywai primero')
    return { header, offset: first.length + len }
  } finally {
    await fh.close()
  }
}

function keyFor(header: BackupHeader, password?: string): Buffer {
  if (header.kdf) {
    if (!password) throw new BadPassword()
    return deriveKey(password, header.kdf)
  }
  if (!header.key) throw new Error('La copia está dañada')
  return Buffer.from(header.key, 'base64')
}

/** Comprueba la contraseña con el primer bloque, sin deshacer nada. */
export async function checkBackupPassword(file: string, password?: string): Promise<void> {
  const { header, offset } = await readBackupHeader(file)
  const key = keyFor(header, password)
  for await (const b of blocks(file, offset)) {
    try {
      openPart(key, b.body)
    } catch {
      throw header.kdf ? new BadPassword() : new Error('La copia está dañada')
    }
    return
  }
  throw new Error('La copia está vacía')
}

/**
 * Deshace la copia en `tree` comprobando cada trozo y la huella de cada archivo. Los secretos van a `onSecret`
 * (no se escriben en el disco). Devuelve el cierre y lo que se deshizo, para comparar.
 */
export async function readBackup(
  file: string,
  tree: string,
  password: string | undefined,
  onSecret: (name: string, data: Buffer) => void,
  onProgress?: (done: number) => void
): Promise<{ header: BackupHeader; trailer: BackupTrailer; got: ManifestFile[] }> {
  const { header, offset } = await readBackupHeader(file)
  const key = keyFor(header, password)
  const reader = new PackReader(tree, onSecret)
  let trailer: BackupTrailer | null = null
  let done = 0
  try {
    for await (const b of blocks(file, offset)) {
      if (trailer) throw new Error('La copia está dañada')
      let plain: Buffer
      try {
        plain = openPart(key, b.body)
      } catch {
        throw header.kdf && done === 0 ? new BadPassword() : new Error('La copia está dañada: un trozo no cuadra')
      }
      if (b.type === 2) trailer = JSON.parse(plain.toString('utf8')) as BackupTrailer
      else {
        await reader.push(plain)
        done += plain.length
        onProgress?.(done)
      }
    }
  } finally {
    await reader.close()
  }
  if (!trailer || !reader.done) throw new Error('La copia está incompleta: se cortó al guardarla')
  return { header, trailer, got: reader.files }
}
