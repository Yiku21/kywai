import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMusic } from '@/lib/music'
import { useCowork } from '@/store/cowork'
import { YT_STATE, type YtPlayer } from '@/lib/youtube'
import type { EmbedOptions } from '@/lib/ytEmbed'
import { MusicPanel } from './MusicPanel'

const fixture = vi.hoisted(() => ({ options: null as EmbedOptions | null, player: null as YtPlayer | null }))
vi.mock('@/lib/ytEmbed', () => ({
  createEmbedPlayer: (_host: HTMLElement, options: EmbedOptions) => {
    fixture.options = options
    return fixture.player
  }
}))

const fakePlayer = (state = YT_STATE.CUED): YtPlayer =>
  ({
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    loadVideoById: vi.fn(),
    cueVideoById: vi.fn(),
    seekTo: vi.fn(),
    getPlayerState: () => state,
    getCurrentTime: () => 0,
    getPlaybackRate: () => 1,
    getDuration: () => 240,
    setVolume: vi.fn(),
    mute: vi.fn(),
    unMute: vi.fn(),
    destroy: vi.fn()
  }) as unknown as YtPlayer

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.options = null
  fixture.player = fakePlayer()
  useMusic.setState({ open: true, mini: false, bar: false, videoId: null, tracks: {}, status: 'idle', lookup: 'searching', queue: [], index: -1 })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function search(text: string) {
  await act(async () => root.render(<MusicPanel />))
  // El buscador va recogido: se saca con la lupa de la cabecera.
  await act(async () => (host.querySelector('button[aria-label="Buscar"]') as HTMLButtonElement).click())
  const input = host.querySelector('input[type="search"]') as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

describe('reproductor musical', () => {
  it('un enlace suena directamente y respeta su segundo de inicio', async () => {
    await search('https://youtu.be/dQw4w9WgXcQ?t=1m30s')
    expect(fixture.options?.videoId).toBe('dQw4w9WgXcQ')
    expect(fixture.options?.start).toBe(90)
    await act(async () => fixture.options!.events.onReady!())
    expect(fixture.player!.playVideo).toHaveBeenCalledOnce()
  })

  it('si se cierra el panel mientras carga, no empieza a reproducir oculto', async () => {
    await search('dQw4w9WgXcQ')
    await act(async () => useMusic.setState({ open: false }))
    await act(async () => fixture.options!.events.onReady!())
    expect(fixture.player!.playVideo).not.toHaveBeenCalled()
    expect(fixture.player!.pauseVideo).toHaveBeenCalled()
  })

  it('al acabar una canción suena la siguiente de la cola', async () => {
    const queue = [
      { videoId: 'aaaaaaaaaaa', title: 'Uno', artist: 'A' },
      { videoId: 'bbbbbbbbbbb', title: 'Dos', artist: 'B' }
    ]
    await act(async () => root.render(<MusicPanel />))
    const { playFrom, onPlayerState } = await import('@/lib/music')
    await act(async () => playFrom(queue, 0))
    await act(async () => fixture.options!.events.onReady!())
    await act(async () => onPlayerState(YT_STATE.ENDED))
    expect(useMusic.getState().index).toBe(1)
    expect(fixture.player!.loadVideoById).toHaveBeenCalledWith('bbbbbbbbbbb', 0)
    // Los nombres de la búsqueda se guardan para buscar el BPM (no los del título del vídeo).
    expect(useMusic.getState().tracks.bbbbbbbbbbb).toMatchObject({ title: 'Dos', artist: 'B', edited: true })
  })

  it('minimizado se reduce a solo atrás / pausa / adelante sin perder el reproductor, y se recuerda', async () => {
    useMusic.setState({ mini: true, bar: false })
    await act(async () => root.render(<MusicPanel />))
    const { playFrom } = await import('@/lib/music')
    await act(async () => playFrom([{ videoId: 'aaaaaaaaaaa', title: 'Uno', artist: 'A' }], 0))
    const frame = host.querySelector('[class*="player"]')
    const click = (label: string) => act(async () => (host.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement).click())
    await click('Dejar solo los botones')
    expect(useMusic.getState()).toMatchObject({ open: true, mini: true, bar: true })
    expect(host.querySelector('[aria-label="Posición de la canción"]')).toBeNull()
    expect(host.querySelector('[aria-label="Abrir el reproductor"]')).toBeNull()
    for (const label of ['Anterior', 'Reproducir', 'Siguiente', 'Ampliar el reproductor']) expect(host.querySelector(`[aria-label="${label}"]`)).not.toBeNull()
    expect(host.querySelector('[class*="player"]')).toBe(frame)
    expect(JSON.parse(localStorage.getItem('aicowork.music.v1')!).bar).toBe(true)
    await click('Ampliar el reproductor')
    expect(useMusic.getState()).toMatchObject({ mini: true, bar: false })
    expect(host.querySelector('[aria-label="Posición de la canción"]')).not.toBeNull()
  })

  it('en la barra hay volumen: el altavoz silencia y el deslizador lo cambia (y quita el silencio)', async () => {
    const audio = await import('@/lib/audio')
    audio.setMuted(false)
    audio.setVolume(0.8)
    useMusic.setState({ mini: true, bar: true })
    await act(async () => root.render(<MusicPanel />))
    const { playFrom } = await import('@/lib/music')
    await act(async () => playFrom([{ videoId: 'aaaaaaaaaaa', title: 'Uno', artist: 'A' }], 0))
    const speaker = host.querySelector('[aria-label="Silenciar"]') as HTMLButtonElement
    expect(speaker).not.toBeNull()
    // Con ratón encima, un clic silencia.
    await act(async () => speaker.dispatchEvent(Object.assign(new MouseEvent('pointerover', { bubbles: true }), { pointerType: 'mouse' })))
    await act(async () => speaker.click())
    expect(audio.isMuted()).toBe(true)
    const slider = host.querySelector('input[aria-label="Volumen"]') as HTMLInputElement
    expect(slider).not.toBeNull()
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setValue.call(slider, '35')
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(audio.getVolume()).toBeCloseTo(0.35)
    expect(audio.isMuted()).toBe(false)
  })

  describe('panel derecho: una sola cosa a la vez', () => {
    beforeEach(() => useCowork.setState({ friendsOpen: false, pizarrasOpen: false }))

    it('abrir la música cierra Amigos y kywai Colab (no se superponen)', async () => {
      useMusic.setState({ open: false })
      useCowork.setState({ pizarrasOpen: true })
      await act(async () => root.render(<MusicPanel />))
      await act(async () => useMusic.setState({ open: true, mini: false }))
      expect(useCowork.getState()).toMatchObject({ friendsOpen: false, pizarrasOpen: false })
      await act(async () => useMusic.setState({ open: false }))
      await act(async () => useCowork.setState({ friendsOpen: true }))
      await act(async () => useMusic.setState({ open: true, mini: false }))
      expect(useCowork.getState().friendsOpen).toBe(false)
    })

    it('abrir kywai Colab o Amigos con una canción sonando deja la música en su barra pequeña (sigue sonando)', async () => {
      useMusic.setState({ videoId: 'aaaaaaaaaaa' })
      await act(async () => root.render(<MusicPanel />))
      await act(async () => useCowork.setState({ pizarrasOpen: true }))
      expect(useMusic.getState()).toMatchObject({ open: true, mini: true, bar: true })
      expect(useCowork.getState().pizarrasOpen).toBe(true)
    })

    it('sin canción, abrir Amigos cierra la música', async () => {
      await act(async () => root.render(<MusicPanel />))
      await act(async () => useCowork.setState({ friendsOpen: true }))
      expect(useMusic.getState().open).toBe(false)
      expect(useCowork.getState().friendsOpen).toBe(true)
    })

    it('si ya estaba minimizada, abrir Amigos no la toca', async () => {
      useMusic.setState({ videoId: 'aaaaaaaaaaa', mini: true, bar: false })
      await act(async () => root.render(<MusicPanel />))
      await act(async () => useCowork.setState({ friendsOpen: true }))
      expect(useMusic.getState()).toMatchObject({ open: true, mini: true, bar: false })
    })

    it('desde Amigos, pulsar la música minimizada la abre y cierra Amigos', async () => {
      useMusic.setState({ videoId: 'aaaaaaaaaaa', mini: true, bar: true })
      await act(async () => root.render(<MusicPanel />))
      await act(async () => useCowork.setState({ friendsOpen: true }))
      const { toggleMusicPanel } = await import('@/lib/music')
      await act(async () => toggleMusicPanel())
      expect(useMusic.getState()).toMatchObject({ open: true, mini: false })
      expect(useCowork.getState().friendsOpen).toBe(false)
    })
  })
})

describe('reproductor minimizado y pestañas del espacio', () => {
  it('minimizado reserva su sitio abajo del espacio (--music-dock) y lo libera al ampliarlo o cerrarlo', async () => {
    useMusic.setState({ videoId: 'aaaaaaaaaaa', mini: true, bar: true })
    await act(async () => root.render(<MusicPanel />))
    // El contenedor del espacio es el padre del reproductor: ahí lo leen Amigos, kywai Colab y En vivo.
    expect(host.style.getPropertyValue('--music-dock')).toMatch(/^\d+px$/)
    await act(async () => useMusic.setState({ mini: false, bar: false }))
    expect(host.style.getPropertyValue('--music-dock')).toBe('')
    await act(async () => useMusic.setState({ mini: true, bar: true }))
    expect(host.style.getPropertyValue('--music-dock')).toMatch(/^\d+px$/)
    await act(async () => useMusic.setState({ open: false }))
    expect(host.style.getPropertyValue('--music-dock')).toBe('')
  })
})
