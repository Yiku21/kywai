import { describe, expect, it } from 'vitest'
import { pageFingerprint, visibleText } from './cheapCheck'

describe('vigía barato', () => {
  it('solo cuenta el texto visible', () => {
    expect(visibleText('<html><script>var t=Date.now()</script><style>a{}</style><p>Precio: <b>49 €</b></p><!-- x --></html>')).toBe('Precio: 49 €')
  })

  it('la huella no cambia si solo cambian los scripts, y sí si cambia el texto', async () => {
    const page = (body: string) => (async () => new Response(body, { headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch
    const a = await pageFingerprint('https://t.com', page('<p>49 €</p><script>1</script>'))
    const b = await pageFingerprint('https://t.com', page('<p>49 €</p><script>2</script>'))
    const c = await pageFingerprint('https://t.com', page('<p>45 €</p>'))
    expect(a).toBe(b)
    expect(c).not.toBe(a)
    expect(await pageFingerprint('https://t.com', (async () => new Response('', { status: 500 })) as unknown as typeof fetch)).toBeNull()
    expect(await pageFingerprint('file:///etc/passwd')).toBeNull()
  })
})
