/**
 * Reproductor oficial de YouTube aislado: un iframe del reproductor embebido que se maneja con mensajes
 * (postMessage), el mismo protocolo que usa la API oficial por dentro. Así no se carga ningún script de YouTube en
 * la ventana de kywai, que tiene acceso a todo (agentes, actualizaciones, proyectos): el reproductor vive en
 * su propio origen y solo puede hablar con la app mediante estos mensajes, que aquí se validan.
 */
import { YT_STATE, type YtPlayer, type YtVideoData } from './youtube'
import { t } from '@/lib/i18n'
import { youtubeHost } from './youtubeAccount'

export interface EmbedEvents {
  onReady?: () => void
  onStateChange?: (state: number) => void
  onPlaybackRateChange?: (rate: number) => void
  onError?: (code: number) => void
}

export interface EmbedOptions {
  videoId: string
  start?: number
  /** Empezar a sonar al cargar (solo tras un gesto del usuario). */
  autoplay?: boolean
  /** Sin sonido desde el principio (el vídeo de ytm-rs: el sonido sale de ytm-rs). */
  muted?: boolean
  events: EmbedEvents
}

const ORIGINS = /^https:\/\/www\.youtube(-nocookie)?\.com$/
/** Las apps de escritorio se identifican ante YouTube con su id (la ventana es un archivo local, sin origen web). */
const APP_REFERRER = 'https://com.aicowork.app/'
let nextId = 1

interface Info {
  currentTime: number
  duration: number
  playerState: number
  playbackRate: number
  videoData: YtVideoData
  /** Cuándo llegó currentTime (para estimar la posición entre mensajes). */
  at: number
}

/** Dirección del reproductor embebido para un vídeo. */
export function embedUrl(id: number, opts: Pick<EmbedOptions, 'videoId' | 'start' | 'autoplay' | 'muted'>, origin: string | null, host = youtubeHost()): string {
  const params = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', widgetid: String(id) })
  if (opts.start) params.set('start', String(Math.max(0, Math.floor(opts.start))))
  if (opts.autoplay) params.set('autoplay', '1')
  if (opts.muted) params.set('mute', '1')
  if (origin) params.set('origin', origin)
  else params.set('widget_referrer', APP_REFERRER)
  return `${host}/embed/${encodeURIComponent(opts.videoId)}?${params}`
}

/** El cliente de escritorio, ya actualizado, se presenta ante YouTube como la app (ver createEmbedPlayer). */
export const appClient = (): boolean => !!(window as unknown as { coworkClient?: { youtubeAccount?: unknown } }).coworkClient?.youtubeAccount

/** Crea el reproductor dentro de `container` y devuelve su control (la misma interfaz que la API oficial). */
export function createEmbedPlayer(container: HTMLElement, opts: EmbedOptions): YtPlayer {
  const id = nextId++
  // El cliente de escritorio enseña la interfaz del servidor por https, pero es la app kywai: se identifica como app
  // (su motor pone la cabecera Referer) y no como una web, que muchas discográficas bloquean (error 150).
  // Solo si el cliente ya está actualizado (su puente trae la cuenta de YouTube y su motor pone la cabecera): con un
  // cliente viejo, sin referrer YouTube daría el error 153 en todas.
  const client = appClient()
  const web = !client && (location.protocol === 'http:' || location.protocol === 'https:')
  // El reproductor puede vivir en otra ventana (el vídeo flotante): sus mensajes llegan a la ventana que lo contiene.
  const doc = container.ownerDocument
  const view: Window = doc.defaultView ?? window
  const iframe = doc.createElement('iframe')
  // Con tu cuenta de YouTube carga desde youtube.com (ver youtubeAccount); si no, desde youtube-nocookie.
  const host = youtubeHost()
  iframe.src = embedUrl(id, opts, web ? location.origin : null, host)
  iframe.title = t('Reproductor de YouTube')
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  iframe.referrerPolicy = client ? 'no-referrer' : 'strict-origin-when-cross-origin'
  iframe.style.cssText = 'width:100%;height:100%;border:0;display:block'
  container.replaceChildren(iframe)

  const info: Info = { currentTime: opts.start ?? 0, duration: 0, playerState: YT_STATE.UNSTARTED, playbackRate: 1, videoData: {}, at: performance.now() }
  let ready = false
  let destroyed = false
  let listening: number | undefined
  let giveUp: number | undefined
  let lastState: number | null = null

  const post = (msg: Record<string, unknown>): void => {
    if (destroyed) return
    try {
      iframe.contentWindow?.postMessage(JSON.stringify({ ...msg, id, channel: 'widget' }), host)
    } catch {
      /* el iframe aún no tiene ventana */
    }
  }
  const command = (func: string, args: unknown[] = []): void => post({ event: 'command', func, args })

  const state = (s: number): void => {
    if (!Number.isFinite(s) || s === lastState) return
    lastState = s
    info.playerState = s
    opts.events.onStateChange?.(s)
  }

  const merge = (raw: unknown): void => {
    if (!raw || typeof raw !== 'object') return
    const i = raw as Record<string, unknown>
    if (typeof i.currentTime === 'number') {
      info.currentTime = i.currentTime
      info.at = performance.now()
    }
    if (typeof i.duration === 'number') info.duration = i.duration
    if (typeof i.playbackRate === 'number') {
      const changed = info.playbackRate !== i.playbackRate
      info.playbackRate = i.playbackRate
      if (changed && ready) opts.events.onPlaybackRateChange?.(i.playbackRate)
    }
    if (i.videoData && typeof i.videoData === 'object') info.videoData = { ...info.videoData, ...(i.videoData as YtVideoData) }
    if (typeof i.playerState === 'number') state(i.playerState)
  }

  const onMessage = (e: MessageEvent): void => {
    if (e.source !== iframe.contentWindow || !ORIGINS.test(e.origin)) return
    let data: Record<string, unknown>
    try {
      data = (typeof e.data === 'string' ? JSON.parse(e.data) : e.data) as Record<string, unknown>
    } catch {
      return
    }
    if (!data || typeof data !== 'object') return
    switch (data.event) {
      case 'initialDelivery':
      case 'infoDelivery':
        merge(data.info)
        break
      case 'onReady':
        if (ready) break
        ready = true
        window.clearInterval(listening)
        window.clearTimeout(giveUp)
        for (const ev of ['onStateChange', 'onPlaybackRateChange', 'onError']) command('addEventListener', [ev])
        opts.events.onReady?.()
        break
      case 'onStateChange':
        state(Number(data.info))
        break
      case 'onPlaybackRateChange':
        merge({ playbackRate: Number(data.info) })
        break
      case 'onError':
        opts.events.onError?.(Number(data.info))
        break
    }
  }
  view.addEventListener('message', onMessage)

  // Como la API oficial: se saluda al reproductor hasta que conteste que está listo.
  iframe.addEventListener('load', () => {
    if (ready || destroyed) return
    post({ event: 'listening' })
    window.clearInterval(listening)
    listening = window.setInterval(() => post({ event: 'listening' }), 250)
    giveUp = window.setTimeout(() => window.clearInterval(listening), 30_000)
  })

  const position = (): number => {
    if (info.playerState !== YT_STATE.PLAYING) return info.currentTime
    return info.currentTime + ((performance.now() - info.at) / 1000) * (info.playbackRate || 1)
  }

  return {
    cueVideoById: (videoId, startSeconds = 0) => {
      info.videoData = {}
      command('cueVideoById', [{ videoId, startSeconds }])
    },
    loadVideoById: (videoId, startSeconds = 0) => {
      info.videoData = {}
      info.currentTime = startSeconds
      info.at = performance.now()
      command('loadVideoById', [{ videoId, startSeconds }])
    },
    playVideo: () => command('playVideo'),
    pauseVideo: () => command('pauseVideo'),
    seekTo: (seconds, allowSeekAhead) => {
      info.currentTime = seconds
      info.at = performance.now()
      command('seekTo', [seconds, allowSeekAhead])
    },
    getCurrentTime: () => position(),
    getDuration: () => info.duration,
    getPlayerState: () => info.playerState,
    getPlaybackRate: () => info.playbackRate,
    setVolume: (volume) => command('setVolume', [Math.max(0, Math.min(100, Math.round(volume)))]),
    mute: () => command('mute'),
    unMute: () => command('unMute'),
    getVideoData: () => ({ ...info.videoData }),
    destroy: () => {
      destroyed = true
      window.clearInterval(listening)
      window.clearTimeout(giveUp)
      view.removeEventListener('message', onMessage)
      iframe.remove()
    }
  }
}
