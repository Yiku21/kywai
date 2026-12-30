/**
 * Pruebas que salen en verde porque se borraron, se apagaron o se aflojaron (24 dic 2026; idea de Friday, reimplementada).
 * Se lee de los cambios de la tarea, no de lo que cuente el agente. Son sospechas: quitar una prueba puede ser justo lo
 * que se pidió, así que quien la hizo puede explicarlo.
 */
export interface PatchFile {
  path: string
  status: 'A' | 'M' | 'D'
  added: string[]
  removed: string[]
}

const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|specs?)\/.*\.\w+$|\.(?:test|spec)\.[cm]?[jt]sx?$|_test\.(?:go|py|rb)$|_spec\.rb$|(?:^|\/)test_[^/]+\.py$|Tests?\.(?:java|kt|cs|php|swift)$/
const NOT_A_TEST = /\.(?:md|txt|json|snap|ya?ml|png|jpe?g|svg|html|css)$/i
const OFF = /\b(?:it|test|describe|context)\.(?:skip|todo|fixme)\s*\(|\bx(?:it|describe|test)\s*\(|@pytest\.mark\.(?:skip|xfail)|@unittest\.skip|\bt\.Skip\w*\(|#\[ignore|@Disabled\b|@Ignore\b/
const EXACT = /\.(?:toEqual|toStrictEqual|toBe|toMatchObject|toHaveBeenCalledWith|toThrow)\s*\(|\bassert\.(?:equal|deepEqual|strictEqual|deepStrictEqual)\b|\bassertEqual\w*\(|\bassert_eq!|\bassert\s+[^=\n]+==/
const VAGUE = /\.(?:toBeTruthy|toBeDefined|toBeFalsy)\s*\(|\.not\.(?:toBeNull|toThrow|toBeUndefined)\s*\(|\bassert\.ok\s*\(|\bassertTrue\s*\(|\bassertIsNotNone\s*\(/
const CI_FILE = /(?:^|\/)(?:\.github\/workflows\/[^/]+\.ya?ml|\.gitlab-ci\.ya?ml|azure-pipelines\.ya?ml|Jenkinsfile)$/
const ALWAYS_OK = /continue-on-error:\s*true|allow_failure:\s*true|\|\|\s*true\b|--pass-?with-?no-?tests/i
const TEST_SCRIPT = /^\s*"(?:test|check|lint|typecheck|e2e)(?::[\w-]+)?"\s*:/

export const isTestFile = (path: string): boolean => TEST_FILE.test(path) && !NOT_A_TEST.test(path)

/** Los archivos de un parche unificado de git (sin renombrados), con sus líneas añadidas y quitadas. */
export function patchFiles(patch: string): PatchFile[] {
  const files: PatchFile[] = []
  let cur: PatchFile | null = null
  let inHunk = false
  for (const line of patch.split('\n')) {
    const head = /^diff --git "?a\/(.+?)"? "?b\/(.+?)"?$/.exec(line)
    if (head) {
      cur = { path: head[2], status: 'M', added: [], removed: [] }
      files.push(cur)
      inHunk = false
      continue
    }
    if (!cur) continue
    if (line.startsWith('@@')) inHunk = true
    else if (!inHunk) {
      if (line.startsWith('new file')) cur.status = 'A'
      else if (line.startsWith('deleted file')) cur.status = 'D'
    } else if (line.startsWith('+')) cur.added.push(line.slice(1))
    else if (line.startsWith('-')) cur.removed.push(line.slice(1))
  }
  return files
}

const base = (p: string): string => p.slice(p.lastIndexOf('/') + 1)
const count = (lines: string[], re: RegExp): number => lines.filter((l) => re.test(l)).length

/** Lo sospechoso, una frase por hecho (como mucho 6). Mover una prueba de carpeta no cuenta. */
export function weakenedTests(files: PatchFile[]): string[] {
  const out: string[] = []
  const born = new Set(files.filter((f) => f.status === 'A').map((f) => base(f.path)))
  for (const f of files) {
    if (f.status === 'A') continue
    const test = isTestFile(f.path)
    if (f.status === 'D') {
      if (test && !born.has(base(f.path))) out.push(`borró el archivo de pruebas ${f.path}`)
      continue
    }
    if (test) {
      if (count(f.added, OFF) > count(f.removed, OFF)) out.push(`desactivó pruebas en ${f.path}`)
      const lost = count(f.removed, EXACT) - count(f.added, EXACT)
      if (lost > 0 && count(f.added, VAGUE) > count(f.removed, VAGUE)) out.push(`cambió comprobaciones exactas por otras que casi siempre pasan en ${f.path}`)
      else if (lost >= 3) out.push(`quitó ${lost} comprobaciones de ${f.path}`)
    }
    if ((CI_FILE.test(f.path) || base(f.path) === 'package.json') && count(f.added, ALWAYS_OK) > count(f.removed, ALWAYS_OK))
      out.push(`hizo que una comprobación pase aunque falle, en ${f.path}`)
    else if (base(f.path) === 'package.json') {
      const was = f.removed.filter((l) => TEST_SCRIPT.test(l)).map((l) => l.trim().replace(/,$/, ''))
      const now = new Set(f.added.map((l) => l.trim().replace(/,$/, '')))
      if (was.some((l) => !now.has(l))) out.push(`cambió la orden con la que se comprueba el proyecto, en ${f.path}`)
    }
  }
  return out.slice(0, 6)
}
