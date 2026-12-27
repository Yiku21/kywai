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
import { REDISENO } from './rediseno.mjs'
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
      // Las 6 páginas rediseñadas (rediseno.mjs) tienen sus propias pruebas; las de abajo son de las páginas con plantilla.html.
      const nueva = REDISENO.includes(page.id)
      if (nueva) {
        assert(document.querySelector('header.top .btn-acceder'), route + ': cabecera con «Mi kywai»')
        assert(document.querySelector('script[src*="rediseno/comun.js"]'), route + ': fondo y escenas de las páginas nuevas')
        assert(document.getElementById('ui-textos'), route + ': textos de la interfaz')
        if (page.id === 'inicio') assert(document.getElementById('demo') && document.getElementById('relevo'), route + ': demo y relevo en la portada')
        if (page.id === 'funciones') assert.equal(['equipo', 'asistente', 'rutinas', 'proyecto', 'herramientas', 'control'].filter(id => document.getElementById(id)).length, 6, route + ': 6 capítulos')
        if (page.id === 'precios') assert.equal(document.querySelectorAll('.planes .plan').length, 4, route + ': 4 planes')
        if (page.id === 'actualizaciones') assert(JSON.parse(document.getElementById('dias').textContent).length > 0, route + ': días de cambios reales')
        if (page.id === 'descargas') {
          const dl = [...document.querySelectorAll('[data-artifact]')]
          assert.equal(dl.length, 6, route + ': 6 descargas')
          for (const a of dl) assert(a.href.startsWith('https://github.com/Yiku21/kywai/releases/download/'), route + ': descarga de la Release ' + a.href)
        }
      }
      if (!nueva && page.id === 'inicio') {
        // Portada de un solo mensaje (portada.mjs): titular de la cuña, 3 dolores, 3 pasos, comparativas, 4 preguntas y «Y además».
        assert.equal(document.querySelectorAll('h1').length, 1, route + ': un solo H1')
        assert.equal(document.querySelectorAll('#problema .cuna-dolores li').length, 3, route + ': 3 dolores')
        assert.equal(document.querySelectorAll('#como-funciona .cuna-lista li').length, 3, route + ': 3 pasos')
        assert.equal(document.querySelectorAll('.cuna-compara a').length, 4, route + ': enlaces de comparación')
        assert.equal(document.querySelectorAll('.obj-list article').length, 4, route + ': 4 preguntas')
        assert(document.querySelectorAll('#ademas .cuna-ademas-lista li').length >= 6, route + ': «Y además»')
        // Nada de «simulados» en lo primero que se ve (hero, dolor y pasos).
        const arriba = ['.hero-cuna', '#problema', '#como-funciona'].map(q => document.querySelector(q)?.textContent || '').join(' ')
        assert(!/simulad|simulated|simulé|模拟|सिम्युलेट/i.test(arriba), route + ': sin «simulados» arriba')
        assert(!document.getElementById('relato') && !document.getElementById('logo-stage'), route + ': el relato y el logo ya no están en la portada')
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
      if (!nueva && page.id === 'actualizaciones') {
        const l = document.querySelector('.upd-milestones[data-escena=linea]')
        assert(l && l.querySelectorAll(':scope > li').length >= 3, route + ': línea del tiempo con hitos')
      }
      if (document.querySelector('[data-escena]')) assert(document.querySelector('script[src*="escenas.js"]'), route + ': script de las escenas')
      if (!nueva && page.id === 'funciones') {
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
      if (nueva) {} else if (page.id === 'descargas') {
        assert.equal(document.querySelectorAll('[data-artifact]').length, 1)
        // Los cinco instaladores de escritorio, de la Release fija «kywai-2»; Android, de la última Release.
        assert.equal(document.querySelectorAll('[data-artifact2]').length, 5)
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
      if (!nueva && page.id === 'precios') {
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
// Descargas, portada y actualizaciones son páginas rediseñadas (rediseno.mjs): no usan site.js, cine.js ni escenas.js.
// Sus descargas se comprueban arriba (enlaces de la Release); el tema oscuro y el fondo los ponen ellas mismas.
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


  // Movimiento reducido y pantallas bajas: nada de sticky ni animación; la página queda como siempre.
  for (const ruta of ['es/como-funciona/', 'es/dispositivos/']) {
    const q = await escenas(ruta, { reducido: true })
    assert(q.els.every(x => !x.classList.contains('escena-anim') && x.style.getPropertyValue('--p') === ''), ruta + ': con movimiento reducido no hay animación')
    q.w.close()
  }
  const bajo = await escenas('es/como-funciona/', { baja: true }), bajoB = await escenas('es/dispositivos/', { baja: false })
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
const walk = await client('es/como-funciona/')
assert.equal(walk.document.querySelectorAll('.walkthrough-panels article:not([hidden])').length, 1)
walk.document.querySelector('[data-walk-next]').click()
assert.equal(walk.document.querySelector('#walk-panel-1').hidden, false)
walk.document.querySelector('#walk-tab-1').dispatchEvent(new walk.w.KeyboardEvent('keydown', { key: 'End', bubbles: true }))
assert.equal(walk.document.querySelector('#walk-panel-4').hidden, false)
assert.equal(walk.document.querySelector('[data-walk-next]').disabled, true)
walk.w.close()
// Sin galería de temas desde kywai 2.0 (la app ya no tiene temas, 7 dic 2026).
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
console.log(`Comprobadas ${checked} páginas: rutas, idiomas, anclas, descargas sin red, recomendación de sistema, navegación por teclado y la portada de un solo mensaje.`)
