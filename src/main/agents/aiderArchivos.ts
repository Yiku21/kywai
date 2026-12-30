// Aider abre por su cuenta cada archivo del repositorio que se nombra en el encargo o en sus propias respuestas (con
// «--yes-always» dice que sí a todos). En un proyecto cuyo AGENTS.md cita el manual, los textos y el package-lock, la
// petición salía de 1.181.423 tokens y el modelo la rechazaba sin hacer nada (29 dic 2026). Aquí se decide qué
// archivos se le apartan (con su propio «--aiderignore») para que lo demás quepa.
import { execFile } from 'node:child_process'
import { promises as fsp } from 'node:fs'
import { join } from 'node:path'

/** Lo que pueden pesar juntos los archivos que abre (unos 100.000 tokens) y, por tanto, también uno solo. */
export const MAX_ABIERTO = 400_000

export interface ArchivoPeso {
  /** Ruta desde la raíz del repositorio, con «/». */
  rel: string
  size: number
}

/** Las palabras de un texto como las mira Aider: sin comillas alrededor ni puntuación al final. */
function palabras(text: string): Set<string> {
  return new Set(text.split(/\s+/).map((w) => w.replace(/[,.!;:?]+$/, '').replace(/^["'`*_]+|["'`*_]+$/g, '').replace(/\\/g, '/')))
}

/**
 * Cuáles se le apartan: los que no caben ni solos y, de los que nombra el encargo (por su ruta, o por su nombre si es
 * único), los más pesados hasta que el resto quepa.
 */
export function apartar(files: ArchivoPeso[], prompt: string, max = MAX_ABIERTO): string[] {
  const words = palabras(prompt)
  const base = (rel: string): string => rel.slice(rel.lastIndexOf('/') + 1)
  const veces = new Map<string, number>()
  for (const f of files) veces.set(base(f.rel), (veces.get(base(f.rel)) ?? 0) + 1)
  const fuera = files.filter((f) => f.size > max).map((f) => f.rel)
  const nombrados = files.filter((f) => f.size <= max && (words.has(f.rel) || (veces.get(base(f.rel)) === 1 && words.has(base(f.rel)))))
  let total = 0
  for (const f of nombrados.sort((a, b) => a.size - b.size)) {
    total += f.size
    if (total > max) fuera.push(f.rel)
  }
  return fuera
}

const git = (cwd: string, args: string[]): Promise<string> =>
  new Promise((resolve, reject) => execFile('git', args, { cwd, maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: 15_000 }, (e, out) => (e ? reject(e) : resolve(out))))

/** Una ruta tal cual, como regla de un archivo de ignorados. */
const regla = (rel: string): string => `/${rel.replace(/[\\*?[\]!#]/g, '\\$&').replace(/ $/, '\\ ')}`

/** Lo que hay que apartarle a Aider para este encargo, o null si todo cabe (o la carpeta no es un repositorio). */
export async function archivosQueNoCaben(cwd: string, prompt: string): Promise<{ ignorados: string; aviso: string; cuantos: number } | null> {
  try {
    const root = (await git(cwd, ['rev-parse', '--show-toplevel'])).trim()
    const rels = (await git(root, ['ls-files', '-z'])).split('\0').filter((r) => r && !r.includes('\n'))
    const files = (
      await Promise.all(rels.map(async (rel) => ({ rel, size: await fsp.stat(join(root, rel)).then((s) => (s.isFile() ? s.size : 0), () => 0) })))
    ).filter((f) => f.size > 0)
    const fuera = apartar(files, prompt)
    if (!fuera.length) return null
    // Lo que el proyecto ya le tenía apartado sigue apartado: «--aiderignore» sustituye a su archivo.
    const suyo = await fsp.readFile(join(root, '.aiderignore'), 'utf8').catch(() => '')
    return {
      ignorados: `${suyo ? `${suyo.trimEnd()}\n` : ''}${fuera.map(regla).join('\n')}\n`,
      aviso:
        '(Nota de kywai: algunos archivos muy grandes del proyecto no están a tu alcance porque no caben en tu modelo. Si para hacer la tarea hay que cambiar uno que no puedes abrir, no inventes su contenido: empieza tu respuesta con «BLOQUEADA:» y di cuál, y la seguirá otro agente.)',
      cuantos: fuera.length
    }
  } catch {
    return null
  }
}
