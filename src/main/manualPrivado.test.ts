import { describe, expect, it } from 'vitest'
import { SENSITIVE_SCRIPT, blurredShotHtml, cleanBoxes, isPhone, luhn, sensitiveMatches } from './manualPrivado'

describe('/manual: difuminar datos personales', () => {
  it('encuentra correos, teléfonos, tarjetas, IP e IBAN', () => {
    const text = 'Escribe a ana.ruiz@correo.es o llama al +34 612 345 678. Tarjeta 4111 1111 1111 1111, IP 192.168.1.20, IBAN ES91 2100 0418 4502 0005 1332.'
    const kinds = sensitiveMatches(text).map((m) => [m.kind, text.slice(m.start, m.end)])
    expect(kinds).toEqual([
      ['correo', 'ana.ruiz@correo.es'],
      ['telefono', '+34 612 345 678'],
      ['tarjeta', '4111 1111 1111 1111'],
      ['ip', '192.168.1.20'],
      ['iban', 'ES91 2100 0418 4502 0005 1332']
    ])
  })

  it('no difumina fechas, horas, importes ni números que no son tarjetas', () => {
    expect(sensitiveMatches('Pedido 2026-12-18 a las 12:30, total 1.234,50 €, factura INV-2214')).toEqual([])
    expect(sensitiveMatches('Referencia 1234 5678 9012 3456')).toEqual([])
    expect(luhn('4111111111111111')).toBe(true)
    expect(luhn('4111111111111112')).toBe(false)
    expect(isPhone('2026-12-18')).toBe(false)
    expect(isPhone('612 345 678')).toBe(true)
  })

  it('el script de la página lleva las mismas expresiones y es JavaScript válido', () => {
    expect(SENSITIVE_SCRIPT).toContain('correo')
    expect(() => new Function(`return ${SENSITIVE_SCRIPT.replace(/^\(\(\) => \{/, '(() => { return [];')}`)).not.toThrow()
  })

  it('solo acepta recuadros válidos de la página', () => {
    expect(cleanBoxes([{ x: 1, y: 2, w: 30, h: 10 }, { x: 'a' }, null, { x: 5000, y: 1, w: 3, h: 3 }, { x: -4, y: 0, w: 10, h: 10 }], { w: 800, h: 600 })).toEqual([
      { x: 1, y: 2, w: 30, h: 10 },
      { x: 0, y: 0, w: 10, h: 10 }
    ])
    expect(cleanBoxes('nada', { w: 800, h: 600 })).toEqual([])
  })

  it('tapa cada recuadro a la escala de la imagen (pantallas retina)', () => {
    const html = blurredShotHtml('data:image/png;base64,AAAA', [{ x: 10, y: 20, w: 100, h: 16 }], { w: 800, h: 600 }, { w: 1600, h: 1200 })
    expect(html).toContain('left:20px;top:40px;width:200px;height:32px')
    expect(html).toContain('backdrop-filter:blur(')
    expect(html).toContain('rgba(214,219,230,.92)')
  })
})
