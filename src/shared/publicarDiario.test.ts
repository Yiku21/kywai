import { expect, it, vi } from 'vitest'
// @ts-expect-error: es un script de Node sin tipos
import { principal, publicarEscritorio } from '../../scripts/publicar-diario.mjs'

const vieja = { id: 1, status: 'completed', conclusion: 'success' }
const nueva = (status: string, conclusion: string | null) => ({ id: 2, status, conclusion })
const conVueltas = (...lista: unknown[][]) => ({
  leer: vi.fn(async (ruta: string): Promise<Record<string, unknown>> =>
    ruta.endsWith('/releases/latest') ? { tag_name: 'v1.514.1' } : { workflow_runs: lista.length > 1 ? lista.shift() : lista[0] }),
  avisar: vi.fn(async () => null),
  instaladores: vi.fn(async () => null)
})

it('espera a la vuelta que ha pedido, no a una anterior ya terminada', async () => {
  const api = conVueltas([vieja], [vieja], [nueva('in_progress', null), vieja], [nueva('completed', 'success'), vieja])
  expect(await publicarEscritorio({ api, forzar: true, dormir: async () => {} })).toBe('success')
  expect(api.avisar).toHaveBeenCalledWith('publicar-escritorio', { forzar: true })
  expect(api.leer).toHaveBeenCalledTimes(4)
})

it('un corte de red mientras espera no la para, y al pasar el tope lo dice', async () => {
  let hora = 0
  const api = conVueltas([vieja])
  api.leer.mockResolvedValueOnce({ workflow_runs: [vieja] }).mockRejectedValueOnce(new Error('red'))
  const r = await publicarEscritorio({ api, tope: 60, ahora: () => hora, dormir: async () => { hora += 20 } })
  expect(r).toBe('sin-terminar')
})

it('pide los instaladores de esa Release después de publicar, y también si la publicación falla (y sale en rojo)', async () => {
  vi.useFakeTimers()
  for (const [final, codigo] of [['success', 0], ['failure', 1]] as const) {
    const api = conVueltas([vieja], [nueva('completed', final), vieja])
    const r = principal([], api)
    await vi.runAllTimersAsync()
    expect(await r).toBe(codigo)
    expect(api.instaladores).toHaveBeenCalledExactlyOnceWith('v1.514.1')
  }
  vi.useRealTimers()
})

it('--comprobar no publica nada', async () => {
  const api = conVueltas([vieja])
  expect(await principal(['--comprobar'], api)).toBe(0)
  expect(api.avisar).toHaveBeenCalledExactlyOnceWith('comprobar-aviso', {})
  expect(api.instaladores).not.toHaveBeenCalled()
})
