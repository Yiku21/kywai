// El programa de GitHub (`gh`) para «Revisar código». En Windows y Mac, con el gestor de programas del equipo
// (programs.ts); en Linux, también sin ser administrador (tu espacio de kywai Cloud), el paquete oficial a ~/.local/bin, comprobado
// con la suma que publica GitHub.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmod, copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { tr } from '@shared/i18n'
import { installProgram } from './programs'
import { refreshPath } from './setup'

const run = promisify(execFile)

/** ¿La suma publicada de ese archivo es la de lo descargado? */
export function sumaCorrecta(sumas: string, nombre: string, datos: Uint8Array): boolean {
  const linea = sumas.split('\n').find((l) => l.trim().split(/\s+/)[1] === nombre)
  return !!linea && linea.trim().split(/\s+/)[0].toLowerCase() === createHash('sha256').update(datos).digest('hex')
}

async function bajar(url: string): Promise<Uint8Array> {
  const r = await fetch(url, { signal: AbortSignal.timeout(180_000), headers: { 'User-Agent': 'kywai' } })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return new Uint8Array(await r.arrayBuffer())
}

async function ghEnLinux(): Promise<void> {
  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64'
  const { tag_name: tag } = JSON.parse(new TextDecoder().decode(await bajar('https://api.github.com/repos/cli/cli/releases/latest'))) as { tag_name: string }
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error(tr('GitHub no dijo qué versión toca'))
  const version = tag.slice(1)
  const nombre = `gh_${version}_linux_${arch}.tar.gz`
  const base = `https://github.com/cli/cli/releases/download/${tag}`
  const [paquete, sumas] = await Promise.all([bajar(`${base}/${nombre}`), bajar(`${base}/gh_${version}_checksums.txt`)])
  if (!sumaCorrecta(new TextDecoder().decode(sumas), nombre, paquete)) throw new Error(tr('La descarga no es la original'))
  const tmp = await mkdtemp(join(tmpdir(), 'kywai-gh-'))
  try {
    await writeFile(join(tmp, nombre), paquete)
    await run('tar', ['-xzf', join(tmp, nombre), '-C', tmp])
    const bin = join(homedir(), '.local', 'bin')
    await mkdir(bin, { recursive: true })
    await copyFile(join(tmp, `gh_${version}_linux_${arch}`, 'bin', 'gh'), join(bin, 'gh.nuevo'))
    await chmod(join(bin, 'gh.nuevo'), 0o755)
    await rename(join(bin, 'gh.nuevo'), join(bin, 'gh'))
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
  await refreshPath()
}

export async function instalarGh(): Promise<{ ok: boolean; message: string }> {
  if (process.platform !== 'linux') return installProgram('gh')
  try {
    await ghEnLinux()
    return { ok: true, message: '' }
  } catch (e) {
    return { ok: false, message: tr('No se pudo instalar el programa de GitHub: {message}', { message: (e as Error).message.slice(0, 200) }) }
  }
}
