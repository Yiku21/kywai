// La parte del encargo que no cambia de un mensaje a otro, aparte. Medido con Claude Code 2.1.358 (27 dic 2026): el
// mensaje entero cuenta como un solo bloque para su caché, así que poner delante lo que se repite no ahorra nada; lo que
// va en sus instrucciones de sistema sí se reutiliza. Va en un archivo porque por la consola solo pasa texto sencillo.
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { quoteArg } from './spawn'

/** Por debajo de esto no compensa: la caché de los modelos pide un mínimo de unos 1.000 a 4.000 tokens. */
export const MIN_FIXED_CHARS = 4000

let dir = ''

/** La carpeta de este arranque (solo la lee quien usa kywai), que se quita al cerrar. */
function fixedDir(): string {
  if (dir && existsSync(dir)) return dir
  // La ruta de verdad: en Windows la temporal puede venir abreviada (NOMBRE~1), y eso no se puede pasar por la consola.
  dir = mkdtempSync(join(realpathSync.native(tmpdir()), 'kywai-fijo-'))
  const mine = dir
  process.once('exit', () => rmSync(mine, { recursive: true, force: true }))
  return dir
}

/** Guarda un texto en su archivo (el mismo texto, el mismo archivo). null si no se puede, o si su ruta no se puede pasar. */
export function keepInFile(text: string, ext: 'md' | 'json'): string | null {
  try {
    const file = join(fixedDir(), `${createHash('sha256').update(text).digest('hex').slice(0, 24)}.${ext}`)
    const path = file.replace(/\\/g, '/')
    quoteArg(path)
    if (!existsSync(file)) writeFileSync(file, text, { encoding: 'utf8', mode: 0o600 })
    return path
  } catch {
    return null
  }
}

/** Lo fijo en su archivo (el mismo texto, el mismo archivo) y el resto; null si no hay parte fija o no se puede guardar. */
export function splitFixed(prompt: string, fixedChars: number | undefined): { file: string; rest: string } | null {
  if (!fixedChars || fixedChars < MIN_FIXED_CHARS || fixedChars >= prompt.length) return null
  const file = keepInFile(prompt.slice(0, fixedChars), 'md')
  return file ? { file, rest: prompt.slice(fixedChars).trimStart() } : null
}
