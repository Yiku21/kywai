// Prueba de punta a punta de la extensión de kywai para el navegador (extension-navegador/): la carga en Chromium con
// servidores de mentira (la cuenta, el espacio y una página de prueba) y comprueba vincular, el interruptor, los sitios
// permitidos, leer, clic, escribir, contraseñas y tarjetas, capturas, «Parar», tomar el control y desvincular.
// Se corre con: npm i --no-save playwright@1.63.0 && node scripts/e2e/extension-navegador.e2e.mjs
// (la extensión de prueba es una copia con las direcciones de kywai cambiadas por las del servidor de mentira).
import { chromium } from 'playwright'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'extension-navegador')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kywai-ext-'))
const EXT = path.join(TMP, 'ext')
fs.cpSync(SRC, EXT, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond ? 'OK ' : 'FALLO', name, extra]); console.log((cond ? 'OK   ' : 'FALLO'), name, cond ? '' : extra) }

;(async () => {
  // ---- servidores de mentira ----
  let polls = 0, queue = [], waiters = [], replies = {}, pairedBody = null, pollBodies = []
  const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)) }
  const body = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b ? JSON.parse(b) : {})) })
  let estado = 0
  const api = http.createServer(async (req, res) => {
    const u = req.url
    if (u === '/api/conectar') { const b = await body(req); return send(res, 200, { code: 'ABCD-2345', secret: 's'.repeat(43), url: `http://127.0.0.1:${api.address().port}/conectar?c=ABCD-2345`, expiresIn: 600, interval: 2, _b: b }) }
    if (u.startsWith('/conectar')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<h1>Confirmar</h1>') }
    if (u === '/api/conectar/estado') { estado++; return send(res, 200, estado < 2 ? { status: 'pending' } : { status: 'ready', origin: `http://127.0.0.1:${api.address().port}`, serverName: 'kywai Cloud', pass: 'p'.repeat(43) }) }
    if (u === '/api/mobile/v1/pair') { pairedBody = await body(req); return send(res, 200, { accessToken: 'abc.def', deviceId: 'dev1', expiresAt: 'x' }) }
    if (u === '/api/mobile/v1/bridge/poll') {
      const b = await body(req); pollBodies.push(b); polls++
      if (queue.length) return send(res, 200, { job: queue.shift() })
      const t = setTimeout(() => { waiters = waiters.filter((w) => w !== w1); send(res, 200, { job: null }) }, 5000)
      const w1 = (job) => { clearTimeout(t); send(res, 200, { job }) }
      waiters.push(w1); return
    }
    if (u.startsWith('/api/mobile/v1/bridge/reply/')) { const id = u.split('/').pop(); const b = await body(req); (replies[id] ||= []).push(b); return send(res, 200, { ok: true }) }
    if (u === '/api/mobile/v1/device/revoke') { return send(res, 200, { revoked: true }) }
    res.writeHead(404); res.end()
  })
  await new Promise((r) => api.listen(0, '127.0.0.1', r))
  const API = `http://127.0.0.1:${api.address().port}`
  const pageSrv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end(`<!doctype html><title>Pagina de prueba</title><body><h1>Hola</h1>
      <p>Texto <b>visible</b> de la pagina.</p>
      <form id=f onsubmit="document.getElementById('out').textContent='ENVIADO:'+document.getElementById('q').value;return false">
        <input id=q name=q placeholder="Buscar"><input type=password id=pw name=pw placeholder="Clave">
        <input name=card_number placeholder="Tarjeta"><button type=submit>Enviar</button></form>
      <button id=b onclick="document.getElementById('out').textContent='CLIC'">Pulsar</button>
      <select id=s><option>uno</option><option>dos</option></select>
      <div id=out></div><div style="height:3000px"></div></body>`)
  })
  await new Promise((r) => pageSrv.listen(0, '127.0.0.1', r))
  const PAGE = `http://127.0.0.1:${pageSrv.address().port}/`

  // ---- extensión de prueba: apunta al servidor de mentira ----
  let bg = fs.readFileSync(path.join(EXT, 'background.js'), 'utf8')
  bg = bg.replace("const PORTAL = 'https://cuenta.kywai.app'", `const PORTAL = '${API}'`).replace('/^https:\\/\\/[a-z0-9-]+\\.nube\\.kywai\\.app$/', '/^http:\\/\\/127\\.0\\.0\\.1:\\d+$/')
  fs.writeFileSync(path.join(EXT, 'background.js'), bg)
  const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'))
  mf.host_permissions.push('http://127.0.0.1/*', '<all_urls>')
  fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf))
  ok('el parche de prueba se aplicó', bg.includes(API))

  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'perfil'), { channel: 'chromium', headless: true, args: ['--lang=es-ES', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] })
  let sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker', { timeout: 15000 }))
  const id = sw.url().split('/')[2]
  ok('la extensión carga y tiene su ventana', !!id, sw.url())

  // ---- vincular desde la ventana ----
  const popup = await ctx.newPage()
  await popup.goto(`chrome-extension://${id}/popup.html`)
  await popup.waitForSelector('button.green')
  ok('sin vincular muestra «Vincular con mi cuenta»', /Vincular|Link to/.test(await popup.textContent('main')))
  await popup.screenshot({ path: path.join(TMP, 'popup-1-sin-vincular.png') })
  await popup.click('button.green')
  await popup.waitForSelector('.code')
  ok('muestra el código ABCD-2345', (await popup.textContent('.code')) === 'ABCD-2345')
  await popup.screenshot({ path: path.join(TMP, 'popup-2-codigo.png') })
  await popup.waitForSelector('.switch', { timeout: 20000 })
  ok('vinculada: usó el pase y pidió llave kind=browser', pairedBody && pairedBody.kind === 'browser' && pairedBody.pass.length === 43, JSON.stringify(pairedBody))
  const st = await sw.evaluate(() => chrome.storage.local.get(null))
  ok('guardó su llave; apagada y sin sitios de serie', !!st.conn && st.enabled === false && st.sites.length === 0, JSON.stringify(st))
  await new Promise((r) => setTimeout(r, 500))
  ok('apagada: avisa al espacio con browser:false', pollBodies.length > 0 && pollBodies.every((b) => b.browser === false), JSON.stringify(pollBodies))
  await popup.screenshot({ path: path.join(TMP, 'popup-3-vinculada.png') })

  // ---- interruptor y sitios ----
  async function runJob(name, args, agent = 'Claude', runId = 'run1') {
    const jid = 'job' + Math.random().toString(36).slice(2, 10)
    const job = { id: jid, kind: 'browser', call: JSON.stringify({ name, args, agentName: agent, runId }) }
    const w = waiters.shift()
    if (w) w(job); else queue.push(job)
    const start = Date.now()
    while (Date.now() - start < 20000) {
      const r = replies[jid]
      if (r && r.some((x) => x.done)) { const line = r.filter((x) => x.chunk).map((x) => x.chunk).join(''); return JSON.parse(line.trim()) }
      await new Promise((r) => setTimeout(r, 100))
    }
    throw new Error('sin respuesta a ' + name)
  }
  const page = await ctx.newPage()
  await page.goto(PAGE)

  // Apagada: el espacio no debería ni ofrecer herramientas, y si llega un trabajo, falla.
  let r = await runJob('mi_navegador_leer', {})
  ok('apagada: rechaza el trabajo', /apagado/.test(r.error || ''), JSON.stringify(r).slice(0, 200))

  await popup.click('.switch input')
  await new Promise((r) => setTimeout(r, 800))
  r = await runJob('mi_navegador_pestanas', {})
  ok('encendida pero sin sitios: no ve ninguna pestaña', /No hay ninguna pestaña abierta en un sitio permitido/.test(r.result || '') && !/Pagina de prueba/.test(r.result), JSON.stringify(r).slice(0, 300))
  r = await runJob('mi_navegador_leer', {})
  ok('sin permiso del sitio: no lee', /no está permitido/.test(r.error || ''), JSON.stringify(r).slice(0, 200))
  ok('el espacio supo que está encendida', pollBodies.some((b) => b.browser === true))

  await sw.evaluate(() => chrome.storage.local.set({ sites: ['127.0.0.1'] }))
  await page.bringToFront()
  r = await runJob('mi_navegador_pestanas', {})
  ok('con el sitio permitido ve la pestaña', /Pagina de prueba/.test(r.result || ''), JSON.stringify(r).slice(0, 300))
  const tabId = (r.result.match(/^(\d+) · Pagina/m) || [])[1]
  r = await runJob('mi_navegador_leer', { pestana: Number(tabId) })
  const txt = r.result || ''
  ok('lee texto y elementos', /Texto visible/.test(txt) && /e\d+: botón «Pulsar»/.test(txt), txt.slice(0, 400))
  ok('los campos de contraseña y tarjeta salen marcados y sin valor', (txt.match(/contraseña o dato privado/g) || []).length === 2)
    const ref = (name) => (txt.match(new RegExp(`(e\\d+): [^\\n]*${name}`)) || [])[1]
  const rq = ref('Buscar'), rpw = ref('contraseña'), rb = ref('Pulsar'), rs = ref('lista'), rsend = ref('Enviar'), rcard = (txt.match(/(e\d+): campo \[contraseña/) || [])[1]

  r = await runJob('mi_navegador_describir', { ref: rq })
  ok('describir da etiqueta y url sin tocar', /Buscar/.test(r.result) && JSON.parse(r.result).url.startsWith('http://127.0.0.1'), r.result || r.error)
  r = await runJob('mi_navegador_describir', { ref: rpw })
  ok('describir una contraseña se niega', /contraseña|tarjeta/i.test(r.error || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_escribir', { ref: rpw, texto: 'secreto' })
  ok('escribir en contraseña se niega', /contraseña/i.test(r.error || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_escribir', { ref: rcard, texto: '4111' })
  ok('escribir en tarjeta (por nombre) se niega', /tarjeta/i.test(r.error || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_escribir', { ref: rq, texto: 'kywai rocks', enviar: true })
  ok('escribe y envía con Intro', /Escrito en/.test(r.result || '') , JSON.stringify(r).slice(0, 300))
  ok('la página recibió el texto y el envío', (await page.textContent('#out')) === 'ENVIADO:kywai rocks', await page.textContent('#out'))
  ok('el valor de la contraseña sigue vacío', (await page.inputValue('#pw')) === '')
  r = await runJob('mi_navegador_clic', { ref: rb })
  ok('clic funciona', /Clic hecho/.test(r.result || '') && (await page.textContent('#out')) === 'CLIC', JSON.stringify(r).slice(0, 200))
  r = await runJob('mi_navegador_leer', {})
  const t2 = r.result
  r = await runJob('mi_navegador_escribir', { ref: (t2.match(/(e\d+): lista/) || [])[1], texto: 'dos' })
  ok('elige en una lista', /Escrito en/.test(r.result || '') && (await page.inputValue('#s')) === 'dos', JSON.stringify(r).slice(0, 200))
  r = await runJob('mi_navegador_desplazar', { direccion: 'abajo' })
  ok('desplaza', /Desplazado: [1-9]/.test(r.result || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_tecla', { tecla: 'Tab' })
  ok('tecla Tab', /pulsada/.test(r.result || ''), JSON.stringify(r).slice(0, 200))
  await page.screenshot({ path: path.join(TMP, 'pagina-con-aviso.png') })
  r = await runJob('mi_navegador_captura', {})
  ok('captura devuelve una imagen PNG', r.result && r.result.image && r.result.image.mimeType === 'image/png' && r.result.image.data.length > 1000, JSON.stringify(r).slice(0, 120))

  // navegación a un sitio no permitido
  r = await runJob('mi_navegador_ir', { url: 'https://example.com/' })
  ok('ir a un sitio no permitido se niega', /no está permitido/.test(r.error || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_ir', { url: 'chrome://settings' })
  ok('ir a chrome:// se niega', /http o https/.test(r.error || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_ir', { url: PAGE + '?otra', nueva: true })
  ok('ir a un sitio permitido abre pestaña nueva', /Pagina de prueba/.test(r.result || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_atras', {})
  ok('atrás sin historial no rompe', !!(r.result || r.error))

  // herramienta inexistente
  r = await runJob('mi_navegador_ejecutar', { codigo: 'alert(1)' })
  ok('no existe herramienta para ejecutar código', /no existe/.test(r.error || ''), JSON.stringify(r))

  // Parar
  r = await runJob('mi_navegador_leer', {}, 'Codex', 'run2')
  ok('otro agente puede leer', !!r.result)
  await sw.evaluate(() => { stopRun('run2', 'Codex') })
  r = await runJob('mi_navegador_leer', {}, 'Codex', 'run2')
  ok('tras «Parar» la ejecución no puede seguir', /Parar/.test(r.error || ''), JSON.stringify(r))
  r = await runJob('mi_navegador_leer', {}, 'Claude', 'run1')
  ok('«Parar» solo corta esa ejecución', !!r.result)

  // Tomar el control: un evento real del usuario durante el trabajo del agente
  r = await runJob('mi_navegador_leer', {})
  const t3 = r.result; const rb3 = (t3.match(/(e\d+): botón «Pulsar»/) || [])[1]
  const work = ctx.pages().find((p) => p.url().includes('?otra'))
  await work.bringToFront()
  await work.mouse.click(30, 30)
  r = await runJob('mi_navegador_clic', { ref: rb3 })
  ok('si la persona toca la página, el agente espera', /tiene el control/.test(r.error || ''), JSON.stringify(r).slice(0, 200))
  await work.screenshot({ path: path.join(TMP, 'pagina-tienes-el-control.png') })

  // desvincular
  await popup.bringToFront()
  await popup.reload()
  await popup.waitForSelector('.switch')
  await popup.screenshot({ path: path.join(TMP, 'popup-4-sitios.png') })
  const unlinkBtn = popup.locator('button.ghost').last()
  await unlinkBtn.click(); await unlinkBtn.click()
  await popup.waitForSelector('button.green', { timeout: 10000 })
  const after = await sw.evaluate(() => chrome.storage.local.get(null))
  ok('desvincular borra la llave y los sitios', !after.conn && after.sites.length === 0 && after.enabled === false, JSON.stringify(after))

  await ctx.close(); api.close(); pageSrv.close(); fs.rmSync(TMP, { recursive: true, force: true })
  const bad = results.filter((x) => x[0] !== 'OK ')
  console.log('\nRESUMEN:', results.length - bad.length, 'bien,', bad.length, 'fallos')
  process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.error('ERROR', e); process.exit(2) })
