import { afterEach, describe, expect, it, vi } from 'vitest'
import { micConstraints, openMic, useMicLevel } from './micClean'

const track = (): MediaStreamTrack => ({ stop: vi.fn() }) as unknown as MediaStreamTrack
const fakeStream = (tracks = [track()]): MediaStream => ({ getTracks: () => tracks, getAudioTracks: () => tracks }) as unknown as MediaStream

afterEach(() => {
  vi.unstubAllGlobals()
  useMicLevel.setState({ level: 'normal' })
})

describe('limpieza del micrófono en las llamadas', () => {
  it('con la limpieza puesta se apaga el supresor del navegador; en «fuerte» también el volumen automático', () => {
    expect(micConstraints('off')).toEqual({ echoCancellation: true, noiseSuppression: true, autoGainControl: true })
    expect(micConstraints('normal')).toMatchObject({ noiseSuppression: false, autoGainControl: true, echoCancellation: true })
    expect(micConstraints('strong')).toMatchObject({ noiseSuppression: false, autoGainControl: false, echoCancellation: true })
  })

  it('el nivel elegido se guarda en el dispositivo', () => {
    useMicLevel.getState().setLevel('strong')
    expect(localStorage.getItem('aicowork.llamada.limpieza-de-ruido')).toBe('strong')
    expect(useMicLevel.getState().level).toBe('strong')
  })

  it('apagada, abre el micrófono como siempre y no carga el modelo', async () => {
    const opened: unknown[] = []
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async (c: unknown) => (opened.push(c), fakeStream()) } })
    const mic = await openMic('off')
    expect(mic.clean).toBeNull()
    expect(mic.send).toBe(mic.raw)
    expect(opened).toEqual([{ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }])
  })

  it('si la limpieza no arranca, la llamada sigue con el supresor del navegador', async () => {
    const opened: Array<{ audio: MediaTrackConstraints }> = []
    const first = fakeStream()
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async (c: { audio: MediaTrackConstraints }) => (opened.push(c), opened.length === 1 ? first : fakeStream()) } })
    // En las pruebas no hay AudioContext: la limpieza falla y debe abrirse el micrófono otra vez, como antes.
    const mic = await openMic('normal')
    expect(mic.clean).toBeNull()
    expect(opened).toHaveLength(2)
    expect(opened[0].audio.noiseSuppression).toBe(false)
    expect(opened[1].audio).toEqual({ echoCancellation: true, noiseSuppression: true, autoGainControl: true })
    expect(first.getTracks()[0].stop).toHaveBeenCalled()
  })
})
