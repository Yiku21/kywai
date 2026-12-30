// Qué secretos del proyecto recibe cada tarea (15 dic 2026, frontera de secretos): antes iban todos a todas las
// tareas. Ahora una tarea solo recibe en su entorno los que le hacen falta:
//  - los marcados «Todas las tareas» en la pestaña Secretos;
//  - los que nombra lo que se pidió (la petición, la tarea, la corrección): por su nombre (GHL_PIT) o por su parte
//    propia (GHL en «publica en GHL», OPENAI en «usa OpenAI»), sin contar palabras genéricas como API, KEY o TOKEN;
//  - los que usa el código del proyecto (process.env.STRIPE_KEY, $STRIPE_KEY, os.environ["STRIPE_KEY"], un .env.example…).
// Los que son solo para una web («Solo para esta web») no van nunca al entorno (ProjectSecrets.env ya los deja fuera).
import { promises as fsp } from 'node:fs'
import { extname, join } from 'node:path'

/** Partes de un nombre que no dicen de qué servicio es. */
const GENERIC = new Set([
  'API', 'KEY', 'KEYS', 'TOKEN', 'TOKENS', 'SECRET', 'SECRETO', 'PASSWORD', 'PASS', 'PWD', 'CLAVE', 'ACCESS', 'AUTH', 'ID',
  'URL', 'USER', 'USERNAME', 'LOGIN', 'PRIVATE', 'PUBLIC', 'CLIENT', 'APP', 'BOT', 'DEV', 'PROD', 'TEST', 'LIVE', 'PIT',
  'PAT', 'BEARER', 'OAUTH', 'WEBHOOK', 'HOOK', 'MI', 'MY', 'THE', 'DE', 'DEL', 'NEW', 'OLD', 'V1', 'V2', 'ACCOUNT', 'CUENTA'
])

/** Las partes propias de un nombre («GHL_PIT» → GHL; «OPENAI_API_KEY» → OPENAI). */
export function secretWords(name: string): string[] {
  return name.split('_').filter((w) => w.length >= 3 && !GENERIC.has(w) && !/^\d+$/.test(w))
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** ¿El texto nombra este secreto (entero, o una parte propia como palabra suelta, sin mayúsculas)? */
export function mentionsSecret(text: string, name: string): boolean {
  if (!text) return false
  if (new RegExp(`(^|[^A-Za-z0-9_])${escape(name)}($|[^A-Za-z0-9_])`).test(text)) return true
  return secretWords(name).some((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}($|[^\\p{L}\\p{N}])`, 'iu').test(text))
}

/** Carpetas que no se miran al buscar qué variables usa el código. */
const SKIP_DIRS = new Set(['node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', '.next', '.nuxt', 'target', '.venv', 'venv', '__pycache__', '.cache', 'coverage', 'vendor', '.ai-cowork', '.turbo', '.gradle', 'Pods'])
/** Archivos que no son texto. */
const BINARY = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.tgz', '.mp4', '.mov', '.mp3', '.wav', '.ogg', '.woff', '.woff2', '.ttf', '.otf', '.exe', '.dll', '.so', '.dylib', '.bin', '.psd', '.sqlite', '.db', '.glb', '.stl', '.step', '.apk', '.jar', '.class', '.lock'])
const MAX_FILES = 3000
const MAX_FILE_BYTES = 512 * 1024
const MAX_MS = 1500

/**
 * Cuáles de estos nombres aparecen en los archivos del proyecto. Mira como mucho 3000 archivos de texto de hasta
 * 512 KB y 1,5 s: en un proyecto enorme puede quedarse corto, y entonces cuenta lo que pide la tarea y «Todas las tareas».
 */
export async function namesUsedInFolder(dir: string, names: string[], now = Date.now): Promise<Set<string>> {
  const found = new Set<string>()
  if (!dir || !names.length) return found
  const start = now()
  const pattern = new RegExp(`(^|[^A-Za-z0-9_])(${names.map(escape).join('|')})($|[^A-Za-z0-9_])`, 'g')
  let files = 0
  const queue = [dir]
  while (queue.length && found.size < names.length && files < MAX_FILES && now() - start < MAX_MS) {
    const current = queue.shift()!
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fsp.readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const e of entries) {
      if (files >= MAX_FILES) break
      const p = join(current, e.name)
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) queue.push(p)
        continue
      }
      if (!e.isFile() || BINARY.has(extname(e.name).toLowerCase())) continue
      files++
      try {
        const st = await fsp.stat(p)
        if (st.size > MAX_FILE_BYTES) continue
        const text = await fsp.readFile(p, 'utf8')
        for (const m of text.matchAll(pattern)) found.add(m[2])
      } catch {
        /* sin permiso o borrado mientras tanto */
      }
    }
  }
  return found
}

export interface TaskSecretsInput {
  /** Todas las variables secretas del proyecto (ProjectSecrets.env). */
  all: Record<string, string>
  /** Las marcadas «Todas las tareas». */
  always: string[]
  /** Lo que se pidió: la petición, el título y la descripción de la tarea, la corrección… */
  text: string
  /** La carpeta de trabajo del proyecto (para ver qué variables usa su código). */
  dir?: string
}

/** Las variables que recibe esta tarea y las que se quedan fuera (solo sus nombres, para decírselo al agente). */
export async function secretsForTask(input: TaskSecretsInput, scan = namesUsedInFolder): Promise<{ env: Record<string, string>; left: string[] }> {
  const names = Object.keys(input.all)
  const keep = new Set(names.filter((n) => input.always.includes(n) || mentionsSecret(input.text, n)))
  const rest = names.filter((n) => !keep.has(n))
  if (rest.length && input.dir) for (const n of await scan(input.dir, rest)) keep.add(n)
  const env: Record<string, string> = {}
  for (const n of names) if (keep.has(n)) env[n] = input.all[n]
  return { env, left: names.filter((n) => !keep.has(n)) }
}
