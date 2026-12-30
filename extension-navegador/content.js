// Lo que la extensión hace dentro de una página permitida (se inyecta a petición, nunca de serie, junto con lib/rules.js).
// Un solo conjunto de operaciones: leer, describir, clic, escribir, tecla y desplazar. Reglas que no se saltan:
//   - nunca lee ni escribe contraseñas, códigos de un solo uso ni tarjetas (kywaiRules.privateField);
//   - no hay operación para ejecutar código ni leer cookies;
//   - si la persona toca la página mientras un agente la usa, el control es suyo hasta que lo devuelva;
//   - mientras un agente la usa, la página lo dice (ventanita con «Parar») y enseña un punto de su color.
// Todo vive en el mundo aislado de la extensión: la página no ve estas funciones. La ventanita va en un shadow DOM cerrado.
;(() => {
  if (globalThis.__kywaiOps) return
  const R = globalThis.kywaiRules
  const MAX_ELEMENTS = 300
  const READ_CHARS = 24000
  const state = { held: false, stopped: false, lastAgentOp: 0, who: '', runId: '', ui: {} }

  const clean = (s, n) => (s == null ? '' : String(s)).replace(/\s+/g, ' ').trim().slice(0, n)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  // ---- ventanita y punto del agente (shadow DOM cerrado) ----
  let host = null
  let shadow = null
  function ensureUi() {
    if (host && host.isConnected) return shadow
    host = document.createElement('div')
    host.style.cssText = 'all:initial;position:fixed;inset:auto 0 16px 0;z-index:2147483647;display:flex;justify-content:center;pointer-events:none'
    shadow = host.attachShadow({ mode: 'closed' })
    shadow.innerHTML =
      '<style>' +
      '.bar{pointer-events:auto;display:none;align-items:center;gap:10px;font:13px/1.3 system-ui,sans-serif;color:#fff;background:#207efe;border-radius:999px;padding:8px 8px 8px 14px;box-shadow:0 6px 24px rgba(0,0,0,.35)}' +
      '.bar.held{background:#fe7c13}.bar.on{display:flex}' +
      '.dot{width:10px;height:10px;border-radius:50%;background:#08ba7d;box-shadow:0 0 0 3px rgba(8,186,125,.35)}' +
      'button{font:inherit;color:#fff;background:rgba(255,255,255,.22);border:0;border-radius:999px;padding:5px 12px;cursor:pointer}button:hover{background:rgba(255,255,255,.34)}' +
      '.pt{position:fixed;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:2px solid #fff;pointer-events:none;opacity:0;transition:opacity .2s}' +
      '.pt span{position:absolute;left:16px;top:-4px;white-space:nowrap;font:11px system-ui,sans-serif;color:#fff;border-radius:6px;padding:1px 6px}' +
      '</style><div class="bar" id="bar"><i class="dot"></i><span id="msg"></span><button id="b1"></button><button id="b2" hidden></button></div><div class="pt" id="pt"><span></span></div>'
    shadow.getElementById('b1').addEventListener('click', () => {
      if (state.held) {
        state.held = false
        paint()
      } else {
        state.stopped = true
        try {
          chrome.runtime.sendMessage({ type: 'kywai-stop', runId: state.runId, who: state.who })
        } catch (e) {}
        paint()
      }
    })
    document.documentElement.appendChild(host)
    return shadow
  }
  function paint() {
    const s = ensureUi()
    const bar = s.getElementById('bar')
    const ui = state.ui || {}
    if (state.stopped) {
      bar.className = 'bar held on'
      s.getElementById('msg').textContent = ui.stopped || 'Parado'
      s.getElementById('b1').hidden = true
      setTimeout(() => bar.classList.remove('on'), 4000)
      return
    }
    const active = Date.now() - state.lastAgentOp < 20000
    bar.className = 'bar' + (state.held ? ' held on' : active ? ' on' : '')
    s.getElementById('b1').hidden = false
    s.getElementById('msg').textContent = state.held ? ui.held || 'Tienes el control' : (ui.using || 'kywai').replace('{agent}', state.who || 'kywai')
    s.getElementById('b1').textContent = state.held ? ui.give || 'Devolver el control' : ui.stop || 'Parar'
    if (active && !state.held) setTimeout(paint, 21000)
  }
  function showPoint(x, y) {
    const s = ensureUi()
    const pt = s.getElementById('pt')
    const hue = R.agentHue(state.who)
    pt.style.left = x + 'px'
    pt.style.top = y + 'px'
    pt.style.background = 'hsl(' + hue + ' 80% 50% / .85)'
    const label = pt.firstChild
    label.textContent = state.who || 'kywai'
    label.style.background = 'hsl(' + hue + ' 70% 38%)'
    pt.style.opacity = '1'
    setTimeout(() => (pt.style.opacity = '0'), 1800)
  }

  // La persona toca la página mientras un agente la usa: el control es suyo (solo cuentan sus eventos de verdad).
  for (const type of ['mousedown', 'wheel', 'keydown', 'touchstart']) {
    window.addEventListener(
      type,
      (e) => {
        if (!e.isTrusted || Date.now() - state.lastAgentOp > 20000) return
        if (!state.held) {
          state.held = true
          paint()
        }
        state.lastAgentOp = Date.now() // se sigue mostrando mientras la usa
      },
      { capture: true, passive: true }
    )
  }

  function begin(meta) {
    if (meta && meta.ui) state.ui = meta.ui
    if (meta && meta.who) state.who = String(meta.who).slice(0, 60)
    if (meta && meta.runId) state.runId = String(meta.runId).slice(0, 80)
    if (state.stopped) throw new Error('El usuario pulsó «Parar» en esta pestaña. No sigas usándola, no lo intentes de otra forma y dilo en tu respuesta.')
    if (state.held) throw new Error('El usuario tiene el control de esta pestaña ahora mismo (la ha tocado). Espera un momento y vuelve a mirar, o dile que te la devuelva con el botón de la ventanita.')
    state.lastAgentOp = Date.now()
    paint()
  }

  // ---- elementos ----
  const SEL =
    'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=radio], [role=switch], [role=option], [role=combobox], [role=treeitem], [contenteditable=""], [contenteditable="true"], [onclick]'
  function shown(el) {
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return null
    const s = getComputedStyle(el)
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return null
    return r
  }
  function isPrivate(el) {
    return R.privateField({ type: el.getAttribute('type'), autocomplete: el.getAttribute('autocomplete'), name: el.getAttribute('name'), id: el.id })
  }
  function labelOf(el) {
    return clean(
      el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('placeholder') || el.innerText || el.getAttribute('title') || el.getAttribute('alt') || el.getAttribute('name') || (el.tagName === 'INPUT' ? el.value : '') || el.tagName,
      90
    )
  }
  function fieldLabel(el, tick) {
    return clean(el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || (tick ? el.innerText : ''), 90)
  }
  /** Pone el texto en un campo (o elige la opción de una lista) como lo haría la persona. false si no se puede. */
  function setValue(el, text) {
    const tag = el.tagName.toLowerCase()
    if (tag === 'select') {
      const want = clean(text, 200).toLowerCase()
      const opts = [...el.options]
      const o = opts.find((x) => clean(x.text, 200).toLowerCase() === want || x.value.toLowerCase() === want) ||
        (opts.filter((x) => clean(x.text, 200).toLowerCase().startsWith(want)).length === 1 ? opts.find((x) => clean(x.text, 200).toLowerCase().startsWith(want)) : null)
      if (!o) return false
      el.value = o.value
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    }
    if (tag === 'input' || tag === 'textarea') {
      const t = (el.getAttribute('type') || '').toLowerCase()
      if (t === 'checkbox' || t === 'radio' || t === 'file') return false
      el.focus({ preventScroll: true })
      const proto = tag === 'input' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, text)
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    }
    if (el.isContentEditable) {
      el.focus({ preventScroll: true })
      document.execCommand('selectAll', false)
      if (text) document.execCommand('insertText', false, text)
      else document.execCommand('delete', false)
      return true
    }
    return false
  }
  function byRef(ref) {
    if (!/^e\d{1,4}$/.test(String(ref))) throw new Error('Referencia no válida: ' + ref + '. Usa una de mi_navegador_leer.')
    const el = document.querySelector('[data-kywai-ref="' + ref + '"]')
    if (!el) throw new Error('No encuentro ' + ref + ': lee la página otra vez (mi_navegador_leer).')
    return el
  }

  // Una referencia vive en el mundo aislado de esta pestaña. No se reutiliza al navegar ni al cambiar el elemento.
  let view = null
  const ops = {
    manos(args) {
      if (!document.hasFocus() || document.hidden || !document.title || document.title.slice(0, 80) !== args.title) return null
      begin(args)
      if (args.op === 'pulsar' || args.op === 'escribir') {
        const old = view
        view = null
        const item = old && old.nodes[args.id - 1]
        if (!item || old.token !== args.token || old.url !== location.href || Date.now() - old.at > 12000) return null
        const el = item.el
        const r = shown(el)
        if (!r || !el.isConnected || isPrivate(el) || el.disabled || el.readOnly || el.closest('[aria-disabled=true],[aria-hidden=true]') ||
            (item.field !== undefined ? fieldLabel(el, !item.field) : labelOf(el)) !== item.name || item.parent !== el.parentElement || el.parentElement.children[item.index] !== el) return null
        // Solo si nada lo tapa: el punto central tiene que ser el propio control.
        const x = r.x + r.width / 2, y = r.y + r.height / 2
        if (!el.contains(document.elementFromPoint(x, y))) return null
        showPoint(x, y)
        if (args.op === 'pulsar') {
          el.click()
          return { ok: true }
        }
        if (!item.field) return null
        return setValue(el, String(args.texto == null ? '' : args.texto).slice(0, 500)) ? { ok: true } : null
      }
      if (args.op !== 'leer') return null
      const groups = new Map()
      const nodes = []
      const controls = []
      for (const el of document.querySelectorAll('button,a[href],[role=button],[role=link],[role=row],tr,[role=listitem]')) {
        if (controls.length >= 120) break
        const r = shown(el)
        if (!r || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth || el.disabled ||
            el.closest('[aria-disabled=true],[aria-hidden=true],[contenteditable=true]') || isPrivate(el) ||
            el.querySelector('input[type=password],input[autocomplete=one-time-code],textarea,[contenteditable=true]')) continue
        const name = labelOf(el)
        if (!name) continue
        const parent = el.parentElement
        if (!groups.has(parent)) groups.set(parent, groups.size + 1)
        const role = el.getAttribute('role') || (el.tagName === 'TR' ? 'row' : el.tagName === 'A' ? 'link' : 'button')
        nodes.push({ el, name, parent, index: Array.prototype.indexOf.call(parent.children, el) })
        controls.push({ id: nodes.length, role, name, group: groups.get(parent), parent: '', selected: false })
      }
      // Campos, desplegables y casillas: solo su nombre, nunca lo que tienen escrito.
      for (const el of document.querySelectorAll('input:not([type=hidden]),textarea,select,[contenteditable=true],[contenteditable=""],[role=textbox],[role=combobox],[role=checkbox],[role=switch]')) {
        if (controls.length >= 160) break
        const r = shown(el)
        const type = (el.getAttribute('type') || '').toLowerCase()
        if (!r || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth || el.disabled || el.readOnly ||
            el.closest('[aria-disabled=true],[aria-hidden=true]') || isPrivate(el) || /^(file|submit|button|reset|image|range|color|radio)$/.test(type)) continue
        const tick = type === 'checkbox' || /^(checkbox|switch)$/.test(el.getAttribute('role') || '')
        const list = el.tagName === 'SELECT' || el.getAttribute('role') === 'combobox'
        const name = fieldLabel(el, tick)
        if (!name) continue
        const parent = el.parentElement
        if (!groups.has(parent)) groups.set(parent, groups.size + 1)
        const role = tick ? 'checkbox' : list ? 'combobox' : 'textfield'
        nodes.push({ el, name, parent, index: Array.prototype.indexOf.call(parent.children, el), field: !tick })
        const c = { id: nodes.length, role, name, group: groups.get(parent), parent: '', selected: false }
        if (tick) c.checked = el.checked === true || el.getAttribute('aria-checked') === 'true'
        if (document.activeElement === el) c.focused = true
        controls.push(c)
      }
      view = { token: crypto.randomUUID(), at: Date.now(), nodes, url: location.href }
      return { token: view.token, controls }
    },

    state() {
      return { title: document.title, url: location.href }
    },

    read(args) {
      begin(args)
      for (const e of document.querySelectorAll('[data-kywai-ref]')) e.removeAttribute('data-kywai-ref')
      const vw = innerWidth
      const vh = innerHeight
      const all = []
      const collect = (root) => {
        for (const el of root.querySelectorAll(SEL)) all.push(el)
        for (const h of root.querySelectorAll('*')) if (h.shadowRoot) collect(h.shadowRoot)
      }
      collect(document)
      const lines = []
      let n = 0
      for (const el of all) {
        if (n >= MAX_ELEMENTS) break
        if (el.closest('[aria-hidden=true]') || el.disabled) continue
        const r = shown(el)
        if (!r) continue
        const tag = el.tagName.toLowerCase()
        const type = (el.getAttribute('type') || '').toLowerCase()
        const secret = isPrivate(el)
        const role = el.getAttribute('role') || (tag === 'a' ? 'enlace' : tag === 'button' || type === 'submit' || type === 'button' ? 'botón' : tag === 'select' ? 'lista' : tag === 'textarea' || tag === 'input' ? 'campo' + (type && type !== 'text' ? ' ' + type : '') : tag)
        const name = secret ? '' : labelOf(el)
        let extra = ''
        if (secret) extra = ' [contraseña o dato privado: lo rellena el usuario]'
        else if (tag === 'input' || tag === 'textarea') {
          if (type === 'checkbox' || type === 'radio') extra = el.checked ? ' [marcado]' : ' [sin marcar]'
          else if (el.value) extra = ' = «' + clean(el.value, 120) + '»'
        } else if (tag === 'select') extra = ' = «' + clean(el.options[el.selectedIndex] && el.options[el.selectedIndex].text, 80) + '»'
        else if (el.getAttribute('aria-checked')) extra = el.getAttribute('aria-checked') === 'true' ? ' [marcado]' : ' [sin marcar]'
        if (tag === 'a' && el.getAttribute('href') && !/^javascript:/i.test(el.getAttribute('href'))) extra += ' → ' + clean(el.href, 100)
        const off = r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw ? ' (fuera de la vista)' : ''
        n++
        const ref = 'e' + n
        el.setAttribute('data-kywai-ref', ref)
        lines.push(ref + ': ' + role + (name ? ' «' + name + '»' : '') + extra + off)
      }
      const body = document.body
      const text = body ? body.innerText.replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim() : ''
      const s = document.scrollingElement || document.documentElement
      const part = Math.max(1, Math.floor(Number(args && args.part) || 1))
      const parts = Math.max(1, Math.ceil(text.length / READ_CHARS))
      const p = Math.min(part, parts)
      const out = ['Página: ' + (document.title || '(sin título)'), 'Dirección: ' + location.href, 'Desplazamiento: ' + Math.round(s.scrollTop) + ' de ' + Math.max(0, Math.round(s.scrollHeight - innerHeight)) + ' px']
      out.push('', '## Texto' + (parts > 1 ? ' (parte ' + p + ' de ' + parts + '; pide parte=' + (p < parts ? p + 1 : 1) + ' para seguir)' : ''), text.slice((p - 1) * READ_CHARS, p * READ_CHARS) || '(la página no tiene texto visible)')
      if (p === 1) out.push('', '## Elementos (usa su referencia con mi_navegador_clic o mi_navegador_escribir; valen hasta la próxima lectura)', lines.length ? lines.join('\n') : '(ninguno)')
      return out.join('\n')
    },

    /** Qué es ese elemento y dónde está, sin tocar nada: sirve para preguntar a la persona. */
    describe(args) {
      const base = { url: location.href, title: document.title }
      if (!args || !args.ref) {
        const a = document.activeElement
        return { ...base, label: a && a !== document.body && !isPrivate(a) ? '«' + labelOf(a) + '» (' + a.tagName.toLowerCase() + ')' : '' }
      }
      const el = byRef(args.ref)
      if (isPrivate(el)) throw new Error('Ese campo es una contraseña, un código o una tarjeta: lo rellena el usuario, nunca un agente.')
      return { ...base, label: '«' + labelOf(el) + '» (' + el.tagName.toLowerCase() + ')' }
    },

    async click(args) {
      begin(args)
      const el = byRef(args.ref)
      if (isPrivate(el)) throw new Error('Ese campo es una contraseña, un código o una tarjeta: lo rellena el usuario, nunca un agente.')
      el.scrollIntoView({ block: 'center', inline: 'center' })
      const r = el.getBoundingClientRect()
      const x = r.left + r.width / 2
      const y = r.top + Math.min(r.height / 2, 20)
      showPoint(x, y)
      await sleep(350)
      const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window }
      for (const t of ['pointerdown', 'mousedown']) el.dispatchEvent(new MouseEvent(t, init))
      if (typeof el.focus === 'function') el.focus({ preventScroll: true })
      for (const t of ['pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, init))
      el.click()
      return { label: labelOf(el) }
    },

    async type(args) {
      begin(args)
      const el = byRef(args.ref)
      if (isPrivate(el)) throw new Error('Ese campo es una contraseña, un código o una tarjeta: lo rellena el usuario, nunca un agente.')
      el.scrollIntoView({ block: 'center', inline: 'center' })
      const r = el.getBoundingClientRect()
      showPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20))
      const text = String(args.text == null ? '' : args.text).slice(0, 5000)
      const tag = el.tagName.toLowerCase()
      const t = (el.getAttribute('type') || '').toLowerCase()
      if ((tag === 'input' && (t === 'checkbox' || t === 'radio' || t === 'file'))) throw new Error('Ese campo no es de texto: usa mi_navegador_clic para marcarlo.')
      if (!setValue(el, text)) throw new Error(tag === 'select' ? 'Esa lista no tiene la opción «' + text + '»' : 'Ese elemento no admite texto.')
      if (args.submit) submitFrom(el)
      return { label: labelOf(el) }
    },

    async key(args) {
      begin(args)
      const key = String(args.key)
      const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body
      if (target !== document.body && isPrivate(target)) throw new Error('El cursor está en un campo privado (contraseña, código o tarjeta): no se pulsan teclas ahí.')
      const code = key === 'Space' ? ' ' : key
      const init = { key: code, code: key === 'Space' ? 'Space' : key, bubbles: true, cancelable: true, composed: true }
      const down = target.dispatchEvent(new KeyboardEvent('keydown', init))
      if (key === 'Enter') target.dispatchEvent(new KeyboardEvent('keypress', init))
      target.dispatchEvent(new KeyboardEvent('keyup', init))
      if (down) defaultKey(target, key)
      return { key }
    },

    scroll(args) {
      begin(args)
      if (args.ref) {
        const el = byRef(args.ref)
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
      } else {
        const s = document.scrollingElement || document.documentElement
        s.scrollBy({ top: (args.dir === 'arriba' ? -1 : 1) * Math.round(innerHeight * 0.85), behavior: 'instant' })
      }
      const s = document.scrollingElement || document.documentElement
      return { y: Math.round(s.scrollTop), max: Math.max(0, Math.round(s.scrollHeight - innerHeight)) }
    },

    /** La persona devolvió o recuperó el control desde otro sitio (la ventanita de otra pestaña no se usa). */
    status() {
      return { held: state.held, stopped: state.stopped }
    }
  }

  function submitFrom(el) {
    const form = el.form || (el.closest && el.closest('form'))
    if (form && typeof form.requestSubmit === 'function') {
      form.requestSubmit()
      return
    }
    const init = { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, composed: true }
    el.dispatchEvent(new KeyboardEvent('keydown', init))
    el.dispatchEvent(new KeyboardEvent('keypress', init))
    el.dispatchEvent(new KeyboardEvent('keyup', init))
  }

  // Lo que haría el navegador con la tecla (los eventos simulados no lo hacen solos).
  function defaultKey(target, key) {
    const s = document.scrollingElement || document.documentElement
    const page = Math.round(innerHeight * 0.85)
    if (key === 'Enter') {
      if (target.tagName === 'TEXTAREA' || target.isContentEditable) return
      if (target.tagName === 'A' || target.tagName === 'BUTTON' || target.getAttribute('role') === 'button') target.click()
      else if (target.form || target.closest('form')) submitFrom(target)
    } else if (key === 'Tab') {
      const list = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [tabindex]')].filter((x) => !x.disabled && x.tabIndex >= 0 && shown(x))
      const i = list.indexOf(target)
      const next = list[(i + 1) % Math.max(1, list.length)]
      if (next) next.focus()
    } else if (key === 'Space' && (target.tagName === 'BUTTON' || target.getAttribute('role') === 'button' || target.type === 'checkbox')) target.click()
    else if (key === 'PageDown' || key === 'Space') s.scrollBy({ top: page })
    else if (key === 'PageUp') s.scrollBy({ top: -page })
    else if (key === 'ArrowDown' && target === document.body) s.scrollBy({ top: 60 })
    else if (key === 'ArrowUp' && target === document.body) s.scrollBy({ top: -60 })
    else if (key === 'Home' && target === document.body) s.scrollTo({ top: 0 })
    else if (key === 'End' && target === document.body) s.scrollTo({ top: s.scrollHeight })
    else if (key === 'Backspace' || key === 'Delete') {
      if (target.isContentEditable) document.execCommand('delete', false)
      else if ('value' in target && typeof target.value === 'string' && !isPrivate(target)) {
        target.value = target.value.slice(0, -1)
        target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }))
      }
    }
  }

  globalThis.__kywaiOps = ops
})()
