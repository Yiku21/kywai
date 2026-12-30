import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ session: { fromPartition: () => ({}) } }))
vi.mock('./events', () => ({ emit: vi.fn() }))

describe('Tomar el control del navegador', () => {
  it('los agentes esperan mientras lo tienes y siguen al devolverlo', async () => {
    const { holdBrowser, waitForControl, browserState } = await import('./browser')
    await waitForControl(50)
    holdBrowser(true)
    expect(browserState().held).toBe(true)
    let done = false
    const waiting = waitForControl(5000).then(() => (done = true))
    await new Promise((r) => setTimeout(r, 30))
    expect(done).toBe(false)
    holdBrowser(false)
    await waiting
    expect(done).toBe(true)
    expect(browserState().held).toBeUndefined()
  })

  it('si no lo devuelves a tiempo, el agente deja el navegador', async () => {
    const { holdBrowser, waitForControl } = await import('./browser')
    holdBrowser(true)
    await expect(waitForControl(20)).rejects.toThrow(/tomado el control/)
    holdBrowser(false)
  })

  it('el punto del agente no toca el ratón y lleva su nombre', async () => {
    const { AGENT_DOT_SCRIPT } = await import('./browser')
    const js = AGENT_DOT_SCRIPT(120, 80, 'Claude', 200, 'hace clic')
    expect(js).toContain('pointer-events:none')
    expect(js).toContain('Claude · hace clic')
    expect(() => new Function(js)).not.toThrow()
  })
})
