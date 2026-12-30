import { describe, expect, it } from 'vitest'
import { anadirPaso, formatoGrabacion, pasosDe, vistaEnTalktrack } from './talktrackPasos'

describe('Talktrack', () => {
  it('guarda solo los pasos en los que la vista cambia', () => {
    let p = anadirPaso([], { t: 0, cx: 0, cy: 0, zoom: 1 })
    p = anadirPaso(p, { t: 200, cx: 0.1, cy: 0, zoom: 1 })
    p = anadirPaso(p, { t: 400, cx: 100, cy: 50, zoom: 2 })
    expect(p.map((x) => x.t)).toEqual([0, 400])
  })
  it('al reproducir, la vista va del primer paso al último pasando por en medio', () => {
    const pasos = [{ t: 0, cx: 0, cy: 0, zoom: 1 }, { t: 1000, cx: 100, cy: 200, zoom: 2 }]
    expect(vistaEnTalktrack(pasos, -5)).toEqual({ cx: 0, cy: 0, zoom: 1 })
    expect(vistaEnTalktrack(pasos, 500)).toEqual({ cx: 50, cy: 100, zoom: 1.5 })
    expect(vistaEnTalktrack(pasos, 5000)).toEqual({ cx: 100, cy: 200, zoom: 2 })
    expect(vistaEnTalktrack([], 0)).toBeNull()
  })
  it('lee los pasos guardados y descarta los rotos', () => {
    expect(pasosDe({})).toBeNull()
    expect(pasosDe({ talktrack: [{ t: 5, cx: 1, cy: 1, zoom: 1 }, { t: 'x' }, { t: 1, cx: 0, cy: 0, zoom: 1 }] })?.map((p) => p.t)).toEqual([1, 5])
  })
  it('elige vídeo con cámara o solo audio según lo que soporte el equipo', () => {
    expect(formatoGrabacion(true, (t) => t === 'video/webm')).toBe('video/webm')
    expect(formatoGrabacion(false, (t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus')
    expect(formatoGrabacion(false, () => false)).toBe('')
  })
})
