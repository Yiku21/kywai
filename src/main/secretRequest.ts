// peticion_api: una petición a una API con las claves del proyecto puestas por kywai (idea de Foreman, vigía 25 nov
// 2026). El agente escribe {{secreto:NOMBRE}} y nunca ve el valor. Un secreto «solo para una web» (pestaña «Secretos»)
// solo se pone si la petición va por https a esa web: aunque una página engañe al agente, no puede mandarlo a otra.
// La respuesta vuelve con los valores tapados (redactSecrets, en coworkMcp.ts).

export const API_TOOL_NAME = 'peticion_api'

const PLACEHOLDER = /\{\{\s*secreto\s*:\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']
const MAX_BODY = 1024 * 1024
const MAX_ANSWER = 100_000
const MAX_HEADERS = 30
const TIMEOUT_MS = 60_000

export interface BoundSecret {
  value: string
  host: string
}

export interface ApiRequestArgs {
  url?: unknown
  metodo?: unknown
  cabeceras?: unknown
  cuerpo?: unknown
}

/** Los nombres de secreto que lleva un texto. */
function namesIn(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1].toUpperCase())
}

/**
 * Hace la petición. `env`: los secretos normales del proyecto (el agente ya los tiene en su entorno); `bound`: los que
 * son solo para una web. Lanza un error con el motivo si falta algo o si un secreto no puede ir a esa dirección.
 */
export async function secretRequest(args: ApiRequestArgs, env: Record<string, string>, bound: Record<string, BoundSecret>, fetchImpl: typeof fetch = fetch): Promise<string> {
  const rawUrl = typeof args.url === 'string' ? args.url.trim() : ''
  if (!rawUrl) throw new Error('Falta «url»: a qué dirección va la petición')
  const method = typeof args.metodo === 'string' && args.metodo.trim() ? args.metodo.trim().toUpperCase() : 'GET'
  if (!METHODS.includes(method)) throw new Error(`Método no admitido: usa ${METHODS.join(', ')}`)
  const headersIn = args.cabeceras && typeof args.cabeceras === 'object' && !Array.isArray(args.cabeceras) ? (args.cabeceras as Record<string, unknown>) : {}
  const headerList = Object.entries(headersIn).filter(([k, v]) => /^[A-Za-z0-9-]{1,80}$/.test(k) && typeof v === 'string').slice(0, MAX_HEADERS) as [string, string][]
  const body = typeof args.cuerpo === 'string' ? args.cuerpo : args.cuerpo !== undefined && args.cuerpo !== null ? JSON.stringify(args.cuerpo) : ''
  if (body.length > MAX_BODY) throw new Error('El cuerpo es demasiado grande (máximo 1 MB)')
  // La dirección se mira con los secretos aún sin poner: así se sabe adónde va de verdad.
  let target: URL
  try {
    target = new URL(rawUrl.replace(PLACEHOLDER, 'x'))
  } catch {
    throw new Error('La dirección no es válida')
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') throw new Error('Solo direcciones http(s)')
  const names = [...new Set([rawUrl, body, ...headerList.map(([, v]) => v)].flatMap(namesIn))]
  if (!names.length) throw new Error('Esta herramienta es para usar los secretos del proyecto: pon {{secreto:NOMBRE}} donde vaya la clave (sin secretos, usa tu terminal)')
  const host = target.host.toLowerCase()
  for (const n of names) {
    const b = bound[n]
    if (b) {
      if (target.protocol !== 'https:') throw new Error(`${n} solo viaja por https`)
      if (host !== b.host) throw new Error(`${n} es solo para ${b.host}: no se puede mandar a ${host}`)
    } else if (env[n] === undefined) throw new Error(`No hay ningún secreto ${n} en este proyecto: pide al usuario que lo añada en la pestaña «Secretos»`)
  }
  const valueOf = (n: string): string => bound[n]?.value ?? env[n] ?? ''
  const put = (text: string, enc?: (v: string) => string): string => text.replace(PLACEHOLDER, (_m, raw: string) => (enc ? enc(valueOf(raw.toUpperCase())) : valueOf(raw.toUpperCase())))
  const url = put(rawUrl, encodeURIComponent)
  const headers = Object.fromEntries(headerList.map(([k, v]) => [k, put(v)]))
  if (/[\r\n]/.test(Object.values(headers).join(''))) throw new Error('Una cabecera no puede llevar saltos de línea')
  // Sin seguir redirecciones: una que lleve a otra web no debe llevarse la clave.
  const res = await fetchImpl(url, { method, headers, ...(body && method !== 'GET' && method !== 'HEAD' ? { body: put(body) } : {}), redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) })
  const type = res.headers.get('content-type') ?? ''
  const lines = [`${method} ${target.origin}${target.pathname} → ${res.status} ${res.statusText}`.trim()]
  if (type) lines.push(`content-type: ${type}`)
  const location = res.headers.get('location')
  if (location) lines.push(`location: ${location} (no se sigue: si hace falta, haz otra petición a esa dirección)`)
  if (method !== 'HEAD') {
    const buf = Buffer.from(await res.arrayBuffer())
    if (/json|text|xml|javascript|html|csv|yaml|x-www-form-urlencoded/i.test(type) || !type) {
      const text = buf.toString('utf8')
      lines.push('', text.length > MAX_ANSWER ? `${text.slice(0, MAX_ANSWER)}\n…(recortado: ${text.length} caracteres en total)` : text)
    } else lines.push('', `(respuesta binaria de ${buf.length} bytes: pídela con tu terminal si la necesitas)`)
  }
  return lines.join('\n')
}

/** ¿Puede escribirse este texto en una página de `pageUrl`? Cambia los secretos (solo los de esa web, por https). */
export function secretsForPage(text: string, pageUrl: string, env: Record<string, string>, bound: Record<string, BoundSecret>): string {
  let page: URL | null = null
  try {
    page = new URL(pageUrl)
  } catch {
    page = null
  }
  return text.replace(PLACEHOLDER, (_m, raw: string) => {
    const n = raw.toUpperCase()
    const b = bound[n]
    if (b) {
      if (!page || page.protocol !== 'https:' || page.host.toLowerCase() !== b.host) throw new Error(`${n} es solo para ${b.host}: abre una página de esa web para escribirlo`)
      return b.value
    }
    const value = env[n]
    if (value === undefined) throw new Error(`No hay ningún secreto ${n} en este proyecto: pide al usuario que lo añada en la pestaña «Secretos»`)
    return value
  })
}
