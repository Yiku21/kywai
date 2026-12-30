// Vigía barato (20 nov 2026; idea del «heartbeat» de OpenClaw): antes de lanzar una rutina que vigila una página, kywai
// la descarga él mismo, sin IA, y se queda con su huella (el texto visible, sin scripts ni estilos). Si es la misma que
// la vez anterior, no despierta a ningún agente: no se gasta ni un token. Si cambió, o no se pudo leer, la rutina se
// lanza como siempre y el agente decide si es lo que importa.
import { createHash } from 'node:crypto'

/** Lo que se lee de la página como mucho (lo demás no cambia la huella). */
export const CHECK_MAX_BYTES = 2 * 1024 * 1024

/** El texto visible de un HTML, en una línea: sin scripts, estilos, comentarios ni etiquetas. */
export function visibleText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Huella de una página: sha256 de su texto visible (o del cuerpo, si no es HTML). null si no se pudo leer. */
export async function pageFingerprint(url: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  if (!/^https?:\/\//i.test(url)) return null
  try {
    const r = await fetchFn(url, {
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (kywai vigía)', accept: 'text/html,application/json;q=0.9,*/*;q=0.5' },
      signal: AbortSignal.timeout(20_000)
    })
    if (!r.ok) return null
    const buf = Buffer.from(await r.arrayBuffer()).subarray(0, CHECK_MAX_BYTES)
    const type = r.headers.get('content-type') ?? ''
    const body = buf.toString('utf8')
    const text = /html|xml/i.test(type) || /^\s*</.test(body) ? visibleText(body) : body.trim()
    return text ? createHash('sha256').update(text).digest('hex') : null
  } catch {
    return null
  }
}
