import { describe, expect, it, vi } from 'vitest'
import { Lease, once } from './arriendo'

describe('soltar lo que ocupa una tarea', () => {
  it('cada cosa una sola vez, de la última a la primera', () => {
    const out: string[] = []
    const l = new Lease()
    l.add(() => out.push('agente'))
    const early = l.add(() => out.push('herramientas'))
    l.add(() => out.push('reloj'))
    early()
    l.dispose()
    l.dispose()
    expect(out).toEqual(['herramientas', 'reloj', 'agente'])
  })

  it('si algo falla al soltarse, lo demás se suelta igual', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const l = new Lease()
    const ok = vi.fn()
    l.add(ok)
    l.add(() => {
      throw new Error('x')
    })
    expect(() => l.dispose()).not.toThrow()
    expect(ok).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('lo que se coge después de cerrar se suelta en el acto', () => {
    const l = new Lease()
    l.dispose()
    const drop = vi.fn()
    l.add(drop)()
    expect(drop).toHaveBeenCalledTimes(1)
    const f = vi.fn()
    const g = once(f)
    g()
    g()
    expect(f).toHaveBeenCalledTimes(1)
  })
})
