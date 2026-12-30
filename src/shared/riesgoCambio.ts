/**
 * Cuánto riesgo tiene lo que cambió una tarea, según sus cambios de verdad (27 dic 2026). Decide con cuánto detenimiento
 * se revisa: textos y estilos con las pruebas en verde, con poco; cuentas, pagos, datos o pruebas aflojadas, con el máximo.
 * La revisión se hace siempre: solo cambia el esfuerzo de quien revisa. Ante la duda, el de siempre.
 */
import { isTestFile, type PatchFile } from './pruebasDebiles'

export type ChangeRisk = 'low' | 'normal' | 'high'

/** Solo se leen o se ven: un fallo aquí no rompe cómo funciona nada. */
const LOOKS = /\.(?:md|mdx|txt|rst|css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico)$/i
/** Son .txt o .md y mandan sobre cómo funciona algo. */
const NOT_LOOKS = /(?:^|\/)(?:requirements[^/]*\.txt|CMakeLists\.txt|robots\.txt|AGENTS\.md|CLAUDE\.md|GEMINI\.md|SKILL\.md)$/i
const RISKY_PATH =
  /(?:^|[/._-])(?:auth(?!ors?(?=[/._-]|$))\w*|login|signin|signup|oauth\d?|session|sesion|password|contrasena|permis\w*|permissions?|roles?|security|seguridad|crypto|secrets?|tokens?|pagos?|payments?|billing|checkout|stripe|paypal|invoic\w*|factura\w*|migrations?|migracion\w*|schema|rls|polic(?:y|ies)|firewall|webhooks?|middleware)(?=[/._-]|$)|\.sql$|(?:^|\/)(?:\.github\/workflows\/|Dockerfile|docker-compose|nginx)/i
const RISKY_LINE =
  /\b(?:DROP|ALTER|TRUNCATE)\s+TABLE\b|\bDELETE\s+FROM\b|\b(?:bcrypt|argon2|scrypt|jwt|jsonwebtoken|createHmac|createCipheriv|timingSafeEqual|dangerouslySetInnerHTML|innerHTML|eval|exec|execSync|spawn|child_process|subprocess)\b|\b(?:isAdmin|is_admin|requireAuth|authorize|authenticate|checkPermission)\b|\brm\s+-rf\b/i
/** Más líneas que esto no son un retoque. */
const SMALL = 150

const lines = (files: PatchFile[]): number => files.reduce((n, f) => n + f.added.length + f.removed.length, 0)
/** Buscar en un texto («FECHA.exec(texto)», «/x/g.exec») no es ejecutar nada. */
const REGEX_EXEC = /(?:\/[dgimsuvy]*|\b(?!(?:DB|CP|PDO|SH)\.)[A-Z][A-Z0-9_]*|\b(?:re|rx|regex|regexp|pattern|patron)|\w(?:Re|RE|Rx|Regex|RegExp|Pattern))\.exec\s*\(/g
/** Una prueba que arranca el programa no es delicada; borrar, tocar cuentas o datos sí. Aflojarla se mira aparte (`weak`). */
const STARTS_PROGRAM = /\b(?:spawn|exec|execSync|child_process|subprocess)\b/g
const riskyLine = (l: string, test: boolean): boolean => RISKY_LINE.test((test ? l.replace(STARTS_PROGRAM, '') : l).replace(REGEX_EXEC, ''))
const isRisky = (f: PatchFile): boolean => RISKY_PATH.test(plainPath(f.path)) || (!LOOKS.test(f.path) && [...f.added, ...f.removed].some((l) => riskyLine(l, isTestFile(f.path))))

/** «src/userSession.ts» se mira como «src/user-Session.ts», para reconocer cada palabra. */
function plainPath(path: string): string {
  return path.replace(/([a-z])([A-Z])/g, '$1-$2').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/** `green`: las pruebas del proyecto pasaron. `weak`: las aflojó (pruebasDebiles.ts). */
export function changeRisk(files: PatchFile[], opts: { green: boolean; weak: boolean }): ChangeRisk {
  if (opts.weak || files.some(isRisky)) return 'high'
  if (opts.green && files.length && lines(files) <= SMALL && files.every((f) => f.status !== 'D' && LOOKS.test(f.path) && !NOT_LOOKS.test(f.path))) return 'low'
  return 'normal'
}

const SECRET_FILE = /(?:^|\/)(?:\.env[^/]*|[^/]*\.(?:pem|key|p12|pfx|jks|keystore)|id_(?:rsa|ed25519|ecdsa)[^/]*|credentials[^/]*|\.npmrc|\.netrc)$/i
const NOISE = /(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|composer\.lock|Gemfile\.lock)$|\.(?:min\.(?:js|css)|map|snap|svg)$|(?:^|\/)(?:dist|build|vendor|node_modules)\//i
const LINE_MAX = 240

/**
 * Los cambios para quien revisa: un renglón por archivo y las líneas cambiadas que quepan, primero lo delicado y lo que la
 * tarea dijo haber tocado. De archivos de claves, solo el nombre. Dice siempre lo que falta.
 */
export function changeSummary(files: PatchFile[], touched: Iterable<string>, max = 6000): string[] {
  if (!files.length) return []
  const own = new Set(touched)
  const weight = (f: PatchFile): number => (isRisky(f) ? 2 : 0) + (own.has(f.path) ? 1 : 0)
  const sorted = [...files].sort((a, b) => weight(b) - weight(a))
  const FILES = 40
  const out = sorted.slice(0, FILES).map((f) => `- ${f.path} (${f.status === 'A' ? 'nuevo, ' : f.status === 'D' ? 'borrado, ' : ''}+${f.added.length} −${f.removed.length})`)
  if (sorted.length > FILES) out.push(`- (y ${sorted.length - FILES} archivos más)`)
  let room = max
  const missing: string[] = []
  for (const f of sorted) {
    if (SECRET_FILE.test(f.path) || NOISE.test(f.path) || !(f.added.length + f.removed.length)) continue
    const body = [...f.removed.map((l) => `-${l}`), ...f.added.map((l) => `+${l}`)].map((l) => (l.length > LINE_MAX ? `${l.slice(0, LINE_MAX)}… (${l.length - LINE_MAX} letras más)` : l))
    const taken: string[] = []
    // Ningún archivo se queda con todo el sitio.
    let size = Math.min(room, Math.ceil(max / 2))
    for (const l of body) {
      if (l.length + 1 > size) break
      taken.push(l)
      size -= l.length + 1
      room -= l.length + 1
    }
    if (!taken.length) {
      missing.push(f.path)
      continue
    }
    out.push('', `${f.path} (primero lo quitado, luego lo añadido):`, '```', ...taken, '```')
    if (taken.length < body.length) out.push(`(faltan ${body.length - taken.length} líneas de este archivo: ábrelo)`)
  }
  if (missing.length) out.push('', `No caben aquí las líneas de ${missing.length} archivos: ábrelos (${missing.slice(0, 10).join(', ')}${missing.length > 10 ? '…' : ''}).`)
  return out
}
