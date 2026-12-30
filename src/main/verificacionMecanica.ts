// Verificación mecánica determinista antes de gastar una revisión de otro modelo (patrón de Ling-Harness
// verification-v2, MIT). Clasifica los archivos tocados y comprueba fallos objetivos que nunca deben pasar como «hecho»
// (marcadores de conflicto Git sin resolver en código o configuración, o contradicciones evidentes con las pruebas).
import { readFileSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'

/** Archivos mayores que esto se omiten al buscar marcadores de conflicto (binarios, bundles…). */
const MAX_SCAN_BYTES = 512 * 1024

const DOC_RE = /\.(md|mdx|txt|rst|adoc|org|license)$/i
const TEST_RE = /(?:^|\/)(?:__tests__|tests?|spec)\/|\.(?:test|spec)\.[a-z0-9]+$/i
const CONFIG_RE = /\.(?:json|ya?ml|toml|ini|env\.example|lock|cfg|conf)$|(?:^|\/)(?:Dockerfile|Makefile|\.[a-z]+rc(?:\.[a-z]+)?)$/i
const BINARY_RE = /\.(?:png|jpe?g|gif|webp|ico|svgz|pdf|zip|tar|gz|woff2?|ttf|otf|mp3|mp4|wav|mov|webm|exe|dll|so|dylib|wasm|sqlite|db)$/i

/** Bloque de conflicto Git real en orden (<<<<<<< → ======= → >>>>>>> en inicio de línea). */
const CONFLICT_BLOCK_RE = /^<{7}\s[^\n]*\r?\n[\s\S]*?\r?\n={7}\r?\n[\s\S]*?\r?\n>{7}\s/m

/** El agente afirma en su respuesta que las pruebas pasaron. */
const CLAIMS_GREEN_RE = /\b(todas las pruebas (?:pasan|pasaron|en verde)|all tests? pass(?:ed|ing)?|tests? (?:pasan|pasaron|ok|green)|pruebas? (?:superadas|correctas|en verde))\b/i

export interface ClasificacionCambios {
  codigo: string[]
  pruebas: string[]
  docs: string[]
  config: string[]
  /** true si no se tocó código ni configuración (solo documentación). */
  soloDocs: boolean
}

export function clasificarCambios(files: string[]): ClasificacionCambios {
  const codigo: string[] = []
  const pruebas: string[] = []
  const docs: string[] = []
  const config: string[] = []
  for (const raw of files) {
    const f = raw.replace(/\\/g, '/')
    if (!f) continue
    if (TEST_RE.test(f)) pruebas.push(f)
    else if (DOC_RE.test(f)) docs.push(f)
    else if (CONFIG_RE.test(f)) config.push(f)
    else codigo.push(f)
  }
  return { codigo, pruebas, docs, config, soloDocs: codigo.length === 0 && pruebas.length === 0 && config.length === 0 && docs.length > 0 }
}

/**
 * Devuelve las rutas (relativas a `dir`) que aún contienen un bloque de conflicto Git sin resolver.
 * Omite documentación y pruebas para no disparar falsos positivos con guías o casos de prueba que muestren ejemplos.
 */
export function buscarMarcadoresConflicto(dir: string, files: string[]): string[] {
  const root = resolve(dir)
  const hit: string[] = []
  for (const raw of files.slice(0, 200)) {
    const norm = raw.replace(/\\/g, '/')
    if (!norm || BINARY_RE.test(norm) || DOC_RE.test(norm) || TEST_RE.test(norm)) continue
    const abs = isAbsolute(raw) ? resolve(raw) : resolve(root, raw)
    if (abs !== root && !abs.startsWith(root + sep)) continue
    try {
      const st = statSync(abs)
      if (!st.isFile() || st.size === 0 || st.size > MAX_SCAN_BYTES) continue
      const buf = readFileSync(abs)
      // Si tiene bytes nulos al principio es binario: no se analiza como texto.
      if (buf.subarray(0, Math.min(buf.length, 4096)).includes(0)) continue
      const text = buf.toString('utf8')
      if (CONFLICT_BLOCK_RE.test(text)) {
        hit.push(relative(root, abs).replace(/\\/g, '/'))
      }
    } catch {
      /* archivo borrado o inaccesible: no bloquea */
    }
  }
  return hit
}

export interface ValidacionMecanicaInput {
  dir: string
  files: string[]
  respuesta: string
  estadoPruebas?: 'passed' | 'failed' | 'none' | 'skipped'
}

export interface ValidacionMecanicaResult {
  ok: boolean
  clasificacion: ClasificacionCambios
  conflictos: string[]
  problemas: string[]
}

/** Comprobación determinista previa al verificador LLM: cero tokens, cero falsos positivos subjetivos. */
export function validarEntregaMecanica(input: ValidacionMecanicaInput): ValidacionMecanicaResult {
  const clasificacion = clasificarCambios(input.files)
  const conflictos = buscarMarcadoresConflicto(input.dir, input.files)
  const problemas: string[] = []
  if (conflictos.length) {
    problemas.push(`Quedan marcadores de conflicto de fusión sin resolver en: ${conflictos.join(', ')}.`)
  }
  if (input.estadoPruebas === 'failed' && CLAIMS_GREEN_RE.test(input.respuesta)) {
    problemas.push('Tu respuesta dice que las pruebas pasaron, pero al ejecutarlas siguen fallando.')
  }
  return { ok: problemas.length === 0, clasificacion, conflictos, problemas }
}
