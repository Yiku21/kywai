// Disparadores de las apps conectadas (20 nov 2026; idea de Manus Automations y Zapier): una rutina que arranca
// cuando pasa algo en Gmail, Calendar, GitHub… Composio vigila la app y avisa al portal de kywai; aquí se habla con
// ese portal usando el mismo acceso que la extensión «Apps conectadas» (su dirección y su token), así que funciona
// igual en kywai Cloud y en la instalación propia enlazada, sin abrir ningún puerto.
import { tr } from '@shared/i18n'
import type { AppTriggerOption } from '@shared/types'
import type { AppEvent } from './routines'

export interface AppsPortal {
  base: string
  headers: Record<string, string>
}

/** El portal y su token a partir de la extensión «composio» (https://cuenta.kywai.app/mcp/apps + Authorization). */
export function portalFrom(server: { url?: string; headers?: Record<string, string> } | undefined | null): AppsPortal | null {
  if (!server?.url) return null
  try {
    const u = new URL(server.url)
    if (u.protocol !== 'https:' || !u.pathname.startsWith('/mcp/apps')) return null
    const auth = Object.entries(server.headers ?? {}).find(([k]) => k.toLowerCase() === 'authorization')?.[1]
    return auth ? { base: u.origin, headers: { Authorization: auth } } : null
  } catch {
    return null
  }
}

export class AppTriggers {
  constructor(
    private portal: () => AppsPortal | null,
    private fetchFn: typeof fetch = fetch
  ) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const p = this.portal()
    if (!p) throw new Error(tr('Primero conecta tus apps (Ajustes → Conectores).'))
    const r = await this.fetchFn(p.base + path, {
      method,
      headers: { ...p.headers, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000)
    })
    const text = await r.text()
    if (!r.ok) {
      // Flask devuelve el motivo en el HTML de error: se saca la frase.
      const why = /<p>([^<]{3,300})<\/p>/.exec(text)?.[1] ?? ''
      throw new Error(why || tr('El portal de kywai no respondió ({code})', { code: r.status }))
    }
    return (text ? JSON.parse(text) : {}) as T
  }

  /** Lo que puede pasar en una app (los disparadores que no piden rellenar nada). */
  async options(app: string): Promise<AppTriggerOption[]> {
    if (!/^[a-z0-9][a-z0-9_]{1,59}$/.test(app)) throw new Error(tr('App no válida'))
    const r = await this.call<{ types?: Array<{ slug: string; name: string; description?: string }>; error?: string }>('GET', `/api/apps/disparadores?app=${encodeURIComponent(app)}`)
    if (r.error && !r.types?.length) throw new Error(r.error)
    return (r.types ?? []).map((t) => ({ slug: t.slug, name: t.name, ...(t.description ? { description: t.description } : {}) }))
  }

  /** Activa el disparador en el portal y devuelve su id (va en la rutina). */
  async create(slug: string): Promise<{ id: string; app: string }> {
    const r = await this.call<{ id: string; app: string }>('POST', '/api/apps/disparadores', { slug })
    if (!r.id) throw new Error(tr('El portal de kywai no devolvió el disparador'))
    return r
  }

  async drop(id: string): Promise<void> {
    await this.call('DELETE', `/api/apps/disparadores/${encodeURIComponent(id)}`)
  }

  async events(): Promise<AppEvent[]> {
    if (!this.portal()) return []
    const r = await this.call<{ events?: AppEvent[] }>('GET', '/api/apps/eventos')
    return (r.events ?? []).filter((e) => e && typeof e.triggerId === 'string' && typeof e.data === 'string')
  }
}
