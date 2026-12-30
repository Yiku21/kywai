import { describe, expect, it, vi } from 'vitest'
import { interpretarVoz } from './interpretarVoz'
import { valeInterpretar } from '@shared/interpretarVoz'

const said = 'Escribe a Marta para pasar la cita al jueves'

describe('interpretar lo que digo', () => {
  it('pide reescribir lo dicho con los estilos y las palabras elegidos', async () => {
    const ask = vi.fn(async (_: string) => ({ ok: true as const, text: '«Escribe un correo a Marta: que la cita pase al jueves.»' }))
    expect(await interpretarVoz({ text: said, palabras: 'Yamila', estilos: ['correo', 'raro'], propia: 'Sin emojis.' }, ask)).toBe('Escribe un correo a Marta: que la cita pase al jueves.')
    for (const x of [said, 'Yamila', 'Un correo:', 'Sin emojis.']) expect(ask.mock.calls[0][0]).toContain(x)
  })
  it('si no hay respuesta o se pone a hacer el encargo, queda lo dicho', async () => {
    expect(await interpretarVoz({ text: said }, async () => ({ ok: false }))).toBe(said)
    expect(await interpretarVoz({ text: said }, async () => ({ ok: true, text: 'x'.repeat(5000) }))).toBe(said)
    await expect(interpretarVoz({ text: ' ' }, async () => ({ ok: false }))).rejects.toThrow()
  })
  it('las órdenes y las respuestas cortas van tal cual', () => {
    expect(valeInterpretar('/arreglar el login no deja entrar')).toBe(false)
    expect(valeInterpretar('Sí, el azul')).toBe(false)
    expect(valeInterpretar(said)).toBe(true)
    expect(valeInterpretar('请帮我把首页的加载速度提高一点')).toBe(true)
  })
})
