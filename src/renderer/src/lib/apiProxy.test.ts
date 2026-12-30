import { describe, expect, it, vi } from 'vitest'
import { methodProxy } from './apiProxy'

describe('methodProxy (acceso web)', () => {
  it('devuelve siempre la misma función para el mismo método', () => {
    const api = methodProxy<Record<string, (...a: unknown[]) => Promise<unknown>>>({}, async () => null)
    expect(api.myYoutube).toBe(api.myYoutube)
    expect(api.getConfig).not.toBe(api.myYoutube)
  })

  it('las funciones llaman al motor con el nombre y los argumentos', async () => {
    const call = vi.fn(async () => 'ok')
    const api = methodProxy<Record<string, (...a: unknown[]) => Promise<unknown>>>({}, call)
    await expect(api.listProjects(1, 'a')).resolves.toBe('ok')
    expect(call).toHaveBeenCalledWith('listProjects', [1, 'a'])
  })

  it('lo propio de la web gana a la llamada al motor y también es estable', () => {
    const own = vi.fn()
    const api = methodProxy<Record<string, unknown>>({ pickFiles: own }, async () => null)
    expect(api.pickFiles).toBe(own)
  })
})
