// Enlaces para compartir un vídeo (la idea de Cap, github.com/CapSoftware/Cap, AGPL-3.0: grabar y pasar un enlace en
// vez del archivo; aquí está reimplementada desde cero, sin su código).
//
// Al terminar un «/demo», kywai crea un enlace /v/<código> que abre una página sencilla con el vídeo, su título y un
// botón para descargarlo. El código es largo y al azar (144 bits), solo da ese archivo (nunca la app ni otras carpetas),
// caduca a los 30 días y se puede quitar. Quien lo abra no necesita el código de acceso de kywai: por eso esta ruta va
// antes de la comprobación de acceso en webServer.ts.
//   - En kywai Cloud, el enlace es la dirección pública del espacio (https://<id>.nube.kywai.app/v/…): lo abre cualquiera.
//   - En casa, es la dirección de kywai en Tailscale: lo abren tus dispositivos (o quien tenga acceso a tu Tailscale).
// Los enlaces se guardan en «compartidos.json» del espacio de trabajo.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

export interface Share {
  token: string
  /** Ruta completa del archivo compartido (vacía en un resultado). */
  file: string
  title: string
  created: number
  expires: number
  /** «Compartir el resultado» (20 nov 2026, idea de Manus): la respuesta, sus pasos y sus entregables. */
  kind?: 'result'
  text?: string
  steps?: Array<{ title: string; agent: string }>
  /** Entregables (rutas completas), como mucho MAX_RESULT_FILES. */
  files?: string[]
}

export const MAX_RESULT_FILES = 10
export const MAX_RESULT_TEXT = 40_000

export const SHARE_DAYS = 30
const TOKEN_RE = /^[A-Za-z0-9_-]{24}$/
const MAX_SHARES = 500

let file: string | null = null
let shares: Share[] = []

/** Dónde se guardan (el espacio de trabajo). Sin llamarla, no se puede compartir. */
export function initShares(workspaceRoot: string): void {
  mkdirSync(workspaceRoot, { recursive: true })
  file = join(workspaceRoot, 'compartidos.json')
  shares = []
  try {
    if (existsSync(file)) {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as { shares?: Share[] }
      shares = (raw.shares ?? []).filter((s) => s && TOKEN_RE.test(s.token) && typeof s.file === 'string')
    }
  } catch {
    shares = []
  }
}

function save(): void {
  if (!file) return
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify({ shares }, null, 2), 'utf8')
  renameSync(tmp, file)
}

/** Crea un enlace para un archivo que existe. Devuelve el código, o null si no se puede (sin iniciar o sin archivo). */
export function createShare(path: string, title: string, now = Date.now(), days = SHARE_DAYS): string | null {
  if (!file) return null
  try {
    if (!statSync(path).isFile()) return null
  } catch {
    return null
  }
  const token = randomBytes(18).toString('base64url')
  shares = shares.filter((s) => s.expires > now)
  shares.push({ token, file: path, title: title.replace(/\s+/g, ' ').trim().slice(0, 140) || 'Vídeo', created: now, expires: now + days * 86_400_000 })
  if (shares.length > MAX_SHARES) shares = shares.slice(-MAX_SHARES)
  save()
  return token
}

/**
 * Un enlace para el resultado de una petición: el texto de la respuesta, los pasos (tareas y quién las hizo) y sus
 * entregables. Solo da esos archivos, nunca otros del proyecto. Devuelve el código, o null si no se puede.
 */
export function createResultShare(
  input: { title: string; text: string; steps: Array<{ title: string; agent: string }>; files: string[] },
  now = Date.now(),
  days = SHARE_DAYS
): string | null {
  if (!file) return null
  const files = input.files
    .filter((f) => {
      try {
        return statSync(f).isFile()
      } catch {
        return false
      }
    })
    .slice(0, MAX_RESULT_FILES)
  const text = input.text.trim().slice(0, MAX_RESULT_TEXT)
  if (!text && !files.length) return null
  const token = randomBytes(18).toString('base64url')
  shares = shares.filter((s) => s.expires > now)
  shares.push({
    token,
    file: '',
    kind: 'result',
    title: input.title.replace(/\s+/g, ' ').trim().slice(0, 140) || 'Resultado',
    text,
    steps: input.steps.slice(0, 30).map((x) => ({ title: x.title.slice(0, 140), agent: x.agent.slice(0, 60) })),
    files,
    created: now,
    expires: now + days * 86_400_000
  })
  if (shares.length > MAX_SHARES) shares = shares.slice(-MAX_SHARES)
  save()
  return token
}

/** El enlace de un código, si existe, no ha caducado y su archivo sigue ahí. */
export function findShare(token: string, now = Date.now()): Share | null {
  if (!TOKEN_RE.test(token)) return null
  const s = shares.find((x) => x.token === token)
  if (!s || s.expires <= now) return null
  if (s.kind === 'result') return s
  try {
    return statSync(s.file).isFile() ? s : null
  } catch {
    return null
  }
}

/** Quita los enlaces a archivos que ya no están (los de un chat que se borra). */
export function revokeSharesWhere(gone: (path: string) => boolean): number {
  const kept = shares.filter((s) => !(s.file && gone(s.file)) && !s.files?.some(gone))
  const n = shares.length - kept.length
  if (!n) return 0
  shares = kept
  save()
  return n
}

/** Quita un enlace (deja de abrirse al momento). */
export function revokeShare(token: string): boolean {
  const before = shares.length
  shares = shares.filter((s) => s.token !== token)
  if (shares.length === before) return false
  save()
  return true
}

let baseProvider: () => string | null = () => null

/** Quién sabe por qué dirección se abre kywai desde fuera (webServer.ts, puesto por index.ts). */
export function setShareBase(fn: () => string | null): void {
  baseProvider = fn
}

/**
 * La línea del enlace para el mensaje de un vídeo: crea el enlace y dice hasta cuándo y quién lo abre. Si kywai no se
 * abre desde fuera (acceso desde otros dispositivos apagado), dice cómo encenderlo. Vacía si no se puede compartir.
 */
export function shareLine(path: string, title: string, tr: (t: string, v?: Record<string, string | number>) => string, now = Date.now()): string {
  const base = baseProvider()
  if (!base) return file ? tr('Para tener un enlace para compartir tus vídeos, enciende ⚙ → Ajustes → «Acceso desde otros dispositivos…».') : ''
  const token = createShare(path, title, now)
  if (!token) return ''
  const link = shareUrl(base, token)
  return /^https:\/\//.test(base)
    ? tr('Enlace para compartirlo ({days} días; lo abre cualquiera que lo tenga): {url}', { days: SHARE_DAYS, url: link })
    : tr('Enlace para compartirlo ({days} días; lo abren tus dispositivos de Tailscale): {url}', { days: SHARE_DAYS, url: link })
}

/** Dirección completa del enlace. */
export function shareUrl(base: string, token: string): string {
  return `${base.replace(/\/+$/, '')}/v/${token}`
}

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** La página que ve quien abre el enlace: el vídeo, su título, la fecha de caducidad y «Descargar». */
export function sharePage(s: Share, texts: { download: string; until: string; madeWith: string }, lang = 'es'): string {
  const src = `/v/${s.token}/video`
  return `<!doctype html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(s.title)}</title>
<style>
:root{--bg:#f4f6f8;--fg:#14181d;--muted:#5d6670;--card:#fff;--line:#dde3e9;--accent:#0f766e;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#0f1316;--fg:#e8edf1;--muted:#9aa6b0;--card:#171d22;--line:#29323a;--accent:#5eead4;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-left)) 40px;display:grid;gap:14px}
h1{font-size:clamp(20px,3.4vw,28px);line-height:1.2;margin:0;text-wrap:balance}
video{width:100%;max-height:78vh;background:#000;border-radius:12px;border:1px solid var(--line)}
.row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between;color:var(--muted);font-size:13px}
a.btn{display:inline-block;padding:9px 16px;border-radius:999px;background:var(--accent);color:var(--bg);font-weight:600;text-decoration:none}
a.btn:focus-visible{outline:3px solid var(--fg);outline-offset:2px}
</style></head><body><main>
<h1>${esc(s.title)}</h1>
<video src="${src}" controls playsinline preload="metadata"></video>
<div class="row"><span>${esc(texts.until)} · ${esc(texts.madeWith)}</span><a class="btn" href="${src}?descargar=1">${esc(texts.download)}</a></div>
</main></body></html>`
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif)$/i
const VIDEO_EXT = /\.(mp4|webm|mov|m4v)$/i
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a|opus)$/i

/** El texto de la respuesta en HTML sencillo: títulos, listas, negritas y párrafos; todo escapado, sin enlaces activos. */
export function resultTextHtml(text: string): string {
  const out: string[] = []
  let list = false
  const inline = (t: string): string => esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>')
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    const item = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line)
    if (item) {
      if (!list) out.push('<ul>')
      list = true
      out.push(`<li>${inline(item[1])}</li>`)
      continue
    }
    if (list) {
      out.push('</ul>')
      list = false
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line)
    if (h) out.push(`<h${Math.min(4, h[1].length + 1)}>${inline(h[2])}</h${Math.min(4, h[1].length + 1)}>`)
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`)
  }
  if (list) out.push('</ul>')
  return out.join('\n')
}

/** La página de un resultado compartido: la respuesta, los entregables (imágenes y vídeos se ven ahí) y los pasos. */
export function resultPage(
  s: Share,
  texts: { download: string; until: string; madeWith: string; files: string; steps: string },
  lang = 'es'
): string {
  const files = (s.files ?? []).map((f, i) => {
    const name = basename(f)
    const src = `/v/${s.token}/f/${i}`
    const view = IMAGE_EXT.test(f)
      ? `<img src="${src}" alt="${esc(name)}" loading="lazy">`
      : VIDEO_EXT.test(f)
        ? `<video src="${src}" controls playsinline preload="metadata"></video>`
        : AUDIO_EXT.test(f)
          ? `<audio src="${src}" controls preload="metadata"></audio>`
          : ''
    return `<li class="file">${view}<div class="row"><span>${esc(name)}</span><a class="btn" href="${src}?descargar=1">${esc(texts.download)}</a></div></li>`
  })
  const steps = (s.steps ?? []).map((x) => `<li>${esc(x.title)} <span class="muted">· ${esc(x.agent)}</span></li>`)
  return `<!doctype html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(s.title)}</title>
<style>
:root{--bg:#f4f6f8;--fg:#14181d;--muted:#5d6670;--card:#fff;--line:#dde3e9;--accent:#0f766e;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#0f1316;--fg:#e8edf1;--muted:#9aa6b0;--card:#171d22;--line:#29323a;--accent:#5eead4;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:860px;margin:0 auto;padding:28px 16px 40px;display:grid;gap:18px}
h1{font-size:clamp(20px,3.4vw,28px);line-height:1.2;margin:0;text-wrap:balance}
h2{font-size:16px;margin:8px 0 0}h3,h4{font-size:15px;margin:6px 0 0}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;overflow-wrap:anywhere}
section p{margin:6px 0}code{background:var(--bg);border-radius:6px;padding:1px 5px}
ul{margin:6px 0;padding-left:20px}.files{list-style:none;padding:0;display:grid;gap:12px}
img,video{max-width:100%;max-height:70vh;border-radius:10px;border:1px solid var(--line);background:#000;display:block}audio{width:100%}
.row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;color:var(--muted);font-size:13px;margin-top:6px}
.muted{color:var(--muted)}a.btn{display:inline-block;padding:7px 14px;border-radius:999px;background:var(--accent);color:var(--bg);font-weight:600;text-decoration:none}
a.btn:focus-visible{outline:3px solid var(--fg);outline-offset:2px}
</style></head><body><main>
<h1>${esc(s.title)}</h1>
${s.text ? `<section>${resultTextHtml(s.text)}</section>` : ''}
${files.length ? `<section><h2>${esc(texts.files)}</h2><ul class="files">${files.join('')}</ul></section>` : ''}
${steps.length ? `<section><h2>${esc(texts.steps)}</h2><ul>${steps.join('')}</ul></section>` : ''}
<div class="row"><span>${esc(texts.until)} · ${esc(texts.madeWith)}</span></div>
</main></body></html>`
}
