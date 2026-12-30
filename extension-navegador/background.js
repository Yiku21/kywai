// kywai para el navegador: segundo plano. Hace tres cosas:
//   1. Vincular con la cuenta kywai como `gh auth login`: pide un código a cuenta.kywai.app, la persona lo confirma allí
//      (la contraseña nunca se escribe aquí) y el espacio le da a esta extensión su propia llave de dispositivo
//      (tipo «browser»: solo sirve para el puente del navegador).
//   2. Preguntar a su espacio cada pocos segundos si hay trabajo (la conexión sale siempre de aquí; no se abre nada).
//   3. Hacer ese trabajo en las pestañas de los sitios que la persona permitió, con el interruptor general encendido.
//   4. Recoger la vuelta de un inicio de sesión del OmniRoute de tu espacio (OpenAI Codex, xAI, Devin vuelven a
//      http://localhost:1455/…): solo cuando el espacio lo pide, solo esa dirección y con el mismo «state».
// Qué NO hace: leer contraseñas, ejecutar código en la página, ver cookies o tocar sitios no permitidos.
importScripts('lib/rules.js', 'lib/i18n.js')

const R = self.kywaiRules
const I = self.kywaiI18n
const PORTAL = 'https://cuenta.kywai.app'
const ALIVE_MS = 15000
const NAV_TIMEOUT_MS = 12000
const MAX_CALL = 64 * 1024
const TOOLS = ['mi_navegador_manos', 'mi_navegador_pestanas', 'mi_navegador_describir', 'mi_navegador_leer', 'mi_navegador_captura', 'mi_navegador_ir', 'mi_navegador_atras', 'mi_navegador_desplazar', 'mi_navegador_clic', 'mi_navegador_escribir', 'mi_navegador_tecla']

const lang = () => I.lang(chrome.i18n.getUILanguage())
const T = (key, vars) => I.t(key, lang(), vars)

// ---- estado guardado ----
async function load() {
  const s = await chrome.storage.local.get({ conn: null, enabled: false, sites: [], pairing: null, status: 'idle' })
  return s
}
const save = (patch) => chrome.storage.local.set(patch)

let loopRunning = false
let pairingRun = 0

chrome.runtime.onInstalled.addListener(() => void ensureLoop())
chrome.runtime.onStartup.addListener(() => void ensureLoop())
chrome.alarms.create('kywai-vivo', { periodInMinutes: 1 })
chrome.alarms.onAlarm.addListener(() => void ensureLoop())

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || typeof msg !== 'object') return
  if (msg.type === 'kywai-stop' && sender.tab) {
    stopRun(msg.runId, msg.who)
    return
  }
  // El resto de mensajes solo valen si vienen de una página de la propia extensión (su ventana), nunca de una página web.
  if (sender.id !== chrome.runtime.id || typeof sender.url !== 'string' || !sender.url.startsWith(chrome.runtime.getURL(''))) return
  if (msg.type === 'pair-start') {
    void startPairing().then(
      () => reply({ ok: true }),
      async () => {
        // Sin red o con una respuesta rara: se dice en la ventana en vez de quedarse esperando.
        await save({ pairing: null, status: 'pair_failed' })
        reply({ ok: false })
      }
    )
    return true
  }
  if (msg.type === 'pair-cancel') {
    pairingRun++
    void save({ pairing: null, status: 'idle' }).then(() => reply({ ok: true }))
    return true
  }
  if (msg.type === 'unlink') {
    void unlink().then(() => reply({ ok: true }))
    return true
  }
  if (msg.type === 'wake') {
    void ensureLoop()
    reply({ ok: true })
  }
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.enabled || changes.conn)) void ensureLoop()
})

// ---- vincular ----
async function startPairing() {
  const run = ++pairingRun
  const platform = (await chrome.runtime.getPlatformInfo()).os
  const start = await fetch(PORTAL + '/api/conectar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Chrome / Edge · ' + { win: 'Windows', mac: 'Mac', linux: 'Linux', cros: 'ChromeOS' }[platform || ''] || 'PC', kind: 'navegador' })
  })
  if (!start.ok) {
    await save({ status: 'pair_failed', pairing: null })
    throw new Error('start ' + start.status)
  }
  const p = await start.json()
  if (typeof p.code !== 'string' || typeof p.secret !== 'string' || typeof p.url !== 'string' || !p.url.startsWith(PORTAL + '/')) throw new Error('respuesta no válida')
  await save({ pairing: { code: p.code, url: p.url, until: Date.now() + (Number(p.expiresIn) || 600) * 1000 }, status: 'pairing' })
  await chrome.tabs.create({ url: p.url })
  const interval = Math.max(2, Math.min(10, Number(p.interval) || 3)) * 1000
  while (run === pairingRun) {
    await new Promise((r) => setTimeout(r, interval))
    if (run !== pairingRun) return
    const st = await load()
    if (!st.pairing || Date.now() > st.pairing.until) break
    let res
    try {
      res = await fetch(PORTAL + '/api/conectar/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: p.secret }) })
    } catch (e) {
      continue
    }
    if (res.status === 410) break
    if (!res.ok) continue
    const j = await res.json()
    if (j.status === 'denied') break
    if (j.status !== 'ready') continue
    if (typeof j.origin !== 'string' || !/^https:\/\/[a-z0-9-]+\.nube\.kywai\.app$/.test(j.origin) || typeof j.pass !== 'string') break
    const pair = await fetch(j.origin + '/api/mobile/v1/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pass: j.pass, deviceName: 'Chrome / Edge', kind: 'browser', platform })
    })
    if (!pair.ok) {
      await save({ status: 'pair_failed', pairing: null })
      return
    }
    const t = await pair.json()
    if (typeof t.accessToken !== 'string') break
    await save({ conn: { origin: j.origin, token: t.accessToken, deviceId: t.deviceId || '' }, pairing: null, status: 'online', enabled: false, sites: [] })
    void ensureLoop()
    return
  }
  if (run === pairingRun) await save({ pairing: null, status: 'pair_expired' })
}

async function unlink() {
  pairingRun++
  const { conn } = await load()
  if (conn) {
    try {
      await fetch(conn.origin + '/api/mobile/v1/device/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + conn.token, 'Content-Type': 'application/json' }, body: '{}' })
    } catch (e) {}
  }
  const { sites } = await load()
  try {
    await chrome.permissions.remove({ origins: sites.map(R.originPattern) })
  } catch (e) {}
  await save({ conn: null, enabled: false, sites: [], pairing: null, status: 'idle' })
}

// ---- consulta al espacio ----
async function ensureLoop() {
  if (loopRunning) return
  const st = await load()
  if (!st.conn) return
  loopRunning = true
  try {
    await pollLoop()
  } finally {
    loopRunning = false
  }
}

let noOAuth = false

async function pollLoop() {
  let backoff = 3000
  for (;;) {
    const st = await load()
    if (!st.conn) return
    try {
      const res = await fetch(st.conn.origin + '/api/mobile/v1/bridge/poll', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + st.conn.token, 'Content-Type': 'application/json' },
        body: JSON.stringify(noOAuth ? { browser: st.enabled === true } : { browser: st.enabled === true, oauth: true }),
        signal: AbortSignal.timeout(40000)
      })
      // Un espacio de antes no conoce «oauth»: se deja de mandar.
      if (res.status === 400 && !noOAuth) {
        noOAuth = true
        continue
      }
      if (res.status === 401 || res.status === 403) {
        // La quitaron en Mi cuenta (o este espacio ya no la conoce): se desvincula sola.
        await save({ conn: null, enabled: false, pairing: null, status: 'revoked' })
        return
      }
      if (!res.ok) throw new Error('poll ' + res.status)
      if (st.status !== 'online') await save({ status: 'online' })
      backoff = 3000
      const j = await res.json()
      if (j && j.job && j.job.kind === 'browser' && typeof j.job.id === 'string' && typeof j.job.call === 'string') void handle(st.conn, j.job)
      else if (j && j.job && j.job.kind === 'oauth' && typeof j.job.id === 'string') void handleOAuth(st.conn, j.job)
    } catch (e) {
      const cur = await load()
      if (cur.status === 'online') await save({ status: 'offline' })
      await new Promise((r) => setTimeout(r, backoff))
      backoff = Math.min(backoff * 2, 60000)
    }
  }
}

async function reply(conn, id, part) {
  try {
    const res = await fetch(conn.origin + '/api/mobile/v1/bridge/reply/' + encodeURIComponent(id), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + conn.token, 'Content-Type': 'application/json' },
      body: JSON.stringify(part),
      signal: AbortSignal.timeout(30000)
    })
    return res.status !== 410
  } catch (e) {
    return true
  }
}

async function handle(conn, job) {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(job.id)) return
  const alive = setInterval(() => void reply(conn, job.id, { alive: true }), ALIVE_MS)
  try {
    await reply(conn, job.id, { status: 200 })
    let line
    try {
      const call = job.call.length <= MAX_CALL ? JSON.parse(job.call) : null
      if (!call || typeof call !== 'object' || !TOOLS.includes(call.name)) throw new Error('Esa acción no existe en la extensión')
      const agent = typeof call.agentName === 'string' && call.agentName ? call.agentName.slice(0, 60) : 'kywai'
      const runId = typeof call.runId === 'string' && /^[\w:-]{1,80}$/.test(call.runId) ? call.runId : ''
      const args = call.args && typeof call.args === 'object' && !Array.isArray(call.args) ? call.args : {}
      line = JSON.stringify({ result: await run(call.name, args, agent, runId) })
    } catch (e) {
      line = JSON.stringify({ error: String((e && e.message) || e).slice(0, 1000) })
    }
    const part = 900 * 1024
    for (let i = 0; i < line.length; i += part) if (!(await reply(conn, job.id, { chunk: line.slice(i, i + part) }))) return
    await reply(conn, job.id, { chunk: '\n', done: true })
  } finally {
    clearInterval(alive)
  }
}

// ---- recoger la vuelta de un inicio de sesión (OmniRoute del espacio) ----
// Las mismas direcciones que src/shared/omniRouteOAuth.ts: nada más se mira.
const OAUTH_RE = /^http:\/\/(localhost|127\.0\.0\.1):(1455\/auth\/callback|56121\/callback|56122\/callback|59653\/callback)$/
const OAUTH_WAIT_MS = 10 * 60 * 1000
const oauthWaits = new Map() // id del trabajo → { redirectUri, state, done }

function oauthMatch(url) {
  if (typeof url !== 'string' || url.length > 8192) return null
  for (const [id, w] of oauthWaits) {
    if (!url.startsWith(w.redirectUri + '?')) continue
    let u
    try {
      u = new URL(url)
    } catch (e) {
      continue
    }
    if (w.state && u.searchParams.get('state') !== w.state) continue
    if (!u.searchParams.get('code') && !u.searchParams.get('error')) continue
    return { id, w, url: w.redirectUri + u.search }
  }
  return null
}

function onOAuthTab(tabId, url) {
  const m = oauthMatch(url)
  if (!m) return
  oauthWaits.delete(m.id)
  m.w.done(m.url)
  // En vez de la página de error del navegador, «Cuenta conectada».
  chrome.tabs.update(tabId, { url: chrome.runtime.getURL('conectada.html') }).catch(() => {})
}
chrome.tabs.onUpdated.addListener((tabId, info, tab) => onOAuthTab(tabId, info.url || (tab && tab.url)))

async function handleOAuth(conn, job) {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(job.id)) return
  if (typeof job.redirectUri !== 'string' || !OAUTH_RE.test(job.redirectUri) || typeof job.state !== 'string' || !/^[A-Za-z0-9._~-]{0,200}$/.test(job.state)) {
    await reply(conn, job.id, { error: 'Esta extensión no hace esa petición' })
    return
  }
  let stop = false
  const alive = setInterval(() => {
    void reply(conn, job.id, { alive: true }).then((ok) => {
      if (!ok) stop = true
    })
  }, ALIVE_MS)
  try {
    await reply(conn, job.id, { status: 200 })
    const url = await new Promise((resolve) => {
      oauthWaits.set(job.id, { redirectUri: job.redirectUri, state: job.state, done: resolve })
      const started = Date.now()
      const check = setInterval(() => {
        if (!stop && Date.now() - started < OAUTH_WAIT_MS && oauthWaits.has(job.id)) return
        clearInterval(check)
        if (oauthWaits.delete(job.id)) resolve(null)
      }, 1000)
      // Por si la pestaña ya estaba en esa dirección antes de que llegara el trabajo.
      chrome.tabs.query({}).then((tabs) => tabs.forEach((t) => onOAuthTab(t.id, t.url)), () => {})
    })
    await reply(conn, job.id, { chunk: JSON.stringify(url ? { url } : { error: stop ? 'cancelled' : 'timeout' }) + '\n', done: true })
  } finally {
    clearInterval(alive)
  }
}

// ---- hacer el trabajo ----
const stopped = new Map() // runId o agente → cuándo se paró
function stopRun(runId, who) {
  const now = Date.now()
  for (const [k, at] of stopped) if (now - at > 3600000) stopped.delete(k)
  if (runId) stopped.set('run:' + runId, now)
  else if (who) stopped.set('who:' + who, now)
}
const isStopped = (agent, runId) => (runId && stopped.has('run:' + runId)) || (!runId && stopped.has('who:' + agent))

async function allowedSites() {
  return (await load()).sites
}

function notAllowed(host) {
  return new Error(
    'El sitio ' + (host || 'de esa pestaña') + ' no está permitido en la extensión de kywai. Pídele al usuario que lo permita con el icono de la extensión (botón «Permitir este sitio») y vuelve a intentarlo. No lo intentes de otra forma.'
  )
}

async function workTabs() {
  const s = await chrome.storage.session.get({ tabs: {} })
  return s.tabs
}

/** La pestaña de la acción: la que dice el agente, la que ya usa o la activa; solo si su sitio está permitido. */
async function pickTab(args, agent) {
  const sites = await allowedSites()
  const key = agent
  const used = await workTabs()
  let tab = null
  const wanted = Number.isInteger(args.pestana) ? args.pestana : null
  if (wanted) tab = await chrome.tabs.get(wanted).catch(() => null)
  else if (used[key]) tab = await chrome.tabs.get(used[key]).catch(() => null)
  if (!tab && !wanted) {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
    tab = active || null
  }
  if (!tab || !tab.url) throw new Error('No hay ninguna pestaña que usar. Usa mi_navegador_pestanas o mi_navegador_ir con nueva=true.')
  const host = R.hostOf(tab.url)
  if (!R.siteAllowed(host, sites)) throw notAllowed(host)
  used[key] = tab.id
  await chrome.storage.session.set({ tabs: used })
  return tab
}

async function inject(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['lib/rules.js', 'content.js'] })
}

/** Una operación de content.js en la pestaña. Los errores de la página llegan como texto para el agente. */
async function page(tab, op, args, agent, runId) {
  const sites = await allowedSites()
  // Se vuelve a mirar el sitio justo antes (la pestaña pudo irse a otro con una redirección).
  const fresh = await chrome.tabs.get(tab.id)
  if (!R.siteAllowed(R.hostOf(fresh.url || ''), sites)) throw notAllowed(R.hostOf(fresh.url || ''))
  await inject(tab.id)
  const meta = { who: agent, runId, ui: { using: T('page_using', { agent: '{agent}' }), stop: T('page_stop'), held: T('page_held'), give: T('page_give'), stopped: T('page_stopped') } }
  const [out] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    // Corre en la página que haya en ese momento: si entre medias la pestaña se fue a otro sitio, aquí se ve y no se hace.
    func: async (o, a, allowed) => {
      const rules = globalThis.kywaiRules
      const host = rules ? rules.hostOf(location.href) : ''
      if (!rules || !rules.siteAllowed(host, allowed)) return { ok: false, blocked: host || '-' }
      try {
        return { ok: true, value: await globalThis.__kywaiOps[o](a) }
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) }
      }
    },
    args: [op, { ...args, ...meta }, sites]
  })
  const r = out && out.result
  if (!r) throw new Error('La página no contestó. Lee la pestaña otra vez antes de seguir.')
  if (r.blocked) throw notAllowed(r.blocked === '-' ? '' : r.blocked)
  if (!r.ok) throw new Error(r.error)
  return r.value
}

/** Espera a que la pestaña termine de cargar (mirándola cada poco: un aviso de «listo» se puede perder). */
async function waitLoaded(tabId) {
  const end = Date.now() + NAV_TIMEOUT_MS
  await new Promise((r) => setTimeout(r, 250))
  while (Date.now() < end) {
    const t = await chrome.tabs.get(tabId).catch(() => null)
    if (!t) return false
    if (t.status === 'complete') {
      await new Promise((r) => setTimeout(r, 300))
      return true
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

async function stateText(tabId) {
  const t = await chrome.tabs.get(tabId)
  const host = R.hostOf(t.url || '')
  const sites = await allowedSites()
  if (!R.siteAllowed(host, sites)) return 'La pestaña está ahora en ' + (host || 'otra página') + ', que no está permitido: no se puede leer.'
  return 'Página: ' + (t.title || '(sin título)') + '\nDirección: ' + t.url + (t.status === 'loading' ? '\n(Aún está cargando.)' : '')
}

/**
 * captureVisibleTab saca lo que se ve en la ventana, no una pestaña concreta. Para no entregar nunca otra pestaña: se
 * vigila la ventana mientras dura (si se ve otra pestaña, la pestaña se mueve o va a un sitio no permitido, aunque luego
 * vuelva) y antes y después se mira que la visible sea esta y esté en un sitio permitido. Si algo cambió, no hay imagen.
 */
async function captureOnly(tabId, sites) {
  const ok = (url) => R.siteAllowed(R.hostOf(url || ''), sites)
  const start = await chrome.tabs.get(tabId)
  const windowId = start.windowId
  let changed = false
  const onActivated = (info) => {
    if (info.windowId === windowId && info.tabId !== tabId) changed = true
  }
  const onUpdated = (id, info) => {
    if (id === tabId && info.url && !ok(info.url)) changed = true
  }
  const onGone = (id) => {
    if (id === tabId) changed = true
  }
  const onReplaced = (added, removed) => {
    if (added === tabId || removed === tabId) changed = true
  }
  chrome.tabs.onActivated.addListener(onActivated)
  chrome.tabs.onUpdated.addListener(onUpdated)
  chrome.tabs.onRemoved.addListener(onGone)
  chrome.tabs.onDetached.addListener(onGone)
  chrome.tabs.onReplaced.addListener(onReplaced)
  try {
    const shown = async () => {
      const [visible] = await chrome.tabs.query({ active: true, windowId })
      return visible && visible.id === tabId && visible.windowId === windowId && ok(visible.url) ? visible : null
    }
    const before = await shown()
    if (!before) throw new Error('La pestaña ' + tabId + ' no es la que se ve en su ventana (el usuario está en otra): no se hace la captura para no sacar otra pestaña. Vuelve a intentarlo más tarde o usa mi_navegador_leer.')
    const png = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' })
    // Estas dos preguntas a Chrome llegan después de cualquier aviso de cambio que hubiera durante la captura.
    const after = await shown()
    const now = await chrome.tabs.get(tabId).catch(() => null)
    if (changed || !after || !now || now.windowId !== windowId || !ok(now.url) || typeof png !== 'string') {
      throw new Error('Mientras se hacía la captura se vio otra pestaña o la página cambió de sitio: no se entrega para no enseñar nada que no esté permitido. Vuelve a intentarlo.')
    }
    return { png, url: now.url }
  } finally {
    chrome.tabs.onActivated.removeListener(onActivated)
    chrome.tabs.onUpdated.removeListener(onUpdated)
    chrome.tabs.onRemoved.removeListener(onGone)
    chrome.tabs.onDetached.removeListener(onGone)
    chrome.tabs.onReplaced.removeListener(onReplaced)
  }
}

async function run(name, args, agent, runId) {
  const st = await load()
  if (!st.enabled) throw new Error('El usuario tiene apagado «Dejar que los agentes usen este navegador» en la extensión de kywai. No lo intentes de otra forma y dilo en tu respuesta.')
  if (isStopped(agent, runId)) throw new Error('El usuario pulsó «Parar» y cortó el uso de su navegador. No sigas usándolo, no lo intentes de otra forma y dilo en tu respuesta.')

  if (name === 'mi_navegador_manos') {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
    if (!tab || tab.incognito || !(await chrome.windows.get(tab.windowId)).focused ||
        !R.siteAllowed(R.hostOf(tab.url || ''), st.sites)) return ''
    if (args.tab && args.tab !== tab.id) return ''
    const value = await page(tab, 'manos', args, agent, runId)
    return value ? JSON.stringify({ ...value, tab: tab.id }) : ''
  }
  if (name === 'mi_navegador_pestanas') {
    const tabs = await chrome.tabs.query({})
    const rows = tabs.filter((t) => t.url && R.siteAllowed(R.hostOf(t.url), st.sites)).map((t) => t.id + ' · ' + (t.title || '(sin título)').slice(0, 90) + ' · ' + R.hostOf(t.url) + (t.active ? ' (activa)' : ''))
    const hidden = tabs.length - rows.length
    return (rows.length ? 'Pestañas en sitios permitidos:\n' + rows.join('\n') : 'No hay ninguna pestaña abierta en un sitio permitido.') + (hidden > 0 ? '\n(Hay ' + hidden + ' más en sitios que el usuario no permitió: no se ven.)' : '') + '\nSitios permitidos: ' + (st.sites.join(', ') || 'ninguno')
  }

  if (name === 'mi_navegador_ir') {
    const url = String(args.url || '')
    const host = R.hostOf(url)
    if (!host) throw new Error('Solo se abren direcciones http o https.')
    if (!R.siteAllowed(host, st.sites)) throw notAllowed(host)
    let tab
    if (args.nueva === true) tab = await chrome.tabs.create({ url, active: false })
    else {
      const cur = await pickTab(args, agent).catch(() => null)
      if (cur) tab = await chrome.tabs.update(cur.id, { url })
      else tab = await chrome.tabs.create({ url, active: false })
    }
    const used = await workTabs()
    used[agent] = tab.id
    await chrome.storage.session.set({ tabs: used })
    await waitLoaded(tab.id)
    return await stateText(tab.id)
  }

  const tab = await pickTab(args, agent)

  if (name === 'mi_navegador_atras') {
    await chrome.tabs.goBack(tab.id)
    await waitLoaded(tab.id)
    return await stateText(tab.id)
  }
  if (name === 'mi_navegador_captura') {
    // La captura es de lo que se ve: la pestaña tiene que ser la visible de su ventana.
    if (!tab.active) await chrome.tabs.update(tab.id, { active: true }).catch(() => {})
    // chrome.tabs.captureVisibleTab exige el permiso de todas las páginas (o activeTab). Es opcional: la persona lo da con
    // «Permitir capturas» en la ventana de la extensión, y aun así solo se captura en sitios permitidos (se mira antes y después).
    if (!(await chrome.permissions.contains({ origins: ['<all_urls>'] }))) throw new Error('Las capturas no están activadas: el usuario tiene que pulsar «Permitir capturas» en la extensión de kywai. Mientras tanto usa mi_navegador_leer (texto y elementos de la página).')
    const { png, url } = await captureOnly(tab.id, st.sites)
    return { text: 'Captura de ' + url + '.', image: { data: png.replace(/^data:image\/png;base64,/, ''), mimeType: 'image/png' } }
  }
  if (name === 'mi_navegador_leer') return await page(tab, 'read', { part: args.parte }, agent, runId)
  if (name === 'mi_navegador_describir') return JSON.stringify(await page(tab, 'describe', { ref: args.ref }, agent, runId))
  if (name === 'mi_navegador_desplazar') {
    const r = await page(tab, 'scroll', { dir: args.direccion, ref: args.ref }, agent, runId)
    return 'Desplazado: ' + r.y + ' de ' + r.max + ' px.'
  }
  if (name === 'mi_navegador_clic') {
    const r = await page(tab, 'click', { ref: args.ref, doing: 'clic' }, agent, runId)
    await new Promise((x) => setTimeout(x, 600))
    return 'Clic hecho en «' + r.label + '». ' + (await stateText(tab.id)) + '\nLee la página otra vez para ver el resultado.'
  }
  if (name === 'mi_navegador_escribir') {
    const r = await page(tab, 'type', { ref: args.ref, text: args.texto, submit: args.enviar === true, doing: 'escribe' }, agent, runId)
    if (args.enviar === true) await new Promise((x) => setTimeout(x, 800))
    return 'Escrito en «' + r.label + '»' + (args.enviar === true ? ' y enviado con Intro' : '') + '. ' + (await stateText(tab.id))
  }
  if (name === 'mi_navegador_tecla') {
    await page(tab, 'key', { key: args.tecla }, agent, runId)
    await new Promise((x) => setTimeout(x, 500))
    return 'Tecla ' + args.tecla + ' pulsada. ' + (await stateText(tab.id))
  }
  throw new Error('Esa acción no existe en la extensión')
}
