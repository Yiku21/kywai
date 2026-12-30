import { describe, expect, it } from 'vitest'
import { FrameWindow, sceneDrawing } from './perfStats'

describe('FrameWindow', () => {
  it('cuenta fotogramas por segundo y el tiempo medio y máximo', () => {
    const w = new FrameWindow()
    for (let i = 0; i < 30; i++) w.add(i === 10 ? 12 : 4, 300, 1_000_000)
    const r = w.take(1000)
    expect(r.fps).toBe(30)
    expect(r.frameMs).toBeCloseTo((29 * 4 + 12) / 30)
    expect(r.frameMaxMs).toBe(12)
    expect(r.calls).toBe(300)
  })

  it('empieza de cero en cada intervalo', () => {
    const w = new FrameWindow()
    w.add(5, 1, 1)
    w.take(1000)
    expect(w.take(1000)).toMatchObject({ fps: 0, frameMs: 0, frameMaxMs: 0 })
  })
})

describe('sceneDrawing', () => {
  it('el ratón no pide fotogramas si el 3D ya se dibuja solo a buen ritmo', () => {
    expect(sceneDrawing({ target: 30, resting: false, paused: false })).toBe(true)
    expect(sceneDrawing({ target: 20, resting: false, paused: false })).toBe(true)
  })
  it('en reposo o en pausa sí los pide (la luz del cristal tiene que seguir al ratón)', () => {
    expect(sceneDrawing({ target: 10, resting: true, paused: false })).toBe(false)
    expect(sceneDrawing({ target: 30, resting: false, paused: true })).toBe(false)
  })
})
