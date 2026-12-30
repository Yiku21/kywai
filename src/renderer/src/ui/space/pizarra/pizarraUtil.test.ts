import { describe, expect, it } from 'vitest'
import { colorMarco, escalonesLienzo, hijosDeMarco, MARCO_FONDO_CLARO, MARCO_FONDO_OSCURO, esRuedaDeRaton, factorDeZoom, guardarPrefs, leerPrefs, PREFS_POR_DEFECTO, ruedaAcerca } from './pizarraUtil'

describe('escalonesLienzo (que el lienzo se adapte al tamaño de su panel)', () => {
  it('sin medidas se trata como grande', () => {
    expect(escalonesLienzo(0, 0)).toEqual({ ancho: 'l', bajo: false })
  })
  it('elige el escalón por el ancho', () => {
    expect(escalonesLienzo(360, 800).ancho).toBe('xs')
    expect(escalonesLienzo(519, 800).ancho).toBe('xs')
    expect(escalonesLienzo(520, 800).ancho).toBe('s')
    expect(escalonesLienzo(759, 800).ancho).toBe('s')
    expect(escalonesLienzo(760, 800).ancho).toBe('m')
    expect(escalonesLienzo(999, 800).ancho).toBe('m')
    expect(escalonesLienzo(1000, 800).ancho).toBe('l')
  })
  it('marca poco alto por debajo de 780', () => {
    expect(escalonesLienzo(1200, 779).bajo).toBe(true)
    expect(escalonesLienzo(1200, 780).bajo).toBe(false)
  })
})

describe('la rueda (como Miro: la del ratón hace zoom, el trackpad mueve)', () => {
  it('una rueda de ratón son pasos redondos (100, 120, y lo que dé la escala de la pantalla) en vertical, o por líneas', () => {
    for (const dy of [100, -120, 300, -80, 66.66666666666667, -50, 149.99999552965178]) expect(esRuedaDeRaton({ deltaX: 0, deltaY: dy, deltaMode: 0 })).toBe(true)
    expect(esRuedaDeRaton({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(true)
  })
  it('el trackpad manda deltas pequeños, con decimales sueltos, o en horizontal', () => {
    for (const dy of [12, 43.7, 25.5, 77.3, -61.4, 3]) expect(esRuedaDeRaton({ deltaX: 0, deltaY: dy, deltaMode: 0 })).toBe(false)
    expect(esRuedaDeRaton({ deltaX: 8, deltaY: 100, deltaMode: 0 })).toBe(false)
  })
  it('hacia arriba acerca y hacia abajo aleja, y un paso de ratón cambia un 14 %', () => {
    expect(factorDeZoom({ deltaY: -100, deltaMode: 0, ctrlKey: false })).toBeGreaterThan(1)
    expect(factorDeZoom({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBeLessThan(1)
    expect(1 / factorDeZoom({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBeCloseTo(1.16, 1)
    expect(factorDeZoom({ deltaY: -3, deltaMode: 1, ctrlKey: false })).toBeGreaterThan(1)
  })
  it('por defecto la rueda hace zoom; un «auto» guardado antes (el valor por defecto de entonces) pasa a zoom, y un «auto» elegido después se respeta', () => {
    expect(PREFS_POR_DEFECTO.rueda).toBe('zoom')
    expect(leerPrefs().rueda).toBe('zoom')
    window.localStorage.setItem('kywai.pizarra.prefs', JSON.stringify({ rueda: 'auto' }))
    expect(leerPrefs().rueda).toBe('zoom')
    window.localStorage.setItem('kywai.pizarra.prefs', JSON.stringify({ rueda: 'mover' }))
    expect(leerPrefs().rueda).toBe('zoom')
    window.localStorage.setItem('kywai.pizarra.prefs', JSON.stringify({ rueda: 'pan' }))
    expect(leerPrefs().rueda).toBe('pan')
    guardarPrefs({ ...PREFS_POR_DEFECTO, rueda: 'auto' })
    expect(leerPrefs().rueda).toBe('auto')
    window.localStorage.clear()
  })
})

describe('cada gesto de la rueda mantiene un solo modo', () => {
  const ev = (deltaY: number, timeStamp: number, deltaX = 0) => ({ deltaX, deltaY, deltaMode: 0, timeStamp })
  it('un trackpad con deltas enteros grandes en medio del gesto no pasa a zoom', () => {
    let r = ruedaAcerca(null, ev(12.5, 0))
    expect(r.acerca).toBe(false)
    for (const [dy, t] of [[120, 16], [90, 32], [48, 48], [7.2, 64]] as const) {
      r = ruedaAcerca(r, ev(dy, t))
      expect(r.acerca).toBe(false)
    }
  })
  it('una rueda de ratón sigue acercando mientras gira, aunque un paso salga pequeño', () => {
    let r = ruedaAcerca(null, ev(100, 0))
    expect(r.acerca).toBe(true)
    r = ruedaAcerca(r, ev(12.3, 120))
    expect(r.acerca).toBe(true)
  })
  it('tras una pausa el gesto se decide otra vez', () => {
    let r = ruedaAcerca(null, ev(100, 0))
    expect(r.acerca).toBe(true)
    r = ruedaAcerca(r, ev(12.5, 1000))
    expect(r.acerca).toBe(false)
  })
})

describe('la rueda con escalas de pantalla raras y ratones suaves', () => {
  it('con una escala rara el paso de ratón sigue siendo de ratón (se deshace la escala)', () => {
    for (const [dy, dpr] of [[90.909, 1.1], [57.142, 1.75], [109.09, 1.1], [68.57, 1.75], [48, 2.5], [96, 1.25]]) {
      expect(esRuedaDeRaton({ deltaX: 0, deltaY: dy, deltaMode: 0 }, dpr)).toBe(true)
    }
    expect(esRuedaDeRaton({ deltaX: 0, deltaY: 77.3, deltaMode: 0 }, 1.1)).toBe(false)
  })
  it('un golpe suelto grande en vertical es de ratón aunque no sea redondo; uno flojito o en horizontal, no', () => {
    const ev = (deltaY: number, timeStamp: number, deltaX = 0) => ({ deltaX, deltaY, deltaMode: 0, timeStamp })
    expect(ruedaAcerca(null, ev(37.3, 0)).acerca).toBe(true)
    expect(ruedaAcerca(null, ev(5.2, 0)).acerca).toBe(false)
    expect(ruedaAcerca(null, ev(40, 0, 3)).acerca).toBe(false)
    expect(ruedaAcerca(null, ev(90.909, 0), 1.1).acerca).toBe(true)
  })
})

describe('colorMarco: el fondo del marco es SIEMPRE sólido (2 dic 2026)', () => {
  it('es un color opaco (hex), nunca una mezcla con la pizarra ni con transparencia', () => {
    for (const f of ['#ffffff', '#f4f5f7', '#f5e3d6', '#111111', '#0b1020', '', 'rojo']) {
      expect(colorMarco(f)).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
  it('gris sólido sobre una pizarra clara (más oscuro que las fichas blancas), oscuro sobre una oscura', () => {
    expect(MARCO_FONDO_CLARO).not.toBe('#ffffff')
    expect(colorMarco('#f5e3d6')).toBe(MARCO_FONDO_CLARO)
    expect(colorMarco('#ffffff')).toBe(MARCO_FONDO_CLARO)
    expect(colorMarco('#111111')).toBe(MARCO_FONDO_OSCURO)
    expect(colorMarco('')).toBe(MARCO_FONDO_CLARO)
  })
})

describe('hijosDeMarco: lo que se mueve con el marco', () => {
  const m = { x: 0, y: 0, w: 1000, h: 600 }
  it('entra lo que tiene el centro dentro, aunque sobresalga un poco; no lo que tiene candado ni lo de fuera', () => {
    const items = [
      { id: 'dentro', x: 30, y: 60, w: 520, h: 200 },
      { id: 'sobresale', x: 540, y: 60, w: 520, h: 200 },
      { id: 'fuera', x: 1100, y: 60, w: 520, h: 200 },
      { id: 'candado', x: 30, y: 300, w: 100, h: 100, locked: true }
    ]
    expect(hijosDeMarco(m, items).map((i) => i.id)).toEqual(['dentro', 'sobresale'])
  })
})
