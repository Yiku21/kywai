import { describe, expect, it } from 'vitest'
import { placeVertical } from './Popover'

describe('menús flotantes: de qué lado se abren', () => {
  it('«Detener» pegado al borde de abajo se abre hacia arriba, no cortado por la ventana', () => {
    // Botón a 12 px del borde inferior de una ventana de 800 de alto; menú de 140 px.
    const r = placeVertical('below', 740, 768, 140, 800)
    expect(r.side).toBe('above')
    expect(r.maxHeight).toBeGreaterThanOrEqual(140)
  })

  it('si cabe debajo, se queda debajo', () => {
    expect(placeVertical('below', 20, 48, 200, 800)).toEqual({ side: 'below', maxHeight: 800 - 56 - 8 })
  })

  it('si pidió «encima» y cabe, se queda encima', () => {
    expect(placeVertical('above', 700, 730, 200, 800)).toEqual({ side: 'above', maxHeight: 700 - 16 })
  })

  it('si no cabe en ningún lado, usa el más grande y nunca pasa del alto de la ventana', () => {
    const r = placeVertical('below', 300, 330, 2000, 600)
    expect(r.side).toBe('above')
    expect(r.maxHeight).toBeLessThanOrEqual(600 - 16)
  })

  it('pidió «encima» pero arriba no hay sitio: baja', () => {
    expect(placeVertical('above', 30, 58, 200, 800).side).toBe('below')
  })
})
