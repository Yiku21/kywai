import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { YtmrsAction, YtmrsStatus } from '@shared/ytmrs'
import type { Lyrics } from '@shared/lyrics'

const fixture = vi.hoisted(() => ({
  status: { installed: true, running: true, remote: true, state: 'stopped' } as YtmrsStatus,
  calls: [] as YtmrsAction[],
  lyrics: {
    found: true,
    synced: [
      { ms: 0, text: 'Primera línea', translation: 'First line' },
      { ms: 5000, text: 'Segunda línea', translation: 'Second line' }
    ],
    plain: null,
    source: 'lrclib',
    translated: true
  } as Lyrics,
  ytmrsLyrics: {
    found: true,
    synced: [{ ms: 1000, text: 'Hola mundo', words: [{ ms: 1000, endMs: 1500, text: 'Hola ' }, { ms: 1500, endMs: 2500, text: 'mundo' }], translation: 'Hello world' }],
    plain: null,
    source: 'ytmrs',
    provider: 'Musixmatch',
    translated: true
  } as Lyrics,
  asked: [] as unknown[]
}))
vi.mock('@/lib/api', () => ({
  isCloud: false, isWeb: false,
  clientBridge: () => null,
  api: {
    ytmrs: async (action: YtmrsAction) => {
      fixture.calls.push(action)
      return action.kind === 'lyrics' ? { ...fixture.status, lyrics: fixture.ytmrsLyrics } : fixture.status
    },
    lyrics: async (q: unknown) => {
      fixture.asked.push(q)
      return fixture.lyrics
    },
    searchMusic: async () => [{ videoId: 'dQw4w9WgXcQ', title: 'Never', artist: 'Rick' }]
  }
}))

import { setYtmrsVideo, useSongClock, YtmrsBox } from './YtmrsBox'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.calls = []
  fixture.asked = []
  localStorage.clear()
  setYtmrsVideo(false)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function show(status: YtmrsStatus): Promise<void> {
  fixture.status = status
  await act(async () => root.render(<YtmrsBox />))
  await act(async () => undefined)
}

const button = (text: string): HTMLButtonElement | undefined => [...host.querySelectorAll('button')].find((b) => b.textContent === text)

describe('pestaña ytm-rs', () => {
  it('sin descargar ofrece activarla: kywai la descarga y la enciende', async () => {
    await show({ supported: true, installed: false, running: false, remote: false, state: 'stopped' })
    expect(host.textContent).toContain('no hay que instalar ni abrir nada')
    expect(fixture.calls).toEqual([{ kind: 'status' }])
    await act(async () => button('Activar ytm-rs')!.click())
    expect(fixture.calls).toContainEqual({ kind: 'open' })
  })

  it('mientras se descarga dice cuánto lleva', async () => {
    await show({ supported: true, installed: false, preparing: 42, running: false, remote: false, state: 'stopped' })
    expect(host.textContent).toContain('Preparando ytm-rs (42 %)')
  })

  it('ya descargada pero apagada, se enciende sola al abrir la pestaña', async () => {
    await show({ supported: true, installed: true, running: false, remote: false, state: 'stopped' })
    expect(fixture.calls.filter((c) => c.kind === 'open')).toHaveLength(1)
  })

  it('en kywai cloud o en el navegador explica que suena en tu ordenador', async () => {
    await show({ supported: false, installed: false, running: false, remote: false, state: 'stopped' })
    expect(host.textContent).toContain('ytm-rs todavía no tiene versión para este equipo')
    expect(button('Activar ytm-rs')).toBeUndefined()
  })

  it('con una app de escritorio anterior a la 1.36.0 pide actualizarla en vez de un «Activar» que no hace nada', async () => {
    await show({ installed: false, running: false, remote: false, state: 'stopped' })
    expect(host.textContent).toContain('actualiza la app de escritorio de kywai a la 1.36.0')
    expect(button('Activar ytm-rs')).toBeUndefined()
  })

  it('enseña la canción y su letra, y manda los botones', async () => {
    await show({ installed: true, running: true, remote: true, state: 'paused', title: 'Go', artists: 'The Band', positionMs: 6000, durationMs: 200000, volume: 40, extras: [] })
    await act(async () => undefined)
    expect(host.textContent).toContain('Go')
    expect(host.textContent).toContain('The Band')
    expect(host.textContent).toContain('Segunda línea')
    // La línea que suena va marcada y con sus palabras por separado (para iluminarlas al cantarlas), y debajo su traducción.
    const now = host.querySelector('li[aria-current="true"]')
    expect(now?.textContent).toBe('Segunda líneaSecond line')
    expect(now?.querySelectorAll('span[class*="word"]').length).toBe(2)
    expect(fixture.asked[0]).toMatchObject({ title: 'Go', artist: 'The Band', translateTo: 'es' })
    // La traducción se puede quitar.
    await act(async () => button('Sin traducción')!.click())
    expect(host.textContent).not.toContain('Second line')
    expect(button('Traducir')).toBeTruthy()
    await act(async () => (host.querySelector('button[aria-label="Siguiente"]') as HTMLButtonElement).click())
    await act(async () => (host.querySelector('button[aria-label="Me gusta"]') as HTMLButtonElement).click())
    expect(fixture.calls).toContainEqual({ kind: 'next' })
    expect(fixture.calls).toContainEqual({ kind: 'like' })
    // Sin las órdenes nuevas no hay buscador ni se puede mover la posición.
    expect(host.querySelector('input[type="search"]')).toBeNull()
    expect((host.querySelector('input[aria-label="Posición de la canción"]') as HTMLInputElement).disabled).toBe(true)
  })

  it('si ytm-rs sabe «poner», busca y pone canciones desde kywai', async () => {
    await show({ installed: true, running: true, remote: true, state: 'stopped', extras: ['play', 'queue', 'seek'] })
    const input = host.querySelector('input[type="search"]') as HTMLInputElement
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setValue.call(input, 'never')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => (host.querySelector('form') as HTMLFormElement).requestSubmit())
    await act(async () => undefined)
    await act(async () => (host.querySelector('button[title^="Poner"]') as HTMLButtonElement).click())
    expect(fixture.calls).toContainEqual({ kind: 'play', videoId: 'dQw4w9WgXcQ' })
    // Su ventana se abre aparte (para entrar con tu cuenta de YouTube).
    await act(async () => (host.querySelector('button[title^="Su ventana"]') as HTMLButtonElement).click())
    expect(fixture.calls).toContainEqual({ kind: 'show' })
  })

  it('la letra oculta no ocupa sitio y vuelve con su botón (se recuerda)', async () => {
    await show({ installed: true, running: true, remote: true, state: 'paused', title: 'Go', artists: 'The Band', positionMs: 6000, durationMs: 200000, extras: [] })
    await act(async () => undefined)
    expect(host.textContent).toContain('Segunda línea')
    await act(async () => button('Ocultar')!.click())
    // Sin la caja de la letra: ni su título ni su crédito.
    expect(host.textContent).not.toContain('Segunda línea')
    expect(host.textContent).not.toContain('Letra')
    expect(localStorage.getItem('aicowork.ytmrs.lyrics.v1')).toBe('0')
    await act(async () => (host.querySelector('button[aria-label="Ver la letra"]') as HTMLButtonElement).click())
    await act(async () => undefined)
    expect(host.textContent).toContain('Segunda línea')
    expect(host.querySelector('button[aria-label="Ocultar la letra"]')?.getAttribute('aria-pressed')).toBe('true')
  })

  it('en modo vídeo pone el videoclip sin sonido en el sitio de la carátula, y la nota vuelve a la portada', async () => {
    await show({ installed: true, running: true, remote: true, state: 'playing', videoId: 'dQw4w9WgXcQ', title: 'Go', artists: 'The Band', positionMs: 30000, durationMs: 200000, extras: [] })
    expect(host.querySelector('iframe')).toBeNull()
    await act(async () => setYtmrsVideo(true))
    const src = host.querySelector('iframe')?.getAttribute('src') ?? ''
    expect(src).toContain('/embed/dQw4w9WgXcQ?')
    expect(src).toContain('mute=1')
    expect(src).toMatch(/start=(29|30)/)
    expect(localStorage.getItem('aicowork.ytmrs.video.v1')).toBe('1')
    await act(async () => setYtmrsVideo(false))
    expect(host.querySelector('iframe')).toBeNull()
    expect(host.querySelector('img, svg')).not.toBeNull()
  })

  it('si ytm-rs pasa su letra, enseña esa (palabra a palabra) y tocar una línea salta a ese momento', async () => {
    await show({ installed: true, running: true, remote: true, state: 'paused', title: 'Go', artists: 'The Band', positionMs: 1200, durationMs: 200000, extras: ['play', 'queue', 'seek', 'lyrics'] })
    await act(async () => undefined)
    expect(fixture.calls).toContainEqual({ kind: 'lyrics', lang: 'es' })
    expect(fixture.asked).toEqual([])
    expect(host.textContent).toContain('Hello world')
    expect(host.textContent).toContain('Letra de ytm-rs (Musixmatch).')
    await act(async () => (host.querySelector('button[title="Ir a esta parte"]') as HTMLButtonElement).click())
    expect(fixture.calls).toContainEqual({ kind: 'seekTo', seconds: 1 })
  })

  it('el reloj de la letra no va hacia atrás con lecturas viejas de ytm-rs (va al ritmo)', async () => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    let read: () => number = () => 0
    function Probe({ st }: { st: YtmrsStatus }) {
      read = useSongClock(st)
      return null
    }
    const base = { installed: true, running: true, remote: true, state: 'playing' as const }
    // ytm-rs dijo 10,0 s hace 900 ms: va por 10,9 s.
    const first = { ...base, positionMs: 10_000, positionAgeMs: 900 }
    await act(async () => root.render(<Probe st={first} />))
    expect(read()).toBe(10_900)
    now = 600
    // Repintar con la misma lectura no la vuelve a aplicar (antes tiraba el reloj a 10,0 s).
    await act(async () => root.render(<Probe st={first} />))
    expect(read()).toBe(11_500)
    // Una lectura nueva que cuadra no mueve nada; una con 200 ms de diferencia se corrige poco a poco.
    now = 1000
    await act(async () => root.render(<Probe st={{ ...base, positionMs: 11_000, positionAgeMs: 900 }} />))
    expect(read()).toBe(11_900)
    await act(async () => root.render(<Probe st={{ ...base, positionMs: 11_000, positionAgeMs: 1100 }} />))
    expect(read()).toBe(11_960)
    // Un salto de verdad (buscar) recoloca de golpe.
    await act(async () => root.render(<Probe st={{ ...base, positionMs: 60_000, positionAgeMs: 0 }} />))
    expect(read()).toBe(60_000)
  })
})
