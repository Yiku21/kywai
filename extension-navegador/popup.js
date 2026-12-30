// Ventana de la extensión: vincular, interruptor general y sitios permitidos. Todo lo guardado vive en
// chrome.storage.local (solo en este navegador); el segundo plano (background.js) hace el trabajo.
const R = kywaiRules
const T = (key, vars) => kywaiI18n.t(key, chrome.i18n.getUILanguage(), vars)
const app = document.getElementById('app')
const pill = document.getElementById('status')
let note = ''
let confirmUnlink = false

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  for (const k of kids) n.append(k)
  return n
}

async function activeHost() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab && tab.url ? R.hostOf(tab.url) : ''
}

async function render() {
  const s = await chrome.storage.local.get({ conn: null, enabled: false, sites: [], pairing: null, status: 'idle' })
  app.replaceChildren()
  pill.className = 'pill'
  pill.textContent = ''
  if (!s.conn) {
    if (s.pairing) {
      pill.textContent = '...'
      app.append(
        el('div', { className: 'card' }, el('h2', { textContent: T('code_label') }), el('div', { className: 'code', textContent: s.pairing.code }), el('p', { textContent: T('code_hint') })),
        el('button', { className: 'ghost', textContent: T('open_again'), onclick: () => chrome.tabs.create({ url: s.pairing.url }) }),
        el('button', { className: 'ghost', textContent: T('cancel'), onclick: () => chrome.runtime.sendMessage({ type: 'pair-cancel' }) })
      )
      return
    }
    app.append(el('h2', { textContent: T('unlinked_title') }), el('p', { textContent: T('unlinked_text') }))
    if (s.status === 'pair_failed' || s.status === 'pair_expired' || s.status === 'revoked') app.append(el('p', { className: 'err', textContent: T(s.status === 'pair_failed' ? 'pair_failed' : s.status === 'pair_expired' ? 'pair_expired' : 'revoked') }))
    app.append(el('button', { className: 'green', textContent: T('link_btn'), onclick: () => chrome.runtime.sendMessage({ type: 'pair-start' }) }))
    return
  }
  pill.textContent = T(s.status === 'offline' ? 'offline' : 'linked')
  pill.classList.add(s.status === 'offline' ? 'warn' : 'ok')
  const box = el('input', { type: 'checkbox', checked: s.enabled, onchange: async (e) => chrome.storage.local.set({ enabled: e.target.checked }) })
  app.append(
    el('div', { className: 'card' }, el('div', { className: 'row' }, el('strong', { textContent: T('switch') }), el('label', { className: 'switch' }, box, el('i'))), el('p', { textContent: T(s.enabled ? 'switch_on' : 'switch_off') }))
  )

  const host = await activeHost()
  const here = el('div', { className: 'card' }, el('h2', { textContent: T('this_site') }))
  if (!R.allowableHost(host)) here.append(el('p', { textContent: T('site_unavailable') }))
  else {
    const allowed = R.siteAllowed(host, s.sites)
    here.append(
      el(
        'div',
        { className: 'row' },
        el('span', { className: 'host', textContent: host }),
        allowed
          ? el('span', { className: 'pill ok', textContent: T('site_allowed') })
          : el('button', {
              className: 'green small',
              textContent: T('allow_site'),
              onclick: async () => {
                // El permiso lo da Chrome, con su propio aviso: la extensión no puede dárselo sola.
                const ok = await chrome.permissions.request({ origins: [R.originPattern(host)] }).catch(() => false)
                if (!ok) note = T('permission_denied')
                else await chrome.storage.local.set({ sites: [...new Set([...s.sites, host])].sort() })
                void render()
              }
            })
      )
    )
  }
  app.append(here)

  const list = el('ul')
  for (const h of s.sites)
    list.append(
      el(
        'li',
        {},
        el('span', { className: 'host', textContent: h }),
        el('button', {
          className: 'ghost small',
          textContent: T('remove'),
          onclick: async () => {
            await chrome.storage.local.set({ sites: s.sites.filter((x) => x !== h) })
            await chrome.permissions.remove({ origins: [R.originPattern(h)] }).catch(() => false)
            void render()
          }
        })
      )
    )
  app.append(el('div', { className: 'card' }, el('h2', { textContent: T('sites_title') }), s.sites.length ? list : el('p', { textContent: T('no_sites') })))
  const shots = await chrome.permissions.contains({ origins: ['<all_urls>'] })
  const shotBtn = shots
    ? el('div', { className: 'row' }, el('span', { className: 'pill ok', textContent: T('shots_on') }), el('button', { className: 'ghost small', textContent: T('shots_off'), onclick: async () => { await chrome.permissions.remove({ origins: ['<all_urls>'] }).catch(() => false); void render() } }))
    : el('button', { className: 'ghost', textContent: T('shots_allow'), onclick: async () => { const ok = await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false); if (!ok) note = T('permission_denied'); void render() } })
  app.append(el('div', { className: 'card' }, el('h2', { textContent: T('shots_title') }), el('p', { textContent: T('shots_text') }), shotBtn))
  if (note) app.append(el('p', { className: 'err', textContent: note }))
  app.append(
    el('button', {
      className: 'ghost',
      textContent: T(confirmUnlink ? 'unlink_again' : 'unlink'),
      onclick: async () => {
        if (!confirmUnlink) {
          confirmUnlink = true
          void render()
          return
        }
        await chrome.runtime.sendMessage({ type: 'unlink' })
        confirmUnlink = false
        void render()
      }
    })
  )
}

chrome.storage.onChanged.addListener(() => void render())
chrome.runtime.sendMessage({ type: 'wake' })
void render()
