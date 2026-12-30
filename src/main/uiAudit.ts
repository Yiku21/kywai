// Revisión de la pantalla medida, no solo mirada (idea tomada de Rune, de Anomaly, MIT, reimplementada): al abrir una
// web en la ventana oculta, kywai mide lo que suele salir mal y saca un esquema de la página (encabezados, botones,
// campos, enlaces, imágenes) como un árbol de accesibilidad. Así el verificador tiene fallos concretos aunque no vea
// imágenes, y un agente puede revisar su propio trabajo antes de entregarlo (herramienta revisar_pantalla).
//
// Opcionalmente se sigue un guion corto antes de medir (pulsar un botón, escribir en un campo, una tecla): el agente
// lo deja en .ai-cowork/guion-pantalla.json o se lo pasa a revisar_pantalla.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Un paso del guion. Los elementos se buscan por su texto, su etiqueta, su placeholder o un selector CSS. */
export type UiStep = { clic: string } | { escribir: string; en: string } | { tecla: string } | { esperar: number }

export const GUION_FILE = '.ai-cowork/guion-pantalla.json'
export const MAX_STEPS = 15
const KEYS = ['Enter', 'Escape', 'Tab', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' ']

/** Valida un guion (lista de pasos). Lo que no se entiende es un error con el número de paso, para que se arregle. */
export function parseSteps(raw: unknown): { steps: UiStep[]; error?: string } {
  if (raw === undefined || raw === null) return { steps: [] }
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { pasos?: unknown }).pasos) ? (raw as { pasos: unknown[] }).pasos : null
  if (!list) return { steps: [], error: 'El guion debe ser una lista de pasos, p. ej. [{"clic": "Enviar"}]' }
  if (list.length > MAX_STEPS) return { steps: [], error: `El guion tiene ${list.length} pasos; como mucho ${MAX_STEPS}` }
  const steps: UiStep[] = []
  const txt = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, 200) : '')
  for (const [i, s] of list.entries()) {
    const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
    if (txt(o.clic)) steps.push({ clic: txt(o.clic) })
    else if (typeof o.escribir === 'string' && txt(o.en)) steps.push({ escribir: o.escribir.slice(0, 500), en: txt(o.en) })
    else if (KEYS.includes(String(o.tecla))) steps.push({ tecla: String(o.tecla) })
    else if (typeof o.esperar === 'number' && o.esperar >= 0) steps.push({ esperar: Math.min(Math.round(o.esperar), 5000) })
    else return { steps: [], error: `Paso ${i + 1} no válido: usa {"clic": "texto"}, {"escribir": "texto", "en": "campo"}, {"tecla": "Enter"} o {"esperar": 500}` }
  }
  return { steps }
}

/** El guion que dejó el agente en la carpeta, si lo hay (uno roto se ignora y se avisa como problema). */
export function readGuion(dir: string): { steps: UiStep[]; error?: string } {
  let text: string
  try {
    text = readFileSync(join(dir, GUION_FILE), 'utf8')
  } catch {
    return { steps: [] }
  }
  try {
    return parseSteps(JSON.parse(text))
  } catch {
    return { steps: [], error: `${GUION_FILE} no es JSON válido` }
  }
}

/** Busca un elemento por selector CSS o por lo que pone (texto, aria-label, placeholder, etiqueta, title). Corre en la página. */
const FIND = `(q, fields) => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  try { const el = document.querySelector(q); if (el) return el } catch (e) {}
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim().toLowerCase()
  const want = norm(q)
  const sel = fields ? 'input, textarea, select, [contenteditable="true"]' : 'button, a, [role="button"], [role="tab"], [role="link"], [role="menuitem"], [role="checkbox"], [role="switch"], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], summary, label'
  const names = (el) => {
    const out = [el.innerText, el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('placeholder'), el.value && el.type !== 'text' ? el.value : '']
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) out.push(l.innerText) }
    const wrap = el.closest('label'); if (wrap) out.push(wrap.innerText)
    return out.map(norm).filter(Boolean)
  }
  const all = [...document.querySelectorAll(sel)].filter(vis)
  return all.find((el) => names(el).includes(want)) || all.find((el) => names(el).some((n) => n.includes(want))) || null
}`

/** JS que sigue el guion en la página y devuelve los pasos que no se pudieron hacer. */
export function stepsScript(steps: UiStep[]): string {
  return `(async () => {
  const find = ${FIND}
  const steps = ${JSON.stringify(steps)}
  const fails = []
  const pause = (ms) => new Promise((r) => setTimeout(r, ms))
  for (const [i, s] of steps.entries()) {
    const n = i + 1
    try {
      if ('clic' in s) {
        const el = find(s.clic, false)
        if (!el) { fails.push('paso ' + n + ': no hay nada que pulsar con «' + s.clic + '»'); continue }
        el.scrollIntoView({ block: 'center' })
        for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }))
        el.click()
      } else if ('escribir' in s) {
        const el = find(s.en, true)
        if (!el) { fails.push('paso ' + n + ': no hay ningún campo «' + s.en + '»'); continue }
        el.focus()
        if (el.isContentEditable) el.innerText = s.escribir
        else {
          const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
          const set = Object.getOwnPropertyDescriptor(proto, 'value').set
          set.call(el, s.escribir)
        }
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      } else if ('tecla' in s) {
        const el = document.activeElement || document.body
        const o = { key: s.tecla, code: s.tecla === ' ' ? 'Space' : s.tecla, bubbles: true, cancelable: true }
        const go = el.dispatchEvent(new KeyboardEvent('keydown', o))
        el.dispatchEvent(new KeyboardEvent('keyup', o))
        if (go && s.tecla === 'Enter' && el.form && el.tagName === 'INPUT') el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit()
      } else if ('esperar' in s) await pause(s.esperar)
    } catch (e) { fails.push('paso ' + n + ': ' + String(e && e.message || e).slice(0, 160)) }
    await pause(250)
  }
  await pause(400)
  return fails
})()`
}

/**
 * JS que mide la página abierta y devuelve { problems, outline }. Solo cuenta lo visible. Los problemas son fallos que
 * se pueden medir (no gustos): página en blanco, más ancha que la pantalla, imágenes rotas, controles sin nombre,
 * texto cortado o tapado por otro y, en el móvil, botones demasiado pequeños para el dedo.
 */
export const AUDIT_PAGE = `(() => {
  const W = innerWidth, H = innerHeight
  const mobile = W < 600
  const problems = []
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const clip = (s, n) => { s = norm(s); return s.length > n ? s.slice(0, n - 1) + '…' : s }
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) return false
    // Lo que está escondido fuera, por arriba o por la izquierda (el enlace «saltar al contenido»), no se ve.
    if (r.bottom + scrollY <= 0 || r.right + scrollX <= 0) return false
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false
    }
    return true
  }
  const desc = (el) => {
    const id = el.id ? '#' + el.id : ''
    const cls = !id && typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : ''
    const t = clip(el.innerText || el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('placeholder') || '', 40)
    return '<' + el.tagName.toLowerCase() + id + cls + '>' + (t ? ' «' + t + '»' : '')
  }
  const nameOf = (el) => {
    const lb = el.getAttribute('aria-labelledby')
    if (lb) { const t = lb.split(/\\s+/).map((i) => (document.getElementById(i) || {}).innerText || '').join(' '); if (norm(t)) return norm(t) }
    for (const v of [el.getAttribute('aria-label'), el.getAttribute('title')]) if (norm(v)) return norm(v)
    if (el.tagName === 'IMG') return norm(el.getAttribute('alt'))
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l && norm(l.innerText)) return norm(l.innerText) }
      const w = el.closest('label'); if (w && norm(w.innerText)) return norm(w.innerText)
      if (/^(submit|button|reset)$/.test(el.type) && norm(el.value)) return norm(el.value)
      return norm(el.getAttribute('placeholder'))
    }
    const t = norm(el.innerText)
    if (t) return t
    const img = el.querySelector('img[alt], svg[aria-label], [aria-label]')
    return img ? norm(img.getAttribute('alt') || img.getAttribute('aria-label')) : ''
  }
  const all = [...document.body.querySelectorAll('*')].filter((el) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|META|LINK)$/.test(el.tagName))
  const shown = all.filter(visible)

  // 1. Página en blanco.
  const hasMedia = shown.some((el) => /^(IMG|CANVAS|SVG|VIDEO|IFRAME)$/i.test(el.tagName))
  if (!norm(document.body.innerText) && !hasMedia) problems.push('La página sale en blanco: no se ve ningún texto ni imagen')

  // 2. Más ancha que la pantalla (barra para desplazar de lado) y lo que se sale.
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
  if (sw > W + 2) {
    const out = shown.filter((el) => { const r = el.getBoundingClientRect(); return r.right > W + 2 && r.width <= sw && !shown.some((c) => c !== el && el.contains(c) && c.getBoundingClientRect().right > W + 2) })
    problems.push('La página mide ' + sw + ' px de ancho y la pantalla ' + W + ': sale una barra para desplazar de lado' + (out.length ? '. Se sale: ' + out.slice(0, 3).map(desc).join(', ') : ''))
  }

  // 3. Imágenes rotas.
  const broken = shown.filter((el) => el.tagName === 'IMG' && el.complete && el.naturalWidth === 0 && el.getAttribute('src'))
  if (broken.length) problems.push('Imágenes que no cargan: ' + broken.slice(0, 4).map((i) => clip(i.getAttribute('src'), 60)).join(', ') + (broken.length > 4 ? ' y ' + (broken.length - 4) + ' más' : ''))

  // 4. Controles sin nombre (un lector de pantalla no sabe qué hacen; a menudo, botones con solo un icono).
  const controls = shown.filter((el) => el.matches('button, a[href], [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], select, textarea, input:not([type="hidden"])'))
  const unnamed = controls.filter((el) => !nameOf(el))
  if (unnamed.length) problems.push(unnamed.length + ' control' + (unnamed.length > 1 ? 'es' : '') + ' sin nombre (sin texto, aria-label ni etiqueta): ' + unnamed.slice(0, 4).map(desc).join(', '))

  // 5. Texto cortado: no cabe en su caja y la caja lo esconde sin «…».
  const directText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && norm(n.textContent))
  const cut = shown.filter((el) => {
    if (!directText(el)) return false
    const s = getComputedStyle(el)
    const hideX = /hidden|clip/.test(s.overflowX), hideY = /hidden|clip/.test(s.overflowY)
    const x = hideX && el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== 'ellipsis'
    const y = hideY && el.scrollHeight > el.clientHeight + 2 && s.webkitLineClamp === 'none'
    return x || y
  })
  if (cut.length) problems.push('Texto cortado (no cabe en su caja): ' + cut.slice(0, 4).map(desc).join(', '))

  // 6. Texto encima de otro texto.
  const texts = shown.filter(directText).slice(0, 400).map((el) => ({ el, r: el.getBoundingClientRect() })).filter((t) => t.r.width * t.r.height > 40)
  const over = []
  for (let i = 0; i < texts.length && over.length < 3; i++) for (let j = i + 1; j < texts.length && over.length < 3; j++) {
    const a = texts[i], b = texts[j]
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
    if (w <= 0 || h <= 0) continue
    if (w * h > 0.3 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) over.push(desc(a.el) + ' y ' + desc(b.el))
  }
  if (over.length) problems.push('Texto encima de otro: ' + over.join('; '))

  // 7. En el móvil, botones que el dedo no acierta (menos de 24 px).
  if (mobile) {
    // Los campos de texto y los enlaces dentro de un párrafo no cuentan: se aciertan por lo ancho que son.
    const tiny = controls.filter((el) => {
      if (/^(SELECT|TEXTAREA)$/.test(el.tagName) || (el.tagName === 'INPUT' && !/^(checkbox|radio|submit|button)$/.test(el.type))) return false
      if (el.tagName === 'A' && el.closest('p, li, td')) return false
      const r = el.getBoundingClientRect(); return r.width < 24 || r.height < 24
    })
    if (tiny.length) problems.push((tiny.length > 1 ? tiny.length + ' botones demasiado pequeños' : 'Un botón demasiado pequeño') + ' para el dedo (menos de 24 px): ' + tiny.slice(0, 3).map(desc).join(', '))
  }

  // Esquema: lo que se ve en orden, como un árbol de accesibilidad corto.
  const outline = []
  const LAND = { HEADER: 'cabecera', NAV: 'navegación', MAIN: 'contenido', FOOTER: 'pie', ASIDE: 'lateral', FORM: 'formulario', DIALOG: 'diálogo' }
  const named = (el) => { const n = clip(nameOf(el), 50); return n ? '«' + n + '»' : '(sin nombre)' }
  const walk = (el, depth) => {
    if (outline.length >= 120 || !visible(el)) return
    const tag = el.tagName
    const role = el.getAttribute('role')
    let line = ''
    let next = depth
    if (LAND[tag] || role === 'dialog') { line = LAND[tag] || 'diálogo'; next = depth + 1 }
    else if (/^H[1-6]$/.test(tag)) line = 'encabezado ' + tag[1] + ' «' + clip(el.innerText, 70) + '»'
    else if (tag === 'BUTTON' || role === 'button' || (tag === 'INPUT' && /^(submit|button)$/.test(el.type))) line = 'botón ' + named(el) + (el.disabled ? ' (desactivado)' : '')
    else if (tag === 'A' && el.getAttribute('href')) line = 'enlace ' + named(el) + ' → ' + clip(el.getAttribute('href'), 50)
    else if (tag === 'INPUT' && /^(checkbox|radio)$/.test(el.type)) line = (el.type === 'checkbox' ? 'casilla' : 'opción') + ' ' + named(el) + (el.checked ? ' (marcada)' : '')
    else if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) line = 'campo ' + named(el) + (el.value ? ' = «' + clip(el.type === 'password' ? '••••' : el.value, 40) + '»' : ' (vacío)')
    else if (tag === 'IMG') line = 'imagen ' + named(el)
    else if (role === 'alert' || role === 'status') line = 'aviso «' + clip(el.innerText, 80) + '»'
    else if ((tag === 'P' || tag === 'LI') && !el.querySelector('a[href], button, input, select, textarea, [role="button"], img')) { const t = clip(el.innerText, 80); if (t) line = 'texto «' + t + '»' }
    if (line) outline.push('  '.repeat(depth) + '- ' + line)
    // Un botón, un enlace o un encabezado ya dicen lo que tienen dentro.
    if (line && next === depth) return
    for (const c of el.children) walk(c, next)
  }
  walk(document.body, 0)
  if (outline.length >= 120) outline.push('- …')
  return { problems: problems.slice(0, 10), outline }
})()`

/** Junta los problemas de escritorio y móvil: el que sale en los dos, una vez. */
export function mergeProblems(byView: { view: string; problems: string[] }[]): string[] {
  const where = new Map<string, string[]>()
  for (const { view, problems } of byView) for (const p of problems) where.set(p, [...(where.get(p) ?? []), view])
  const out: string[] = []
  for (const [p, views] of where) out.push(byView.length > 1 && views.length === byView.length ? `[${views.join(' y ')}] ${p}` : `[${views.join(', ')}] ${p}`)
  return out.slice(0, 14)
}

/** El esquema en texto, cortado para el encargo del verificador. */
export function outlineText(lines: string[], max = 3500): string {
  let out = ''
  for (const l of lines) {
    if (out.length + l.length + 1 > max) return out + '- …'
    out += (out ? '\n' : '') + l
  }
  return out
}
