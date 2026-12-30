// Lo que el navegador de kywai (browser.ts) ejecuta dentro de las páginas (leer, señalar, describir un elemento, elegirlo) y
// los tipos que comparte con el resto. Aparte para que browser.ts sea solo el manejo del navegador.

/** Texto máximo que devuelve una lectura (el resto se pide con «parte»). */
export const READ_CHARS = 24000

export const MAX_ELEMENTS = 300

/** Lo que espera como mucho un agente a que devuelvas el control. */
export const HOLD_WAIT_MS = 10 * 60_000

/**
 * El punto del agente: un círculo de su color con su nombre donde hace clic o escribe, que se apaga solo. Va dentro de
 * la página (en el mundo aislado de kywai), así que se ve igual en el equipo y desde otro dispositivo. No mueve tu ratón.
 */
export const AGENT_DOT_SCRIPT = (x: number, y: number, name: string, hue: number, what: string): string => `(() => {
  const old = document.getElementById('kywai-agent-mark'); if (old) old.remove()
  const m = document.createElement('div'); m.id = 'kywai-agent-mark'
  m.setAttribute('aria-hidden', 'true')
  m.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + ${Math.round(x)} + 'px;top:' + ${Math.round(y)} + 'px;transform:translate(-50%,-50%);transition:opacity .4s ease'
  const dot = document.createElement('div')
  dot.style.cssText = 'width:22px;height:22px;border-radius:50%;background:hsla(${hue},85%,55%,.35);border:3px solid hsl(${hue},85%,50%);box-shadow:0 0 0 6px hsla(${hue},85%,55%,.18)'
  const tag = document.createElement('div')
  tag.textContent = ${JSON.stringify(`${name} · ${what}`)}
  tag.style.cssText = 'position:absolute;left:18px;top:16px;white-space:nowrap;font:600 12px system-ui,sans-serif;color:#fff;background:hsl(${hue},70%,38%);padding:3px 8px;border-radius:9px;box-shadow:0 2px 8px rgba(0,0,0,.25)'
  m.append(dot, tag)
  ;(document.body || document.documentElement).append(m)
  setTimeout(() => { m.style.opacity = '0' }, 1600)
  setTimeout(() => m.remove(), 2100)
})()`

export interface BrowserAgent {
  taskId: string
  agentName: string
  taskTitle: string
}

export interface FrameRead {
  text: string
  elements: string[]
  scroll: { y: number; max: number }
  visible: boolean
}

/** Un recuadro en la pantalla, en px CSS de la parte visible de la página. */
export interface ShotBox {
  x: number
  y: number
  w: number
  h: number
}

/** Una captura para «/manual»: la imagen, el tamaño visible de la página y, si se pidió, dónde está el elemento. */
export interface MarkedShot {
  png: Buffer
  view: { w: number; h: number }
  box?: ShotBox
  label?: string
  url: string
  title: string
  /** Tipo de la imagen si no es PNG (las capturas del PC pueden llegar en JPEG). */
  mime?: string
  /** Recuadros con datos personales (correos, teléfonos, tarjetas…) que se difuminan antes de guardar (manualPrivado.ts). */
  blur?: ShotBox[]
  /** Cómo encontrar otra vez el elemento (para la prueba que repite el manual: manualExport.ts). */
  target?: ShotTarget
}

/** Lo que identifica un elemento pulsado: con esto se escribe su localizador de Playwright (manualExport.ts). */
export interface ShotTarget {
  tag: string
  role?: string
  name?: string
  testId?: string
  id?: string
  inputName?: string
  placeholder?: string
  css?: string
}

/** Lo que devuelven MARK_SCRIPT y AT_SCRIPT. */
export type MarkInfo = ElementInfo & { w?: number; h?: number; left?: number; top?: number; vw?: number; vh?: number; target?: ShotTarget }

export const MARK_SCRIPT = (ref: string): string => `(() => {
  const el = document.querySelector('[data-kywai-ref="${ref}"]')
  if (!el) return { found: false }
  el.scrollIntoView({ block: 'center', inline: 'center' })
  const r = el.getBoundingClientRect()
  const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
  const secret = (el.type || '').toLowerCase() === 'password' || /password|cc-|one-time-code/.test(ac)
  const label = (el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.placeholder || el.innerText || el.title || el.name || el.value || el.tagName).toString().replace(/\\s+/g, ' ').trim().slice(0, 80)
  ${TARGET_JS}
  return { found: true, secret, label: secret ? '' : label, tag: el.tagName.toLowerCase(), left: r.left, top: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, target: target(el, secret ? '' : label) }
})()`

/**
 * En la página: `target(el, label)` describe el elemento para volver a encontrarlo (rol, nombre, data-testid, id,
 * name, placeholder y un selector CSS corto). Lo usan MARK_SCRIPT y AT_SCRIPT.
 */
export const TARGET_JS = `const target = (el, label) => {
    const tag = el.tagName.toLowerCase()
    const type = (el.getAttribute('type') || '').toLowerCase()
    const role = el.getAttribute('role') || (tag === 'a' && el.hasAttribute('href') ? 'link' : tag === 'button' || (tag === 'input' && /^(button|submit|reset)$/.test(type)) ? 'button' : tag === 'input' && type === 'checkbox' ? 'checkbox' : tag === 'input' && type === 'radio' ? 'radio' : tag === 'select' ? 'combobox' : (tag === 'input' && !/^(hidden|file|range|color)$/.test(type)) || tag === 'textarea' ? 'textbox' : '')
    const css = (() => {
      const parts = []
      let e = el
      while (e && e.nodeType === 1 && parts.length < 5) {
        if (e.id && !/\\d{3,}/.test(e.id)) { parts.unshift('#' + CSS.escape(e.id)); break }
        let p = e.tagName.toLowerCase()
        const cls = [...e.classList].filter((c) => !/^(css-|sc-|jsx-)|\\d{3,}/.test(c)).slice(0, 2)
        if (cls.length) p += '.' + cls.map((c) => CSS.escape(c)).join('.')
        const par = e.parentElement
        if (par) { const same = [...par.children].filter((c) => c.tagName === e.tagName); if (same.length > 1) p += ':nth-of-type(' + (same.indexOf(e) + 1) + ')' }
        parts.unshift(p)
        e = par
      }
      return parts.join(' > ')
    })()
    const pick = (v) => (v && String(v).length <= 120 ? String(v) : undefined)
    return { tag, role: role || undefined, name: pick(label), testId: pick(el.getAttribute('data-testid') || el.getAttribute('data-test-id') || el.getAttribute('data-test')), id: el.id && !/\\d{3,}/.test(el.id) ? pick(el.id) : undefined, inputName: pick(el.getAttribute('name')), placeholder: pick(el.getAttribute('placeholder')), css: pick(css) }
  }`

/**
 * «/manual yo»: qué hay bajo el ratón en (x, y) cuando TÚ pulsas (lo que se puede pulsar más cercano: enlace, botón,
 * campo…), con su recuadro, si es un campo y si es secreto. El clic aún no ha llegado a la página.
 */
export const AT_SCRIPT = (x: number, y: number): string => `(() => {
  const hit = document.elementFromPoint(${Number(x) || 0}, ${Number(y) || 0})
  if (!hit) return { found: false }
  const el = hit.closest('a[href], button, input, select, textarea, label, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=option], [onclick], [contenteditable=""], [contenteditable="true"]') || hit
  const r = el.getBoundingClientRect()
  const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
  const secret = (el.type || '').toLowerCase() === 'password' || /password|cc-|one-time-code/.test(ac) || /card|tarjeta|cvv|cvc/i.test(el.name || '')
  const label = (el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.placeholder || el.innerText || el.title || el.name || el.getAttribute('alt') || (el.type === 'submit' || el.type === 'button' ? el.value : '') || '').toString().replace(/\\s+/g, ' ').trim().slice(0, 80)
  const editable = el.matches('input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=reset]), textarea, [contenteditable=""], [contenteditable="true"]')
  ${TARGET_JS}
  return { found: true, secret, editable, label: secret ? '' : label, tag: el.tagName.toLowerCase(), left: r.left, top: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, target: target(el, secret ? '' : label) }
})()`

export interface ElementInfo {
  found: boolean
  secret?: boolean
  label?: string
  x?: number
  y?: number
  tag?: string
  editable?: boolean
}

/**
 * «Modo diseño» (17 dic 2026; idea del Design Mode de Orca, stablyai/orca, MIT; nada de su código está copiado): marca
 * el elemento bajo el ratón y, al pulsarlo, devuelve su HTML, sus estilos principales y un selector, sin que el clic
 * llegue a la página. Esc lo cancela (null) y a los 2 minutos se cancela solo. Los campos de contraseña salen sin valor.
 */
export const PICK_SCRIPT = `new Promise((resolve) => {
  if (typeof window.__kywaiPick === 'function') window.__kywaiPick(null)
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483647;border:2px solid #c8834f;background:rgba(200,131,79,.14);border-radius:3px'
  document.documentElement.appendChild(box)
  const sel = (el) => {
    const parts = []
    let e = el
    while (e && e.nodeType === 1 && parts.length < 5) {
      if (e.id) { parts.unshift('#' + CSS.escape(e.id)); break }
      let p = e.tagName.toLowerCase()
      const cls = [...e.classList].filter((c) => !/^(css-|sc-|jsx-)|\\d{3,}/.test(c)).slice(0, 2)
      if (cls.length) p += '.' + cls.map((c) => CSS.escape(c)).join('.')
      const par = e.parentElement
      if (par) { const same = [...par.children].filter((c) => c.tagName === e.tagName); if (same.length > 1) p += ':nth-of-type(' + (same.indexOf(e) + 1) + ')' }
      parts.unshift(p)
      e = par
    }
    return parts.join(' > ')
  }
  const KEYS = ['display','position','width','height','margin','padding','color','background-color','background-image','font-family','font-size','font-weight','line-height','text-align','border','border-radius','gap','flex-direction','justify-content','align-items','grid-template-columns','box-shadow','opacity']
  const SKIP = ['none','normal','auto','0px','rgba(0, 0, 0, 0)','static','visible','1','start','0px none rgb(0, 0, 0)']
  const info = (el) => {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const styles = {}
    for (const k of KEYS) { const v = cs.getPropertyValue(k); if (v && !SKIP.includes(v)) styles[k] = v.length > 200 ? v.slice(0, 200) + '…' : v }
    const copy = el.cloneNode(true)
    const scrub = (n) => { if (n.matches && n.matches('input[type=password], input[autocomplete*=cc-], input[name*=card]')) n.removeAttribute('value') }
    scrub(copy); if (copy.querySelectorAll) copy.querySelectorAll('input').forEach(scrub)
    let html = copy.outerHTML || ''
    if (html.length > 4000) html = html.slice(0, 4000) + '…'
    return { selector: sel(el), html, styles, text: (el.innerText || '').trim().slice(0, 200), url: location.href, width: Math.round(r.width), height: Math.round(r.height) }
  }
  const block = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation() }
  const move = (e) => {
    const el = e.target
    if (!(el instanceof Element) || el === box) return
    const r = el.getBoundingClientRect()
    box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px'
  }
  const click = (e) => { block(e); const el = e.target; done(el instanceof Element ? info(el) : null) }
  const key = (e) => { if (e.key === 'Escape') { block(e); done(null) } }
  const EV = [['mousemove', move], ['pointerdown', block], ['mousedown', block], ['pointerup', block], ['mouseup', block], ['click', click], ['keydown', key]]
  const done = (v) => {
    for (const [n, f] of EV) removeEventListener(n, f, true)
    box.remove()
    clearTimeout(tm)
    if (window.__kywaiPick === done) window.__kywaiPick = undefined
    resolve(v)
  }
  for (const [n, f] of EV) addEventListener(n, f, true)
  const tm = setTimeout(() => done(null), 120000)
  window.__kywaiPick = done
})`

export const INFO_SCRIPT = (ref: string): string => `(() => {
  const el = document.querySelector('[data-kywai-ref="${ref}"]')
  if (!el) return { found: false }
  el.scrollIntoView({ block: 'center', inline: 'center' })
  const r = el.getBoundingClientRect()
  const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
  const secret = (el.type || '').toLowerCase() === 'password' || /password|cc-|one-time-code/.test(ac)
  const label = (el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.placeholder || el.innerText || el.title || el.name || el.value || el.tagName).toString().replace(/\\s+/g, ' ').trim().slice(0, 80)
  const editable = el.matches('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
  return { found: true, secret, label: secret ? '' : label, x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 20), tag: el.tagName.toLowerCase(), editable }
})()`

/**
 * Script de lectura (en cada marco, en el mundo aislado de kywai). Marca los elementos con data-kywai-ref y devuelve
 * su lista en una línea cada uno. Los valores de contraseñas, códigos y tarjetas nunca salen.
 */
export const READ_SCRIPT = (prefix: string): string => `(() => {
  const PREFIX = ${JSON.stringify(prefix)}
  for (const e of document.querySelectorAll('[data-kywai-ref]')) e.removeAttribute('data-kywai-ref')
  const vw = innerWidth, vh = innerHeight
  const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return null; return r }
  const SEL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=radio], [role=switch], [role=option], [role=combobox], [role=treeitem], [contenteditable=""], [contenteditable=true], [onclick], [tabindex]:not([tabindex="-1"])'
  const clean = (s, n) => (s || '').toString().replace(/\\s+/g, ' ').trim().slice(0, n)
  const lines = []
  let n = 0
  const all = []
  const collect = (root) => { for (const el of root.querySelectorAll(SEL)) all.push(el); for (const host of root.querySelectorAll('*')) if (host.shadowRoot) collect(host.shadowRoot) }
  collect(document)
  for (const el of all) {
    if (n >= ${MAX_ELEMENTS}) break
    if (el.closest('[aria-hidden=true]') || el.disabled) continue
    const r = shown(el)
    if (!r) continue
    const tag = el.tagName.toLowerCase()
    const type = (el.getAttribute('type') || '').toLowerCase()
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
    const secret = type === 'password' || /password|cc-|one-time-code/.test(ac)
    const role = el.getAttribute('role') || (tag === 'a' ? 'enlace' : tag === 'button' || type === 'submit' || type === 'button' ? 'botón' : tag === 'select' ? 'lista' : tag === 'textarea' || tag === 'input' ? 'campo' + (type && type !== 'text' ? ' ' + type : '') : el.isContentEditable ? 'texto editable' : 'clicable')
    let name = clean(el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('placeholder') || el.innerText || el.getAttribute('title') || el.getAttribute('alt') || el.getAttribute('name') || '', 80)
    if (!name && tag === 'a') name = clean(el.getAttribute('href'), 80)
    let extra = ''
    if (secret) extra = ' [contraseña o dato privado: lo rellena el usuario]'
    else if (tag === 'input' || tag === 'textarea') { if (type === 'checkbox' || type === 'radio') extra = el.checked ? ' [marcado]' : ' [sin marcar]'; else if (el.value) extra = ' = «' + clean(el.value, 120) + '»' }
    else if (tag === 'select') extra = ' = «' + clean(el.options[el.selectedIndex] && el.options[el.selectedIndex].text, 80) + '»'
    else if (el.getAttribute('aria-checked')) extra = el.getAttribute('aria-checked') === 'true' ? ' [marcado]' : ' [sin marcar]'
    if (tag === 'a' && el.getAttribute('href') && !/^javascript:/i.test(el.getAttribute('href'))) extra += ' → ' + clean(el.href, 100)
    const off = r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw ? ' (fuera de la vista)' : ''
    n++
    const ref = PREFIX + n
    el.setAttribute('data-kywai-ref', ref)
    lines.push(ref + ': ' + role + (name ? ' «' + name + '»' : '') + extra + off)
  }
  const body = document.body
  const text = body ? body.innerText.replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n\\s*\\n+/g, '\\n\\n').trim() : ''
  const s = document.scrollingElement || document.documentElement
  return { text, elements: lines, scroll: { y: Math.round(s.scrollTop), max: Math.max(0, Math.round(s.scrollHeight - innerHeight)) }, visible: vw > 20 && vh > 20 }
})()`
