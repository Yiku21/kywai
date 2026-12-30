import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { AppConfig, CoworkEvent } from '@shared/types'
import { isAppConfig, publicConfig, withoutSecrets } from './configPublica'

vi.mock('./sistema', () => ({}))

const TOKEN = 'codigo-secreto-de-acceso-1234567890'
const cfg = (): AppConfig => ({ ...structuredClone(DEFAULT_CONFIG), workspaceRoot: '/tmp/w', webAccess: { enabled: true, port: 8787, token: TOKEN, restrictClients: true } })

describe('la configuración que sale del motor no lleva secretos', () => {
  it('getConfig y los demás que devuelven la configuración salen sin el código de acceso web', () => {
    const out = withoutSecrets(cfg())
    expect(JSON.stringify(out)).not.toContain(TOKEN)
    expect(out.webAccess).toEqual({ enabled: true, port: 8787, restrictClients: true, token: '' })
  })

  it('no cambia la configuración original', () => {
    const c = cfg()
    publicConfig(c)
    expect(c.webAccess.token).toBe(TOKEN)
  })

  it('webAccess va por lista: un campo nuevo no sale hasta añadirlo', () => {
    const c = cfg()
    ;(c.webAccess as unknown as Record<string, unknown>).otroSecreto = 'x-no-debe-salir'
    expect(JSON.stringify(publicConfig(c))).not.toContain('x-no-debe-salir')
  })

  it('lo que no es la configuración pasa tal cual', () => {
    const other = { url: 'https://x/?t=abc', webAccess: true }
    expect(withoutSecrets(other)).toBe(other)
    expect(withoutSecrets(null)).toBeNull()
    expect(isAppConfig(cfg())).toBe(true)
  })

  it('el aviso config.updated llega sin el código a quien escucha (ventana, web, Órbita, mods)', async () => {
    const { emit, tapEvents } = await import('./events')
    const seen: CoworkEvent[] = []
    const untap = tapEvents((e) => seen.push(e))
    emit({ kind: 'config.updated', config: cfg() })
    untap()
    expect(seen).toHaveLength(1)
    expect(JSON.stringify(seen[0])).not.toContain(TOKEN)
  })
})
