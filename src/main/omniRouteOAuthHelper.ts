// kywai cloud, lado del espacio: conectar cuentas en el panel de OmniRoute sin copiar ni pegar direcciones (ver
// shared/omniRouteOAuth.ts). Dos piezas:
//  1. Un guion pequeño que se mete en las páginas del panel: cuando el panel enseña «Connect OpenAI Codex» (o xAI, Devin)
//     con la vuelta a localhost, avisa en la propia ventana, pide al espacio que espere la vuelta y, al llegar, la pega
//     en el paso 2 y pulsa «Connect» solo. Si no hay ninguna app de kywai conectada, explica lo que hay que hacer.
//  2. POST /__kywai/oauth/esperar en el panel: le pide a las apps de escritorio (o a la extensión del navegador)
//     conectadas que recojan la vuelta (oauthCatcher.ts) y devuelve la primera que llega.
//  3. Solo con la web (sin app ni extensión), para OpenAI Codex: el código de dispositivo de OpenAI (como
//     `codex login --device-auth`). El espacio pide el código y espera la respuesta en el servidor (sin problemas de
//     CORS en el navegador); el guion se lo da a OmniRoute por su propio «enlace externo de Codex».
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Transform, type TransformCallback } from 'node:stream'
import { oauthCallbackTarget, validOAuthState } from '@shared/omniRouteOAuth'
import { deviceBridge, type DeviceBridge } from './deviceBridge'

export const OAUTH_WAIT_PATH = '/__kywai/oauth/esperar'
export const DEVICE_START_PATH = '/__kywai/oauth/codigo'
export const DEVICE_WAIT_PATH = '/__kywai/oauth/codigo/esperar'
/** Un poco más de lo que espera el equipo (10 min): así contesta él antes («timeout»). */
const WAIT_MS = 11 * 60_000

export type OAuthWaitResult = { ok: true; url: string } | { ok: false; reason: 'sin-equipo' | 'ocupado' | 'tiempo' | 'fallo' | 'no-valido' }

/** Lo que contestó un equipo: { url } o { error }. */
function parseLine(text: string): { url?: string; error?: string } {
  try {
    const j = JSON.parse(text.trim()) as Record<string, unknown>
    return { ...(typeof j.url === 'string' ? { url: j.url } : {}), ...(typeof j.error === 'string' ? { error: j.error } : {}) }
  } catch {
    return { error: 'failed' }
  }
}

/**
 * Pide a todas las apps de escritorio conectadas que esperen la vuelta (la persona inicia sesión en el navegador de uno
 * de sus equipos, no sabemos cuál) y devuelve la primera. La vuelta tiene que ser la del mismo inicio de sesión.
 */
export async function waitForOAuth(input: { redirectUri?: unknown; state?: unknown }, signal?: AbortSignal, bridge: DeviceBridge = deviceBridge): Promise<OAuthWaitResult> {
  const target = oauthCallbackTarget(input.redirectUri)
  if (!target || !validOAuthState(input.state)) return { ok: false, reason: 'no-valido' }
  const devices = bridge.oauthDevices()
  if (!devices.length) return { ok: false, reason: 'sin-equipo' }
  const ctl = new AbortController()
  const stop = (): void => ctl.abort()
  signal?.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(stop, WAIT_MS)
  timer.unref?.()
  const errors: string[] = []
  try {
    return await new Promise<OAuthWaitResult>((resolve) => {
      let left = devices.length
      const failed = (error: string): void => {
        errors.push(error)
        if (--left > 0) return
        resolve({ ok: false, reason: errors.includes('busy') ? 'ocupado' : errors.includes('timeout') || ctl.signal.aborted ? 'tiempo' : 'fallo' })
      }
      for (const id of devices) {
        bridge
          .oauth(id, input.redirectUri as string, input.state as string, ctl.signal)
          .then((res) => res.text())
          .then((text) => {
            const got = parseLine(text)
            // Lo que devuelve el equipo se comprueba otra vez: la misma dirección de vuelta que se pidió.
            const url = typeof got.url === 'string' && got.url.startsWith(`${input.redirectUri as string}?`) ? got.url : null
            if (url) resolve({ ok: true, url })
            else failed(got.error ?? 'failed')
          })
          .catch(() => failed(ctl.signal.aborted ? 'timeout' : 'failed'))
      }
    })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
    // Los demás equipos dejan de escuchar.
    ctl.abort()
  }
}

/** POST /__kywai/oauth/esperar (ya autorizado por quien llama): lee { redirectUri, state } y contesta el resultado. */
export async function serveOAuthWait(req: IncomingMessage, res: ServerResponse, bridge: DeviceBridge = deviceBridge): Promise<void> {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método no permitido' })
  const input = await readJson(req)
  if (!input) return sendJson(res, 400, { error: 'Petición no válida' })
  const ctl = new AbortController()
  res.once('close', () => {
    if (!res.writableEnded) ctl.abort()
  })
  const result = await waitForOAuth({ redirectUri: input.redirectUri, state: input.state }, ctl.signal, bridge)
  sendJson(res, result.ok || result.reason !== 'no-valido' ? 200 : 400, result)
}

/** ¿Es una ruta propia de kywai dentro del panel? */
export function isKywaiPanelPath(path: string): boolean {
  return path === OAUTH_WAIT_PATH || path === DEVICE_START_PATH || path === DEVICE_WAIT_PATH
}

/** Las rutas propias de kywai en el panel (ya autorizadas por quien llama). */
export function serveKywaiPanel(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  if (path === OAUTH_WAIT_PATH) return serveOAuthWait(req, res)
  return serveDeviceCode(req, res, path)
}

// ---- Código de dispositivo de OpenAI (Codex) ----
const OPENAI = 'https://auth.openai.com'
/** El cliente de Codex (el mismo que usa OmniRoute y la CLI de Codex). */
export const CODEX_CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann'
export const CODEX_DEVICE_PAGE = `${OPENAI}/codex/device`
const DEVICE_CALLBACK = `${OPENAI}/deviceauth/callback`
const DEVICE_WAIT_MS = 15 * 60_000

export type DeviceStart = { ok: true; id: string; userCode: string; interval: number; verifyUrl: string } | { ok: false; reason: 'desactivado' | 'fallo' }
export type DeviceTokens = { ok: true; tokens: { access_token: string; refresh_token?: string; id_token?: string; expires_in?: number } } | { ok: false; reason: 'tiempo' | 'fallo' }

/** Pide a OpenAI un código para iniciar sesión en Codex desde cualquier navegador. */
export async function startDeviceCode(doFetch: typeof fetch = fetch): Promise<DeviceStart> {
  let res: Response
  try {
    res = await doFetch(`${OPENAI}/api/accounts/deviceauth/usercode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_id: CODEX_CLIENT_ID }),
      signal: AbortSignal.timeout(20_000)
    })
  } catch {
    return { ok: false, reason: 'fallo' }
  }
  // 404: la cuenta no tiene activado el inicio de sesión con código (Ajustes de ChatGPT → Seguridad).
  if (res.status === 404) return { ok: false, reason: 'desactivado' }
  if (!res.ok) return { ok: false, reason: 'fallo' }
  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null
  const id = typeof j?.device_auth_id === 'string' ? j.device_auth_id : ''
  const code = typeof j?.user_code === 'string' ? j.user_code : typeof j?.usercode === 'string' ? j.usercode : ''
  if (!/^[\w.-]{1,200}$/.test(id) || !/^[\w-]{1,40}$/.test(code)) return { ok: false, reason: 'fallo' }
  const n = typeof j?.interval === 'string' ? parseInt(j.interval, 10) : typeof j?.interval === 'number' ? j.interval : NaN
  return { ok: true, id, userCode: code, interval: Number.isFinite(n) && n > 0 ? Math.min(n, 30) : 5, verifyUrl: CODEX_DEVICE_PAGE }
}

/** Espera a que la persona escriba el código en OpenAI y cambia la autorización por las llaves de la cuenta. */
export async function waitDeviceCode(
  input: { id?: unknown; userCode?: unknown; interval?: unknown },
  signal?: AbortSignal,
  doFetch: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => number = Date.now
): Promise<DeviceTokens> {
  const id = typeof input.id === 'string' && /^[\w.-]{1,200}$/.test(input.id) ? input.id : ''
  const code = typeof input.userCode === 'string' && /^[\w-]{1,40}$/.test(input.userCode) ? input.userCode : ''
  if (!id || !code) return { ok: false, reason: 'fallo' }
  const every = typeof input.interval === 'number' && input.interval > 0 ? Math.min(input.interval, 30) * 1000 : 5_000
  const until = now() + DEVICE_WAIT_MS
  let auth: { code: string; verifier: string } | null = null
  while (!auth) {
    if (signal?.aborted) return { ok: false, reason: 'fallo' }
    if (now() >= until) return { ok: false, reason: 'tiempo' }
    await sleep(every)
    let res: Response
    try {
      res = await doFetch(`${OPENAI}/api/accounts/deviceauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ device_auth_id: id, user_code: code }),
        signal: AbortSignal.timeout(20_000)
      })
    } catch {
      continue
    }
    // 403/404: todavía no lo ha escrito.
    if (res.status === 403 || res.status === 404) continue
    if (!res.ok) return { ok: false, reason: 'fallo' }
    const j = (await res.json().catch(() => null)) as Record<string, unknown> | null
    if (typeof j?.authorization_code !== 'string' || typeof j?.code_verifier !== 'string') return { ok: false, reason: 'fallo' }
    auth = { code: j.authorization_code, verifier: j.code_verifier }
  }
  let res: Response
  try {
    res = await doFetch(`${OPENAI}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CODEX_CLIENT_ID, code: auth.code, code_verifier: auth.verifier, redirect_uri: DEVICE_CALLBACK }).toString(),
      signal: AbortSignal.timeout(20_000)
    })
  } catch {
    return { ok: false, reason: 'fallo' }
  }
  if (!res.ok) return { ok: false, reason: 'fallo' }
  const t = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (typeof t?.access_token !== 'string') return { ok: false, reason: 'fallo' }
  return {
    ok: true,
    tokens: {
      access_token: t.access_token,
      ...(typeof t.refresh_token === 'string' ? { refresh_token: t.refresh_token } : {}),
      ...(typeof t.id_token === 'string' ? { id_token: t.id_token } : {}),
      ...(typeof t.expires_in === 'number' ? { expires_in: t.expires_in } : {})
    }
  }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  try {
    const raw = await new Promise<string>((resolve, reject) => {
      let size = 0
      const parts: Buffer[] = []
      req.on('data', (c: Buffer) => {
        size += c.length
        if (size > 8 * 1024) {
          reject(new Error('too large'))
          req.destroy()
          return
        }
        parts.push(c)
      })
      req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')))
      req.on('error', reject)
    })
    const j = JSON.parse(raw || '{}') as unknown
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : {}
  } catch {
    return null
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent || res.destroyed) return
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  res.end(JSON.stringify(body))
}

async function serveDeviceCode(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método no permitido' })
  const input = await readJson(req)
  if (!input) return sendJson(res, 400, { error: 'Petición no válida' })
  if (path === DEVICE_START_PATH) return sendJson(res, 200, await startDeviceCode())
  const ctl = new AbortController()
  res.once('close', () => {
    if (!res.writableEnded) ctl.abort()
  })
  sendJson(res, 200, await waitDeviceCode({ id: input.id, userCode: input.userCode, interval: input.interval }, ctl.signal))
}

/** Los textos del aviso, en los idiomas de kywai (el guion elige por el idioma del navegador). */
const TEXTS: Record<string, Record<string, string>> = {
  es: {
    wait: 'kywai lo conecta solo: inicia sesión en la pestaña que se abrió y vuelve aquí. No hace falta copiar nada.',
    open: 'Abrir el inicio de sesión',
    done: 'Cuenta recibida. Conectando…',
    none: 'Para que kywai lo conecte solo hace falta la app de kywai o la extensión «kywai para el navegador» en este ordenador. Si no, al terminar verás una página de error: copia su dirección completa y pégala en el paso 2.',
    busy: 'Otro programa de este ordenador está usando la dirección de vuelta (quizá «codex login»). Ciérralo y vuelve a empezar, o copia la dirección de la página de error y pégala en el paso 2.',
    time: 'Se acabó el tiempo para iniciar sesión. Cierra esta ventana y vuelve a empezar.',
    fail: 'kywai no pudo recoger la vuelta. Copia la dirección de la página de error y pégala en el paso 2.',
    code_btn: 'Conectar con un código (sin copiar nada)',
    code_wait_start: 'Pidiendo un código a OpenAI…',
    code_show: 'Abre la página de OpenAI, inicia sesión y escribe este código:',
    code_open: 'Abrir OpenAI',
    code_copy: 'Copiar el código',
    code_wait: 'Esperando a que escribas el código… (caduca en 15 minutos)',
    code_off: 'Tu cuenta de ChatGPT no tiene activado el inicio de sesión con código. Actívalo en ChatGPT → Ajustes → Seguridad («código de dispositivo») y vuelve a probar.',
    code_done: 'Cuenta de Codex conectada.'
  },
  en: {
    wait: 'kywai connects it for you: sign in on the tab that opened and come back here. No need to copy anything.',
    open: 'Open the sign-in page',
    done: 'Account received. Connecting…',
    none: 'For kywai to connect it for you, you need the kywai app or the “kywai for the browser” extension on this computer. Otherwise, when you finish you’ll see an error page: copy its full address and paste it in step 2.',
    busy: 'Another program on this computer is using the return address (maybe “codex login”). Close it and start again, or copy the error page’s address and paste it in step 2.',
    time: 'Time to sign in ran out. Close this window and start again.',
    fail: 'kywai couldn’t pick up the return. Copy the error page’s address and paste it in step 2.',
    code_btn: 'Connect with a code (nothing to copy)',
    code_wait_start: 'Asking OpenAI for a code…',
    code_show: 'Open the OpenAI page, sign in and type this code:',
    code_open: 'Open OpenAI',
    code_copy: 'Copy the code',
    code_wait: 'Waiting for you to type the code… (expires in 15 minutes)',
    code_off: 'Your ChatGPT account doesn’t have code sign-in turned on. Turn it on in ChatGPT → Settings → Security (“device code”) and try again.',
    code_done: 'Codex account connected.'
  },
  pt: {
    wait: 'O kywai liga-a sozinho: inicie sessão no separador que se abriu e volte aqui. Não é preciso copiar nada.',
    open: 'Abrir o início de sessão',
    done: 'Conta recebida. A ligar…',
    none: 'Para o kywai a ligar sozinho é preciso a app do kywai ou a extensão «kywai para o navegador» neste computador. Caso contrário, no fim verá uma página de erro: copie o endereço completo e cole-o no passo 2.',
    busy: 'Outro programa deste computador está a usar o endereço de retorno (talvez «codex login»). Feche-o e comece de novo, ou copie o endereço da página de erro e cole-o no passo 2.',
    time: 'Acabou o tempo para iniciar sessão. Feche esta janela e comece de novo.',
    fail: 'O kywai não conseguiu recolher o retorno. Copie o endereço da página de erro e cole-o no passo 2.',
    code_btn: 'Ligar com um código (sem copiar nada)',
    code_wait_start: 'A pedir um código à OpenAI…',
    code_show: 'Abra a página da OpenAI, inicie sessão e escreva este código:',
    code_open: 'Abrir a OpenAI',
    code_copy: 'Copiar o código',
    code_wait: 'À espera que escreva o código… (expira em 15 minutos)',
    code_off: 'A sua conta do ChatGPT não tem ativado o início de sessão com código. Ative-o em ChatGPT → Definições → Segurança («código de dispositivo») e tente de novo.',
    code_done: 'Conta do Codex ligada.'
  },
  fr: {
    wait: 'kywai la connecte tout seul : connectez-vous dans l’onglet qui s’est ouvert et revenez ici. Rien à copier.',
    open: 'Ouvrir la page de connexion',
    done: 'Compte reçu. Connexion…',
    none: 'Pour que kywai la connecte tout seul, il faut l’app kywai ou l’extension « kywai pour le navigateur » sur cet ordinateur. Sinon, à la fin vous verrez une page d’erreur : copiez son adresse complète et collez-la à l’étape 2.',
    busy: 'Un autre programme de cet ordinateur utilise l’adresse de retour (peut-être « codex login »). Fermez-le et recommencez, ou copiez l’adresse de la page d’erreur et collez-la à l’étape 2.',
    time: 'Le temps pour se connecter est écoulé. Fermez cette fenêtre et recommencez.',
    fail: 'kywai n’a pas pu récupérer le retour. Copiez l’adresse de la page d’erreur et collez-la à l’étape 2.',
    code_btn: 'Connecter avec un code (rien à copier)',
    code_wait_start: 'Demande d’un code à OpenAI…',
    code_show: 'Ouvrez la page OpenAI, connectez-vous et saisissez ce code :',
    code_open: 'Ouvrir OpenAI',
    code_copy: 'Copier le code',
    code_wait: 'En attente de la saisie du code… (expire dans 15 minutes)',
    code_off: 'La connexion par code n’est pas activée sur votre compte ChatGPT. Activez-la dans ChatGPT → Paramètres → Sécurité (« code d’appareil ») et réessayez.',
    code_done: 'Compte Codex connecté.'
  },
  zh: {
    wait: 'kywai 会自动完成连接：在打开的标签页中登录后回到这里即可，无需复制任何内容。',
    open: '打开登录页面',
    done: '已收到账户，正在连接…',
    none: '要让 kywai 自动连接，这台电脑上需要 kywai 应用或“kywai 浏览器扩展”。否则，完成后会看到一个错误页面：复制它的完整地址，粘贴到第 2 步。',
    busy: '这台电脑上的另一个程序正在使用返回地址（可能是“codex login”）。关闭它后重新开始，或复制错误页面的地址并粘贴到第 2 步。',
    time: '登录时间已过。关闭此窗口并重新开始。',
    fail: 'kywai 未能接收返回信息。请复制错误页面的地址并粘贴到第 2 步。',
    code_btn: '用代码连接（无需复制任何内容）',
    code_wait_start: '正在向 OpenAI 请求代码…',
    code_show: '打开 OpenAI 页面，登录并输入此代码：',
    code_open: '打开 OpenAI',
    code_copy: '复制代码',
    code_wait: '正在等待你输入代码…（15 分钟后过期）',
    code_off: '你的 ChatGPT 账户未开启代码登录。请在 ChatGPT → 设置 → 安全（“设备代码”）中开启后重试。',
    code_done: 'Codex 账户已连接。'
  },
  hi: {
    wait: 'kywai इसे अपने-आप जोड़ देगा: खुले टैब में साइन इन करें और यहाँ लौट आएँ। कुछ भी कॉपी करने की ज़रूरत नहीं।',
    open: 'साइन-इन पेज खोलें',
    done: 'खाता मिल गया। जोड़ा जा रहा है…',
    none: 'kywai इसे अपने-आप जोड़े, इसके लिए इस कंप्यूटर पर kywai ऐप या «kywai ब्राउज़र एक्सटेंशन» चाहिए। नहीं तो, आख़िर में एक त्रुटि पेज दिखेगा: उसका पूरा पता कॉपी करके चरण 2 में चिपकाएँ।',
    busy: 'इस कंप्यूटर का कोई दूसरा प्रोग्राम वापसी का पता इस्तेमाल कर रहा है (शायद «codex login»)। उसे बंद करके फिर से शुरू करें, या त्रुटि पेज का पता कॉपी करके चरण 2 में चिपकाएँ।',
    time: 'साइन इन का समय खत्म हो गया। यह विंडो बंद करें और फिर से शुरू करें।',
    fail: 'kywai वापसी नहीं ले पाया। त्रुटि पेज का पता कॉपी करके चरण 2 में चिपकाएँ।',
    code_btn: 'कोड से जोड़ें (कुछ कॉपी नहीं करना)',
    code_wait_start: 'OpenAI से कोड माँगा जा रहा है…',
    code_show: 'OpenAI पेज खोलें, साइन इन करें और यह कोड लिखें:',
    code_open: 'OpenAI खोलें',
    code_copy: 'कोड कॉपी करें',
    code_wait: 'आपके कोड लिखने का इंतज़ार… (15 मिनट में समाप्त)',
    code_off: 'आपके ChatGPT खाते में कोड से साइन-इन चालू नहीं है। ChatGPT → सेटिंग्स → सुरक्षा («डिवाइस कोड») में चालू करके फिर कोशिश करें।',
    code_done: 'Codex खाता जुड़ गया।'
  }
}

/**
 * El guion que se mete en el panel (sin nada de fuera; solo habla con /__kywai/oauth/esperar de su propio origen). Va
 * como texto en JavaScript sencillo: corre en el navegador, no aquí.
 */
const PANEL_SCRIPT = String.raw`(function (T, P) {
  'use strict'
  var lang = (navigator.language || 'es').slice(0, 2).toLowerCase()
  var t = T[lang] || T.es
  var RE = /^http:\/\/(localhost|127\.0\.0\.1):(1455|56121|56122|59653)\//
  var key = ''
  var ctl = null
  var note = null
  var hidden = null
  var inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  var areaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set

  function findAuth() {
    var inputs = document.querySelectorAll('input')
    for (var i = 0; i < inputs.length; i++) {
      var v = inputs[i].value
      if (!/^https:\/\/\S+redirect_uri=/.test(v)) continue
      try {
        var u = new URL(v)
        var redirect = u.searchParams.get('redirect_uri') || ''
        if (RE.test(redirect)) return { input: inputs[i], url: v, redirect: redirect.split('?')[0], state: u.searchParams.get('state') || '' }
      } catch (e) {}
    }
    return null
  }
  function scopeOf(el) {
    return el.closest('[role="dialog"]') || el.closest('form') || (el.parentElement && el.parentElement.parentElement && el.parentElement.parentElement.parentElement) || document.body
  }
  function say(text, openUrl, tone) {
    if (!note) return
    note.textContent = ''
    note.style.borderColor = tone === 'ok' ? 'rgba(212,162,127,.55)' : 'rgba(234,179,8,.6)'
    var p = document.createElement('div')
    p.textContent = text
    note.appendChild(p)
    if (openUrl) {
      var b = document.createElement('button')
      b.type = 'button'
      b.textContent = t.open
      b.style.cssText = 'margin-top:8px;padding:6px 12px;border-radius:8px;border:1px solid rgba(212,162,127,.6);background:rgba(212,162,127,.15);color:inherit;cursor:pointer;font:inherit'
      b.onclick = function () { window.open(openUrl, 'oauth_auth') }
      note.appendChild(b)
    }
  }
  // El aviso de OmniRoute («copia la dirección de la página de error…»): se esconde mientras kywai lo hace solo.
  function remoteNote(scope, auth) {
    var all = scope.querySelectorAll('div,p')
    var best = null
    for (var i = 0; i < all.length; i++) {
      var el = all[i]
      if (el === note || (note && note.contains(el)) || el.contains(auth) || el.querySelector('input,textarea,button')) continue
      if (!/localhost/i.test(el.textContent || '')) continue
      if (!best || best.contains(el)) best = el
    }
    if (best && best.parentElement && best.parentElement !== scope && !best.parentElement.querySelector('input,textarea,button')) return best.parentElement
    return best
  }
  function paste(scope, auth, url) {
    var fields = scope.querySelectorAll('input,textarea')
    var target = null
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i]
      if (f !== auth && !f.readOnly && !f.disabled && ['checkbox', 'radio', 'hidden'].indexOf(f.type) < 0) target = f
    }
    if (!target) return
    ;(target.tagName === 'TEXTAREA' ? areaSetter : inputSetter).call(target, url)
    target.dispatchEvent(new Event('input', { bubbles: true }))
    target.dispatchEvent(new Event('change', { bubbles: true }))
    setTimeout(function () {
      // «Connect»: el primer botón que va después del campo (el de al lado es «Cancel»).
      var buttons = scope.querySelectorAll('button')
      for (var i = 0; i < buttons.length; i++) {
        var b = buttons[i]
        if (b.disabled || (note && note.contains(b))) continue
        if (target.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) { b.click(); return }
      }
    }, 150)
  }
  function clear() {
    if (ctl) ctl.abort()
    ctl = null
    if (note) note.remove()
    note = null
    if (hidden) hidden.style.display = ''
    hidden = null
  }
  function start(found) {
    clear()
    var mine = new AbortController()
    ctl = mine
    var scope = scopeOf(found.input)
    note = document.createElement('div')
    note.setAttribute('data-kywai', 'oauth-aviso')
    note.setAttribute('role', 'status')
    note.style.cssText = 'margin:10px 0;padding:12px 14px;border:1px solid rgba(212,162,127,.55);border-radius:10px;background:rgba(212,162,127,.08);font-size:13px;line-height:1.5'
    var row = found.input.parentElement
    var block = row && row.parentElement && row.parentElement !== scope && scope.contains(row.parentElement) ? row.parentElement : row
    if (block && block.parentElement) block.parentElement.insertBefore(note, block)
    say(t.wait, found.url, 'ok')
    hidden = remoteNote(scope, found.input)
    if (hidden) hidden.style.display = 'none'
    function fallback(text) {
      if (ctl !== mine) return
      if (hidden) hidden.style.display = ''
      say(text, null, 'warn')
      // OpenAI Codex sin app ni extensión: con un código de dispositivo, sin copiar ninguna dirección.
      if (found.redirect.indexOf(':1455/') > 0) codeButton(mine)
    }
    fetch(P.wait, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirectUri: found.redirect, state: found.state }), signal: mine.signal, credentials: 'same-origin' })
      .then(function (r) { return r.json() })
      .then(function (j) {
        if (ctl !== mine) return
        if (j && j.ok && j.url) {
          say(t.done, null, 'ok')
          paste(scope, found.input, j.url)
        } else fallback(j && j.reason === 'ocupado' ? t.busy : j && j.reason === 'tiempo' ? t.time : j && j.reason === 'sin-equipo' ? t.none : t.fail)
      })
      .catch(function () { if (!mine.signal.aborted) fallback(t.fail) })
  }
  function post(url, body, signal) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: signal, credentials: 'same-origin' }).then(function (r) {
      return r.json().catch(function () { return {} }).then(function (j) { return r.ok ? j : Object.assign({ ok: false }, j) })
    })
  }
  function button(text, onClick) {
    var b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.style.cssText = 'margin-top:8px;margin-right:8px;padding:6px 12px;border-radius:8px;border:1px solid rgba(212,162,127,.6);background:rgba(212,162,127,.15);color:inherit;cursor:pointer;font:inherit'
    b.onclick = onClick
    return b
  }
  function codeButton(mine) {
    if (!note) return
    note.appendChild(document.createElement('br'))
    note.appendChild(button(t.code_btn, function () { deviceCode(mine) }))
  }
  function deviceCode(mine) {
    if (ctl !== mine || !note) return
    say(t.code_wait_start, null, 'ok')
    if (hidden) hidden.style.display = 'none'
    var link = null
    var dev = null
    post(P.link, {}, mine.signal)
      .then(function (j) {
        // El «enlace externo de Codex» de OmniRoute: por él se le dan las llaves de la cuenta.
        link = j && typeof j.token === 'string' ? j.token : null
        if (!link) throw new Error('link')
        return post(P.start, {}, mine.signal)
      })
      .then(function (j) {
        if (ctl !== mine) return null
        if (!j || !j.ok) {
          say(j && j.reason === 'desactivado' ? t.code_off : t.fail, null, 'warn')
          return null
        }
        dev = j
        note.textContent = ''
        var p = document.createElement('div')
        p.textContent = t.code_show
        var code = document.createElement('div')
        code.textContent = j.userCode
        code.style.cssText = 'margin:10px 0;font:600 26px/1.2 ui-monospace,Consolas,monospace;letter-spacing:3px;user-select:all'
        var wait = document.createElement('div')
        wait.textContent = t.code_wait
        wait.style.cssText = 'opacity:.75'
        note.appendChild(p)
        note.appendChild(code)
        note.appendChild(button(t.code_open, function () { window.open(j.verifyUrl, 'oauth_device') }))
        note.appendChild(button(t.code_copy, function () { try { navigator.clipboard.writeText(j.userCode) } catch (e) {} }))
        note.appendChild(wait)
        return post(P.devWait, { id: j.id, userCode: j.userCode, interval: j.interval }, mine.signal)
      })
      .then(function (j) {
        if (!j || ctl !== mine) return null
        if (!j.ok || !j.tokens) {
          say(j.reason === 'tiempo' ? t.time : t.fail, null, 'warn')
          return null
        }
        return post(P.connect + encodeURIComponent(link), j.tokens, mine.signal).then(function (r) {
          if (ctl !== mine) return
          if (r && r.ok === false) return say(t.fail, null, 'warn')
          say(t.code_done, null, 'ok')
          setTimeout(function () { location.reload() }, 1500)
        })
      })
      .catch(function () { if (ctl === mine && !mine.signal.aborted) say(t.fail, null, 'warn') })
  }
  function check() {
    var found = findAuth()
    var k = found ? found.redirect + '|' + found.state + '|' + found.url.length : ''
    if (k === key) return
    key = k
    if (found) start(found)
    else clear()
  }
  var queued = false
  function boot() {
    new MutationObserver(function () {
      if (queued) return
      queued = true
      setTimeout(function () { queued = false; check() }, 250)
    }).observe(document.documentElement, { subtree: true, childList: true })
    // El valor de un <input> de React no siempre cambia el DOM: se mira también cada segundo.
    setInterval(check, 1000)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})`

export function panelHelperScript(): string {
  // Todo en ASCII (\uXXXX): así se lee bien aunque la página no diga su codificación.
  const texts = JSON.stringify(TEXTS).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
  const paths = { wait: OAUTH_WAIT_PATH, start: DEVICE_START_PATH, devWait: DEVICE_WAIT_PATH, link: '/api/oauth/codex/public-link', connect: '/api/codex/connect/' }
  return `${PANEL_SCRIPT}(${texts},${JSON.stringify(paths)});`
}

let cachedTag: string | null = null
function helperTag(): string {
  return (cachedTag ??= `<script data-kywai="oauth">${panelHelperScript().replace(/<\/script/gi, '<\\/script')}</script>`)
}

/** ¿Es la petición de una página (no de un archivo ni de datos)? Solo a esas se les mete el guion. */
export function wantsHtml(req: IncomingMessage): boolean {
  if ((req.method ?? 'GET').toUpperCase() !== 'GET') return false
  const dest = req.headers['sec-fetch-dest']
  if (dest && dest !== 'document') return false
  return /text\/html/i.test(String(req.headers.accept ?? ''))
}

/** Mete el guion justo después de la etiqueta <head> (o al principio si no la encuentra en los primeros 64 KB). */
export function injectHelper(tag: string = helperTag()): Transform {
  let pending = ''
  let done = false
  return new Transform({
    transform(chunk: Buffer, _enc, cb: TransformCallback): void {
      if (done) return cb(null, chunk)
      pending += chunk.toString('utf8')
      const m = /<head[^>]*>/i.exec(pending)
      if (m) {
        done = true
        const at = m.index + m[0].length
        const out = pending.slice(0, at) + tag + pending.slice(at)
        pending = ''
        return cb(null, out)
      }
      if (pending.length > 64 * 1024) {
        done = true
        const out = tag + pending
        pending = ''
        return cb(null, out)
      }
      cb()
    },
    flush(cb: TransformCallback): void {
      cb(null, done ? '' : pending)
    }
  })
}
