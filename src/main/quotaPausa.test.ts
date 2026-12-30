// Con kywai Cloud en la ventana, este equipo no abre Codex ni los demás programas para leer una cuota que nadie mira.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'

vi.mock('./sistema', () => ({ app: {} }))
const probeCodex = vi.fn(async () => null)
const leerSesiones = vi.fn(async () => null)
vi.mock('./quotaProbe', async (orig) => ({
  ...(await orig<typeof import('./quotaProbe')>()),
  probeCodexRateLimits: probeCodex,
  probeClaudeUsage: vi.fn(async () => null)
}))
vi.mock('./agents/codex', async (orig) => ({ ...(await orig<typeof import('./agents/codex')>()), readCodexRateLimits: leerSesiones }))
const { initQuota, startQuotaTimer, stopQuota } = await import('./quota')

const folder = mkdtempSync(join(tmpdir(), 'kywai-quota-pausa-'))
const cfg = { ...structuredClone(DEFAULT_CONFIG), agents: DEFAULT_CONFIG.agents.filter((a) => a.provider === 'codex').map((a) => ({ ...a, enabled: true })) }
const MIN = 60_000

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  initQuota(folder, () => cfg, () => cfg.agents)
})
afterEach(() => {
  stopQuota()
  vi.useRealTimers()
})
afterAll(() => rmSync(folder, { recursive: true, force: true }))

it('en este equipo pregunta a Codex al abrir y cada 5 minutos', async () => {
  startQuotaTimer()
  await vi.advanceTimersByTimeAsync(0)
  expect(probeCodex).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(10 * MIN)
  expect(probeCodex).toHaveBeenCalledTimes(3)
})

it('en pausa no abre Codex ni lee su carpeta, y al volver pregunta en menos de un minuto', async () => {
  let pausa = true
  startQuotaTimer(() => pausa)
  await vi.advanceTimersByTimeAsync(30 * MIN)
  expect(probeCodex).not.toHaveBeenCalled()
  expect(leerSesiones).not.toHaveBeenCalled()
  pausa = false
  await vi.advanceTimersByTimeAsync(MIN)
  expect(probeCodex).toHaveBeenCalledTimes(1)
  expect(leerSesiones).toHaveBeenCalled()
  // Y si vuelves a la nube, se para otra vez.
  pausa = true
  await vi.advanceTimersByTimeAsync(20 * MIN)
  expect(probeCodex).toHaveBeenCalledTimes(1)
})
