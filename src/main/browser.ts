// El navegador de kywai: el Edge o Chrome del equipo (en kywai Cloud, el Chromium de la imagen) a través de playwright-core.
// La pestaña es una página de un perfil propio guardado en disco (<datos>/navegador, aparte del de la persona), sin
// ventana: la interfaz la ve con imágenes (browserFrame) y le pasa ratón y teclado (browserRemoteInput). Los agentes la
// usan con las herramientas del servidor MCP de kywai (coworkMcp.ts):
//   - leer, hacer capturas, ir a una dirección, volver atrás y desplazarse: sin preguntar;
//   - hacer clic, escribir y pulsar teclas: con tu permiso (en el chat y en «Te necesita»).
// Nunca leen ni escriben campos de contraseña ni de tarjeta, no hay herramienta para ver cookies, y nada en los chats web.
// Los scripts corren en el mundo de la página (Playwright no da mundos aislados en su API) y «atrás/adelante» se sabe por
// la historia de la pestaña.
import { join } from 'node:path'
import type { BrowserContext, Frame, Page } from 'playwright-core'
import { BLANK_URL, agentHue, safeUrl, siteOf, type BrowserFrame, type BrowserFrameRequest, type BrowserModifier, type BrowserRemoteInput, type BrowserState } from '@shared/browser'
import { CHAT_WEB_AGENT_BLOCK, chatWebById, chatWebOf } from '@shared/chatsWeb'
import { tr } from '@shared/i18n'
import type { DesignPick } from '@shared/types'
import { app } from './sistema'
import { AGENT_DOT_SCRIPT, AT_SCRIPT, HOLD_WAIT_MS, INFO_SCRIPT, MARK_SCRIPT, MAX_ELEMENTS, PICK_SCRIPT, READ_CHARS, READ_SCRIPT, type BrowserAgent, type ElementInfo, type FrameRead, type MarkInfo, type MarkedShot, type ShotBox, type ShotTarget } from './navegadorGuiones'
import { SENSITIVE_SCRIPT, cleanBoxes } from './manualPrivado'
import { tapPointer, tapSafe, userInputTap } from './tapUsuario'
import { emit } from './events'
import { canalesNavegador } from './fotosNavegador'
import { aJpeg } from './imagenes'

export { AGENT_DOT_SCRIPT, HOLD_WAIT_MS, READ_CHARS }
export { AT_SCRIPT }
export type { BrowserAgent, MarkInfo, MarkedShot, ShotBox, ShotTarget }

const SIZE = { width: 1280, height: 860 }
const MAX_FRAMES = 12

let ctx: Promise<BrowserContext> | null = null
let page: Page | null = null
let size = { ...SIZE }
let loading = false
let agentNow: NonNullable<BrowserState['agent']> | null = null
let agentTimer: ReturnType<typeof setTimeout> | null = null
const revealed = new Set<string>()
const stopped = new Set<string>()
let held = false
let heldWaiters: Array<() => void> = []
let frames: Frame[] = []
let stateTimer: ReturnType<typeof setTimeout> | null = null
let back = false
let forward = false

/** Edge o Chrome del equipo, sin ventana, con el perfil del navegador de kywai; sin «Headless» en el agente de usuario. */
async function launch(): Promise<BrowserContext> {
  const { chromium } = await import('playwright-core')
  const dir = join(app.getPath('userData'), 'navegador')
  const opts = { headless: true, viewport: size, acceptDownloads: false, permissions: ['clipboard-write'], args: ['--disable-blink-features=AutomationControlled'] }
  let last: unknown = null
  for (const canal of canalesNavegador()) {
    try {
      const exe = canal ? {} : process.env.KYWAI_CHROMIUM ? { executablePath: process.env.KYWAI_CHROMIUM } : {}
      let c = await chromium.launchPersistentContext(dir, { ...opts, ...(canal ? { channel: canal } : {}), ...exe })
      const ua = await (c.pages()[0] ?? (await c.newPage())).evaluate(() => navigator.userAgent)
      if (/Headless/.test(ua)) {
        await c.close()
        c = await chromium.launchPersistentContext(dir, { ...opts, ...(canal ? { channel: canal } : {}), ...exe, userAgent: ua.replace(/Headless/g, '') })
      }
      c.on('close', () => {
        ctx = null
        page = null
        pushState()
      })
      // Las ventanitas («Iniciar sesión con Google») pasan a ser la pestaña hasta que se cierran.
      c.on('page', (p) => {
        if (p === page) return
        const before = page
        adopt(p)
        p.once('close', () => {
          if (before && !before.isClosed()) adopt(before)
        })
      })
      // Solo webs (http/https) en la pestaña.
      await c.route('**/*', (route) => {
        const req = route.request()
        if (req.isNavigationRequest() && !safeUrl(req.url()) && req.url() !== BLANK_URL && !req.url().startsWith('data:')) return route.abort()
        return route.continue()
      })
      return c
    } catch (e) {
      last = e
    }
  }
  throw new Error(`No encuentro Edge ni Chrome en este equipo para el navegador de kywai (${(last as Error)?.message?.split('\n')[0] ?? ''})`)
}

function adopt(p: Page): void {
  page = p
  void p.setViewportSize(size).catch(() => undefined)
  p.on('framenavigated', (f) => {
    if (f !== p.mainFrame()) return
    loading = true
    void historial(p)
    pushState()
  })
  p.on('load', () => {
    loading = false
    pushState()
  })
  p.on('domcontentloaded', () => pushState())
  pushState()
}

/** «Atrás» y «adelante» con la API de navegación de la página (Chromium). */
async function historial(p: Page): Promise<void> {
  const h = (await p
    .evaluate('(() => { const n = globalThis.navigation; return n ? { b: n.canGoBack, f: n.canGoForward } : { b: history.length > 1, f: false } })()')
    .catch(() => null)) as { b: boolean; f: boolean } | null
  if (h && p === page) {
    back = h.b
    forward = h.f
  }
}

async function pageOf(): Promise<Page> {
  ctx ??= launch().catch((e) => {
    ctx = null
    throw e
  })
  const c = await ctx
  if (!page || page.isClosed()) adopt(c.pages()[0] ?? (await c.newPage()))
  return page!
}

function noChatWeb(): void {
  if (page && !page.isClosed() && chatWebOf(page.url())) throw new Error(CHAT_WEB_AGENT_BLOCK)
}

export function browserState(): BrowserState {
  const url = page && !page.isClosed() ? page.url() : ''
  return {
    url: url === BLANK_URL ? '' : url,
    title: url && url !== BLANK_URL ? titleNow : '',
    loading,
    canGoBack: back,
    canGoForward: forward,
    agent: agentNow,
    ...(held ? { held: true } : {}),
    ...(process.env.KYWAI_CLOUD === '1' ? { chats: true } : {})
  }
}

let titleNow = ''
function pushState(reveal = false): void {
  const send = (): void => {
    stateTimer = null
    if (page && !page.isClosed()) {
      void page.title().then((t) => {
        if (t !== titleNow) {
          titleNow = t
          emit({ kind: 'browser.state', state: browserState() })
        }
      }, () => undefined)
    }
    emit({ kind: 'browser.state', state: reveal ? { ...browserState(), reveal: true } : browserState() })
  }
  if (reveal) return send()
  stateTimer ??= setTimeout(send, 80)
  poke(150)
}

// ---------- Lo que hace la interfaz ----------

export function navigateBrowser(url: string): BrowserState {
  const safe = safeUrl(url)
  if (!safe) throw new Error('Solo se pueden abrir direcciones http o https')
  void pageOf()
    .then((p) => p.goto(safe))
    .catch(() => undefined)
    .then(() => tapSafe((t) => t.navigated(safe)))
  return browserState()
}

export function browserCommand(cmd: 'back' | 'forward' | 'reload' | 'stop' | 'home'): BrowserState {
  void pageOf()
    .then(async (p) => {
      if (cmd === 'back') await p.goBack()
      else if (cmd === 'forward') await p.goForward()
      else if (cmd === 'reload') await p.reload()
      else if (cmd === 'stop') await p.evaluate('window.stop()')
      else await p.goto(BLANK_URL)
    })
    .catch(() => undefined)
  return browserState()
}

function takeOverIfAgent(): void {
  if (agentNow && !held) holdBrowser(true)
}

export function holdBrowser(on: boolean): BrowserState {
  held = !!on
  if (!held) {
    const ws = heldWaiters
    heldWaiters = []
    for (const w of ws) w()
  }
  pushState()
  return browserState()
}

export async function waitForControl(maxMs = HOLD_WAIT_MS): Promise<void> {
  if (!held) return
  const ok = await new Promise<boolean>((resolve) => {
    const done = (): void => {
      clearTimeout(timer)
      resolve(true)
    }
    const timer = setTimeout(() => {
      heldWaiters = heldWaiters.filter((w) => w !== done)
      resolve(false)
    }, maxMs)
    heldWaiters.push(done)
  })
  if (!ok) throw new Error('El usuario ha tomado el control del navegador y no lo ha devuelto en 10 minutos. No lo uses más en esta tarea: sigue sin él y explica en tu respuesta lo que falta.')
}

async function markAgent(frame: Frame, x: number | undefined, y: number | undefined, what: string): Promise<void> {
  if (x === undefined || y === undefined) return
  const name = agentNow?.name ?? 'Agente'
  await inFrame(frame, AGENT_DOT_SCRIPT(x, y, name, agentHue(name), what))
}

export function stopBrowserAgent(): BrowserState {
  if (agentNow) stopped.add(agentNow.taskId)
  agentNow = null
  pushState()
  return browserState()
}

/** «Cerrar sesión en todo»: cookies, almacenamiento y caché del perfil del navegador de kywai. */
export async function clearBrowserSession(): Promise<BrowserState> {
  const p = await pageOf()
  const c = p.context()
  await c.clearCookies()
  const cdp = await c.newCDPSession(p)
  await cdp.send('Storage.clearDataForOrigin', { origin: '*', storageTypes: 'all' }).catch(() => undefined)
  await cdp.send('Network.clearBrowserCache').catch(() => undefined)
  await cdp.detach().catch(() => undefined)
  await p.goto(BLANK_URL).catch(() => undefined)
  pushState()
  return browserState()
}

export async function clearChatWebSession(id: unknown): Promise<BrowserState> {
  const chat = chatWebById(id)
  if (!chat) throw new Error('Ese chat web no existe')
  if (process.env.KYWAI_CLOUD !== '1') throw new Error('Los chats web son solo de kywai Cloud')
  const p = await pageOf()
  const c = p.context()
  const domain = chat.cookieDomain
  await c.clearCookies({ domain: new RegExp(`(^|\\.)${domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) })
  const cdp = await c.newCDPSession(p)
  for (const host of chat.hosts) await cdp.send('Storage.clearDataForOrigin', { origin: `https://${host}`, storageTypes: 'all' }).catch(() => undefined)
  await cdp.detach().catch(() => undefined)
  if (chatWebOf(p.url())?.id === chat.id) await p.goto(chat.url).catch(() => undefined)
  pushState()
  return browserState()
}

// ---------- La vista (la interfaz de kywai 2.0 la ve como un dispositivo más) ----------

const WAIT_MS = 1000
let version = 0
let lastJpeg: Buffer | null = null
let waiters: Array<() => void> = []
let changeAt = 0
let capturedAt = 0

function poke(delay = 0): void {
  changeAt = Math.max(changeAt, Date.now() + delay)
  setTimeout(
    () => {
      const w = waiters
      waiters = []
      for (const fn of w) fn()
    },
    Math.max(0, changeAt - Date.now())
  )
}

function fit(vp: { width: number; height: number } | undefined): void {
  if (!vp) return
  const next = { width: Math.min(1920, Math.max(360, Math.round(vp.width))), height: Math.min(1400, Math.max(320, Math.round(vp.height))) }
  if (Math.abs(next.width - size.width) < 4 && Math.abs(next.height - size.height) < 4) return
  size = next
  if (page && !page.isClosed()) void page.setViewportSize(size).then(() => poke(100), () => undefined)
}

/** Captura de lo que se ve (PNG), o null si no se pudo en 5 s. */
async function capture(): Promise<Buffer | null> {
  try {
    const p = await pageOf()
    return await Promise.race([p.screenshot({ type: 'png', animations: 'allow', caret: 'initial' }), new Promise<null>((r) => setTimeout(() => r(null), 5000))])
  } catch {
    return null
  }
}

export async function browserFrame(req: BrowserFrameRequest = {}): Promise<BrowserFrame | null> {
  fit(req.viewport)
  const after = req.after ?? -1
  if (after >= version && capturedAt >= changeAt) {
    await new Promise<void>((done) => {
      const fn = (): void => {
        clearTimeout(t)
        done()
      }
      const t = setTimeout(() => {
        waiters = waiters.filter((f) => f !== fn)
        done()
      }, WAIT_MS)
      waiters.push(fn)
    })
  }
  if (changeAt > Date.now()) await new Promise((r) => setTimeout(r, changeAt - Date.now()))
  capturedAt = Date.now()
  const png = await capture()
  if (!png) return null
  const max = Math.min(2400, req.maxWidth ?? 1400)
  const jpeg = await aJpeg(png, { calidad: 72, ...(size.width > max ? { ancho: max } : {}) })
  if (!jpeg) return null
  if (!lastJpeg || !jpeg.equals(lastJpeg)) {
    lastJpeg = jpeg
    version++
  }
  const base = { width: size.width, height: size.height, version, cursor: 'default' }
  return version <= after ? base : { ...base, image: `data:image/jpeg;base64,${jpeg.toString('base64')}` }
}

const PW_MODS: Record<BrowserModifier, string> = { shift: 'Shift', control: 'Control', alt: 'Alt', meta: 'Meta' }

async function pressKey(p: Page, key: string, modifiers: BrowserModifier[] = []): Promise<void> {
  const name = key === 'Space' ? ' ' : key
  await p.keyboard.press([...modifiers.map((m) => PW_MODS[m]), name].join('+'))
}

export function browserRemoteInput(input: BrowserRemoteInput): void {
  const hover = input.type === 'mouse' && input.action === 'move' && !input.buttons?.length
  poke(hover ? 60 : 120)
  if (!hover && !(input.type === 'mouse' && input.action === 'up')) takeOverIfAgent()
  // «/manual yo»: en orden, y cada clic tuyo espera a su captura (que enseña dónde pulsas) antes de llegar a la página.
  if (userInputTap()) {
    remoteChain = remoteChain.then(() => remoteTapped(input)).catch(() => undefined)
    return
  }
  void remoteNow(input)
}

let remoteChain: Promise<void> = Promise.resolve()
/** Teclas que cuentan como paso en «/manual yo» (las letras van como texto). */
const TAP_KEYS = new Set(['Enter', 'Tab', 'Escape', 'Backspace', 'Delete'])

async function remoteTapped(input: BrowserRemoteInput): Promise<void> {
  const press = input.type === 'click' || (input.type === 'mouse' && input.action === 'down')
  if (press && (input.button ?? 'left') === 'left') await tapPointer(input.x, input.y)
  await remoteNow(input)
  if (input.type === 'text') tapSafe((t) => t.text(input.text.slice(0, 2000)))
  else if (input.type === 'key' && TAP_KEYS.has(input.key)) tapSafe((t) => t.key(input.key, input.modifiers ?? []))
}

function remoteNow(input: BrowserRemoteInput): Promise<void> {
  return pageOf()
    .then(async (p) => {
      const m = p.mouse
      if (input.type === 'click') await m.click(input.x, input.y, { button: input.button ?? 'left', clickCount: input.clickCount ?? 1 })
      else if (input.type === 'mouse') {
        if (input.action === 'move') await m.move(input.x, input.y)
        else {
          await m.move(input.x, input.y)
          await (input.action === 'down' ? m.down : m.up).call(m, { button: input.button ?? 'left', clickCount: input.clickCount ?? 1 })
        }
      } else if (input.type === 'scroll') {
        await m.move(input.x, input.y)
        await m.wheel(-(input.dx ?? 0), -input.dy)
      } else if (input.type === 'text') await p.keyboard.insertText(input.text.slice(0, 2000))
      else if (input.type === 'key') await pressKey(p, input.key, input.modifiers ?? [])
    })
    .catch(() => undefined)
}

// ---------- Lo que hacen los agentes ----------

/** Sin ventana, el navegador está listo siempre que haya Edge o Chrome (si no, la primera acción lo dice). */
export function browserReady(): boolean {
  return true
}

export function useByAgent(who: BrowserAgent, action: string): void {
  if (stopped.has(who.taskId)) throw new Error('El usuario ha parado tu uso del navegador en esta tarea. No lo vuelvas a usar: sigue sin él y explica lo que falta.')
  agentNow = { taskId: who.taskId, name: who.agentName, taskTitle: who.taskTitle, action }
  if (agentTimer) clearTimeout(agentTimer)
  agentTimer = setTimeout(() => {
    agentNow = null
    pushState()
  }, 12000)
  const first = !revealed.has(who.taskId)
  if (first) {
    revealed.add(who.taskId)
    if (revealed.size > 500) revealed.delete(revealed.values().next().value as string)
  }
  pushState(first)
}

async function settle(maxMs = 12000): Promise<void> {
  const p = await pageOf()
  await new Promise((r) => setTimeout(r, 250))
  await p.waitForLoadState('load', { timeout: maxMs }).catch(() => undefined)
  await new Promise((r) => setTimeout(r, 500))
  titleNow = await p.title().catch(() => titleNow)
  await historial(p)
}

function framesOf(p: Page): Frame[] {
  const main = p.mainFrame()
  const rest = p.frames().filter((f) => f !== main && !f.isDetached() && /^https?:|^about:/.test(f.url() || 'about:'))
  return [main, ...rest].slice(0, MAX_FRAMES)
}

async function inFrame<T>(frame: Frame, code: string): Promise<T | null> {
  try {
    return (await Promise.race([frame.evaluate(code) as Promise<T>, new Promise<null>((r) => setTimeout(() => r(null), 6000))])) as T | null
  } catch {
    return null
  }
}

export function stateForAgent(): string {
  const st = browserState()
  if (chatWebOf(st.url)) return CHAT_WEB_AGENT_BLOCK
  if (!st.url) return 'El navegador de kywai está en una página en blanco. Usa navegador_ir para abrir una dirección o pide al usuario que entre en su cuenta en la pestaña «Navegador».'
  return `Página: ${st.title || '(sin título)'}\nDirección: ${st.url}${st.loading ? '\n(Aún está cargando.)' : ''}${st.canGoBack ? '\nSe puede volver atrás.' : ''}`
}

export async function readForAgent(part = 1): Promise<string> {
  noChatWeb()
  const p = await pageOf()
  await settle(6000)
  frames = framesOf(p)
  const reads: (FrameRead | null)[] = []
  for (let i = 0; i < frames.length; i++) reads.push(await inFrame<FrameRead>(frames[i], READ_SCRIPT(i === 0 ? 'e' : `f${i}e`)))
  const st = browserState()
  const out: string[] = [`Página: ${st.title || '(sin título)'}`, `Dirección: ${st.url || BLANK_URL}`]
  const main = reads[0]
  if (main) out.push(`Desplazamiento: ${main.scroll.y} de ${main.scroll.max} px`)
  const texts: string[] = []
  const elements: string[] = []
  reads.forEach((r, i) => {
    if (!r || (!r.visible && i > 0)) return
    const head = i === 0 ? '' : `\n[Marco ${i}: ${frames[i].url().slice(0, 120)}]\n`
    if (r.text.trim()) texts.push(head + r.text)
    if (r.elements.length) elements.push(...(i === 0 ? r.elements : [`[Marco ${i}]`, ...r.elements]))
  })
  const full = texts.join('\n')
  const parts = Math.max(1, Math.ceil(full.length / READ_CHARS))
  const n = Math.min(Math.max(1, Math.floor(part)), parts)
  out.push('', `## Texto${parts > 1 ? ` (parte ${n} de ${parts}; pide parte=${n < parts ? n + 1 : 1} para seguir)` : ''}`, full.slice((n - 1) * READ_CHARS, n * READ_CHARS) || '(la página no tiene texto visible)')
  if (n === 1) {
    out.push('', '## Elementos (usa su referencia con navegador_clic o navegador_escribir; valen hasta la próxima lectura)')
    out.push(elements.length ? elements.slice(0, MAX_ELEMENTS + 20).join('\n') : '(ninguno)')
    if (elements.length > MAX_ELEMENTS + 20) out.push(`… y ${elements.length - MAX_ELEMENTS - 20} más (desplázate o lee de nuevo para verlos)`)
  }
  return out.join('\n')
}

const NO_SHOT = 'No se pudo hacer la captura del navegador de kywai (¿hay Edge o Chrome en este equipo?).'

/** Lo que se ve, en PNG de como mucho 1600 px de ancho. */
async function shot1600(): Promise<Buffer> {
  const png = await capture()
  if (!png) throw new Error(NO_SHOT)
  return size.width > 1600 ? ((await (await import('sharp')).default(png).resize({ width: 1600 }).png().toBuffer()) as Buffer) : png
}

/** «Modo diseño»: espera a que pulses un elemento de la página (ver PICK_SCRIPT). null si sales con Esc. */
export async function pickElementForUser(): Promise<DesignPick | null> {
  if (!page || page.isClosed() || !page.url() || page.url() === BLANK_URL) throw new Error(tr('Abre antes una web en el navegador de kywai.'))
  return ((await page.evaluate(PICK_SCRIPT)) as DesignPick | null) ?? null
}

export async function captureForAgent(): Promise<Buffer> {
  noChatWeb()
  await settle(6000)
  return shot1600()
}

export async function markForAgent(ref?: string): Promise<MarkedShot> {
  noChatWeb()
  const p = await pageOf()
  await settle(6000)
  let box: ShotBox | undefined
  let label: string | undefined
  let viewSize: { w: number; h: number } | null = null
  let aim: ShotTarget | undefined
  if (ref) {
    const t = target(ref)
    const info = await inFrame<MarkInfo>(t.frame, MARK_SCRIPT(t.ref))
    if (!info?.found) throw new Error(`No encuentro ${ref}: lee la página otra vez (navegador_leer)`)
    label = info.secret ? '' : info.label
    if (t.frame === p.mainFrame() && info.left !== undefined && info.top !== undefined && info.w && info.h) box = { x: info.left, y: info.top, w: info.w, h: info.h }
    if (info.vw && info.vh) viewSize = { w: info.vw, h: info.vh }
    if (info.target && t.frame === p.mainFrame()) aim = info.target
    await new Promise((r) => setTimeout(r, 200))
  }
  viewSize ??= { w: size.width, h: size.height }
  const blur = cleanBoxes(await inFrame<unknown>(p.mainFrame(), SENSITIVE_SCRIPT), viewSize)
  const png = await shot1600()
  const st = browserState()
  return { png, view: viewSize, ...(box ? { box } : {}), ...(label ? { label } : {}), ...(blur.length ? { blur } : {}), ...(aim ? { target: aim } : {}), url: st.url, title: st.title }
}

/** «/manual yo»: la captura de justo antes de TU clic en (x, y). null si no hay página. */
export async function markAtForUser(x: number, y: number): Promise<(MarkedShot & { editable: boolean; secret: boolean }) | null> {
  if (!page || page.isClosed()) return null
  const url = page.url()
  if (!url || url === BLANK_URL || url === 'about:blank' || chatWebOf(url)) return null
  const info = await inFrame<MarkInfo & { editable?: boolean }>(page.mainFrame(), AT_SCRIPT(x, y))
  const viewSize = info?.vw && info.vh ? { w: info.vw, h: info.vh } : { w: size.width, h: size.height }
  const blur = cleanBoxes(await inFrame<unknown>(page.mainFrame(), SENSITIVE_SCRIPT), viewSize)
  const png = await shot1600().catch(() => null)
  if (!png) return null
  const st = browserState()
  const box = info?.found && info.left !== undefined && info.top !== undefined && info.w && info.h ? { x: info.left, y: info.top, w: info.w, h: info.h } : { x: x - 14, y: y - 14, w: 28, h: 28 }
  return {
    png,
    view: viewSize,
    box,
    ...(info?.found && !info.secret && info.label ? { label: info.label } : {}),
    ...(blur.length ? { blur } : {}),
    ...(info?.target ? { target: info.target } : {}),
    editable: !!info?.editable,
    secret: !!info?.secret,
    url: st.url,
    title: st.title
  }
}

export async function goForAgent(url: string): Promise<string> {
  const safe = safeUrl(url)
  if (!safe) throw new Error('Solo se pueden abrir direcciones http o https')
  if (chatWebOf(safe)) throw new Error(CHAT_WEB_AGENT_BLOCK)
  const p = await pageOf()
  await p.goto(safe, { timeout: 30_000 }).catch(() => undefined)
  await settle()
  return stateForAgent()
}

export async function backForAgent(): Promise<string> {
  noChatWeb()
  const p = await pageOf()
  await historial(p)
  if (!back) throw new Error('No hay página anterior')
  await p.goBack().catch(() => undefined)
  await settle()
  return stateForAgent()
}

export async function scrollForAgent(direction: 'abajo' | 'arriba', ref?: string): Promise<string> {
  noChatWeb()
  const p = await pageOf()
  if (ref) {
    const t = target(ref)
    const ok = await inFrame<boolean>(t.frame, `(() => { const el = document.querySelector('[data-kywai-ref="${t.ref}"]'); if (!el) return false; el.scrollIntoView({ block: 'center' }); return true })()`)
    if (!ok) throw new Error(`No encuentro ${ref}: lee la página otra vez (navegador_leer)`)
  } else {
    const dy = direction === 'arriba' ? -0.85 : 0.85
    await inFrame(p.mainFrame(), `(() => { const s = document.scrollingElement || document.documentElement; const big = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > innerHeight * 0.4).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0]; const el = s.scrollHeight > innerHeight + 40 ? s : (big || s); el.scrollBy(0, Math.round(${dy} * (el === s ? innerHeight : el.clientHeight))) })()`)
  }
  await new Promise((r) => setTimeout(r, 400))
  poke()
  return `Hecho. ${stateForAgent()}\nLee la página otra vez para ver lo nuevo.`
}

function target(ref: string): { frame: Frame; ref: string } {
  const m = /^(?:f(\d{1,2}))?e(\d{1,5})$/.exec(ref.trim())
  if (!m) throw new Error(`Referencia no válida: «${ref}». Usa las de navegador_leer (p. ej. e12 o f1e3).`)
  const frame = frames[m[1] ? Number(m[1]) : 0]
  if (!frame || frame.isDetached()) throw new Error('La página ha cambiado desde la última lectura: lee otra vez (navegador_leer)')
  return { frame, ref: ref.trim() }
}

export async function describeRef(ref: string): Promise<{ label: string; site: string }> {
  noChatWeb()
  const t = target(ref)
  const info = await inFrame<ElementInfo>(t.frame, INFO_SCRIPT(t.ref))
  if (!info?.found) throw new Error(`No encuentro ${ref}: lee la página otra vez (navegador_leer)`)
  if (info.secret) throw new Error('Ese campo es una contraseña, un código o una tarjeta: lo rellena el usuario, nunca un agente.')
  return { label: `«${info.label || info.tag}» (${info.tag})`, site: siteOf(browserState().url) }
}

export async function clickForAgent(ref: string): Promise<string> {
  noChatWeb()
  const p = await pageOf()
  const t = target(ref)
  const info = await inFrame<ElementInfo>(t.frame, INFO_SCRIPT(t.ref))
  if (!info?.found) throw new Error(`No encuentro ${ref}: lee la página otra vez (navegador_leer)`)
  await markAgent(t.frame, info.x, info.y, tr('hace clic'))
  await new Promise((r) => setTimeout(r, 350))
  if (t.frame === p.mainFrame() && info.x !== undefined && info.y !== undefined) await p.mouse.click(info.x, info.y)
  else await t.frame.click(`[data-kywai-ref="${t.ref}"]`, { timeout: 5000 }).catch(() => undefined)
  poke(120)
  await settle()
  return `Clic hecho en ${info.label ? `«${info.label}»` : ref}. ${stateForAgent()}\nLee la página otra vez para ver el resultado.`
}

export async function typeForAgent(ref: string, text: string, submit: boolean): Promise<string> {
  noChatWeb()
  const p = await pageOf()
  const t = target(ref)
  const info = await inFrame<ElementInfo>(t.frame, INFO_SCRIPT(t.ref))
  if (!info?.found) throw new Error(`No encuentro ${ref}: lee la página otra vez (navegador_leer)`)
  if (info.secret) throw new Error('Ese campo es una contraseña, un código o una tarjeta: lo rellena el usuario, nunca un agente.')
  if (info.tag === 'select') {
    const ok = await inFrame<boolean>(
      t.frame,
      `(() => { const el = document.querySelector('[data-kywai-ref="${t.ref}"]'); const want = ${JSON.stringify(text.trim().toLowerCase())}; const o = [...el.options].find((o) => o.text.trim().toLowerCase() === want || o.value.toLowerCase() === want) || [...el.options].find((o) => o.text.trim().toLowerCase().includes(want)); if (!o) return false; el.value = o.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true })()`
    )
    if (!ok) throw new Error(`Esa lista no tiene la opción «${text}»`)
  } else {
    await inFrame(
      t.frame,
      `(() => { const el = document.querySelector('[data-kywai-ref="${t.ref}"]'); if (!el) return; el.focus(); if (typeof el.select === 'function') el.select(); else { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r) } })()`
    )
    await markAgent(t.frame, info.x, info.y, tr('escribe'))
    await new Promise((r) => setTimeout(r, 80))
    if (text) await p.keyboard.insertText(text.slice(0, 5000))
    else await p.keyboard.press('Delete')
    if (submit) await p.keyboard.press('Enter')
  }
  poke(120)
  await settle(submit ? 12000 : 2000)
  return `Escrito en ${info.label ? `«${info.label}»` : ref}${submit ? ' y enviado con Intro' : ''}. ${stateForAgent()}`
}

export async function keyForAgent(key: string): Promise<string> {
  noChatWeb()
  await pressKey(await pageOf(), key)
  poke(120)
  await settle(4000)
  return `Tecla ${key} pulsada. ${stateForAgent()}`
}

/** Cierra el navegador (al salir del núcleo). */
export async function closeBrowser(): Promise<void> {
  const c = await ctx?.catch(() => null)
  ctx = null
  page = null
  await c?.close().catch(() => undefined)
}
