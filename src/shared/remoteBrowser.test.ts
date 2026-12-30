import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { REMOTE_BROWSER_READ_TOOLS, REMOTE_BROWSER_TOOL_NAMES, hostOf, isRemoteBrowserTool, sensitiveLabel } from './remoteBrowser'

interface Rules {
  sensitiveLabel(l: string): boolean
  hostOf(u: string): string
  allowableHost(h: string): boolean
  siteAllowed(h: string, list: string[]): boolean
  originPattern(h: string): string
  privateField(f: { type?: string; autocomplete?: string; name?: string; id?: string }): boolean
  agentHue(n: string): number
}
const rules = createRequire(import.meta.url)('../../extension-navegador/lib/rules.js') as Rules
const i18n = createRequire(import.meta.url)('../../extension-navegador/lib/i18n.js') as { t(k: string, l: string, v?: Record<string, string>): string; keys: string[]; LANGS: string[] }

describe('extensión del navegador: reglas', () => {
  it('el motor y la extensión dicen lo mismo de lo sensible', () => {
    const labels = ['Pagar ahora', 'Comprar', 'Eliminar cuenta', 'Enviar', 'Publicar', 'Confirmar pedido', 'Delete', 'Place order', 'Send money', 'Guardar', 'Siguiente', 'Buscar', 'Cancelar', 'Ver detalles', 'Sign in', 'Post']
    for (const l of labels) expect(rules.sensitiveLabel(l), l).toBe(sensitiveLabel(l))
    expect(sensitiveLabel('Pagar ahora')).toBe(true)
    expect(sensitiveLabel('Buscar')).toBe(false)
    expect(sensitiveLabel('Guardar borrador')).toBe(false)
    for (const u of ['https://www.Ejemplo.com/a?b=1', 'http://x.org', 'chrome://settings', 'file:///etc/passwd', 'javascript:alert(1)', 'no es url']) expect(rules.hostOf(u), u).toBe(hostOf(u))
    expect(hostOf('https://www.Ejemplo.com/a')).toBe('ejemplo.com')
    expect(hostOf('chrome://settings')).toBe('')
  })

  it('solo se pueden permitir sitios de verdad, nunca locales ni la cuenta de kywai', () => {
    for (const ok of ['ejemplo.com', 'mail.google.com', 'app.gohighlevel.com']) expect(rules.allowableHost(ok), ok).toBe(true)
    for (const no of ['', 'localhost', '192.168.1.1', '127.0.0.1', 'router.local', 'cuenta.kywai.app', 'sin-punto', '.ejemplo.com', 'a b.com', 'x.internal']) expect(rules.allowableHost(no), no).toBe(false)
  })

  it('un sitio permitido incluye sus subdominios, pero no los parecidos', () => {
    const list = ['ejemplo.com']
    expect(rules.siteAllowed('ejemplo.com', list)).toBe(true)
    expect(rules.siteAllowed('mail.ejemplo.com', list)).toBe(true)
    expect(rules.siteAllowed('malejemplo.com', list)).toBe(false)
    expect(rules.siteAllowed('ejemplo.com.malo.net', list)).toBe(false)
    expect(rules.siteAllowed('', list)).toBe(false)
    expect(rules.siteAllowed('ejemplo.com', [])).toBe(false)
    // Permitir kywai.app no abre la cuenta.
    expect(rules.siteAllowed('www.kywai.app', ['kywai.app'])).toBe(true)
    expect(rules.siteAllowed('cuenta.kywai.app', ['kywai.app'])).toBe(false)
    expect(rules.originPattern('ejemplo.com')).toBe('*://*.ejemplo.com/*')
  })

  it('nunca toca contraseñas, códigos de un solo uso ni tarjetas', () => {
    expect(rules.privateField({ type: 'password' })).toBe(true)
    expect(rules.privateField({ type: 'text', autocomplete: 'one-time-code' })).toBe(true)
    expect(rules.privateField({ type: 'text', autocomplete: 'cc-number' })).toBe(true)
    expect(rules.privateField({ type: 'text', autocomplete: 'current-password' })).toBe(true)
    expect(rules.privateField({ type: 'text', name: 'card_number' })).toBe(true)
    expect(rules.privateField({ type: 'text', id: 'cvv' })).toBe(true)
    expect(rules.privateField({ type: 'tel', name: 'otp' })).toBe(true)
    expect(rules.privateField({ type: 'text', name: 'email', autocomplete: 'email' })).toBe(false)
    expect(rules.privateField({ type: 'search', name: 'q' })).toBe(false)
  })

  it('las herramientas del agente y las del motor coinciden', () => {
    expect(isRemoteBrowserTool('mi_navegador_clic')).toBe(true)
    expect(isRemoteBrowserTool('navegador_clic')).toBe(false)
    expect(isRemoteBrowserTool('mi_navegador_describir')).toBe(false)
    for (const t of REMOTE_BROWSER_READ_TOOLS) expect(REMOTE_BROWSER_TOOL_NAMES).toContain(t)
    expect(REMOTE_BROWSER_READ_TOOLS).not.toContain('mi_navegador_clic')
    expect(rules.agentHue('Claude')).toBeGreaterThanOrEqual(0)
  })

  it('todos los textos de la extensión están en los 6 idiomas', () => {
    expect(i18n.LANGS).toEqual(['es', 'en', 'pt', 'fr', 'zh', 'hi'])
    for (const k of i18n.keys) for (const l of i18n.LANGS) expect(i18n.t(k, l), `${k}/${l}`).not.toBe(k)
    expect(i18n.t('page_using', 'en', { agent: 'Codex' })).toBe('Codex is using this tab')
  })
})

// ---- La extensión de verdad (background.js) con un Chrome de mentira ----
// Dos pestañas en la misma ventana: «ejemplo.com» (permitido) y «banco.com» (no permitido). La captura de mentira
// devuelve la dirección de la pestaña que se ve en ese momento, así se sabe de cuál es la imagen.
interface Pestana { id: number; windowId: number; url: string; title: string; active: boolean; status: string; incognito: boolean }
interface Ganchos {
  alActivar?: (id: number, c: ChromeFalso) => void
  alCapturar?: (c: ChromeFalso) => void
  alInyectar?: (id: number, c: ChromeFalso) => void
}
interface ChromeFalso {
  tabs: Map<number, Pestana>
  activar(id: number): void
  navegar(id: number, url: string): void
  operaciones: string[]
}
type Salida = string | { text: string; image: { data: string; mimeType: string } }

function cargarExtension(activa: number, ganchos: Ganchos = {}): { run(name: string, args: Record<string, unknown>, agent: string, runId: string): Promise<Salida>; c: ChromeFalso } {
  const evento = () => {
    const fns: Array<(...a: unknown[]) => void> = []
    return { fns, addListener: (f: (...a: unknown[]) => void) => fns.push(f), removeListener: (f: (...a: unknown[]) => void) => fns.splice(fns.indexOf(f) >>> 0, 1), fire: (...a: unknown[]) => [...fns].forEach((f) => f(...a)) }
  }
  const ev = { onActivated: evento(), onUpdated: evento(), onRemoved: evento(), onDetached: evento(), onAttached: evento(), onReplaced: evento() }
  const tabs = new Map<number, Pestana>()
  for (const [id, url] of [[1, 'https://ejemplo.com/panel'], [2, 'https://banco.com/cuentas']] as const) tabs.set(id, { id, windowId: 7, url, title: 'Página ' + id, active: id === activa, status: 'complete', incognito: false })
  const c: ChromeFalso = {
    tabs,
    operaciones: [],
    activar(id) {
      const t = tabs.get(id)!
      for (const o of tabs.values()) if (o.windowId === t.windowId) o.active = o.id === id
      ev.onActivated.fire({ tabId: id, windowId: t.windowId })
    },
    navegar(id, url) {
      tabs.get(id)!.url = url
      ev.onUpdated.fire(id, { url }, { ...tabs.get(id)! })
    }
  }
  const copia = (t: Pestana | undefined) => (t ? { ...t } : undefined)
  const sesion: Record<string, unknown> = {}
  const chrome = {
    runtime: { id: 'ext', onInstalled: evento(), onStartup: evento(), onMessage: evento(), getURL: (p: string) => 'chrome-extension://ext/' + p },
    i18n: { getUILanguage: () => 'es' },
    alarms: { create: () => {}, onAlarm: evento() },
    storage: {
      onChanged: evento(),
      local: { get: async (d: Record<string, unknown>) => ({ ...d, enabled: true, sites: ['ejemplo.com'] }), set: async () => {} },
      session: { get: async (d: Record<string, unknown>) => ({ ...d, ...sesion }), set: async (p: Record<string, unknown>) => void Object.assign(sesion, p) }
    },
    permissions: { contains: async () => true },
    windows: { get: async (id: number) => ({ id, focused: true }) },
    tabs: {
      ...ev,
      get: async (id: number) => {
        const t = copia(tabs.get(id))
        if (!t) throw new Error('No tab with id: ' + id)
        return t
      },
      query: async (q: { active?: boolean; windowId?: number }) => [...tabs.values()].filter((t) => (q.active === undefined || t.active === q.active) && (q.windowId === undefined || t.windowId === q.windowId)).map(copia),
      update: async (id: number, p: { active?: boolean; url?: string }) => {
        if (p.url) c.navegar(id, p.url)
        if (p.active) {
          c.activar(id)
          ganchos.alActivar?.(id, c)
        }
        return copia(tabs.get(id))
      },
      create: async () => {
        throw new Error('no hace falta en esta prueba')
      },
      goBack: async () => {},
      captureVisibleTab: async (windowId: number) => {
        ganchos.alCapturar?.(c)
        const vista = [...tabs.values()].find((t) => t.windowId === windowId && t.active)!
        return 'data:image/png;base64,' + Buffer.from('IMAGEN DE ' + vista.url).toString('base64')
      }
    },
    scripting: {
      executeScript: async (o: { target: { tabId: number }; files?: string[]; func?: (...a: unknown[]) => unknown; args?: unknown[] }) => {
        if (o.files) {
          ganchos.alInyectar?.(o.target.tabId, c)
          return [{ result: undefined }]
        }
        // Como Chrome: la función viaja como texto y corre en la página que haya en ese momento.
        const url = tabs.get(o.target.tabId)!.url
        const pagina = vm.createContext({
          location: { href: url },
          kywaiRules: rules,
          __kywaiOps: { read: async () => (c.operaciones.push('leer ' + url), 'Texto de ' + url) },
          __args: o.args
        })
        return [{ result: await vm.runInContext('(' + String(o.func) + ')(...__args)', pagina) }]
      }
    }
  }
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../extension-navegador')
  const ctx = vm.createContext({ chrome, console, setTimeout, clearTimeout, setInterval, clearInterval, URL, AbortSignal, fetch: async () => { throw new Error('sin red') } })
  ;(ctx as Record<string, unknown>).self = ctx
  ;(ctx as Record<string, unknown>).importScripts = (...files: string[]) => files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx))
  vm.runInContext(fs.readFileSync(path.join(dir, 'background.js'), 'utf8'), ctx)
  return { run: (ctx as unknown as { run: ReturnType<typeof cargarExtension>['run'] }).run, c }
}

const imagenDe = (r: Salida) => (typeof r === 'string' ? '' : Buffer.from(r.image.data, 'base64').toString())

describe('extensión del navegador: solo captura la pestaña permitida', () => {
  it('captura la pestaña permitida cuando es la que se ve', async () => {
    const { run } = cargarExtension(1)
    expect(imagenDe(await run('mi_navegador_captura', { pestana: 1 }, 'Claude', ''))).toBe('IMAGEN DE https://ejemplo.com/panel')
  })

  it('no entrega la imagen si al ponerla delante vuelve a verse otra pestaña', async () => {
    // La pestaña permitida está detrás; justo después de activarla la persona vuelve a la del banco.
    const { run } = cargarExtension(2, { alActivar: (id, c) => id === 1 && c.activar(2) })
    const r = await run('mi_navegador_captura', { pestana: 1 }, 'Claude', '').catch((e: Error) => ({ fallo: String(e.message) }))
    expect(r).toHaveProperty('fallo')
    expect(JSON.stringify(r)).not.toContain('banco')
  })

  it('no entrega la imagen si se cambia a otra pestaña durante la captura', async () => {
    const { run } = cargarExtension(1, { alCapturar: (c) => c.activar(2) })
    const r = await run('mi_navegador_captura', { pestana: 1 }, 'Claude', '').catch((e: Error) => ({ fallo: String(e.message) }))
    expect(r).toHaveProperty('fallo')
    expect(JSON.stringify(r)).not.toContain('banco')
  })

  it('no entrega la imagen si se ve otra pestaña durante la captura y se vuelve a la permitida antes de mirarlo', async () => {
    const { run } = cargarExtension(1, {
      alCapturar: (c) => {
        c.activar(2)
        // La imagen sale del banco; la vuelta llega antes de que la extensión compruebe nada.
        queueMicrotask(() => c.activar(1))
      }
    })
    const r = await run('mi_navegador_captura', { pestana: 1 }, 'Claude', '').catch((e: Error) => ({ fallo: String(e.message) }))
    expect(r).toHaveProperty('fallo')
    expect(JSON.stringify(r)).not.toContain('banco')
  })

  it('no entrega la imagen si la pestaña se va a un sitio no permitido durante la captura y vuelve', async () => {
    const { run } = cargarExtension(1, {
      alCapturar: (c) => {
        c.navegar(1, 'https://banco.com/robado')
        queueMicrotask(() => c.navegar(1, 'https://ejemplo.com/panel'))
      }
    })
    const r = await run('mi_navegador_captura', { pestana: 1 }, 'Claude', '').catch((e: Error) => ({ fallo: String(e.message) }))
    expect(r).toHaveProperty('fallo')
  })

  it('leer no lee la página si la pestaña se fue a un sitio no permitido justo antes', async () => {
    const { run, c } = cargarExtension(1, { alInyectar: (id, c) => c.navegar(id, 'https://banco.com/cuentas2') })
    const r = await run('mi_navegador_leer', { pestana: 1 }, 'Claude', '').catch((e: Error) => ({ fallo: String(e.message) }))
    expect(r).toHaveProperty('fallo')
    expect(c.operaciones).toEqual([])
  })

  it('leer sigue funcionando en un sitio permitido', async () => {
    const { run, c } = cargarExtension(1)
    expect(await run('mi_navegador_leer', { pestana: 1 }, 'Claude', '')).toBe('Texto de https://ejemplo.com/panel')
    expect(c.operaciones).toEqual(['leer https://ejemplo.com/panel'])
  })
})
