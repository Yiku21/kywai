import { describe, expect, it, vi } from 'vitest'
import { CORREGIR_MAX } from '@shared/corregirTexto'
import { corregirTexto } from './corregirTexto'

describe('corregirTexto', () => {
  it('pide el cambio a quien coordina y devuelve solo el texto', async () => {
    const ask = vi.fn(async (_p: string) => ({ ok: true as const, text: '```\nHola a todos.\n```' }))
    expect(await corregirTexto({ text: 'Hola a todos los que estáis.', order: ' acórtalo ' }, ask)).toBe('Hola a todos.')
    expect(ask.mock.calls[0][0]).toContain('Hola a todos los que estáis.')
  })

  it('sin agente, con respuesta vacía o con datos malos falla, y nadie pierde su texto', async () => {
    await expect(corregirTexto({ text: 'a', order: 'b' }, async () => ({ ok: false }))).rejects.toThrow('Se queda como estaba')
    await expect(corregirTexto({ text: 'a', order: 'b' }, async () => ({ ok: true, text: '  ' }))).rejects.toThrow('Se queda como estaba')
    const ask = vi.fn()
    await expect(corregirTexto({ text: 'a'.repeat(CORREGIR_MAX + 1), order: 'b' }, ask)).rejects.toThrow('demasiado largo')
    await expect(corregirTexto({ text: 'a' }, ask)).rejects.toThrow()
    await expect(corregirTexto(null, ask)).rejects.toThrow()
    expect(ask).not.toHaveBeenCalled()
  })
})
