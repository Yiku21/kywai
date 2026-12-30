// «/seguridad» (21 nov 2026; idea del vídeo sobre la Security Audit Skill de Cloudflare): una auditoría de seguridad
// del proyecto con verificación cruzada. Dos tareas seguidas:
// 1. Un agente con terminal busca fallos siguiendo la habilidad «security-audit» de Cloudflare (viene en el paquete
//    kywai default skills) y deja cada hallazgo en seguridad/hallazgos-<fecha>.md.
// 2. Un agente de OTRA familia (Codex frente a Claude, por ejemplo: pickVerifier) intenta desmontar cada hallazgo
//    leyendo el código, y escribe el informe con tres grupos: confirmados, por validar y descartados.
// La habilidad de Cloudflare hace esa segunda pasada con el mismo modelo; con dos familias distintas, los errores de una
// no se cuelan tan fácil. Nadie cambia código: es un informe. Arreglar va aparte (lo pide el usuario).
//
// 1.26.0 (24 nov 2026, consejo del vídeo: «una sola pasada encontró más o menos la mitad de los fallos»): la caza se
// hace en DOS pasadas (la segunda, en una sesión nueva, solo mira las zonas que la primera no cubrió) y cada
// «/seguridad» parte del informe anterior del proyecto si lo hay (vuelve a mirar lo abierto y lo que cambió).
// 1.26.1: la lista de ataques concretos de los vídeos de apps hechas con IA (ATTACKS): cada uno queda como protegido,
// abierto o «no aplica», y los de factura con lo que podría costar al mes. «/seguridad rápida» solo pasa la lista.
// 1.26.2: securitySurfaces dice si lo que acaba de hacer el equipo tiene inicio de sesión, pagos, subidas, IA o base
// de datos; entonces el chat ofrece el botón «Revisar seguridad» (que lanza «/seguridad rápida»).
// 7 dic 2026 (ideas de los trabajadores de seguridad de OpenWorker): «/seguridad arreglar» arregla lo confirmado del
// último informe y otro agente de otra familia lo vuelve a escanear antes de que lo des por bueno (¿se cerró? ¿abrió
// algo nuevo?); «/seguridad dependencias» sube solo las dependencias con fallos conocidos a la versión mínima que los
// corrige (sin saltos de versión mayor), pasa las pruebas y otro agente lo comprueba; queda listo para «Crear PR».
// 20 dic 2026 (idea de un reel sobre clonar apps hechas con IA): «/seguridad clonar <web>» mira si una IA puede copiar tu app desde su
// web publicada. Un agente que no conoce el proyecto (no lee su código) intenta clonarla solo desde fuera y apunta todo lo
// que consiguió; otro de otra familia lo cruza con el código y con la lista CLONE_CHECKS, y dice qué cambiar para que
// una copia se quede solo con la fachada. Nadie cambia el código.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { packRoot, sourceFolder } from './skillPack'

export const SECURITY_SOURCE = 'cloudflare/security-audit-skill'
export const SECURITY_DIR = 'seguridad'

export interface SecurityRequest {
  /** Qué mirar (una carpeta, una parte de la app) o vacío para todo el proyecto. */
  note: string
  /** «/seguridad rápida»: solo la lista de ataques (una pasada y la revisión cruzada). */
  quick: boolean
  /**
   * «/seguridad arreglar»: arreglar lo confirmado y re-escanear; «/seguridad dependencias»: actualizar lo vulnerable;
   * «/seguridad clonar <web>»: ¿se puede copiar la app desde su web publicada?
   */
  mode?: 'fix' | 'deps' | 'clone'
  /** «/seguridad clonar»: la web publicada que se intenta copiar ('' si no se escribió ninguna). */
  url?: string
}

/** La primera dirección http(s) del texto, sin la puntuación que la cierra. '' si no hay. */
export function firstWebAddress(text: string): string {
  const m = /https?:\/\/[^\s<>"'«»]+/i.exec(text)
  return m ? m[0].replace(/[.,;:!?)\]]+$/, '') : ''
}

/** «/seguridad», «/auditoria»… con lo que se quiera mirar detrás. null si no es esta orden. */
export function parseSecurityRequest(text: string): SecurityRequest | null {
  const m = /^\/(seguridad|auditoria|auditoría|security|audit)(?:\s+([\s\S]*))?$/i.exec(text.trim())
  if (!m) return null
  const rest = (m[2] ?? '').trim()
  const fix = /^(arreglar|arregla|arreglos|fix)(?=\s|$)\s*/i.exec(rest)
  if (fix) return { note: rest.slice(fix[0].length).trim().slice(0, 2000), quick: false, mode: 'fix' }
  const clone = /^(clonar|clon|clone|copiar|anticlon|anti-clon)(?=\s|$)\s*/i.exec(rest)
  if (clone) {
    const after = rest.slice(clone[0].length).trim().slice(0, 2000)
    const url = firstWebAddress(after)
    return { note: after.replace(url, '').trim(), quick: false, mode: 'clone', url }
  }
  const deps = /^(dependencias|deps|dependencies|paquetes)(?=\s|$)\s*/i.exec(rest)
  if (deps) return { note: rest.slice(deps[0].length).trim().slice(0, 2000), quick: false, mode: 'deps' }
  const q = /^(r[aá]pida|rapido|rápido|quick|lista)(?=\s|$)\s*/i.exec(rest)
  return { note: (q ? rest.slice(q[0].length) : rest).trim().slice(0, 2000), quick: !!q }
}

export type AttackGroup = 'colarse' | 'factura' | 'publicar'

/**
 * Los ataques concretos que se prueban en una app hecha con IA (vídeos del 24 nov 2026: 14 para colarse, 10 para
 * inflar la factura, el rol cambiado en el navegador y la lista de antes de publicar).
 */
export const ATTACKS: { group: AttackGroup; text: string }[] = [
  { group: 'colarse', text: 'Entrar en /admin u otra ruta de administración sin serlo' },
  { group: 'colarse', text: 'Cambiar el ID en la dirección (o en la petición) y ver o tocar lo de otra persona' },
  { group: 'colarse', text: 'Encontrar claves de API en el navegador o en el código que se descarga' },
  { group: 'colarse', text: 'Cambiar el precio antes de pagar' },
  { group: 'colarse', text: 'Pedir cantidades negativas o cero' },
  { group: 'colarse', text: 'Fingir un pago (aviso del cobro sin firma, o «pagado» que decide el navegador)' },
  { group: 'colarse', text: 'Canjear un cupón, regalo o prueba muchas veces' },
  { group: 'colarse', text: 'Hacerse administrador al registrarse (un campo «rol» que manda el navegador)' },
  { group: 'colarse', text: 'Cambiar el rol o el plan guardado en el navegador (localStorage o una cookie sin firmar)' },
  { group: 'colarse', text: 'Adivinar el código de acceso o de inicio de sesión (sin tope de intentos)' },
  { group: 'colarse', text: 'Decirle a la IA de la app que ignore sus instrucciones (inyección de instrucciones)' },
  { group: 'colarse', text: 'Meter un script en el nombre o en cualquier texto que se enseña a otros (XSS)' },
  { group: 'colarse', text: 'Subir algo que no es lo que dice ser (tipo y tamaño sin comprobar en el servidor)' },
  { group: 'colarse', text: 'Encontrar el .env o claves en el repositorio o en su historial de Git' },
  { group: 'colarse', text: 'Escribir una consulta en un campo y que llegue a la base de datos (inyección SQL)' },
  { group: 'factura', text: 'Llamar a la IA de la app en bucle toda la noche' },
  { group: 'factura', text: 'Pegar un libro entero en el chat' },
  { group: 'factura', text: 'Empezar una prueba gratis cada día con otro correo' },
  { group: 'factura', text: 'Crear miles de cuentas falsas' },
  { group: 'factura', text: 'Subir un archivo de 5 GB' },
  { group: 'factura', text: 'Pulsar «generar» 100 veces a la vez' },
  { group: 'factura', text: 'Usar «invitar» o «compartir» para mandar miles de correos' },
  { group: 'factura', text: 'Descargar un vídeo o archivo grande un millón de veces' },
  { group: 'factura', text: 'Usar el chat de la app como IA gratis desde otro programa' },
  { group: 'factura', text: 'Pedir el código por correo o SMS miles de veces' },
  { group: 'publicar', text: 'Contraseñas guardadas con hash y cookies de sesión seguras (HttpOnly, Secure, SameSite)' },
  { group: 'publicar', text: 'HTTPS obligatorio y cabeceras de seguridad' },
  { group: 'publicar', text: 'Protección CSRF en lo que cambia datos' },
  { group: 'publicar', text: 'Los enlaces para cambiar la contraseña caducan' },
  { group: 'publicar', text: 'Modo de depuración apagado en producción' },
  { group: 'publicar', text: 'Dependencias con fallos conocidos o que no se usan' },
  { group: 'publicar', text: 'Archivos expuestos (copias, .git, carpetas de subidas, mapas de código)' },
  { group: 'publicar', text: 'Registro y aviso de actividad sospechosa' }
]

const GROUP_TITLE: Record<AttackGroup, string> = {
  colarse: 'Para colarse',
  factura: 'Para inflar la factura',
  publicar: 'Antes de publicar'
}

/** La lista numerada, por grupos, tal como va en los encargos. */
export function attackList(): string {
  let n = 0
  return (Object.keys(GROUP_TITLE) as AttackGroup[])
    .map((g) => [`${GROUP_TITLE[g]}:`, ...ATTACKS.filter((a) => a.group === g).map((a) => `${++n}. ${a.text}`)].join('\n'))
    .join('\n')
}

const LIST_RULES = [
  'Lista de ataques (de vídeos sobre apps hechas con IA). Comprueba CADA uno contra el código, uno por uno:',
  attackList(),
  '',
  'Escríbela como sección «## Lista» con una tabla: | # | Ataque | Estado | Dónde | Coste |. Estado: «✓ protegido» (di qué lo impide), «✗ abierto» (y súmalo también como hallazgo H con su camino de ataque) o «— no aplica» (la app no tiene esa parte). Dónde: archivo:línea de lo que lo protege o lo deja abierto. Coste: solo en los de factura abiertos, lo que podría costar al mes si alguien lo explota (estimado, con el precio del servicio que se gasta); en los demás, «—».'
].join('\n')

/** El informe más reciente de una auditoría anterior en la carpeta del proyecto (relativo a ella), o null. */
export function latestSecurityReport(root: string): string | null {
  try {
    const names = readdirSync(join(root, SECURITY_DIR)).filter((n) => /^informe-\d{4}-\d{2}-\d{2}-\d{4}\.md$/.test(n)).sort()
    return names.length ? `${SECURITY_DIR}/${names[names.length - 1]}` : null
  } catch {
    return null
  }
}

export type SecuritySurface = 'login' | 'pagos' | 'subidas' | 'ia' | 'datos'

export const SURFACE_LABEL: Record<SecuritySurface, string> = {
  login: 'inicio de sesión',
  pagos: 'pagos',
  subidas: 'subida de archivos',
  ia: 'chat con IA',
  datos: 'base de datos'
}

const CODE_FILE = /\.(m?[jt]sx?|c[jt]s|py|php|rb|go|rs|java|kt|cs|vue|svelte|astro|html?)$/i
const SURFACE_PATTERNS: [SecuritySurface, RegExp][] = [
  ['login', /\b(login|signin|sign_in|signup|sign_up|password|passwd|contrase(ñ|n)a|session|jwt|oauth|bcrypt|argon2|supabase\.auth|next-auth|clerk|firebase\/auth)\b/i],
  ['pagos', /\b(stripe|paypal|checkout|lemonsqueezy|paddle|mercadopago|payment|price_id|webhook_secret)\b/i],
  ['subidas', /\b(multer|formidable|busboy|upload|multipart\/form-data|type=["']file["']|UploadFile|request\.files)\b/i],
  ['ia', /\b(openai|anthropic|@google\/genai|generativelanguage|gemini|groq|ollama|chat\/completions|messages\.create|replicate|openrouter)\b/i],
  ['datos', /\b(prisma|sequelize|typeorm|drizzle|mongoose|knex|sqlite3?|psycopg|pg\.Pool|createPool|SELECT\s+\S+\s+FROM|INSERT\s+INTO|supabase\.from)\b/i]
]

/** El código que escribe un Word, un PDF o unas diapositivas: lo que lleva dentro es el texto del documento. */
const DOC_SCRIPT = /\b(from docx\b|import docx\b|from reportlab|import reportlab|weasyprint|from pptx\b|import pptx\b|pptxgenjs)|(from|require\()\s*["']docx["']/i
const APP_FILE = /(^|[\\/])(package\.json|requirements\.txt|composer\.json|(server|app|main)\.[a-z]+)$/i
const DOC_FILE = /\.(docx?|pdf|pptx?|odt)$/i

/** Las carpetas de entregables donde se deja un documento: lo demás que hay en ellas son sus piezas (diagramas, fuente). */
function docFolders(files: { path: string }[]): string[] {
  const paths = files.map((f) => f.path.replace(/\\/g, '/'))
  return paths
    .filter((p) => DOC_FILE.test(p) && /(^|\/)(artifacts|entregables)\/[^/]+\//.test(p))
    .map((p) => p.slice(0, p.lastIndexOf('/') + 1))
    // Una app que además trae su PDF sigue siendo una app.
    .filter((dir) => !paths.some((p) => p.startsWith(dir) && APP_FILE.test(p)))
}

/**
 * Qué partes delicadas tiene el código que acaba de escribir o cambiar el equipo (para ofrecer «Revisar seguridad»).
 * Solo mira archivos de código; vacío si no hay nada que revisar.
 */
export function securitySurfaces(files: { path: string; text: string }[]): SecuritySurface[] {
  const found = new Set<SecuritySurface>()
  const docs = docFolders(files)
  for (const f of files) {
    // Un documento habla de pagos, inicio de sesión o bases de datos sin tenerlos: ni su script ni sus páginas cuentan.
    if (DOC_SCRIPT.test(f.text) || docs.some((d) => f.path.replace(/\\/g, '/').startsWith(d))) continue
    if (!CODE_FILE.test(f.path) || /(^|[\\/])(node_modules|dist|build|\.git)[\\/]/.test(f.path)) continue
    const text = f.text.slice(0, 200_000)
    for (const [surface, re] of SURFACE_PATTERNS) if (re.test(text)) found.add(surface)
  }
  return (Object.keys(SURFACE_LABEL) as SecuritySurface[]).filter((k) => found.has(k))
}

/** El SKILL.md de la habilidad de Cloudflare si está instalada (el paquete se puede quitar). */
export function securitySkillFile(skillsDir: string): string | null {
  const base = join(packRoot(skillsDir), sourceFolder(SECURITY_SOURCE))
  if (!base || !existsSync(base)) return null
  const direct = join(base, 'security-audit', 'SKILL.md')
  if (existsSync(direct)) return direct
  try {
    for (const d of readdirSync(base)) {
      const f = join(base, d, 'SKILL.md')
      if (existsSync(f)) return f
    }
  } catch {
    // Carpeta a medias: sin habilidad, el encargo lleva el método resumido.
  }
  return null
}

export interface SecurityPaths {
  findings: string
  report: string
  /** «/seguridad arreglar»: lo que se arregló y la verificación del otro agente. */
  fixes: string
  recheck: string
  /** «/seguridad dependencias»: lo que se actualizó y lo que quedó pendiente. */
  deps: string
  /** «/seguridad clonar»: la carpeta donde el agente de fuera deja su copia y lo que consiguió, y el informe final. */
  cloneDir: string
  cloneNotes: string
  cloneReport: string
}

/** Dónde quedan los hallazgos y el informe, relativos a la carpeta del proyecto. */
export function securityPaths(stamp: string): SecurityPaths {
  return {
    findings: `${SECURITY_DIR}/hallazgos-${stamp}.md`,
    report: `${SECURITY_DIR}/informe-${stamp}.md`,
    fixes: `${SECURITY_DIR}/arreglos-${stamp}.md`,
    recheck: `${SECURITY_DIR}/verificacion-${stamp}.md`,
    deps: `${SECURITY_DIR}/dependencias-${stamp}.md`,
    cloneDir: `${SECURITY_DIR}/clon-${stamp}`,
    cloneNotes: `${SECURITY_DIR}/clon-${stamp}/lo-que-consegui.md`,
    cloneReport: `${SECURITY_DIR}/clon-${stamp}.md`
  }
}

/** Fecha y hora para los nombres de archivo: 2026-11-21-1830. */
export function securityStamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

const METHOD_FALLBACK = [
  'Método (resumen de la habilidad security-audit de Cloudflare, que no está instalada aquí):',
  '1. Reconocimiento: lenguajes, puntos de entrada (rutas HTTP, IPC, colas, CLIs), datos que entran de fuera, secretos, permisos y dependencias.',
  '2. Zonas de riesgo: autenticación y sesiones, autorización, inyecciones (SQL, órdenes, rutas), SSRF, deserialización, subida de archivos, criptografía, secretos en el código, memoria y binarios si los hay, y el uso de modelos de IA (inyección de instrucciones, datos que salen).',
  '3. Caza: para cada zona, busca el camino concreto desde una entrada que controla un atacante hasta el daño. Sin camino, no es un hallazgo.'
].join('\n')

export function securityAuditPrompt(o: { skillFile: string | null; note: string; findings: string; lang: string; previous?: string | null; quick?: boolean }): string {
  return [
    o.quick ? `Revisión rápida de seguridad de este proyecto: solo la lista de ataques de abajo. ${o.lang}` : `Auditoría de seguridad de este proyecto (primera de dos pasadas). ${o.lang}`,
    o.note ? `Qué mirar: ${o.note}` : 'Qué mirar: el proyecto entero.',
    '',
    o.quick
      ? 'No hace falta el método completo: comprueba la lista con el código delante y para cada punto busca lo que lo protege o lo deja abierto.'
      : o.skillFile
        ? `Sigue la habilidad de Cloudflare: lee primero ${o.skillFile} y los archivos que cita (reconocimiento, caza y sus guías por tema). Si propone lanzar subagentes, puedes hacerlo.`
        : METHOD_FALLBACK,
    ...(o.previous
      ? [
          '',
          `Hay un informe de una auditoría anterior: ${o.previous}. Léelo antes de empezar: vuelve a comprobar los confirmados y los «por validar» (¿siguen abiertos o ya están arreglados?), no repitas los descartados salvo que su código haya cambiado (míralo con git log desde la fecha del informe) y dedica la caza sobre todo a lo que cambió desde entonces y a lo que no se miró.`
        ]
      : []),
    '',
    LIST_RULES,
    '',
    'Reglas:',
    '- Solo lees y pruebas en local. No cambies el código, no publiques nada y no ataques nada que no sea este proyecto en tu equipo.',
    '- Cada hallazgo necesita archivo y línea, el camino de ataque paso a paso y por qué crees que es real. Si no lo puedes demostrar, márcalo como «sospecha».',
    `- Escribe los hallazgos en ${o.findings}, uno por sección «## H1 · título», con: gravedad (crítica, alta, media o baja), archivo:línea, camino de ataque, prueba o razonamiento, y arreglo propuesto en una frase.`,
    '- Si no encuentras nada, escribe el archivo igual con lo que revisaste.',
    ...(o.quick ? [] : ['- Al final, una sección «## Zonas revisadas»: qué partes del código miraste a fondo y cuáles no te dio tiempo a mirar. Una segunda pasada usará esa lista.']),
    '',
    'Al terminar contesta en dos líneas: cuántos hallazgos hay por gravedad y dónde está el archivo. Otro agente los va a revisar después.'
  ].join('\n')
}

/** La segunda pasada (sesión nueva): solo caza en lo que la primera no cubrió, y añade al mismo archivo. */
export function securitySecondPassPrompt(o: { skillFile: string | null; note: string; findings: string; lang: string }): string {
  return [
    `Auditoría de seguridad de este proyecto: SEGUNDA pasada. ${o.lang}`,
    o.note ? `Qué mirar: ${o.note}` : 'Qué mirar: el proyecto entero.',
    '',
    `Una primera pasada ya dejó sus hallazgos, su lista y sus «Zonas revisadas» en ${o.findings}. Una sola pasada suele encontrar más o menos la mitad de los fallos: tu trabajo es encontrar los que se le escaparon.`,
    '- Léelo entero primero. No repitas lo que ya está.',
    '- Caza sobre todo en las zonas que no revisó o miró por encima, y en las clases de ataque que no probó.',
    '- Repasa la «## Lista»: si una fila está mal (dice protegido y no lo está, o al revés), corrígela en la tabla y explica por qué en una línea debajo.',
    o.skillFile ? `- Para el método, usa la habilidad de Cloudflare (${o.skillFile}) y sus guías por tema.` : METHOD_FALLBACK,
    '',
    'Reglas:',
    '- Solo lees y pruebas en local. No cambies el código, no publiques nada y no ataques nada que no sea este proyecto en tu equipo.',
    `- Añade al final de ${o.findings} una sección «## Segunda pasada» con los hallazgos nuevos, siguiendo la numeración (si había H1 a H4, empiezas en H5) y con el mismo formato: gravedad, archivo:línea, camino de ataque, prueba o razonamiento y arreglo propuesto.`,
    '- Si no encuentras nada nuevo, escribe igualmente la sección con lo que revisaste.',
    '',
    'Al terminar contesta en dos líneas: cuántos hallazgos nuevos hay por gravedad. Otro agente los va a revisar todos después.'
  ].join('\n')
}

export function securityRefutePrompt(o: { auditor: string; findings: string; report: string; lang: string }): string {
  return [
    `Revisión cruzada de una auditoría de seguridad. ${o.lang}`,
    `${o.auditor} ha dejado sus hallazgos en ${o.findings}. Tu trabajo es intentar DESMONTAR cada uno: eres de otra familia de modelos y tu papel es que no se cuele ningún falso positivo.`,
    '',
    'Para cada hallazgo:',
    '- Lee tú el código citado (no te fíes del resumen). Busca lo que lo impide: validaciones, permisos, que la entrada no la controle nadie de fuera, que el código no se use.',
    '- Si puedes, compruébalo en local con una prueba pequeña que no cambie el proyecto (en una carpeta temporal).',
    '- Decide: «confirmado» (el camino de ataque se sostiene), «por validar» (puede ser real pero falta algo para demostrarlo: di qué) o «descartado» (di qué lo impide).',
    '- Si al revisar ves un fallo claro que se le pasó, añádelo como «nuevo» con las mismas pruebas.',
    '',
    '- Repasa también la «## Lista» de ataques: cada «✓ protegido» tiene que tener detrás algo que lo impida de verdad, y cada «✗ abierto» un camino que se sostenga.',
    '',
    `Escribe el informe en ${o.report} con estas secciones en este orden: «## Confirmados», «## Por validar», «## Descartados» y «## Lista de ataques» (la tabla final, ya revisada); cada hallazgo con gravedad, archivo:línea, una frase de por qué y el arreglo propuesto. No cambies el código.`,
    '',
    'Tu respuesta en el chat (es lo que lee el usuario, corta y sin jerga):',
    '- Primera línea: «Confirmados N · Por validar N · Descartados N».',
    '- Segunda línea: «Lista: N protegidos · N abiertos · N no aplican» y, si hay abiertos de factura, lo que podrían costar al mes en total.',
    '- Luego, los confirmados de más a menos grave, uno por línea: gravedad, qué pasa y dónde.',
    '- Al final, en una línea, dónde está el informe completo.'
  ].join('\n')
}

/** «/seguridad arreglar», primera tarea: arreglar lo confirmado del último informe. */
export function securityFixPrompt(o: { report: string; note: string; fixes: string; lang: string }): string {
  return [
    `Arreglar los fallos de seguridad confirmados de este proyecto. ${o.lang}`,
    `El informe de la última auditoría está en ${o.report}. Léelo entero.`,
    o.note ? `Qué arreglar: ${o.note} (solo eso).` : 'Qué arreglar: todos los de «## Confirmados», de más a menos grave. Los «por validar», solo si al leer el código ves claro que son reales.',
    '',
    'Reglas:',
    '- Arreglo mínimo y en el sitio: no reescribas lo que no hace falta ni cambies cómo se usa la app.',
    '- Si el proyecto tiene pruebas, añade una que falle sin el arreglo y pase con él cuando sea razonable, y pasa las pruebas y la compilación al final.',
    '- No publiques nada, no subas a git remoto y no toques secretos reales.',
    `- Escribe ${o.fixes} con una sección por hallazgo («## H3 · título»): qué cambiaste (archivo:línea), por qué lo cierra y cómo lo comprobaste. Los que no arreglaste, en «## Sin arreglar» con el motivo.`,
    '',
    'Al terminar contesta en dos líneas: cuántos arreglaste y cuántos quedan. Otro agente lo va a volver a escanear después.'
  ].join('\n')
}

/** «/seguridad arreglar», segunda tarea (otra familia): volver a escanear los arreglos antes de darlos por buenos. */
export function securityRecheckPrompt(o: { fixer: string; report: string; fixes: string; recheck: string; lang: string }): string {
  return [
    `Volver a escanear unos arreglos de seguridad antes de darlos por buenos. ${o.lang}`,
    `${o.fixer} ha arreglado fallos del informe ${o.report} y lo explica en ${o.fixes}. Eres de otra familia de modelos: tu papel es que no se cuele un arreglo a medias ni un fallo nuevo.`,
    '',
    'Para cada arreglo:',
    '- Mira el cambio de verdad (git diff o los archivos citados), no el resumen.',
    '- Intenta otra vez el camino de ataque del informe, y variantes cercanas (otra ruta, otro parámetro, otra codificación). Si puedes, pruébalo en local sin cambiar el proyecto.',
    '- Mira si el cambio abre algo nuevo (permisos más abiertos, validación quitada en otro sitio, datos que ahora salen, una dependencia nueva).',
    '- Decide: «cerrado», «sigue abierto» (di por dónde) o «fallo nuevo».',
    '- Pasa las pruebas y la compilación si el proyecto las tiene y di si están en verde.',
    '',
    `Escribe ${o.recheck} con «## Cerrados», «## Siguen abiertos» y «## Fallos nuevos». No cambies el código.`,
    '',
    'Tu respuesta en el chat (corta y sin jerga):',
    '- Primera línea: «Cerrados N · Siguen abiertos N · Fallos nuevos N · Pruebas en verde / en rojo / no hay».',
    '- Luego, lo que sigue abierto o es nuevo, uno por línea.',
    '- Última línea: si todo está cerrado, que se puede dar por bueno (y llevar a GitHub con «Crear PR» en la tarea de arreglo); si no, que conviene volver a pedir «/seguridad arreglar».'
  ].join('\n')
}

/** «/seguridad dependencias», primera tarea: subir solo lo vulnerable a la versión mínima que lo corrige. */
export function depsUpdatePrompt(o: { note: string; deps: string; lang: string }): string {
  return [
    `Actualizar las dependencias con fallos de seguridad conocidos de este proyecto. ${o.lang}`,
    o.note ? `Qué mirar: ${o.note}` : 'Qué mirar: todos los gestores de paquetes del proyecto (package.json, requirements/pyproject, Cargo.toml, go.mod, Gemfile…).',
    '',
    'Cómo:',
    '- Usa el auditor de cada gestor si está instalado (npm audit, pnpm audit, yarn npm audit, pip-audit, cargo audit, govulncheck, bundle audit…). Si no hay ninguno, dilo y no adivines.',
    '- Sube SOLO los paquetes con un fallo conocido, a la versión más baja que lo corrige. Nada de saltos de versión mayor (1.x → 2.x): esos van a «## Pendientes» con el motivo.',
    '- Nada de «npm audit fix --force» ni de actualizar todo a la última.',
    '- Después, instala, compila y pasa las pruebas. Si algo se rompe, deshaz esa subida y ponla en «## Pendientes».',
    '- No publiques nada ni subas a git remoto.',
    '',
    `Escribe ${o.deps} con «## Actualizadas» (paquete, de → a, fallo que corrige), «## Pendientes» y «## Cómo se comprobó» (auditor, pruebas y compilación).`,
    '',
    'Al terminar contesta en dos líneas: cuántas actualizaste y cuántas quedan pendientes. Otro agente lo comprobará.'
  ].join('\n')
}

/** «/seguridad dependencias», segunda tarea (otra familia): comprobar la actualización. */
export function depsCheckPrompt(o: { updater: string; deps: string; lang: string }): string {
  return [
    `Comprobar una actualización de dependencias por seguridad. ${o.lang}`,
    `${o.updater} ha subido dependencias vulnerables y lo explica en ${o.deps}.`,
    '',
    '- Mira el cambio de verdad en los manifiestos y archivos de bloqueo (git diff): que solo cambie lo que dice, sin saltos de versión mayor ni paquetes nuevos que nadie pidió.',
    '- Vuelve a pasar el auditor: ¿quedan fallos que tengan arreglo sin salto mayor?',
    '- Pasa las pruebas y la compilación.',
    `- Añade al final de ${o.deps} una sección «## Comprobación» con lo que viste. No cambies el código.`,
    '',
    'Tu respuesta en el chat (corta y sin jerga):',
    '- Primera línea: «Actualizadas N · Pendientes N · Fallos que quedan N · Pruebas en verde / en rojo / no hay».',
    '- Luego, en una o dos líneas, lo pendiente que más importa.',
    '- Última línea: si está bien, que se puede llevar a GitHub con «Crear PR» en la tarea de actualización.'
  ].join('\n')
}

/**
 * Lo que impide que una IA copie una app desde su web publicada y se lleve más que la fachada (idea de un reel sobre
 * clonar apps hechas con IA, 20 dic 2026; dicho con nuestras palabras). Cada punto se comprueba en «/seguridad clonar».
 */
export const CLONE_CHECKS: string[] = [
  'La lógica del negocio (precios, cálculos, reglas, límites del plan) se decide en el servidor, no en el código que descarga el navegador',
  'Ninguna clave de API ni secreto viaja al navegador (ni en el JS, ni en el HTML, ni en variables públicas tipo NEXT_PUBLIC_ o VITE_)',
  'Las instrucciones de la IA de la app (prompts de sistema) viven en el servidor y no salen en las respuestas',
  'El navegador no habla directo con la base de datos con permisos amplios: pasa por el servidor o por reglas por usuario',
  'Los mapas de código (source maps) no se publican',
  'El panel de administración y lo que aún no ha salido no van en el código que descarga cualquiera',
  'Cada ruta de la API pide sesión y comprueba que lo pedido es de quien lo pide',
  'La API tiene límite de peticiones, para que nadie la recorra entera',
  'Las rutas internas (admin, exportar todo, reembolsos, precios internos) no se pueden descubrir ni usar desde fuera',
  'Los datos que se enseñan son los justos: la API no devuelve campos que la pantalla no usa',
  'El código que se publica va minificado y sin comentarios internos',
  'Los archivos de la web no dejan ver la estructura del proyecto (.git, .env, copias, package.json, listados de carpetas)',
  'Los textos, imágenes y datos propios no se pueden descargar enteros de una vez',
  'Hay términos de uso que prohíben copiar la app',
  'Hay aviso de copyright en la web y en el código',
  'El nombre y el logo están registrados o al menos documentados como propios'
]

/** La lista numerada, tal como va en los encargos. */
export function cloneCheckList(): string {
  return CLONE_CHECKS.map((c, i) => `${i + 1}. ${c}`).join('\n')
}

/**
 * «/seguridad clonar», primera tarea: un agente que no conoce el proyecto intenta copiar la app solo desde su web
 * publicada (como haría cualquiera con una IA) y apunta todo lo que consiguió.
 */
export function cloneAttemptPrompt(o: { url: string; note: string; dir: string; notes: string; lang: string }): string {
  return [
    `Prueba de copia: intenta clonar una app solo desde su web publicada, como lo haría cualquiera con una IA. ${o.lang}`,
    `La web: ${o.url}`,
    ...(o.note ? [`Qué mirar sobre todo: ${o.note}`] : []),
    '',
    'Muy importante: haz como si no conocieras el proyecto. NO leas el código de esta carpeta ni su historial de git: solo lo que cualquiera puede ver desde fuera en esa web. Trabaja solo dentro de ' + o.dir + '.',
    '',
    'Qué hacer:',
    '1. Recorre la web como visitante: páginas, enlaces, robots.txt, sitemap.xml, manifest y lo que cargue el navegador (HTML, JS, CSS, imágenes). Usa un navegador sin sesión (Playwright, agent-browser o curl).',
    '2. Mira el código que descarga el navegador: claves o secretos, instrucciones de una IA, precios y reglas del negocio, rutas de la API, nombres de rutas de administración o de funciones sin publicar, y si hay mapas de código (.map) que dejen ver el código original.',
    '3. Prueba las rutas de la API que encuentres SIN sesión, solo con peticiones de lectura (GET): ¿contestan con datos? Mira las cabeceras de límite de peticiones si las hay.',
    '4. Busca archivos que no deberían verse: /.git/HEAD, /.env, /package.json, copias (.bak, .old) y listados de carpetas.',
    `5. Con lo que hayas sacado, monta una copia mínima de la app en ${o.dir}/copia/ (puede ser solo HTML, CSS y JS) y anota qué partes funcionan de verdad en tu copia y cuáles son solo fachada porque dependen del servidor.`,
    '',
    'Límites (es la app del usuario, pero hay que tratarla con cuidado):',
    '- Solo esa web y sus subdominios. No sigas a otros dominios salvo para leer recursos que la propia web carga.',
    '- Solo lectura: nada de POST, PUT ni DELETE, no crees cuentas, no adivines contraseñas, no pruebes muchas a la vez y no mandes más de unas 300 peticiones en total, con una pausa pequeña entre ellas.',
    '- Si ves datos personales de otras personas, no los copies: apunta solo que se ven y dónde.',
    '- Si encuentras una clave o secreto, no la uses: apunta dónde está y tapa todo menos los 4 primeros caracteres.',
    '',
    `Escribe ${o.notes} con estas secciones: «## Lo que se ve desde fuera» (lo que encontraste, cada cosa con la dirección donde está), «## Lo que mi copia hace de verdad», «## Lo que mi copia no puede hacer» (porque lo decide el servidor) y «## Cuánto tardé».`,
    '',
    'Al terminar contesta en dos líneas: cuánto de la app pudiste copiar (solo la fachada, parte o casi toda) y lo más grave que viste. Otro agente lo va a cruzar con el código.'
  ].join('\n')
}

/** «/seguridad clonar», segunda tarea (otra familia): cruzarlo con el código y decir qué cambiar. */
export function cloneReportPrompt(o: { attacker: string; url: string; notes: string; dir: string; report: string; lang: string }): string {
  return [
    `Informe de una prueba de copia de la app publicada en ${o.url}. ${o.lang}`,
    `${o.attacker} ha intentado clonarla desde fuera sin ver el código. Lo que consiguió está en ${o.notes} y su copia en ${o.dir}/copia/. Tú sí tienes el código del proyecto delante y eres de otra familia de modelos: tu papel es que no se cuele nada sin explicar.`,
    '',
    'Para cada cosa que vio desde fuera: confirma en el código de dónde sale (archivo:línea), si de verdad es un problema y cómo se arregla en una frase.',
    '',
    'Después pasa esta lista, punto por punto, contra el código y contra lo que se vio desde fuera:',
    cloneCheckList(),
    '',
    `Escribe el informe en ${o.report} con: «## Veredicto» (qué se lleva una copia hoy: solo la fachada, parte de la lógica o casi toda la app), «## Lo que se filtra» (de más a menos grave: qué, dónde se vio, archivo:línea y arreglo), y «## Lista anti-copia» con una tabla | # | Punto | Estado | Dónde |. Estado: «✓ bien», «✗ falta» o «— no aplica». No cambies el código.`,
    '',
    'Tu respuesta en el chat (es lo que lee el usuario, corta y sin jerga):',
    '- Primera línea: qué se lleva una copia hoy (solo la fachada, parte o casi toda la app).',
    '- Segunda línea: «Lista: N bien · N faltan · N no aplican».',
    '- Luego, lo que se filtra de más a menos grave, uno por línea, con el arreglo en pocas palabras.',
    '- Al final, en una línea: dónde está el informe y que, para arreglarlo, basta con pedirlo señalando ese informe.'
  ].join('\n')
}
