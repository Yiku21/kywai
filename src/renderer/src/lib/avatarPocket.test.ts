import { expect, it } from 'vitest'
import { AvatarPocket, Estado, H, W } from './avatarPocket'

it('al escuchar, la onda aparece solo a la izquierda y sigue al micro', () => {
  const nia = new AvatarPocket()
  const data = new Uint8ClampedArray(W * H * 4)
  const img = { data, width: W, height: H } as ImageData
  let t = 0
  function pinta(estado: Estado, voz: number, n = 1): number {
    for (let i = 0; i < n; ++i) nia.pinta(img, { estado, voz }, t += 1 / 30, 1 / 30)
    let pixeles = 0
    for (let y = 140; y < 250; ++y)
      for (let x = 0; x < 68; ++x) if (data[(y * W + x) * 4 + 3] > 128) ++pixeles
    let derecha = 0
    for (let y = 125; y < 250; ++y)
      for (let x = W - 58; x < W; ++x) if (data[(y * W + x) * 4 + 3] > 128) ++derecha
    expect(derecha).toBe(0)
    return pixeles
  }
  expect(pinta(Estado.REPOSO, 0, 5)).toBe(0)
  expect(pinta(Estado.HABLA, 1, 10)).toBe(0)
  const silencio = pinta(Estado.ESCUCHA, 0, 10)
  expect(silencio).toBeGreaterThan(100)
  expect(pinta(Estado.ESCUCHA, 0.6, 10)).toBeGreaterThan(2 * silencio)
  expect(pinta(Estado.PIENSA, 0)).toBe(0)
})

it('la boca responde en un cuadro y vuelve a la sonrisa en las pausas', () => {
  const nia = new AvatarPocket()
  const data = new Uint8ClampedArray(W * H * 4)
  const img = { data, width: W, height: H } as ImageData
  let t = 0
  function altura(voz: number, n = 1): number {
    for (let i = 0; i < n; ++i) nia.pinta(img, { estado: Estado.HABLA, voz }, t += 1 / 30, 1 / 30)
    // Solo los píxeles blancos del trazo, sin contar el halo de la boca.
    let filas = 0
    for (let y = 218; y < 270; ++y) {
      for (let x = 150; x < 218; ++x) {
        const i = (y * W + x) * 4
        if (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245) { ++filas; break }
      }
    }
    return filas
  }
  const pausa = altura(0, 20)
  expect(pausa).toBeGreaterThan(3)
  const suave = altura(0.22)
  expect(suave).toBeGreaterThan(pausa + 2)
  expect(altura(2)).toBeGreaterThan(suave + 7)
  expect(altura(0, 4)).toBeLessThanOrEqual(pausa + 2)
})
