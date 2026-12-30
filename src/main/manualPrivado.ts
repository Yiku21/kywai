// «/manual»: difuminar los datos personales en las capturas (18 dic 2026; idea del «Smart blur» de Mimik,
// westpoint-io/mimik, MIT; nada de su código está copiado). Justo antes de cada captura del navegador de kywai,
// SENSITIVE_SCRIPT busca en lo que se ve correos, teléfonos, tarjetas, IP e IBAN (en el texto y en los campos) y
// devuelve sus recuadros. recordShot (manual.ts) los quema en la imagen ANTES de guardarla: la captura que va al
// manual, al Markdown y al PDF ya no lleva esos datos, y no hay nada que «desdifuminar».
// Lo que no cubre (como en Mimik): texto dentro de imágenes o de un <canvas>, marcos (iframes) y shadow DOM.
import type { ShotBox } from './browser'

/** Qué se difumina. Las expresiones van como texto porque se usan igual aquí (pruebas) y dentro de la página. */
export const SENSITIVE_PATTERNS = {
  correo: String.raw`[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`,
  // Teléfono: + opcional y de 9 a 15 cifras con espacios, puntos, guiones o paréntesis (no fechas: ver isPhone).
  telefono: String.raw`(?:\+|\b)\d[\d\s().-]{7,18}\d\b`,
  // Tarjeta: de 13 a 19 cifras seguidas o en grupos (se comprueba con Luhn).
  tarjeta: String.raw`\b(?:\d[ -]?){12,18}\d\b`,
  ip: String.raw`\b(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b`,
  iban: String.raw`\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b`
} as const

export type SensitiveKind = keyof typeof SENSITIVE_PATTERNS

/** Luhn: las tarjetas de verdad lo cumplen (así no se difumina cualquier número largo). */
export function luhn(digits: string): boolean {
  const d = digits.replace(/\D/g, '')
  if (d.length < 13 || d.length > 19) return false
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i])
    if (i % 2 === 1) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
  }
  return sum % 10 === 0
}

/** Un teléfono tiene de 9 a 15 cifras y no es una fecha ni una hora («2026-12-18», «12:30»). */
export function isPhone(raw: string): boolean {
  const d = raw.replace(/\D/g, '')
  if (d.length < 9 || d.length > 15) return false
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(raw.trim()) || /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(raw.trim())) return false
  return true
}

/** Los trozos de un texto que se difuminan (posición y tipo). Es lo mismo que hace SENSITIVE_SCRIPT en la página. */
export function sensitiveMatches(text: string): Array<{ start: number; end: number; kind: SensitiveKind }> {
  const out: Array<{ start: number; end: number; kind: SensitiveKind }> = []
  const taken = (s: number, e: number): boolean => out.some((m) => s < m.end && e > m.start)
  for (const kind of ['correo', 'iban', 'tarjeta', 'ip', 'telefono'] as SensitiveKind[]) {
    const re = new RegExp(SENSITIVE_PATTERNS[kind], 'g')
    for (const m of text.matchAll(re)) {
      const s = m.index ?? 0
      const e = s + m[0].length
      if (kind === 'tarjeta' && !luhn(m[0])) continue
      if (kind === 'telefono' && !isPhone(m[0])) continue
      if (!taken(s, e)) out.push({ start: s, end: e, kind })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

/**
 * En la página: los recuadros (px CSS de lo visible) de cada dato personal que se ve, en el texto y en los campos.
 * Los campos de contraseña y de tarjeta se tapan siempre enteros. Como mucho 200 recuadros.
 */
export const SENSITIVE_SCRIPT = `(() => {
  const P = ${JSON.stringify(SENSITIVE_PATTERNS)}
  const luhn = (s) => { const d = s.replace(/\\D/g, ''); if (d.length < 13 || d.length > 19) return false; let t = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9 } t += n } return t % 10 === 0 }
  const phone = (s) => { const d = s.replace(/\\D/g, ''); const t = s.trim(); return d.length >= 9 && d.length <= 15 && !/^\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}$/.test(t) && !/^\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}$/.test(t) }
  const ORDER = ['correo', 'iban', 'tarjeta', 'ip', 'telefono']
  const find = (text) => {
    const out = []
    for (const k of ORDER) {
      const re = new RegExp(P[k], 'g')
      for (const m of text.matchAll(re)) {
        const s = m.index, e = s + m[0].length
        if (k === 'tarjeta' && !luhn(m[0])) continue
        if (k === 'telefono' && !phone(m[0])) continue
        if (!out.some((o) => s < o.e && e > o.s)) out.push({ s, e })
      }
    }
    return out
  }
  const W = innerWidth, H = innerHeight
  const boxes = []
  const add = (r) => {
    if (boxes.length >= 200 || r.width < 2 || r.height < 2) return
    if (r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) return
    boxes.push({ x: Math.max(0, r.left - 2), y: Math.max(0, r.top - 2), w: r.width + 4, h: r.height + 4 })
  }
  const visible = (el) => { if (!el) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0 }
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT)
  let node, seen = 0
  while ((node = walker.nextNode()) && seen < 20000 && boxes.length < 200) {
    seen++
    const t = node.nodeValue
    if (!t || t.length < 7 || !/[@\\d]/.test(t)) continue
    const host = node.parentElement
    if (!host || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(host.tagName) || !visible(host)) continue
    for (const m of find(t)) {
      const range = document.createRange()
      range.setStart(node, m.s); range.setEnd(node, m.e)
      for (const r of range.getClientRects()) add(r)
    }
  }
  for (const el of document.querySelectorAll('input, textarea')) {
    if (boxes.length >= 200) break
    if (!visible(el)) continue
    const type = (el.type || '').toLowerCase()
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
    const always = type === 'password' || /cc-|one-time-code/.test(ac) || /card|tarjeta|iban|cvv|cvc/i.test(el.name || '')
    const v = el.value || ''
    if ((always && v) || (v && find(v).length)) add(el.getBoundingClientRect())
  }
  return boxes
})()`

/** Quita lo que no es un recuadro válido (lo que devuelve la página no es de fiar). */
export function cleanBoxes(raw: unknown, view: { w: number; h: number }): ShotBox[] {
  if (!Array.isArray(raw)) return []
  const out: ShotBox[] = []
  for (const b of raw.slice(0, 200)) {
    if (!b || typeof b !== 'object') continue
    const { x, y, w, h } = b as Record<string, unknown>
    if (![x, y, w, h].every((v) => typeof v === 'number' && Number.isFinite(v))) continue
    const box = { x: Math.max(0, x as number), y: Math.max(0, y as number), w: Math.min(w as number, view.w * 2), h: Math.min(h as number, view.h * 2) }
    if (box.w > 1 && box.h > 1 && box.x < view.w && box.y < view.h) out.push(box)
  }
  return out
}

/**
 * La captura con los datos tapados, para hacer el PNG (del tamaño exacto de la imagen). El recuadro difumina lo de
 * debajo y además lleva un fondo casi opaco: aunque el difuminado no se pintara, el dato no se lee.
 */
export function blurredShotHtml(src: string, boxes: ShotBox[], view: { w: number; h: number }, size: { w: number; h: number }): string {
  const sx = size.w / Math.max(1, view.w)
  const sy = size.h / Math.max(1, view.h)
  const r = (v: number): string => `${Math.round(v * 10) / 10}px`
  const cells = boxes
    .map((b) => `<i style="left:${r(b.x * sx)};top:${r(b.y * sy)};width:${r(b.w * sx)};height:${r(b.h * sy)}"></i>`)
    .join('')
  return (
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}` +
    `.s{position:relative;line-height:0}.s img{display:block}` +
    `.s i{position:absolute;border-radius:${r(4 * sx)};backdrop-filter:blur(${r(9 * sx)});-webkit-backdrop-filter:blur(${r(9 * sx)});background:rgba(214,219,230,.92)}` +
    `</style></head><body><div class="s" style="width:${size.w}px"><img src="${src}" width="${size.w}" height="${size.h}">${cells}</div></body></html>`
  )
}
