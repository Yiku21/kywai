// Prueba rutas publicadas y de vista previa; requiere las dependencias de desarrollo.
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { JSDOM } from 'jsdom'
import { PAGINAS } from './secciones.mjs'
import { IDIOMAS } from './textos.mjs'
import { CONEXIONES } from './escaparate.mjs'
import { CONFIG_GUIAS } from './guias.mjs'
const root = dirname(fileURLToPath(import.meta.url))
// El código de la app vive en un repositorio privado: para las comprobaciones que lo comparan con la web, pon su carpeta en KYWAI_CODIGO.
const CODIGO = process.env.KYWAI_CODIGO || join(root, '..')
const script = readFileSync(join(root, 'assets/site.js'), 'utf8')
const release = JSON.parse(readFileSync(join(root, 'descargas.json'), 'utf8'))
const visual = JSON.parse(readFileSync(join(root, 'catalogo-visual.json'), 'utf8'))
const origin = 'https://kywai.app'
let checked = 0
for (const preview of [false, true]) {
  execFileSync(process.execPath, [join(root, 'build.mjs'), ...(preview ? ['--preview'] : [])])
  const output = join(root, preview ? 'preview' : 'dist')
  for (const [index, language] of IDIOMAS.entries()) {
    for (const page of PAGINAS) {
      const route = language.dir + page.paths[index]
      const html = readFileSync(join(output, route, 'index.html'), 'utf8')
      const dom = new JSDOM(html)
      const document = dom.window.document
      assert.equal(document.querySelectorAll('h1').length, 1, route + ': un título principal')
      assert(!html.includes('{{') && !html.includes('undefined'), route + ': textos completos')
      assert.equal(document.querySelector('link[rel=canonical]').href, origin + '/' + route)
      assert.equal(document.querySelectorAll('link[rel=alternate]').length, IDIOMAS.length + 1)
      const legal = [...document.querySelectorAll('.footer-legal a')]
      assert.equal(legal.length, 2, route + ': documentos legales visibles en el pie')
      assert(legal.some(a => a.getAttribute('href').includes('privacidad/')))
      assert(legal.some(a => a.getAttribute('href').includes('terminos/')))
      const ids = [...document.querySelectorAll('[id]')].map(n => n.id)
      assert.equal(new Set(ids).size, ids.length, route + ': identificadores únicos')
      for (const element of document.querySelectorAll('[href], [src], [poster]')) {
        const attr = element.getAttribute('href') || element.getAttribute('src') || element.getAttribute('poster')
        if (!attr || /^(?:https?:|mailto:|data:)/.test(attr)) continue
        const target = new URL(attr, origin + '/' + route + (preview ? 'index.html' : ''))
        let path = join(output, decodeURIComponent(target.pathname))
        if (target.pathname.endsWith('/')) path = join(path, 'index.html')
        assert(existsSync(path), route + ' → ' + attr)
        if (target.hash && path.endsWith('.html')) {
          // Se busca el id en el texto: abrir un JSDOM por cada ancla agotaba la memoria con tantas páginas.
          const id = decodeURIComponent(target.hash.slice(1)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          assert(new RegExp('\\bid=["\']' + id + '["\']').test(readFileSync(path, 'utf8')), route + ': destino ' + attr)
        }
      }
      for (const [i, link] of [...document.querySelectorAll('.lang a')].entries()) {
        const expected = IDIOMAS[i].dir + page.paths[i]
        assert.equal(new URL(link.getAttribute('href'), origin + '/' + route).pathname, '/' + expected + (preview ? 'index.html' : ''))
      }
      if (page.id === 'agentes') {
        assert.equal(document.querySelectorAll('[data-agent-category]').length, visual.agents.length + 2)
        assert.equal(document.querySelectorAll('.agent-portrait img.agent-official-logo').length, visual.agents.length + 2)
        assert(!/Hermes, (the coordinator|el coordinador)/.test(document.body.textContent))
      }
      if (page.id === 'temas') assert.equal(document.querySelectorAll('[data-theme-preview]').length, visual.themes.length)
      if (page.id === 'inicio') {
        // El relato de la portada: 4 pasos, 3 agentes con su resultado, mensaje a escribir y solo recursos que ya existen (las rutas se comprueban arriba).
        const relato = document.getElementById('relato')
        assert(relato, route + ': relato de la portada')
        assert.equal(relato.querySelectorAll('.rl-paso').length, 4, route + ': 4 pasos del relato')
        assert.equal(relato.querySelectorAll('.rl-ag').length, 3, route + ': 3 agentes')
        assert.equal(relato.querySelectorAll('.rl-out').length, 3, route + ': 3 resultados')
        assert(relato.dataset.msg && relato.querySelector('.rl-a').textContent === relato.dataset.msg, route + ': mensaje completo sin JS')
        assert.equal(relato.querySelectorAll('.rl-paso.on').length, 1, route + ': sin JS queda el último paso')
        assert(document.querySelector('script[src*="relato.js"]'), route + ': script del relato')
      }
      if (page.id === 'dispositivos') {
        assert.equal(document.querySelectorAll('.device-options>article').length, 4)
        const e = document.querySelector('.escena-disp [data-escena=slides]')
        assert(e, route + ': escena de dispositivos')
        assert.equal(e.querySelectorAll('[data-slide]').length, 3, route + ': 3 diapositivas')
        assert.equal(e.querySelectorAll('.esc-paso').length, 3, route + ': 3 pasos')
        assert.equal(e.dataset.pasos, '3')
      }
      if (page.id === 'como') {
        assert.equal(document.querySelectorAll('.walkthrough-tabs [role=tab]').length, 5)
        const e = document.querySelector('[data-escena=tabs]')
        assert(e && e.dataset.pasos === '5' && e.querySelector('.walkthrough-layout'), route + ': escena de Cómo funciona con sus 5 pestañas')
      }
      if (page.id === 'temas') {
        const e = document.querySelector('.escena-temas [data-escena=slides]')
        assert(e, route + ': escena de temas')
        const n = e.querySelectorAll('[data-slide]').length
        assert(n >= 6 && e.dataset.pasos === String(n) && e.querySelectorAll('.esc-puntos i').length === n, route + ': diapositivas, puntos y data-pasos coinciden')
        assert.equal(e.querySelectorAll('figcaption strong').length, n)
      }
      if (page.id === 'actualizaciones') {
        const l = document.querySelector('.upd-milestones[data-escena=linea]')
        assert(l && l.querySelectorAll(':scope > li').length >= 3, route + ': línea del tiempo con hitos')
      }
      if (document.querySelector('[data-escena]')) assert(document.querySelector('script[src*="escenas.js"]'), route + ': script de las escenas')
      if (page.id === 'funciones') {
        assert.equal(document.querySelectorAll('.feature-tile').length, 6)
        assert(document.querySelector('.feature-full-details:not([open])'))
      }
      if (page.id === 'conectores') {
        assert.equal(document.querySelectorAll('[data-connect-category]').length, CONEXIONES.length)
        assert.equal(document.querySelectorAll('.connector-action[href]').length, CONEXIONES.length)
        assert(document.querySelector('.guide-entry a[href]'))
        assert(document.querySelector('.composio-heading .status-label'))
        assert.equal(JSON.parse(document.querySelector('#composio-data').textContent).items.length, 1743)
        assert.equal(document.querySelectorAll('.composio-card').length, 36)
      }
      if (page.id === 'descargas') {
        assert.equal(document.querySelectorAll('[data-artifact]').length, 3)
        // kywai 2.0 en Rust: Windows, Mac Apple silicon y Linux x64 de la Release fija «kywai-2».
        assert.equal(document.querySelectorAll('[data-artifact2]').length, 3)
        for (const link of document.querySelectorAll('[data-artifact2]')) assert(link.href.startsWith('https://github.com/Yiku21/kywai/releases/download/kywai-2/kywai-2-'))
        for (const link of document.querySelectorAll('[data-artifact]')) assert(release.assets.some(a => a.browser_download_url === link.href))
        assert.equal(document.querySelectorAll('.platform-card').length, 4)
      } else assert.equal(document.querySelectorAll('[data-artifact],[data-artifact2]').length, 0)
      if (page.id === 'guias') {
        assert.equal(document.querySelectorAll('[data-service-guide]').length, CONEXIONES.length)
        assert.equal(document.querySelectorAll('.connection-steps > li').length, CONEXIONES.length * 6)
        for (const [id] of CONFIG_GUIAS) assert(document.getElementById(id))
        assert(document.querySelector('.guide-before'))
      }
      if (page.id === 'precios') {
        assert.equal(document.querySelectorAll('[data-plan]').length, 4)
        assert.equal(document.querySelector('[data-plan=free] .plan-price strong').textContent, '$0')
        assert.equal(document.querySelector('[data-plan=cloud] .plan-price strong').textContent, '$10')
      }
      checked++
      dom.window.close()
    }
  }
}
async function client(route, { platform = 'MacIntel', ua = 'Macintosh', touch = 0, response, reject = false } = {}) {
  const dom = new JSDOM(readFileSync(join(root, 'dist', route, 'index.html'), 'utf8'), { url: origin + '/' + route, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  Object.defineProperty(w.navigator, 'platform', { value: platform })
  Object.defineProperty(w.navigator, 'userAgent', { value: ua })
  Object.defineProperty(w.navigator, 'maxTouchPoints', { value: touch })
  w.HTMLElement.prototype.scrollIntoView = function () {}
  let fetches = 0
  w.fetch = async () => { fetches++; if (reject) throw Error('offline'); return { ok: true, json: async () => response || release } }
  w.eval(script)
  await new Promise(resolve => setTimeout(resolve, 0))
  return { dom, w, document: w.document, fetches }
}
for (const offline of [false, true]) {
  const c = await client('es/descargas/', { reject: offline })
  assert.equal(c.fetches, 2)
  assert.equal(c.document.querySelector('.recommended').id, 'mac')
  assert.equal(c.document.querySelectorAll('#mac [data-artifact], #mac [data-artifact2]').length, 2, 'Mac conserva ambas arquitecturas')
  c.document.querySelector('.theme-toggle').click()
  assert.equal(c.w.localStorage.getItem('kywai-theme'), 'light')
  const tabs = c.document.querySelectorAll('.os-tabs button')
  tabs[0].dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  assert.equal(tabs[1].getAttribute('aria-selected'), 'true')
  for (const a of c.document.querySelectorAll('[data-artifact]')) assert(release.assets.some(r => r.browser_download_url === a.href))
  c.dom.window.close()
}
const ipad = await client('es/descargas/', { platform: 'MacIntel', touch: 5, ua: 'iPad' })
assert.equal(ipad.document.querySelectorAll('.recommended').length, 0, 'iPad no recomienda instaladores de Mac')
ipad.w.close()
const poisoned = await client('es/descargas/', { response: { tag_name: 'v999', assets: release.assets.map(a => ({ ...a, browser_download_url: 'https://example.com/' + a.name })) } })
assert.equal(poisoned.document.querySelector('#dl-version').textContent, release.tag_name.slice(1))
assert([...poisoned.document.querySelectorAll('[data-artifact]')].every(a => a.href.startsWith('https://github.com/Yiku21/kywai/')))
poisoned.w.close()
const home = await client('es/')
assert.equal(home.fetches, 0, 'las páginas de contenido no consultan las releases')
assert.equal(new URL(home.document.querySelector('#hero-dl').href).pathname, '/es/descargas/')
assert.equal(home.document.querySelectorAll('.orbit-trigger').length, 0, 'el logo de la portada ya no tiene etiquetas que orbiten')
const storyTabs = home.document.querySelectorAll('.story-tabs [role=tab]')
assert.equal(storyTabs.length, 3)
storyTabs[1].click()
assert.equal(home.document.querySelector('#story-two').hidden, false)
assert.equal(home.document.querySelector('#story-one').hidden, true)
storyTabs[1].dispatchEvent(new home.w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
assert.equal(home.document.querySelector('#story-three').hidden, false)
assert.equal(storyTabs[2].getAttribute('aria-selected'), 'true')
assert.equal(storyTabs[2].tabIndex, 0)
assert.equal(storyTabs[0].tabIndex, -1)
home.w.close()
// Relato de la portada: la posición del scroll tiene que mover el avance (--p), el paso activo y el mensaje que se escribe.
const relatoJs = readFileSync(join(root, 'assets/relato.js'), 'utf8')
async function relato(route, { reducido = false } = {}) {
  const dom = new JSDOM(readFileSync(join(root, 'dist', route, 'index.html'), 'utf8'), { url: origin + '/' + route, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window, el = w.document.getElementById('relato')
  const ALTO = 3600, VISTA = w.innerHeight, SPAN = ALTO - VISTA
  let top = 0
  el.getBoundingClientRect = () => ({ top, height: ALTO })
  if (reducido) w.matchMedia = () => ({ matches: true })
  w.eval(relatoJs)
  const ir = async p => { top = -p * SPAN; w.dispatchEvent(new w.Event('scroll')); await new Promise(r => w.requestAnimationFrame(() => r())) }
  const poner = async t => { top = t; w.dispatchEvent(new w.Event('scroll')); await new Promise(r => w.requestAnimationFrame(() => r())) }
  return { w, el, ir, poner }
}
{
  const { w, el, ir, poner } = await relato('es/')
  const msg = el.dataset.msg, pasos = [...el.querySelectorAll('.rl-paso')]
  assert(el.classList.contains('relato-anim'), 'con JS y movimiento normal el relato se anima')
  for (const [p, paso] of [[0, 1], [0.1, 1], [0.19, 1], [0.3, 2], [0.5, 3], [0.7, 3], [0.8, 4], [1, 4]]) {
    await ir(p)
    assert(Math.abs(parseFloat(el.style.getPropertyValue('--p')) - p) < 0.001, `scroll ${p}: --p sigue a la posición`)
    assert.equal(el.dataset.paso, String(paso), `scroll ${p}: paso activo`)
    assert.deepEqual(pasos.map(li => li.classList.contains('on')), [1, 2, 3, 4].map(n => n === paso), `scroll ${p}: solo el paso ${paso} está activo`)
    assert.equal(pasos.filter(li => li.getAttribute('aria-current') === 'step').length, 1)
    const escrito = el.querySelector('.rl-a').textContent
    assert.equal(escrito + el.querySelector('.rl-b').textContent, msg, `scroll ${p}: el texto nunca cambia de tamaño`)
    assert.equal(escrito.length, Math.round(Math.min(1, p / 0.2) * msg.length), `scroll ${p}: letras escritas`)
  }
  // Entrada con profundidad: antes de quedarse fija la escena va llegando (--in de 0 a 1).
  await poner(0.275 * w.innerHeight)
  assert(Math.abs(parseFloat(el.style.getPropertyValue('--in')) - 0.5) < 0.01, 'la escena llega a medias a mitad de recorrido de entrada')
  await ir(0.5); assert.equal(el.style.getPropertyValue('--in'), '1.0000', 'con la escena fija la entrada está completa')
  await ir(0); assert.equal(el.querySelector('.rl-a').textContent, '', 'arriba del todo no hay nada escrito')
  await ir(0.2); assert.equal(el.querySelector('.rl-a').textContent, msg, 'a 0,2 el mensaje está completo')
  w.close()
  const quieto = await relato('es/', { reducido: true })
  assert(!quieto.el.classList.contains('relato-anim'), 'con movimiento reducido no hay animación ni sticky')
  assert.equal(quieto.el.querySelector('.rl-a').textContent, msg)
  quieto.w.close()
  const css = readFileSync(join(root, 'assets/espacio.css'), 'utf8').split('Portada · «el relato»')[1]
  for (const hex of css.match(/#[0-9a-f]{6}\b/gi)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b)
    if (max - min < 0.12) continue
    const h = max === r ? ((g - b) / (max - min) + 6) % 6 * 60 : max === g ? ((b - r) / (max - min) + 2) * 60 : ((r - g) / (max - min) + 4) * 60
    assert(h < 250 || h > 320, 'sin morado en el relato: ' + hex)
  }
}
// Portada cinemática: el scroll mueve el hero (--hp) y el logo (--lp); con movimiento reducido no hay nada animado.
const cineJs = readFileSync(join(root, 'assets/cine.js'), 'utf8')
async function cine(route, { reducido = false } = {}) {
  const dom = new JSDOM(readFileSync(join(root, 'dist', route, 'index.html'), 'utf8'), { url: origin + '/' + route, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window, st = w.document.getElementById('logo-stage'), hero = w.document.querySelector('.hero-centro')
  const ALTO = 1900, SPAN = ALTO - w.innerHeight
  let y = 0
  Object.defineProperty(w, 'scrollY', { get: () => y, configurable: true })
  st.getBoundingClientRect = () => ({ top: -y + 800, height: ALTO })
  if (reducido) w.matchMedia = () => ({ matches: true })
  w.eval(cineJs)
  const ir = async n => { y = n; w.dispatchEvent(new w.Event('scroll')); await new Promise(r => w.requestAnimationFrame(() => r())) }
  return { w, st, hero, ir, SPAN }
}
{
  const c = await cine('es/')
  assert(c.w.document.documentElement.classList.contains('cine') && c.st.classList.contains('logo-anim'), 'con movimiento normal la portada se anima')
  assert.equal(c.hero.style.getPropertyValue('--hp'), '0.0000', 'arriba del todo el hero está entero')
  await c.ir(0.375 * c.w.innerHeight); assert(Math.abs(parseFloat(c.hero.style.getPropertyValue('--hp')) - 0.5) < 0.001, 'a media salida el hero va por la mitad')
  await c.ir(2 * c.w.innerHeight); assert.equal(c.hero.style.getPropertyValue('--hp'), '1.0000', 'pasado el hero, ya se fue')
  // El logo empieza cuando su escena llega arriba (top = 0 de la cabecera) y termina al agotar su recorrido.
  await c.ir(800); assert.equal(c.st.style.getPropertyValue('--lp'), '0.0000', 'el logo aún no se acerca')
  await c.ir(800 + c.SPAN / 2); assert(Math.abs(parseFloat(c.st.style.getPropertyValue('--lp')) - 0.5) < 0.001, 'a mitad de recorrido el logo va por la mitad')
  await c.ir(800 + c.SPAN); assert.equal(c.st.style.getPropertyValue('--lp'), '1.0000', 'al final del recorrido el logo ha pasado')
  await new Promise(r => c.w.requestAnimationFrame(() => c.w.requestAnimationFrame(() => r())))
  assert(c.w.document.documentElement.classList.contains('cine-lista'), 'la inercia se activa tras el primer fotograma')
  c.w.close()
  const q = await cine('es/', { reducido: true })
  assert(!q.w.document.documentElement.classList.contains('cine') && !q.st.classList.contains('logo-anim'), 'con movimiento reducido no hay animación')
  assert.equal(q.hero.style.getPropertyValue('--hp'), '')
  q.w.close()
}
// Escenas de scroll del resto de la web (escenas.js): el scroll elige pestaña, diapositiva o hito; con movimiento reducido o pantalla baja no se anima.
const escenasJs = readFileSync(join(root, 'assets/escenas.js'), 'utf8')
async function escenas(route, { reducido = false, baja = true } = {}) {
  const dom = new JSDOM(readFileSync(join(root, 'dist', route, 'index.html'), 'utf8'), { url: origin + '/' + route, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window, els = [...w.document.querySelectorAll('[data-escena]')], altos = new Map(els.map(e => [e, e.dataset.escena === 'linea' ? 1500 : 3600]))
  let y = 0
  Object.defineProperty(w, 'scrollY', { get: () => y, configurable: true })
  const tops = new Map(els.map(e => [e, 0]))
  els.forEach(e => { e.getBoundingClientRect = () => ({ top: tops.get(e), height: altos.get(e) }) })
  w.matchMedia = q => ({ matches: /reduce/.test(q) ? reducido : baja })
  // site.js no se carga aquí: se imita su showWalk al pulsar una pestaña.
  w.document.querySelectorAll('.walkthrough-tabs [role=tab]').forEach((t, i, todas) => t.addEventListener('click', () => todas.forEach((x, k) => x.setAttribute('aria-selected', String(k === i)))))
  w.eval(escenasJs)
  const ir = async (e, p) => { tops.set(e, e.dataset.escena === 'linea' ? w.innerHeight * 0.62 - p * altos.get(e) : -p * (altos.get(e) - w.innerHeight)); w.dispatchEvent(new w.Event('scroll')); await new Promise(r => w.requestAnimationFrame(() => r())) }
  return { w, els, ir }
}
{
  const c = await escenas('es/como-funciona/'), e = c.els[0], tabs = [...e.querySelectorAll('[role=tab]')]
  assert(e.classList.contains('escena-anim'))
  for (const [p, i] of [[0, 0], [0.19, 0], [0.21, 1], [0.5, 2], [0.79, 3], [0.81, 4], [1, 4]]) {
    await c.ir(e, p)
    assert.deepEqual(tabs.map(t => t.getAttribute('aria-selected')), tabs.map((_, k) => String(k === i)), `cómo funciona, scroll ${p}: pestaña ${i}`)
  }
  assert(Math.abs(parseFloat(e.style.getPropertyValue('--p')) - 1) < 0.001)
  c.w.close()

  const d = await escenas('es/dispositivos/'), de = d.els[0], sl = [...de.querySelectorAll('[data-slide]')], pasos = [...de.querySelectorAll('.esc-paso')]
  for (const [p, i] of [[0, 0], [0.24, 0], [0.26, 1], [0.5, 1], [0.76, 2], [1, 2]]) {
    await d.ir(de, p)
    assert.deepEqual(pasos.map(x => x.classList.contains('on')), pasos.map((_, k) => k === i), `dispositivos, scroll ${p}: paso ${i}`)
    sl.forEach((s, k) => {
      const dist = k - p * (sl.length - 1)
      assert(Math.abs(parseFloat(s.style.getPropertyValue('--d')) - dist) < 0.002, `dispositivos, scroll ${p}: --d de la diapositiva ${k}`)
      assert(Math.abs(parseFloat(s.style.getPropertyValue('--ad')) - Math.min(1, Math.abs(dist))) < 0.002)
    })
  }
  d.w.close()

  const t = await escenas('es/temas/'), te = t.els[0], pts = [...te.querySelectorAll('.esc-puntos i')]
  for (const p of [0, 0.37, 0.5, 1]) {
    await t.ir(te, p)
    const i = Math.round(p * (pts.length - 1))
    assert.deepEqual(pts.map(x => x.classList.contains('on')), pts.map((_, k) => k === i), `temas, scroll ${p}: punto ${i}`)
  }
  t.w.close()

  const u = await escenas('es/actualizaciones/'), ue = u.els[0], hitos = [...ue.querySelectorAll(':scope > li')]
  await u.ir(ue, 0); assert.equal(hitos.filter(h => h.classList.contains('ya')).length, 0, 'actualizaciones: al principio no hay hitos encendidos')
  await u.ir(ue, 0.5); const medio = hitos.filter(h => h.classList.contains('ya')).length
  assert(medio > 0 && medio < hitos.length, 'actualizaciones: a mitad hay hitos encendidos y apagados')
  assert(hitos.slice(0, medio).every(h => h.classList.contains('ya')), 'actualizaciones: se encienden en orden')
  await u.ir(ue, 1); assert.equal(hitos.filter(h => h.classList.contains('ya')).length, hitos.length, 'actualizaciones: al final están todos')
  u.w.close()

  // Movimiento reducido y pantallas bajas: nada de sticky ni animación; la página queda como siempre.
  for (const ruta of ['es/como-funciona/', 'es/dispositivos/', 'es/temas/', 'es/actualizaciones/']) {
    const q = await escenas(ruta, { reducido: true })
    assert(q.els.every(x => !x.classList.contains('escena-anim') && x.style.getPropertyValue('--p') === ''), ruta + ': con movimiento reducido no hay animación')
    q.w.close()
  }
  const bajo = await escenas('es/temas/', { baja: true }), bajoB = await escenas('es/dispositivos/', { baja: false })
  assert(!bajoB.els[0].classList.contains('escena-anim'), 'en pantalla baja las escenas con sticky no se activan')
  bajo.w.close(); bajoB.w.close()
  const css = readFileSync(join(root, 'assets/espacio.css'), 'utf8').split('Escenas de scroll ·')[1]
  for (const hex of css.match(/#[0-9a-f]{6}\b/gi) || []) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b)
    if (max - min < 0.12) continue
    const h = max === r ? ((g - b) / (max - min) + 6) % 6 * 60 : max === g ? ((b - r) / (max - min) + 2) * 60 : ((r - g) / (max - min) + 4) * 60
    assert(h < 250 || h > 320, 'sin morado en las escenas: ' + hex)
  }
}
const connectors = await client('es/conectores/')
connectors.document.querySelector('[data-connect-filter=creative]').click()
assert.equal(connectors.document.querySelectorAll('[data-connect-category]:not([hidden])').length, 1)
assert(connectors.document.querySelector('[data-connect-category=creative]').textContent.includes('PixelLab'))
connectors.document.querySelector('[data-connect-filter=all]').click()
assert.equal(connectors.document.querySelectorAll('[data-connect-category]:not([hidden])').length, CONEXIONES.length)
assert.equal(connectors.fetches, 0)
connectors.document.querySelector('[data-composio-search]').value = 'zendesk'
connectors.document.querySelector('[data-composio-search]').dispatchEvent(new connectors.w.Event('input'))
assert(connectors.document.querySelector('[data-composio-grid]').textContent.toLowerCase().includes('zendesk'))
assert.equal(connectors.fetches, 0)
connectors.w.close()
const guides = await client('es/guias/')
assert.equal(guides.document.querySelectorAll('[data-service-guide]:not([hidden])').length, 1)
assert.equal(guides.document.querySelector('[data-service-guide]:not([hidden])').id, 'deepwiki')
const select = guides.document.querySelector('[data-guide-service]')
for (const [id] of CONFIG_GUIAS) {
  select.value = id
  select.dispatchEvent(new guides.w.Event('change'))
  assert.equal(guides.document.querySelectorAll('[data-service-guide]:not([hidden])').length, 1)
  assert.equal(guides.document.querySelector('[data-service-guide]:not([hidden])').id, id)
  assert.equal(guides.w.location.hash, '#' + id)
  assert([...guides.document.querySelectorAll('.lang a')].every(a => a.hash === '#' + id))
}
assert.equal(guides.fetches, 0)
guides.w.close()
const agents = await client('es/agentes/')
agents.document.querySelector('[data-agent-filter=local]').click()
assert.equal(agents.document.querySelectorAll('[data-agent-category]:not([hidden])').length, 2)
agents.document.querySelector('[data-agent-filter=all]').click()
const search = agents.document.querySelector('[data-agent-search]')
search.value = 'codex'; search.dispatchEvent(new agents.w.Event('input'))
assert.equal(agents.document.querySelectorAll('[data-agent-category]:not([hidden])').length, 1)
agents.w.close()
const themes = await client('es/temas/')
themes.document.querySelector('[data-theme-filter=city]').click()
assert.equal(themes.document.querySelectorAll('[data-theme-category]:not([hidden])').length, 7)
themes.document.querySelector('[data-theme-filter=office]').click()
assert.equal(themes.document.querySelectorAll('[data-theme-category]:not([hidden])').length, 2)
themes.w.close()
const walk = await client('es/como-funciona/')
assert.equal(walk.document.querySelectorAll('.walkthrough-panels article:not([hidden])').length, 1)
walk.document.querySelector('[data-walk-next]').click()
assert.equal(walk.document.querySelector('#walk-panel-1').hidden, false)
walk.document.querySelector('#walk-tab-1').dispatchEvent(new walk.w.KeyboardEvent('keydown', { key: 'End', bubbles: true }))
assert.equal(walk.document.querySelector('#walk-panel-4').hidden, false)
assert.equal(walk.document.querySelector('[data-walk-next]').disabled, true)
walk.w.close()
const themeSource = readFileSync(join(CODIGO, 'src/renderer/src/lib/theme.ts'), 'utf8')
// Solo los temas con miniatura propia en la app (Amatista, «liquido», es un color más y aún no tiene captura).
const sourceThemeIds = [...themeSource.matchAll(/\bid: '([^']+)'/g)].map(m => m[1]).filter(id => existsSync(join(CODIGO, 'src/renderer/src/assets/temas', id + '.webp')))
assert.deepEqual(visual.themes.map(t => t.id).sort(), sourceThemeIds.sort(), 'galería completa respecto al selector real')
for (const theme of visual.themes) {
  assert(readFileSync(join(root, 'assets/galeria', theme.id + '.webp')).equals(readFileSync(join(CODIGO, 'src/renderer/src/assets/temas', theme.id + '.webp'))), 'miniatura original: ' + theme.id)
  for (const lang of IDIOMAS) assert(theme.text[lang.code].name && theme.text[lang.code].hint)
}
const catalogSource = readFileSync(join(CODIGO, 'src/main/catalog.ts'), 'utf8')
for (const [name] of CONEXIONES) assert(catalogSource.includes("title: '" + name + "'"), 'servicio real en el catálogo: ' + name)
for (const output of ['dist', 'preview']) {
  for (const name of ['privacidad', 'terminos']) {
    const html = readFileSync(join(root, output, name, 'index.html'), 'utf8')
    const legal = new JSDOM(html).window.document
    assert(!html.includes('{{'), 'marca legal renderizada')
    assert(legal.querySelector('.legal-top .brand'))
    assert(legal.querySelector('#en[lang=en]'))
    assert.equal(legal.querySelector('link[rel=canonical]').href, origin + '/' + name + '/')
    assert.equal(legal.querySelectorAll('.legal-footer a').length, 3)
  }
}
assert(!readFileSync(join(root, 'assets/site.css'), 'utf8').includes('{{'))
console.log(`Comprobadas ${checked} páginas: rutas, idiomas, anclas, descargas sin red, recomendación de sistema, navegación por teclado y el relato de la portada según el scroll.`)
