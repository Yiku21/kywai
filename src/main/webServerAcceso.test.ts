import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp' }, shell: {},  }))

describe('accessJumpPage', () => {
  it('salta a la ruta pedida desde la propia página (sin 302)', async () => {
    const { accessJumpPage } = await import('./webServer')
    const html = accessJumpPage('/__kywai/entrar-nube?inicio=1')
    expect(html).toContain('content="0;url=/__kywai/entrar-nube?inicio=1"')
    expect(html).toContain('location.replace("/__kywai/entrar-nube?inicio=1")')
  })

  it('no deja meter nada raro en la página', async () => {
    const { accessJumpPage } = await import('./webServer')
    const html = accessJumpPage('/"><script>alert(1)</script>')
    expect(html).not.toContain('<script>alert')
    expect(html).toContain('url=/scriptalert1/script"')
  })
})
