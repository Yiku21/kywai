import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ExternalLink, Heart, LoaderCircle, MicVocal, Music, Pause, Play, Plus, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward } from 'lucide-react'
import type { YtmrsAction, YtmrsStatus } from '@shared/ytmrs'
import type { Lyrics, LyricsQuery } from '@shared/lyrics'
import type { MusicResult } from '@shared/types'
import { api, clientBridge, isCloud, isWeb } from '@/lib/api'
import { togglePlay, useMusic } from '@/lib/music'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './MusicPanel.module.css'
import { t } from '@/lib/i18n'
import { lang } from '@shared/i18n'
import { KaraokeLyrics } from './KaraokeLyrics'
import { createEmbedPlayer } from '@/lib/ytEmbed'
import { YT_STATE, type YtPlayer } from '@/lib/youtube'

const POLL_MS = 1000

/** «215000» ms → «3:35». */
function clock(ms: number | undefined): string {
  if (!ms || !Number.isFinite(ms) || ms < 0) return '0:00'
  const total = Math.floor(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Antes de poner algo en ytm-rs se pausa lo que suene en kywai, para no oír dos cosas a la vez. */
export function pauseKywai(): void {
  if (useMusic.getState().status === 'playing') togglePlay()
}

/**
 * Quién maneja ytm-rs: en el cliente de escritorio (también conectado a kywai cloud), la app de ESTE equipo, para que
 * suene donde estás; en la app de escritorio y en la web, kywai donde corre.
 */
export function ytmrsCall(): ((action: YtmrsAction) => Promise<YtmrsStatus>) | null {
  const local = clientBridge()?.ytmrs
  if (local) return (action) => local(action) as Promise<YtmrsStatus>
  return api?.ytmrs ? (action) => api!.ytmrs!(action) : null
}

/**
 * ¿Puede sonar ytm-rs aquí? En un espacio de kywai Cloud no (el motor no tiene altavoces y, con la nube, kywai no abre
 * programas en el ordenador de la persona): allí la música va por las fuentes que suenan en la propia ventana.
 */
export const ytmrsDisponible = (): boolean => !isCloud || !!clientBridge()?.ytmrs

/**
 * Pestaña ytm-rs de la música: un reproductor de YouTube Music completo con ytm-rs, que kywai descarga la primera vez y
 * lleva por dentro, sin ventana (src/main/ytmrs.ts). Buscar y poner canciones, la cola, qué suena, atrás / pausa /
 * adelante, la posición, volumen, me gusta, aleatorio, repetir y la letra karaoke traducida. Su ventana se puede abrir
 * (para entrar con tu cuenta de YouTube o ver tu biblioteca). El sonido sale de ytm-rs, no de kywai.
 */
export function YtmrsBox({ searchOpen = true }: { searchOpen?: boolean } = {}) {
  const [status, setStatus] = useState<YtmrsStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [volume, setVolume] = useState<number | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const alive = useRef(true)
  const call = useRef(ytmrsCall()).current
  const songClock = useSongClock(status)
  const [lyricsOpen, setLyricsOpen] = useStoredFlag(LYRICS_OPEN_KEY, true)
  const video = useYtmrsVideo()
  // El vídeo que YouTube no deja ver incrustado (o que falló): vuelve la carátula para esa canción.
  const [videoFailed, setVideoFailed] = useState<string | null>(null)
  useEffect(() => {
    if (video) setVideoFailed(null)
  }, [video])

  async function send(action: YtmrsAction): Promise<void> {
    if (!call) return
    if (action.kind !== 'status') {
      setBusy(true)
      setProblem(null)
    }
    try {
      const next = await call(action)
      if (alive.current) setStatus(next)
    } catch (err) {
      if (alive.current && action.kind !== 'status') setProblem(errorText(err))
    } finally {
      if (alive.current && action.kind !== 'status') setBusy(false)
    }
  }

  // Qué suena, cada segundo mientras la pestaña está a la vista (la letra va con la posición).
  useEffect(() => {
    alive.current = true
    void send({ kind: 'status' })
    const timer = window.setInterval(() => {
      if (!document.hidden) void send({ kind: 'status' })
    }, POLL_MS)
    return () => {
      alive.current = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ya descargada pero apagada (al abrir kywai, por ejemplo): se enciende sola al abrir la pestaña, una vez.
  const autoStarted = useRef(false)
  useEffect(() => {
    if (!status?.installed || status.remote || status.running || status.preparing !== undefined || autoStarted.current) return
    autoStarted.current = true
    void send({ kind: 'open' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  if (!call) {
    return <p className={s.note}>{t('Este servidor de kywai todavía no sabe manejar ytm-rs: actualízalo.')}</p>
  }

  if (!status) {
    return (
      <p className={s.note}>
        <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> {t('Buscando ytm-rs…')}
      </p>
    )
  }

  if (status.supported === false) {
    return (
      <p className={s.note}>
        {isWeb && !clientBridge()
          ? t('ytm-rs suena en tu ordenador: ábrela desde la app de escritorio de kywai.')
          : t('ytm-rs todavía no tiene versión para este equipo.')}
      </p>
    )
  }

  // La app de escritorio de este equipo es anterior a la 1.36.0 (su estado no trae «supported»): todavía no sabe
  // descargar ytm-rs, así que «Activar» no haría nada. Pasa con el cliente de escritorio conectado a kywai cloud.
  if (status.supported === undefined && !status.installed) {
    return <p className={s.note}>{t('Para llevar ytm-rs dentro, actualiza la app de escritorio de kywai a la 1.36.0 o más nueva: la de este ordenador todavía no sabe descargarla.')}</p>
  }

  if (!status.remote) {
    const starting = busy || status.running || status.preparing !== undefined
    return (
      <div className={s.search}>
        <p className={s.empty}>
          {status.preparing !== undefined
            ? t('Preparando ytm-rs ({percent} %). Solo la primera vez.', { percent: status.preparing })
            : starting
              ? t('Encendiendo ytm-rs…')
              : status.installed
                ? t('ytm-rs está apagada.')
                : t('ytm-rs es una app de código abierto para escuchar YouTube Music, rápida, sin anuncios y con letras. kywai la descarga (la primera vez) y la lleva por dentro: no hay que instalar ni abrir nada.')}
        </p>
        <div className={s.form}>
          <button type="button" className={cx(u.btn, u.btnPrimary, u.btnSm)} disabled={starting} onClick={() => void send({ kind: 'open' })}>
            {starting ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : status.installed ? t('Encender ytm-rs') : t('Activar ytm-rs')}
          </button>
        </div>
        {problem && (
          <p className={s.formError} role="alert">
            {problem}
          </p>
        )}
      </div>
    )
  }

  const playing = status.state === 'playing'
  const hasTrack = status.state !== 'stopped'
  const duration = status.durationMs ?? 0
  const canSeek = !!status.extras?.includes('seek')
  const canPlay = !!status.extras?.includes('play')
  const RepeatIcon = status.repeat === 'one' ? Repeat1 : Repeat
  const canVideo = hasTrack && !!status.videoId && /^[A-Za-z0-9_-]{11}$/.test(status.videoId)
  const showVideo = canVideo && video && videoFailed !== status.videoId
  const fromYtmrs = !!status.extras?.includes('lyrics')
  const hasLyrics = hasTrack && !!status.title && !!status.artists && (!!api?.lyrics || !!clientBridge()?.lyrics || fromYtmrs)

  const commitVolume = (): void => {
    if (volume === null) return
    void send({ kind: 'volume', percent: volume })
    setVolume(null)
  }
  const commitSeek = (): void => {
    if (drag === null) return
    void send({ kind: 'seekTo', seconds: Math.floor(drag / 1000) })
    setDrag(null)
  }

  return (
    <div className={s.search}>
      {canPlay && searchOpen && <YtmrsSearch busy={busy} onPlay={(r) => { pauseKywai(); void send({ kind: 'play', videoId: r.videoId }) }} onQueue={(r) => void send({ kind: 'queue', videoId: r.videoId })} />}
      {problem && (
        <p className={s.formError} role="alert">
          {problem}
        </p>
      )}
      <div className={s.playerBox}>
        {showVideo ? (
          <YtmrsVideo videoId={status.videoId!} clock={songClock} playing={playing} onFail={() => setVideoFailed(status.videoId ?? null)} />
        ) : (
          <div className={s.artwork}>
            {status.art ? <img className={s.artworkImg} src={status.art} alt="" /> : <Music size={40} aria-hidden="true" />}
            <div className={s.artworkText}>
              <span className={s.artworkTitle}>{hasTrack ? status.title || t('Sin título') : t('Nada sonando en ytm-rs')}</span>
              <span className={s.artworkSub}>
                {hasTrack ? [status.artists, status.album].filter(Boolean).join(' · ') : t('Busca una canción con la lupa de arriba y sonará aquí.')}
              </span>
              <button type="button" className={s.source} onClick={() => void send({ kind: 'show' })} title={t('Su ventana: para entrar con tu cuenta de YouTube, tu biblioteca y sus ajustes.')}>
                {t('Abrir su ventana')} <ExternalLink size={11} aria-hidden="true" />
              </button>
              {video && videoFailed !== null && videoFailed === status.videoId && <span className={s.artworkSub}>{t('YouTube no deja ver este vídeo aquí.')}</span>}
            </div>
          </div>
        )}
      </div>
      {showVideo && (
        <p className={s.ytmrsCaption}>
          <span className={s.ytmrsCaptionText}>{[status.title, status.artists].filter(Boolean).join(' · ')}</span>
          <button type="button" className={s.source} onClick={() => void send({ kind: 'show' })} title={t('Su ventana: para entrar con tu cuenta de YouTube, tu biblioteca y sus ajustes.')}>
            {t('Abrir su ventana')} <ExternalLink size={11} aria-hidden="true" />
          </button>
        </p>
      )}
      <div className={s.transport}>
        <div className={s.progress}>
          <LivePosition clock={songClock} playing={playing} drag={drag}>
            {(position) => (
              <>
                <span className={s.time}>{clock(position)}</span>
                <input
                  className={s.seek}
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={1000}
                  value={Math.min(position, duration || 1)}
                  disabled={!hasTrack || !duration || !canSeek}
                  aria-label={t('Posición de la canción')}
                  aria-valuetext={`${clock(position)} de ${clock(duration)}`}
                  title={canSeek ? undefined : t('Para mover la posición, hazlo en la ventana de ytm-rs.')}
                  onChange={(e) => setDrag(Number(e.currentTarget.value))}
                  onPointerUp={commitSeek}
                  onKeyUp={commitSeek}
                  onBlur={commitSeek}
                />
                <span className={s.time}>{clock(duration)}</span>
              </>
            )}
          </LivePosition>
        </div>
        <div className={cx(s.buttons, s.ytmrsButtons)}>
          <button
            type="button"
            className={cx(u.iconBtn, s.navBtn, status.shuffle && s.ytmrsOn)}
            onClick={() => void send({ kind: 'shuffle' })}
            aria-pressed={!!status.shuffle}
            aria-label={t('Aleatorio')}
            title={t('Aleatorio')}
          >
            <Shuffle size={16} aria-hidden="true" />
          </button>
          <button type="button" className={cx(u.iconBtn, s.navBtn)} onClick={() => void send({ kind: 'previous' })} disabled={!hasTrack} aria-label={t('Anterior')} title={t('Anterior')}>
            <SkipBack size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={s.playBtn}
            disabled={!hasTrack}
            onClick={() => {
              if (!playing) pauseKywai()
              void send({ kind: 'playpause' })
            }}
            aria-label={playing ? t('Pausa') : t('Reproducir')}
            title={playing ? t('Pausa') : t('Reproducir')}
          >
            {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
          </button>
          <button type="button" className={cx(u.iconBtn, s.navBtn)} onClick={() => void send({ kind: 'next' })} disabled={!hasTrack} aria-label={t('Siguiente')} title={t('Siguiente')}>
            <SkipForward size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={cx(u.iconBtn, s.navBtn, status.repeat !== 'off' && s.ytmrsOn)}
            onClick={() => void send({ kind: 'repeat' })}
            aria-label={status.repeat === 'one' ? t('Repetir esta canción') : status.repeat === 'all' ? t('Repetir la lista') : t('Repetir')}
            title={status.repeat === 'one' ? t('Repetir esta canción') : status.repeat === 'all' ? t('Repetir la lista') : t('Repetir')}
          >
            <RepeatIcon size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={cx(u.iconBtn, s.navBtn, status.liked && s.ytmrsLiked)}
            onClick={() => void send({ kind: 'like' })}
            disabled={!hasTrack}
            aria-pressed={!!status.liked}
            aria-label={status.liked ? t('Quitar el me gusta') : t('Me gusta')}
            title={status.liked ? t('Quitar el me gusta') : t('Me gusta')}
          >
            <Heart size={16} aria-hidden="true" fill={status.liked ? 'currentColor' : 'none'} />
          </button>
          {hasLyrics && (
            <button
              type="button"
              className={cx(u.iconBtn, s.navBtn, lyricsOpen && s.ytmrsOn)}
              onClick={() => setLyricsOpen(!lyricsOpen)}
              aria-pressed={lyricsOpen}
              aria-label={lyricsOpen ? t('Ocultar la letra') : t('Ver la letra')}
              title={lyricsOpen ? t('Ocultar la letra') : t('Ver la letra')}
            >
              <MicVocal size={16} aria-hidden="true" />
            </button>
          )}
          <input
            className={cx(s.seek, s.ytmrsVolume)}
            type="range"
            min={0}
            max={100}
            step={1}
            value={volume ?? status.volume ?? 0}
            aria-label={t('Volumen de ytm-rs')}
            title={t('Volumen de ytm-rs: {percent} %', { percent: volume ?? status.volume ?? 0 })}
            onChange={(e) => setVolume(Number(e.currentTarget.value))}
            onPointerUp={commitVolume}
            onKeyUp={commitVolume}
            onBlur={commitVolume}
          />
        </div>
      </div>
      {hasLyrics && lyricsOpen && <LyricsView status={status} clock={songClock} call={call!} canSeek={canSeek} onHide={() => setLyricsOpen(false)} />}
    </div>
  )
}

/** La letra a la vista (se recuerda en este equipo; oculta no ocupa sitio, se vuelve a ver con su botón). */
const LYRICS_OPEN_KEY = 'aicowork.ytmrs.lyrics.v1'
/** El videoclip en vez de la carátula (se recuerda en este equipo). */
const VIDEO_KEY = 'aicowork.ytmrs.video.v1'

/**
 * Vídeo o portada en la pestaña ytm-rs: lo eligen los dos iconos de la cabecera de la música (la nota y el de vídeo,
 * en MusicPanel) y lo enseña YtmrsBox. Se recuerda en este equipo.
 */
let videoOn: boolean | null = null
const videoSubs = new Set<() => void>()
function readVideo(): boolean {
  if (videoOn === null) {
    try {
      videoOn = localStorage.getItem(VIDEO_KEY) === '1'
    } catch {
      videoOn = false
    }
  }
  return videoOn
}
export function setYtmrsVideo(on: boolean): void {
  videoOn = on
  try {
    localStorage.setItem(VIDEO_KEY, on ? '1' : '0')
  } catch {
    /* almacenamiento no disponible */
  }
  videoSubs.forEach((fn) => fn())
}
export function useYtmrsVideo(): boolean {
  return useSyncExternalStore(
    (fn) => {
      videoSubs.add(fn)
      return () => videoSubs.delete(fn)
    },
    readVideo
  )
}

function useStoredFlag(key: string, fallback: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const v = localStorage.getItem(key)
      return v === null ? fallback : v === '1'
    } catch {
      return fallback
    }
  })
  const set = (v: boolean): void => {
    setValue(v)
    try {
      localStorage.setItem(key, v ? '1' : '0')
    } catch {
      /* almacenamiento no disponible */
    }
  }
  return [value, set]
}

/** Cuánto puede separarse el vídeo de ytm-rs antes de recolocarlo (segundos). */
const VIDEO_DRIFT_S = 1.5

/**
 * El videoclip de lo que suena en ytm-rs, en el sitio de la carátula: el reproductor oficial de YouTube (aislado, ver
 * lib/ytEmbed), SIN sonido —el sonido sale de ytm-rs— y al compás: cada segundo se mira la posición de ytm-rs y, si el
 * vídeo se ha separado más de VIDEO_DRIFT_S, se recoloca; pausa y sigue con ytm-rs y cambia de vídeo con la canción.
 */
function YtmrsVideo({ videoId, clock, playing, onFail }: { videoId: string; clock: () => number; playing: boolean; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const live = useRef({ videoId, playing, clock, onFail })
  live.current = { videoId, playing, clock, onFail }

  useEffect(() => {
    const el = box.current
    if (!el) return
    let ready = false
    let loaded = live.current.videoId
    let player: YtPlayer | null = null
    const sync = (): void => {
      if (!ready || !player) return
      const now = live.current
      const target = now.clock() / 1000
      if (now.videoId !== loaded) {
        loaded = now.videoId
        player.loadVideoById(loaded, target)
        if (!now.playing) player.pauseVideo()
        return
      }
      const state = player.getPlayerState()
      if (now.playing && state !== YT_STATE.PLAYING && state !== YT_STATE.BUFFERING) player.playVideo()
      else if (!now.playing && state === YT_STATE.PLAYING) player.pauseVideo()
      if (state !== YT_STATE.BUFFERING && Math.abs(player.getCurrentTime() - target) > VIDEO_DRIFT_S) player.seekTo(target, true)
    }
    player = createEmbedPlayer(el, {
      videoId: loaded,
      start: live.current.clock() / 1000,
      autoplay: live.current.playing,
      muted: true,
      events: {
        onReady: () => {
          ready = true
          player?.mute()
          sync()
        },
        onError: () => live.current.onFail()
      }
    })
    const timer = window.setInterval(sync, 1000)
    return () => {
      window.clearInterval(timer)
      player?.destroy()
    }
  }, [])

  return <div ref={box} className={s.player} />
}

/** Las líneas traducidas se ven salvo que se oculten (se recuerda en este equipo). */
const TRANSLATE_KEY = 'aicowork.lyrics.translate.v1'
function readTranslate(): boolean {
  try {
    return localStorage.getItem(TRANSLATE_KEY) !== '0'
  } catch {
    return true
  }
}

/** Cuánto puede separarse el reloj de lo que dice ytm-rs antes de recolocarlo de golpe (un salto, un corte). */
const CLOCK_JUMP_MS = 600

/**
 * Un reloj de la canción que avanza solo entre una lectura y otra, para que la barra y la letra no vayan a saltos.
 * Cada lectura de ytm-rs se mira UNA vez (no en cada repintado). Con positionAgeMs se sabe dónde va ytm-rs ahora mismo
 * (su posición tiene hasta un segundo: solo avisa al cambiar de segundo); las diferencias pequeñas se corrigen poco a
 * poco y solo un salto de verdad (buscar, cortes) recoloca de golpe. Antes, cada lectura vieja tiraba el reloj hacia
 * atrás y la letra iba y venía. Sin positionAgeMs (una app de escritorio anterior a la 1.43.2) la posición es un mínimo:
 * el reloj solo avanza hasta ella y vuelve atrás si se aleja más de un segundo y medio.
 */
export function useSongClock(status: YtmrsStatus | null): () => number {
  const base = useRef({ ms: status?.positionMs ?? 0, at: performance.now() })
  const live = useRef({ playing: false, durationMs: 0 })
  const seen = useRef<YtmrsStatus | null>(null)
  if (status && status !== seen.current) {
    seen.current = status
    const now = performance.now()
    const playing = status.state === 'playing'
    const reported = status.positionMs ?? 0
    const aged = status.positionAgeMs !== undefined
    const target = playing && aged ? reported + Math.min(status.positionAgeMs!, 5000) : reported
    const guess = base.current.ms + (live.current.playing ? now - base.current.at : 0)
    const diff = target - guess
    if (!playing || !live.current.playing) base.current = { ms: target, at: now }
    else if (aged) {
      if (Math.abs(diff) > CLOCK_JUMP_MS) base.current = { ms: target, at: now }
      else base.current = { ms: guess + diff * 0.3, at: now }
    } else if (diff > 0 || diff < -1500) base.current = { ms: target, at: now }
    live.current = { playing, durationMs: status.durationMs ?? 0 }
  }
  const read = useRef(() => {
    const now = base.current.ms + (live.current.playing ? performance.now() - base.current.at : 0)
    return live.current.durationMs ? Math.min(now, live.current.durationMs) : now
  })
  return read.current
}

/** La posición para la barra, repintada cuatro veces por segundo mientras suena. */
function LivePosition({ clock, playing, drag, children }: { clock: () => number; playing: boolean; drag?: number | null; children: (ms: number) => ReactNode }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => tick((n) => n + 1), 250)
    return () => window.clearInterval(id)
  }, [playing])
  return <>{children(drag ?? clock())}</>
}

/** Quién busca la letra: el cliente de escritorio la pide desde este equipo (la traducción va mejor desde aquí). */
function lyricsCall(): ((q: LyricsQuery) => Promise<Lyrics>) | null {
  const local = clientBridge()?.lyrics
  if (local) return (q) => local(q) as Promise<Lyrics>
  return api?.lyrics ? (q) => api!.lyrics!(q) : null
}

/**
 * La letra de lo que suena, como un karaoke: la que enseña ytm-rs si su mando la pasa (palabra a palabra y con su
 * traducción) y, si no, la de LRCLib traducida al idioma de kywai. Sin letra sincronizada, tal cual.
 */
function LyricsView({
  status,
  clock,
  call,
  canSeek,
  onHide
}: {
  status: YtmrsStatus
  clock: () => number
  call: (a: YtmrsAction) => Promise<YtmrsStatus>
  canSeek: boolean
  onHide: () => void
}) {
  const [lyrics, setLyrics] = useState<Lyrics | null>(null)
  const [failed, setFailed] = useState(false)
  const [translate, setTranslate] = useState(readTranslate)
  const fromYtmrs = !!status.extras?.includes('lyrics')
  const key = `${status.videoId ?? ''}\u0000${status.title}\u0000${status.artists}`

  useEffect(() => {
    let live = true
    setLyrics(null)
    setFailed(false)
    const byLrclib = (): Promise<Lyrics> => {
      const find = lyricsCall()
      if (!find) return Promise.reject(new Error('sin letra'))
      return find({ title: status.title!, artist: status.artists!, album: status.album, durationS: status.durationMs ? status.durationMs / 1000 : undefined, translateTo: lang() })
    }
    const fromApp = (): Promise<Lyrics | null> => call({ kind: 'lyrics', lang: lang() }).then((st) => (st.lyrics?.found ? st.lyrics : null))
    const pick = fromYtmrs ? fromApp().then((l) => l ?? byLrclib(), byLrclib) : byLrclib()
    // ytm-rs traduce la letra después de mandarla: se le vuelve a pedir un par de veces hasta que llega traducida.
    const later: number[] = []
    pick
      .then((l) => {
        if (!live) return
        setLyrics(l)
        if (l.source !== 'ytmrs' || l.translated) return
        for (const ms of [2500, 7000]) {
          later.push(
            window.setTimeout(() => {
              void fromApp().then((again) => {
                if (live && again?.translated) setLyrics(again)
              }, () => undefined)
            }, ms)
          )
        }
      })
      .catch(() => live && setFailed(true))
    return () => {
      live = false
      later.forEach((id) => window.clearTimeout(id))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fromYtmrs])

  function toggleTranslate(): void {
    setTranslate((v) => {
      try {
        localStorage.setItem(TRANSLATE_KEY, v ? '0' : '1')
      } catch {
        /* almacenamiento no disponible */
      }
      return !v
    })
  }

  const credit =
    lyrics?.source === 'ytmrs'
      ? lyrics.provider
        ? t('Letra de ytm-rs ({provider}).', { provider: lyrics.provider })
        : t('Letra de ytm-rs.')
      : lyrics?.translated
        ? t('Letra de LRCLib, traducida por Unison o Google.')
        : t('Letras de LRCLib.')

  return (
    <div className={s.results}>
      <div className={s.resultsHead}>
        <span>{t('Letra')}</span>
        <span className={s.ytmrsLyricsActions}>
          {lyrics?.translated && (
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={toggleTranslate} aria-pressed={translate}>
              {translate ? t('Sin traducción') : t('Traducir')}
            </button>
          )}
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={onHide}>
            {t('Ocultar')}
          </button>
        </span>
      </div>
      {failed ? (
        <p className={s.note}>{t('No se pudo buscar la letra ahora. Prueba otra vez en un momento.')}</p>
      ) : !lyrics ? (
        <p className={s.note}>
          <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> {t('Buscando la letra…')}
        </p>
      ) : lyrics.instrumental ? (
        <p className={s.note}>{t('Esta canción es instrumental.')}</p>
      ) : !lyrics.found ? (
        <p className={s.note}>{t('No hay letra para esta canción.')}</p>
      ) : (
        <KaraokeLyrics
          lyrics={lyrics}
          position={clock}
          playing={status.state === 'playing'}
          showTranslation={translate}
          onSeek={canSeek ? (ms) => void call({ kind: 'seekTo', seconds: Math.floor(ms / 1000) }) : undefined}
        />
      )}
      <p className={s.note}>{credit}</p>
    </div>
  )
}

/** Buscar en YouTube Music y poner en ytm-rs (solo si su ytm-rs sabe la orden «poner»). */
function YtmrsSearch({ busy, onPlay, onQueue }: { busy: boolean; onPlay: (r: MusicResult) => void; onQueue: (r: MusicResult) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MusicResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault()
    const text = query.trim()
    if (!text || searching || !api) return
    setSearching(true)
    setProblem(null)
    try {
      setResults(await api.searchMusic(text, 'songs'))
    } catch (err) {
      setProblem(errorText(err))
    } finally {
      setSearching(false)
    }
  }

  return (
    <>
      <form className={s.form} onSubmit={(e) => void submit(e)} role="search">
        <div className={s.searchField}>
          <Search size={15} aria-hidden="true" className={s.searchIcon} />
          <input
            className={cx(s.input, s.searchInput)}
            type="search"
            placeholder={t('Busca en YouTube Music para ponerlo en ytm-rs')}
            aria-label={t('Buscar en YouTube Music para ponerlo en ytm-rs')}
            // Se abre con la lupa: se escribe directamente.
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </div>
        <button type="submit" className={cx(u.btn, u.btnPrimary, u.btnSm)} disabled={!query.trim() || searching}>
          {searching ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : t('Buscar')}
        </button>
      </form>
      {problem && (
        <p className={s.formError} role="alert">
          {problem}
        </p>
      )}
      {results && (
        <div className={s.results}>
          {results.length === 0 ? (
            <p className={s.note}>{t('Sin resultados.')}</p>
          ) : (
            <ul className={s.resultList}>
              {results.map((r, i) => (
                <li key={`${r.videoId}-${i}`} className={s.resultRow}>
                  <button
                    type="button"
                    className={s.result}
                    disabled={busy}
                    onClick={() => {
                      onPlay(r)
                      setResults(null)
                      setQuery('')
                    }}
                    title={t('Poner «{title}» en ytm-rs', { title: r.title })}
                  >
                    {r.thumbnail ? <img className={s.thumb} src={r.thumbnail} alt="" loading="lazy" /> : <span className={s.thumb} />}
                    <span className={s.resultMain}>
                      <span className={s.resultTitle}>{r.title}</span>
                      <span className={s.resultSub}>{[r.artist, r.album].filter(Boolean).join(' · ')}</span>
                    </span>
                  </button>
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => onQueue(r)} disabled={busy} aria-label={t('Añadir «{title}» a la cola', { title: r.title })} title={t('Añadir a la cola')}>
                    <Plus size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  )
}
