import { describe, expect, it } from 'vitest'
import { segmentosDeNivel } from './curvas'

describe('curvas de nivel del fondo de Colab', () => {
  it('una celda partida por la mitad da un segmento que la cruza', () => {
    // 1×1 celda: arriba 0, abajo 1 → la curva de 0,5 cruza de lado a lado a media altura.
    const vals = new Float32Array([0, 0, 1, 1])
    expect(segmentosDeNivel(vals, 1, 1, 10, 0.5)).toEqual([0, 5, 10, 5])
  })
  it('sin cambio de nivel no dibuja nada', () => {
    expect(segmentosDeNivel(new Float32Array([0.2, 0.2, 0.2, 0.2]), 1, 1, 10, 0.5)).toEqual([])
  })
})
