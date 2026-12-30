import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { YtmrsAction, YtmrsStatus } from '@shared/ytmrs'
import { useMusic } from '@/lib/music'
import { MusicPanel } from './MusicPanel'

const fixture = vi.hoisted(() => ({
  status: null as unknown as YtmrsStatus,
  calls: [] as YtmrsAction[]
}))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...real,
    api: {
      ytmrs: async (action: YtmrsAction) => {
        fixture.calls.push(action)
        if (action.kind === 'like') fixture.status = { ...fixture.status, liked: !fixture.status.liked }
        if (action.kind === 'volume') fixture.status = { ...fixture.status, volume: action.percent }
        return fixture.status
      }
    }
  }
})

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  localStorage.setItem('aicowork.music.source.v1', 'ytmrs')
  fixture.calls = []
  fixture.status = { supported: true, installed: true, running: true, remote: true, state: 'playing', title: 'Choose Your Fighter', artists: 'Ava Max', volume: 70, liked: false, extras: [] }
  useMusic.setState({ open: true, mini: false, bar: false, videoId: null, tracks: {}, status: 'idle', queue: [], index: -1 })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.removeItem('aicowork.music.source.v1')
})

const press = (label: string) => act(async () => (host.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement).click())

describe('música minimizada con ytm-rs', () => {
  it('en la pestaña ytm-rs se puede minimizar a una barra con atrás, pausa, adelante, me gusta y volumen', async () => {
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    await press('Minimizar (sigue sonando)')
    await act(async () => undefined)
    expect(useMusic.getState()).toMatchObject({ open: true, mini: true })
    expect(host.querySelector('section')!.className).toMatch(/bar/)
    for (const label of ['Anterior', 'Pausa', 'Siguiente', 'Me gusta', 'Silenciar', 'Ampliar el reproductor']) {
      expect(host.querySelector(`button[aria-label="${label}"]`), label).not.toBeNull()
    }
    // La pestaña grande (pestañas, buscador, letra) no está.
    expect(host.querySelector('button[aria-label="Minimizar (sigue sonando)"]')).toBeNull()
    expect(host.textContent).not.toContain('Radios')

    await press('Pausa')
    await press('Siguiente')
    await press('Me gusta')
    expect(fixture.calls).toEqual(expect.arrayContaining([{ kind: 'playpause' }, { kind: 'next' }, { kind: 'like' }]))
    expect(host.querySelector('button[aria-label="Quitar el me gusta"]')).not.toBeNull()

    // El volumen se manda una vez, al soltar.
    const slider = host.querySelector('input[aria-label="Volumen"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider, '30')
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(fixture.calls.filter((c) => c.kind === 'volume')).toHaveLength(0)
    await act(async () => slider.dispatchEvent(new Event('pointerup', { bubbles: true })))
    expect(fixture.calls).toContainEqual({ kind: 'volume', percent: 30 })

    await press('Ampliar el reproductor')
    expect(useMusic.getState().mini).toBe(false)
    expect(host.querySelector('button[aria-label="Minimizar (sigue sonando)"]')).not.toBeNull()
    expect(host.querySelector('section')!.className).not.toMatch(/bar/)
  })
})

describe('cabecera de la música', () => {
  it('la fuente va junto al título: las otras dos esperan en una tarjetita', async () => {
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    expect(host.querySelector('[role="tablist"]')).toBeNull()
    const pick = host.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement
    expect(pick.textContent).toBe('ytm-rs')
    expect(host.querySelector('[role="menu"]')).toBeNull()
    await act(async () => pick.click())
    const items = [...host.querySelectorAll('[role="menuitem"]')].map((b) => b.querySelector('span')?.textContent)
    expect(items).toEqual(['YouTube', 'Radios'])
    await act(async () => (host.querySelectorAll('[role="menuitem"]')[0] as HTMLButtonElement).click())
    expect(host.querySelector('[role="menu"]')).toBeNull()
    expect((host.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement).textContent).toBe('YouTube')
    expect(localStorage.getItem('aicowork.music.source.v1')).toBe('youtube')
  })

  it('sin título «Música» y el buscador recogido: la lupa lo saca y lo guarda', async () => {
    fixture.status = { ...fixture.status, extras: ['play', 'queue'] }
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    expect(host.querySelector('header h3')).toBeNull()
    expect(host.querySelector('input[type="search"]')).toBeNull()
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'Buscar')).toBe(false)
    await press('Buscar')
    expect(host.querySelector('input[type="search"]')).not.toBeNull()
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'Buscar')).toBe(true)
    await press('Recoger el buscador')
    expect(host.querySelector('input[type="search"]')).toBeNull()
  })

  it('en ytm-rs, la nota y el icono de vídeo de la cabecera cambian entre portada y vídeo', async () => {
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    const cover = host.querySelector('button[aria-label="Solo la portada"]') as HTMLButtonElement
    const video = host.querySelector('button[aria-label="Ver el vídeo"]') as HTMLButtonElement
    expect(cover.getAttribute('aria-pressed')).toBe('true')
    await act(async () => video.click())
    expect(video.getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem('aicowork.ytmrs.video.v1')).toBe('1')
    await act(async () => cover.click())
    expect(cover.getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem('aicowork.ytmrs.video.v1')).toBe('0')
  })

  it('la nota de ytm-rs y cómo van las luces están en el icono «i», no al pie', async () => {
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    const card = host.querySelector('#music-info') as HTMLElement
    expect(card.textContent).toContain('Suena en ytm-rs')
    expect(card.textContent).toContain('Cómo se sincronizan las luces')
    expect([...card.querySelectorAll('a')].some((a) => a.getAttribute('href')?.startsWith('https://github.com/Yiku21/ytm-rs/tree/'))).toBe(true)
    expect(host.querySelector('details summary')?.textContent ?? '').not.toContain('Cómo se sincronizan las luces')
    const info = host.querySelector('button[aria-label="Información"]') as HTMLButtonElement
    expect(info.getAttribute('aria-expanded')).toBe('false')
    await act(async () => info.click())
    expect(info.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('un solo reproductor en la pestaña ytm-rs', () => {
  const song = (videoId: string, title: string) => ({ videoId, title, artist: 'Buena Vista Social Club' })
  beforeEach(() => {
    // Quedó una canción de la pestaña YouTube (con su cola) cuando se pasó a ytm-rs.
    useMusic.setState({
      videoId: 'a1',
      status: 'paused',
      tracks: { a1: { title: 'Chan Chan', artist: 'Buena Vista Social Club', usedAt: 1 } as never },
      queue: [song('a1', 'Chan Chan'), song('a2', 'El Cuarto de Tula'), song('a3', 'Dos Gardenias')],
      index: 0
    })
  })

  it('con ytm-rs a la vista no sale el reproductor de kywai: ni su vídeo, ni su cola, ni sus botones', async () => {
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    expect(host.querySelector('section[aria-label="Cola de reproducción"]')).toBeNull()
    expect(host.querySelector('details')).toBeNull()
    // Su caja de vídeo sigue montada (no se pierde la canción) pero escondida.
    const box = host.querySelector('[data-kywai-player]') as HTMLElement | null
    expect(box).not.toBeNull()
    expect(box!.style.display).toBe('none')
    // Los botones que hay son los de ytm-rs (uno solo de «Pausa»).
    expect(host.querySelectorAll('button[aria-label="Pausa"]')).toHaveLength(1)
    expect(host.textContent).not.toContain('Chan Chan')
  })

  it('al volver a la pestaña YouTube reaparece el reproductor de kywai con su cola', async () => {
    await act(async () => root.render(<MusicPanel />))
    await act(async () => undefined)
    await act(async () => (host.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement).click())
    await act(async () => (host.querySelectorAll('[role="menuitem"]')[0] as HTMLButtonElement).click())
    expect(host.querySelector('section[aria-label="Cola de reproducción"]')).not.toBeNull()
    expect(host.textContent).toContain('Chan Chan')
  })
})
