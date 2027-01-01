import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contraste, CONTRASTE_MIN, leeMetal, pintaMetal, tonoHondo, tonosLegibles, TONOS, ZONA_FLECHA, type Rgb } from './metal'

const LADO = 32
const css = readFileSync('src/renderer/src/styles/theme-petroleo.css', 'utf8')
/** Todos los acentos de verdad, cada uno con el color de su flecha. */
const acentos = css
  .split('}')
  .map((b) => ({ fondo: /--af-accent:\s*([^;]+);/.exec(b)?.[1], flecha: /--af-on-accent:\s*(#[0-9a-f]{6})/.exec(b)?.[1] ?? '#ffffff' }))
  .filter((a): a is { fondo: string; flecha: string } => !!a.fondo && a.fondo.startsWith('linear'))
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb

function pinta(fondo: string, flecha: string, x: number, y: number, fuerza: number): Uint8ClampedArray {
  const m = leeMetal(fondo)!
  const px = new Uint8ClampedArray(LADO * LADO * 4)
  pintaMetal(px, LADO, m, tonosLegibles(m.tonos, rgb(flecha)), { x, y, fuerza }, tonoHondo(m.tonos, rgb(flecha)))
  return px
}

describe('metal líquido de Enviar', () => {
  it('lee todos los acentos de la interfaz', () => {
    expect(acentos.length).toBeGreaterThan(20)
    for (const a of acentos) expect(leeMetal(a.fondo)?.tonos).toHaveLength(TONOS)
    expect(leeMetal('#ff0000')).toBeNull()
  })

  it('sin fuerza es el mismo degradado de siempre', () => {
    const px = pinta('linear-gradient(180deg, #000000 0%, #ffffff 100%)', '#ffffff', 0.5, 0.5, 0)
    const fila = (y: number): number => px[(y * LADO + 16) * 4]
    expect(fila(0)).toBeLessThan(8)
    expect(fila(16)).toBeGreaterThan(120)
    expect(fila(16)).toBeLessThan(140)
    expect(fila(31)).toBeGreaterThan(247)
  })

  it('el reflejo se dobla alrededor de la gota', () => {
    const recto = pinta(acentos[0].fondo, '#ffffff', 0, 0, 0)
    const doblado = pinta(acentos[0].fondo, '#ffffff', 0.6, -0.6, 1)
    let cambian = 0
    for (let i = 0; i < recto.length; i += 4) if (Math.abs(recto[i] - doblado[i]) > 12) cambian++
    expect(cambian).toBeGreaterThan(LADO * LADO * 0.15)
  })

  it('la flecha se lee siempre, con cualquier acento y esté donde esté la gota', () => {
    for (const a of acentos)
      for (const [x, y] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.55, -0.55], [-0.55, 0.55]]) {
        const px = pinta(a.fondo, a.flecha, x, y, 1)
        for (let py = 0; py < LADO; py++)
          for (let pxl = 0; pxl < LADO; pxl++) {
            if (Math.hypot(((pxl + 0.5) / LADO) * 2 - 1, ((py + 0.5) / LADO) * 2 - 1) > ZONA_FLECHA) continue
            const i = (py * LADO + pxl) * 4
            expect(contraste([px[i], px[i + 1], px[i + 2]], rgb(a.flecha)), `${a.fondo} ${x},${y}`).toBeGreaterThanOrEqual(CONTRASTE_MIN - 0.1)
          }
      }
  })
})
