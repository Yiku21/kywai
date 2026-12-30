import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  Check,
  ChevronDown,
  ExternalLink,
  Hand,
  Heart,
  Info,
  ListMusic,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Minus,
  Music,
  Pause,
  Pencil,
  PictureInPicture2,
  Play,
  Plus,
  Search,
  SkipBack,
  SkipForward,
  SquarePlay,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import { musicSourceOf, webPageOf, type MusicSource } from '@shared/musicSources'
import type { MusicResult, MusicSearchKind } from '@shared/types'
import { api, isWeb } from '@/lib/api'
import { appClient } from '@/lib/ytEmbed'
import { getVolume, isMuted, setMuted, setVolume, subscribeAudio } from '@/lib/audio'
import {
  bindPlayer,
  chooseVideo,
  clearQueue,
  enqueue,
  getPlayer,
  lookupTempo,
  musicLightLevel,
  next,
  nudgeOffset,
  onPlayerState,
  playFrom,
  playIndex,
  previous,
  recoverFromError,
  removeFromQueue,
  resyncNow,
  scaleBpm,
  seek,
  setLightsOn,
  setManualBpm,
  setMusicBar,
  setMusicMini,
  setMusicOpen,
  setTrackNames,
  takePending,
  tapBeat,
  tempoOf,
  togglePlay,
  unbindPlayer,
  useMusic
} from '@/lib/music'
import { canSyncWithAudio, ensureAudioSync, startAudioSync, stopAudioSync, useAudioSync } from '@/lib/audioSync'
import { parseStartSeconds, parseVideoId, type YtPlayer } from '@/lib/youtube'
import { createMusicPlayer } from '@/lib/musicPlayer'
import { floatingKind, openFloatingVideo, type FloatingVideo } from '@/lib/floatingVideo'
import { useCowork } from '@/store/cowork'
import { pauseKywai, setYtmrsVideo, useYtmrsVideo, YtmrsBox, ytmrsCall, ytmrsDisponible } from './YtmrsBox'
import { YTMRS_SOURCE, type YtmrsAction, type YtmrsStatus } from '@shared/ytmrs'
import { YoutubeAccountRow } from './YoutubeAccountRow'
import { useYoutubeAccount } from '@/lib/youtubeAccount'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import { EmptyArt } from '../common/EmptyArt'
import u from '../common/ui.module.css'
import s from './MusicPanel.module.css'
import { t } from '@/lib/i18n'

const ERRORS: Record<number, string> = {
  2: t('El enlace no es un vídeo válido de YouTube.'),
  5: t('El reproductor de YouTube no pudo reproducir este vídeo.'),
  100: t('El vídeo no existe o es privado.'),
  101: t('El autor no permite reproducir este vídeo fuera de YouTube.'),
  150: t('El autor no permite reproducir este vídeo fuera de YouTube.'),
  152: t('YouTube no aceptó la identificación de kywai (error 152). Actualiza la app de escritorio.'),
  153: t('YouTube no aceptó la identificación de kywai (error 153). Actualiza la app de escritorio.'),
  1001: t('Se interrumpió la carga del audio.'),
  1002: t('No llega el audio: sin conexión o el servidor no responde.'),
  1003: t('El audio llegó dañado y no se puede reproducir.'),
  1004: t('Esta canción o radio no está disponible ahora.')
}

const SOURCE_LABEL: Record<MusicSource, string> = { youtube: 'YouTube', radio: 'SomaFM' }
const OPEN_LABEL: Record<MusicSource, string> = {
  youtube: t('Abrir en YouTube Music'),
  radio: t('Abrir en SomaFM')
}

const CONFIDENCE_LABEL = { alta: t('Confianza alta'), media: t('Confianza media'), baja: t('Confianza baja'), manual: t('Manual') } as const

/** «215» → «3:35». */
function clock(sec: number | undefined): string {
  if (!sec || !Number.isFinite(sec) || sec < 0) return '0:00'
  const t = Math.floor(sec)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const ss = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Botón para sacar el vídeo: en la app es una ventana siempre encima; en el navegador, la que este permita. */
const FLOAT_LABEL: Record<ReturnType<typeof floatingKind>, string> = {
  get app() {
    return t('Sacar el vídeo a una ventana flotante (siempre encima)')
  },
  get pip() {
    return t('Sacar el vídeo a una ventana flotante (siempre encima)')
  },
  get popup() {
    return t('Abrir el vídeo en una ventana aparte')
  }
}

/**
 * El panel derecho enseña una sola cosa a la vez: al pulsar Espacio, Amigos o kywai Colab se aparta la música.
 * Con una canción no se corta: se queda en la barra pequeña (carátula y botones) y sigue sonando, porque YouTube
 * no deja reproducir con el vídeo oculto. En ytm-rs se minimiza a su barra (y lo de kywai se pausa, como al
 * minimizar a mano). Sin canción, se cierra. Si ya estaba minimizada o cerrada, no se toca.
 */
export function apartarMusica(): void {
  const st = useMusic.getState()
  if (!st.open || st.mini) return
  const ytmrs = readSource() === 'ytmrs'
  if (ytmrs) {
    pauseKywai()
    setMusicMini(true)
  } else if (st.videoId) setMusicBar(true)
  else setMusicOpen(false)
}

/**
 * Música en el espacio digital, como YouTube Music: buscar canciones, cola, atrás / pausa / adelante, posición y
 * volumen. Suena en el reproductor oficial de YouTube (aislado y siempre a la vista, como exige YouTube) y las
 * luces del espacio siguen su ritmo, sin micrófono.
 */
export function MusicPanel() {
  const open = useMusic((st) => st.open)
  const mini = useMusic((st) => st.mini)
  const bar = useMusic((st) => st.mini && st.bar)
  const videoId = useMusic((st) => st.videoId)
  const song = useMusic((st) => {
    const track = st.videoId ? st.tracks[st.videoId] : undefined
    return track?.title ? `${track.title}${track.artist ? ` · ${track.artist}` : ''}` : undefined
  })
  const error = useMusic((st) => st.error)
  const notice = useMusic((st) => st.notice)
  const status = useMusic((st) => st.status)
  const queueLength = useMusic((st) => st.queue.length)
  const source = musicSourceOf(videoId)
  const host = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLElement>(null)
  const [tab, setTabState] = useState<MusicTab>(readSource)
  const setTab = (next: MusicTab): void => {
    // En ytm-rs el reproductor de kywai no se ve: si seguía sonando, se pausa para no oír dos cosas a la vez.
    if (next === 'ytmrs') pauseKywai()
    setTabState(next)
    try {
      localStorage.setItem(SOURCE_KEY, next)
    } catch {
      /* almacenamiento no disponible */
    }
  }
  const ytmrsTab = tab === 'ytmrs'
  // El buscador va recogido: la lupa junto a la fuente lo saca y lo vuelve a guardar.
  const [searchOpen, setSearchOpen] = useState(false)
  // Minimizado desde la pestaña ytm-rs: una barra abajo con los botones de ytm-rs (no los del reproductor de kywai).
  const ytmrsMini = mini && ytmrsTab
  const playerRef = useRef<YtPlayer | null>(null)
  // Al iniciar o cerrar sesión en YouTube, el reproductor se vuelve a crear (cambia de youtube-nocookie a youtube.com)
  // y sigue la misma canción donde iba.
  const ytAccount = useYoutubeAccount()
  const accountRef = useRef(ytAccount)
  const [playerGen, setPlayerGen] = useState(0)
  // Vídeo flotante: el reproductor vive en su ventanita (ver lib/floatingVideo) en vez de en el panel.
  const [floating, setFloating] = useState<FloatingVideo | null>(null)
  const floatingRef = useRef<FloatingVideo | null>(null)
  const [floatProblem, setFloatProblem] = useState<string | null>(null)

  /** Vuelve a crear el reproductor (en el panel o en la ventana flotante) y sigue la misma canción donde iba. */
  function rebuildPlayer(): void {
    const p = playerRef.current
    const st = useMusic.getState()
    if (!p || !st.videoId) return
    let time = 0
    try {
      time = p.getCurrentTime()
    } catch {
      /* reproductor destruido */
    }
    const wasPlaying = st.status === 'playing'
    unbindPlayer()
    try {
      p.destroy()
    } catch {
      /* ya destruido */
    }
    playerRef.current = null
    chooseVideo(st.videoId, time, wasPlaying)
    setPlayerGen((g) => g + 1)
  }

  useEffect(() => {
    if (accountRef.current === ytAccount) return
    accountRef.current = ytAccount
    if (musicSourceOf(useMusic.getState().videoId) !== 'youtube') return
    rebuildPlayer()
  }, [ytAccount])

  /** Saca el vídeo a su ventana flotante (desde un clic: el navegador solo deja abrirla así). */
  async function floatVideo(): Promise<void> {
    if (floatingRef.current) return
    setFloatProblem(null)
    const win = await openFloatingVideo({
      onToggle: () => togglePlay(),
      onNext: () => next(),
      onClosed: () => {
        if (!floatingRef.current) return
        floatingRef.current = null
        setFloating(null)
        rebuildPlayer()
      }
    })
    if (!win) {
      setFloatProblem(t('El navegador no dejó abrir la ventana del vídeo. Permite las ventanas emergentes de esta página y vuelve a probar.'))
      return
    }
    floatingRef.current = win
    setFloating(win)
    rebuildPlayer()
  }

  // La ventana flotante enseña la canción y si suena.
  useEffect(() => {
    floating?.setTitle(song ?? '')
  }, [floating, song])
  useEffect(() => {
    floating?.setPlaying(status === 'playing' || status === 'loading')
  }, [floating, status])
  // Solo el vídeo de YouTube flota: con una radio, o al cerrar la música, vuelve al panel.
  useEffect(() => {
    if (floating && (!open || !videoId || source !== 'youtube')) floating.close()
  }, [floating, open, videoId, source])
  useEffect(() => () => floatingRef.current?.close(), [])

  /** Minimizar: sigue sonando abajo, en pequeño. Desde ytm-rs, en su barra (y lo de kywai se pausa: sonaría a la vez). */
  function minimize(): void {
    if (ytmrsTab) pauseKywai()
    setMusicMini(true)
  }

  // Esc: con una canción (o en ytm-rs) se minimiza y sigue sonando; sin ella, se cierra.
  useEscape(open && !mini, () => (useMusic.getState().videoId || ytmrsTab ? minimize() : setMusicOpen(false)))

  // Un solo panel a la vez en el lado derecho. Abrir la música cierra Amigos / kywai Colab (antes quedaban uno
  // encima del otro, o la música abierta por detrás sin verse) y abrir Amigos / kywai Colab aparta la música.
  const expanded = open && !mini
  const tabAbierta = useCowork((st) => st.friendsOpen || st.pizarrasOpen || st.liveOpen)
  useEffect(() => {
    if (!expanded) return
    const st = useCowork.getState()
    if (st.friendsOpen || st.pizarrasOpen || st.liveOpen) useCowork.setState({ friendsOpen: false, pizarrasOpen: false, liveOpen: false })
  }, [expanded])
  useEffect(() => {
    if (tabAbierta) apartarMusica()
  }, [tabAbierta])

  // El reproductor se crea la primera vez que hay una canción con el panel abierto y se conserva al cerrarlo (en pausa).
  useEffect(() => {
    const box = floatingRef.current?.host ?? host.current
    if (!open || !videoId || playerRef.current || !box) return
    const first = videoId
    const wanted = takePending()
    const player = createMusicPlayer(box, {
      videoId: first,
      start: wanted.start,
      events: {
        onReady: () => {
          bindPlayer(player)
          const st = useMusic.getState()
          const later = takePending()
          const autoplay = wanted.autoplay || later.autoplay
          // Si mientras cargaba se eligió otra canción, se pasa a esa.
          if (st.videoId && st.videoId !== first) {
            if (autoplay && st.open) player.loadVideoById(st.videoId, later.start)
            else player.cueVideoById(st.videoId, later.start)
          } else if (st.open && autoplay) player.playVideo()
          if (!st.open) player.pauseVideo()
          onPlayerState(player.getPlayerState())
        },
        onStateChange: (state) => onPlayerState(state),
        onPlaybackRateChange: () => resyncNow(),
        // Si su discográfica no la deja oír fuera de YouTube, se prueba otra subida; si no, la siguiente.
        onError: (code) => void recoverFromError(code, ERRORS[code] ?? t('YouTube devolvió el error {code}.', { code }))
      }
    })
    playerRef.current = player
  }, [open, videoId, playerGen])

  // Minimizado, el reproductor flota abajo a la izquierda del espacio. Las pestañas que lo llenan (Amigos, kywai Colab,
  // En vivo) no pueden quedar debajo: se le dice a su contenedor cuánto sitio ocupa (--music-dock) y ellas dejan ese
  // hueco abajo. Se mide el reproductor tal cual (la barra y la tarjeta miden distinto) y se sigue si cambia de tamaño.
  useEffect(() => {
    const node = dock.current
    const stage = node?.parentElement
    if (!node || !stage || !open || !mini) return
    const apply = (): void => {
      const gap = parseFloat(getComputedStyle(node).bottom) || 16
      stage.style.setProperty('--music-dock', `${Math.ceil(node.offsetHeight + gap + 10)}px`)
    }
    apply()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply)
    watch?.observe(node)
    window.addEventListener('resize', apply)
    return () => {
      watch?.disconnect()
      window.removeEventListener('resize', apply)
      stage.style.removeProperty('--music-dock')
    }
  }, [open, mini])

  useEffect(
    () => () => {
      unbindPlayer()
      try {
        playerRef.current?.destroy()
      } catch {
        /* ya destruido */
      }
      playerRef.current = null
    },
    []
  )

  return (
    <section
      ref={dock}
      className={cx(s.panel, mini && s.mini, (bar || ytmrsMini) && s.bar)}
      hidden={!open}
      aria-label={mini ? t('Reproductor de música (minimizado)') : t('Música y luces al ritmo')}
    >
      {ytmrsMini ? (
        <YtmrsBar />
      ) : bar ? null : mini ? (
        <MiniHead />
      ) : (
        <header className={s.head}>
          {ytmrsTab ? <ViewSwitch /> : <Music size={17} aria-hidden="true" className={s.headIcon} />}
          <SourcePicker source={tab} onSource={setTab} />
          <button
            type="button"
            className={cx(u.iconBtn, u.iconBtnSm, searchOpen && s.searchToggleOn)}
            onClick={() => setSearchOpen((v) => !v)}
            aria-pressed={searchOpen}
            aria-label={searchOpen ? t('Recoger el buscador') : t('Buscar')}
            title={searchOpen ? t('Recoger el buscador') : t('Buscar')}
          >
            <Search size={15} aria-hidden="true" />
          </button>
          <span className={s.headSpacer} />
          {videoId && source === 'youtube' && !floating && !ytmrsTab && (
            <button
              type="button"
              className={cx(u.iconBtn, u.iconBtnSm)}
              onClick={() => void floatVideo()}
              aria-label={FLOAT_LABEL[floatingKind()]}
              title={FLOAT_LABEL[floatingKind()]}
            >
              <PictureInPicture2 size={15} aria-hidden="true" />
            </button>
          )}
          <InfoTip ytmrs={ytmrsTab} />
          {(videoId || ytmrsTab) && (
            <button
              type="button"
              className={cx(u.iconBtn, u.iconBtnSm)}
              onClick={minimize}
              aria-label={t('Minimizar (sigue sonando)')}
              title={t('Minimizar (sigue sonando)')}
            >
              <Minimize2 size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className={cx(u.iconBtn, u.iconBtnSm)}
            onClick={() => setMusicOpen(false)}
            aria-label={t('Cerrar la música (se pausa)')}
            title={t('Cerrar (la música se pausa)')}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
      )}

      {!mini && <SearchBox source={tab} searchOpen={searchOpen} />}

      {isWeb && !appClient() && !mini && !ytmrsTab && source === 'youtube' && (
        <p className={s.note}>
          {t('YouTube no deja reproducir aquí algunas canciones de discográficas (error 150): kywai busca otra subida de la misma canción.')}
        </p>
      )}

      {videoId ? (
        // En la pestaña de ytm-rs (y en su barra) el reproductor de kywai (en pausa) se queda, escondido, para no
        // perder la canción: lo que se ve es ytm-rs, un solo reproductor.
        <div className={s.playerBox} data-kywai-player title={bar ? song : undefined} style={ytmrsTab ? { display: 'none' } : undefined}>
          <div ref={host} className={s.player} hidden={!!floating} />
          {source !== 'youtube' && <Artwork />}
          {floating && (
            <div className={s.floatingNote}>
              <PictureInPicture2 size={bar ? 18 : 28} aria-hidden="true" />
              {!bar && <span>{t('El vídeo está en su ventana flotante.')}</span>}
              {!bar && (
                <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => floating.close()}>
                  {t('Traer aquí')}
                </button>
              )}
            </div>
          )}
        </div>
      ) : mini || ytmrsTab ? null : (
        <div className={s.emptyBox}>
          <EmptyArt id="musica" size={96} />
          <p className={s.empty}>
            {ytmrsDisponible()
              ? t('Busca una canción o un artista, o pega un enlace de YouTube. Sin anuncios: las radios de SomaFM y YouTube Music en ytm-rs. Las luces del espacio siguen su ritmo, sin usar el micrófono.')
              : t('Pulsa la lupa y busca una canción o un artista, o pega un enlace de YouTube. Sin anuncios: las radios de SomaFM.')}
          </p>
        </div>
      )}
      {error && !ytmrsTab && (
        <p className={s.error} role="alert">
          {error}
          {videoId && (
            <>
              {' '}
              <a className={s.source} href={webPageOf(videoId)} target="_blank" rel="noreferrer">
                {OPEN_LABEL[source]} <ExternalLink size={11} aria-hidden="true" />
              </a>
            </>
          )}
        </p>
      )}
      {floatProblem && (
        <p className={s.error} role="alert">
          {floatProblem}
        </p>
      )}
      {notice && !error && !ytmrsTab && (
        <p className={s.note} role="status">
          {notice}
        </p>
      )}

      {videoId && !mini && !ytmrsTab && <TrackInfo />}
      {videoId && !ytmrsTab && <Transport bar={bar} compact={mini} />}
      {queueLength > 1 && !mini && !ytmrsTab && <Queue />}
      {videoId && !mini && !ytmrsTab && (
        <details className={s.lights}>
          <summary>
            <LightsSummary />
          </summary>
          <SyncControls playing={status === 'playing'} />
        </details>
      )}
    </section>
  )
}

/** Cabecera del reproductor minimizado: la canción, dejar solo los botones, abrir entero y cerrar. */
function MiniHead() {
  const track = useMusic((st) => (st.videoId ? st.tracks[st.videoId] : undefined))
  const label = track ? `${track.title}${track.artist ? ` · ${track.artist}` : ''}` : undefined
  return (
    <header className={s.miniHead}>
      <Music size={14} aria-hidden="true" className={s.headIcon} />
      <span className={s.miniTitle} title={label}>
        {track?.title || t('Música')}
        {track?.artist && <span className={s.miniArtist}> · {track.artist}</span>}
      </span>
      <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => setMusicBar(true)} aria-label={t('Dejar solo los botones')} title={t('Dejar solo los botones (atrás, pausa y adelante)')}>
        <Minimize2 size={14} aria-hidden="true" />
      </button>
      <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => setMusicMini(false)} aria-label={t('Abrir el reproductor')} title={t('Abrir el reproductor')}>
        <Maximize2 size={14} aria-hidden="true" />
      </button>
      <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => setMusicOpen(false)} aria-label={t('Cerrar la música (se pausa)')} title={t('Cerrar (la música se pausa)')}>
        <X size={15} aria-hidden="true" />
      </button>
    </header>
  )
}

/**
 * ytm-rs minimizado: una barra abajo con su carátula, anterior / pausa / siguiente, me gusta y su volumen, ampliar y
 * cerrar. Pregunta qué suena cada segundo, como la pestaña.
 */
function YtmrsBar() {
  const call = useRef(ytmrsCall()).current
  const [st, setSt] = useState<YtmrsStatus | null>(null)
  const alive = useRef(true)
  const lastVolume = useRef(50)

  async function send(action: YtmrsAction): Promise<void> {
    if (!call) return
    try {
      const next = await call(action)
      if (alive.current) setSt(next)
    } catch {
      /* ytm-rs no contesta: la barra se queda como estaba y lo vuelve a mirar en un segundo */
    }
  }

  useEffect(() => {
    alive.current = true
    void send({ kind: 'status' })
    const timer = window.setInterval(() => {
      if (!document.hidden) void send({ kind: 'status' })
    }, 1000)
    return () => {
      alive.current = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const ready = !!st?.remote
  const playing = st?.state === 'playing'
  const hasTrack = ready && st?.state !== 'stopped'
  const volume = st?.volume ?? 0
  if (volume > 0) lastVolume.current = volume
  const label = hasTrack && st?.title ? `${st.title}${st.artists ? ` · ${st.artists}` : ''}` : ready ? t('Nada sonando en ytm-rs') : t('ytm-rs está apagada.')

  return (
    <>
      <div className={cx(s.playerBox, s.ytmrsBarArt)} title={label}>
        {hasTrack && st?.art ? <img src={st.art} alt="" /> : <Music size={18} aria-hidden="true" />}
      </div>
      <div className={s.buttons}>
        <button type="button" className={cx(u.iconBtn, s.navBtn)} onClick={() => void send({ kind: 'previous' })} disabled={!hasTrack} aria-label={t('Anterior')} title={t('Anterior')}>
          <SkipBack size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={s.playBtn}
          disabled={!hasTrack}
          onClick={() => void send({ kind: 'playpause' })}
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
          className={cx(u.iconBtn, s.navBtn, st?.liked && s.ytmrsLiked)}
          onClick={() => void send({ kind: 'like' })}
          disabled={!hasTrack}
          aria-pressed={!!st?.liked}
          aria-label={st?.liked ? t('Quitar el me gusta') : t('Me gusta')}
          title={st?.liked ? t('Quitar el me gusta') : t('Me gusta')}
        >
          <Heart size={16} aria-hidden="true" fill={st?.liked ? 'currentColor' : 'none'} />
        </button>
        <PopVolume
          percent={volume}
          muted={ready && volume === 0}
          disabled={!ready}
          commitOnRelease
          onVolume={(v) => void send({ kind: 'volume', percent: v })}
          onToggleMute={() => void send({ kind: 'volume', percent: volume === 0 ? lastVolume.current : 0 })}
        />
        <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => setMusicMini(false)} aria-label={t('Ampliar el reproductor')} title={t('Abrir el reproductor')}>
          <Maximize2 size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cx(u.iconBtn, u.iconBtnSm)}
          onClick={() => {
            if (playing) void send({ kind: 'playpause' })
            setMusicOpen(false)
          }}
          aria-label={t('Cerrar la música (se pausa)')}
          title={t('Cerrar (la música se pausa)')}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}

/** Sin vídeo (radios): el logo de la radio, con su autoría. */
function Artwork() {
  const item = useMusic((st) => st.queue[st.index])
  const videoId = useMusic((st) => st.videoId)
  if (!item || item.videoId !== videoId) return <div className={s.artwork} />
  return (
    <div className={s.artwork}>
      {item.thumbnail ? <img className={s.artworkImg} src={item.thumbnail} alt="" /> : <Music size={40} aria-hidden="true" />}
      <div className={s.artworkText}>
        <span className={s.artworkTitle}>{item.title}</span>
        <span className={s.artworkSub}>
          {t('Radio de SomaFM, sin anuncios: la mantienen sus oyentes.')}
        </span>
        <a className={s.source} href="https://somafm.com/support/" target="_blank" rel="noreferrer">
          {t('Apoyar a SomaFM')} <ExternalLink size={11} aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}

const SOURCE_KEY = 'aicowork.music.source.v1'
/** Pestañas de la música: las fuentes que suenan en kywai y ytm-rs (una app aparte que kywai solo maneja). */
type MusicTab = MusicSource | 'ytmrs'
const SEARCH_SOURCES: MusicTab[] = ['youtube', 'radio', 'ytmrs']
const KIND: Record<MusicSource, MusicSearchKind> = { youtube: 'songs', radio: 'radio' }
const PLACEHOLDER: Record<MusicSource, string> = {
  youtube: t('Busca canciones o artistas, o pega un enlace'),
  radio: t('Filtra las radios (lofi, jazz, ambient…)')
}
const SOURCE_HELP: Record<MusicTab, string> = {
  youtube: t('YouTube Music en su reproductor oficial (con sus anuncios)'),
  radio: t('Radios de SomaFM sin anuncios, que mantienen sus oyentes'),
  ytmrs: t('YouTube Music en la app ytm-rs, sin anuncios y con letras: kywai la maneja desde aquí')
}

function readSource(): MusicTab {
  try {
    const v = localStorage.getItem(SOURCE_KEY)
    // La pestaña Spotifast de antes es ahora la de ytm-rs; la de Audius (quitado en la 1.33.0) vuelve a YouTube.
    // Donde ytm-rs no puede sonar (kywai Cloud), quien la tuviera elegida pasa a YouTube, que suena en la ventana.
    if (v === 'spotifast' || v === 'ytmrs') return ytmrsDisponible() ? 'ytmrs' : 'youtube'
    return v === 'radio' ? v : 'youtube'
  } catch {
    return 'youtube'
  }
}

/** Buscar canciones de YouTube Music, elegir una radio, pegar un enlace de YouTube o manejar ytm-rs. */
function SearchBox({ source, searchOpen }: { source: MusicTab; searchOpen: boolean }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MusicResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const current = useMusic((st) => st.videoId)

  async function search(text: string, from: MusicSource): Promise<void> {
    const a = api
    if (!a) {
      setProblem(t('Buscar canciones necesita la app de escritorio de kywai.'))
      return
    }
    setBusy(true)
    try {
      const found = await a.searchMusic(text, KIND[from])
      setResults(found)
      if (!found.length) setProblem(from === 'radio' ? t('No hay radios con ese nombre.') : t('No he encontrado canciones con esa búsqueda.'))
    } catch (err) {
      setProblem(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  // Al cambiar de fuente (junto al título) se cierran los resultados; las radios son pocas: se enseñan todas.
  const firstSource = useRef(true)
  useEffect(() => {
    if (firstSource.current) {
      firstSource.current = false
      return
    }
    setResults(null)
    setProblem(null)
    if (source === 'radio') void search(query.trim(), 'radio')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault()
    const text = query.trim()
    if ((!text && source !== 'radio') || busy || source === 'ytmrs') return
    setProblem(null)
    // Un enlace (o el id de un vídeo) suena directamente.
    const id = parseVideoId(text)
    if (id && (/^[A-Za-z0-9_-]{11}$/.test(text) || /youtu/i.test(text))) {
      ensureAudioSync()
      playFrom([{ videoId: id, title: '', artist: '' }], 0, parseStartSeconds(text))
      setQuery('')
      return
    }
    await search(text, source)
  }

  return (
    <div className={s.search}>
      {source === 'youtube' && (
        <YoutubeAccountRow />
      )}
      {source === 'ytmrs' ? (
        <YtmrsBox searchOpen={searchOpen} />
      ) : (
        <>
          {searchOpen && (
            <form className={s.form} onSubmit={(e) => void submit(e)} role="search">
              <div className={s.searchField}>
                <Search size={15} aria-hidden="true" className={s.searchIcon} />
                <input
                  className={cx(s.input, s.searchInput)}
                  type="search"
                  placeholder={PLACEHOLDER[source]}
                  aria-label={t('Buscar canciones o pegar un enlace de YouTube')}
                  // Se abre con la lupa: se escribe directamente.
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.currentTarget.value)
                    setProblem(null)
                  }}
                />
              </div>
              <button type="submit" className={cx(u.btn, u.btnPrimary, u.btnSm)} disabled={(!query.trim() && source !== 'radio') || busy}>
                {busy ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : t('Buscar')}
              </button>
            </form>
          )}
          {problem && (
            <p className={s.formError} role="alert">
              {problem}
            </p>
          )}
          {results && results.length > 0 && (
            <div className={s.results}>
              <div className={s.resultsHead}>
                <span>
                  {t('Resultados')} <span className={u.count}>{results.length}</span>
                </span>
                <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => setResults(null)} aria-label={t('Cerrar los resultados')} title={t('Cerrar los resultados')}>
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <ul className={s.resultList}>
                {results.map((r, i) => (
                  <li key={`${r.videoId}-${i}`} className={cx(s.resultRow, r.videoId === current && s.resultCurrent)}>
                    <button
                      type="button"
                      className={s.result}
                      onClick={() => {
                        // El resto de resultados pasa a la cola: se cierra la lista para ver el reproductor y sus botones.
                        ensureAudioSync()
                        playFrom(results, i)
                        setResults(null)
                      }}
                      title={t('Reproducir «{title}»', { title: r.title })}
                    >
                      {r.thumbnail ? <img className={s.thumb} src={r.thumbnail} alt="" loading="lazy" /> : <span className={s.thumb} />}
                      <span className={s.resultMain}>
                        <span className={s.resultTitle}>{r.title}</span>
                        <span className={s.resultSub}>{[r.artist, r.album].filter(Boolean).join(' · ')}</span>
                      </span>
                      {r.durationSec ? <span className={s.resultTime}>{clock(r.durationSec)}</span> : null}
                    </button>
                    <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => enqueue(r)} aria-label={t('Añadir «{title}» a la cola', { title: r.title })} title={t('Añadir a la cola')}>
                      <Plus size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * Posición de la canción, atrás / pausa / adelante y volumen. Minimizado y en la barra, el volumen es un altavoz que
 * despliega su deslizador (y en la barra no hay posición, solo los botones y ampliar).
 */
function Transport({ bar = false, compact = false }: { bar?: boolean; compact?: boolean }) {
  const status = useMusic((st) => st.status)
  const index = useMusic((st) => st.index)
  const queueLength = useMusic((st) => st.queue.length)
  const [pos, setPos] = useState({ time: 0, duration: 0 })
  const [drag, setDrag] = useState<number | null>(null)
  const playing = status === 'playing' || status === 'buffering'

  useEffect(() => {
    const read = (): void => {
      const p = getPlayer()
      if (!p) return
      try {
        setPos({ time: p.getCurrentTime(), duration: p.getDuration() })
      } catch {
        /* reproductor destruido */
      }
    }
    read()
    const t = window.setInterval(read, 500)
    return () => window.clearInterval(t)
  }, [])

  const commit = (): void => {
    if (drag === null) return
    seek(drag)
    setPos((p) => ({ ...p, time: drag }))
    setDrag(null)
  }

  return (
    <div className={s.transport}>
      {!bar && (
        <div className={s.progress}>
          <span className={s.time}>{clock(drag ?? pos.time)}</span>
          <input
            className={s.seek}
            type="range"
            min={0}
            max={Math.max(1, Math.floor(pos.duration))}
            step={1}
            value={Math.min(drag ?? pos.time, pos.duration || 1)}
            disabled={!pos.duration}
            aria-label={t('Posición de la canción')}
            aria-valuetext={`${clock(drag ?? pos.time)} de ${clock(pos.duration)}`}
            onChange={(e) => setDrag(Number(e.currentTarget.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
          />
          <span className={s.time}>{clock(pos.duration)}</span>
        </div>
      )}
      <div className={s.buttons}>
        <button type="button" className={cx(u.iconBtn, s.navBtn)} onClick={previous} aria-label={t('Anterior')} title={t('Anterior (o al principio de la canción)')}>
          <SkipBack size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={s.playBtn}
          onClick={() => {
            ensureAudioSync()
            togglePlay()
          }} aria-label={playing ? t('Pausa') : t('Reproducir')} title={playing ? t('Pausa') : t('Reproducir')}>
          {status === 'buffering' || status === 'loading' ? (
            <LoaderCircle size={20} className={u.spin} aria-hidden="true" />
          ) : playing ? (
            <Pause size={20} aria-hidden="true" />
          ) : (
            <Play size={20} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className={cx(u.iconBtn, s.navBtn)}
          onClick={next}
          disabled={index + 1 >= queueLength}
          aria-label={t('Siguiente')}
          title={index + 1 >= queueLength ? t('No hay más canciones en la cola') : t('Siguiente')}
        >
          <SkipForward size={18} aria-hidden="true" />
        </button>
        {compact ? <CompactVolume /> : <VolumeControl />}
        {bar && (
          <button
            type="button"
            className={cx(u.iconBtn, u.iconBtnSm)}
            onClick={() => setMusicBar(false)}
            aria-label={t('Ampliar el reproductor')}
            title={t('Ampliar (ver la canción y el vídeo)')}
          >
            <Maximize2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}

/** Volumen de kywai (el mismo de la cabecera): música, efectos y este reproductor. */
function VolumeControl() {
  const volume = useSyncExternalStore(subscribeAudio, getVolume, getVolume)
  const muted = useSyncExternalStore(subscribeAudio, isMuted, isMuted)
  const pct = Math.round(volume * 100)
  return (
    <div className={s.volume}>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm)}
        onClick={() => setMuted(!muted)}
        aria-label={muted ? t('Activar sonido') : t('Silenciar')}
        title={muted ? t('Activar sonido') : t('Silenciar')}
      >
        {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
      </button>
      <input
        className={s.volumeSlider}
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        aria-label={t('Volumen')}
        aria-valuetext={`${pct} %${muted ? t(', silenciado') : ''}`}
        title={t('Volumen: {percentage} %{muted}', { percentage: pct, muted: '' })}
        onChange={(e) => setVolume(Number(e.currentTarget.value) / 100)}
      />
    </div>
  )
}

/** Margen para pasar del altavoz al deslizador sin que se cierre. */
const VOLUME_LEAVE_MS = 250

/**
 * Volumen en el reproductor minimizado y en la barra: el altavoz silencia o activa, y al pasar el ratón (o con el
 * teclado) sale encima el deslizador. En el móvil el primer toque lo enseña y el segundo silencia. Es el mismo volumen
 * de la cabecera, así que vale igual para YouTube y las radios.
 */
function CompactVolume() {
  const volume = useSyncExternalStore(subscribeAudio, getVolume, getVolume)
  const muted = useSyncExternalStore(subscribeAudio, isMuted, isMuted)
  return (
    <PopVolume
      percent={Math.round(volume * 100)}
      muted={muted}
      onVolume={(v) => {
        setVolume(v / 100)
        // Mover el volumen con el sonido quitado lo vuelve a activar.
        if (v > 0 && isMuted()) setMuted(false)
      }}
      onToggleMute={() => setMuted(!isMuted())}
    />
  )
}

/** El altavoz con su deslizador encima (el de kywai o el de ytm-rs). */
function PopVolume({
  percent,
  muted,
  disabled = false,
  commitOnRelease = false,
  onVolume,
  onToggleMute
}: {
  percent: number
  muted: boolean
  disabled?: boolean
  /** Mandar el volumen al soltar el deslizador (ytm-rs: una orden, no una por cada paso). */
  commitOnRelease?: boolean
  onVolume: (percent: number) => void
  onToggleMute: () => void
}) {
  const [value, setValue] = useState<number | null>(null)
  const [hover, setHover] = useState(false)
  const [pinned, setPinned] = useState(false)
  const leaveTimer = useRef<number | undefined>(undefined)
  const hovering = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const open = (hover || pinned) && !disabled
  const pct = value ?? percent
  const label = muted ? t('Activar sonido') : t('Silenciar')

  useEscape(pinned, () => setPinned(false))
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  // Pulsar fuera lo cierra.
  useEffect(() => {
    if (!pinned) return
    const onDown = (e: globalThis.PointerEvent): void => {
      if (!root.current?.contains(e.target as Node)) setPinned(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [pinned])

  const enter = (e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(leaveTimer.current)
    hovering.current = true
    setHover(true)
  }
  const leave = (e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(leaveTimer.current)
    hovering.current = false
    leaveTimer.current = window.setTimeout(() => {
      setHover(false)
      setPinned(false)
    }, VOLUME_LEAVE_MS)
  }
  const release = (): void => {
    if (value === null) return
    if (commitOnRelease) onVolume(value)
    setValue(null)
  }
  const onButton = (): void => {
    if (!hovering.current && !pinned) {
      setPinned(true)
      return
    }
    onToggleMute()
  }

  return (
    <div ref={root} className={cx(s.volumePop, open && s.volumePopOpen)} onPointerEnter={enter} onPointerLeave={leave}>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm)}
        onClick={onButton}
        disabled={disabled}
        aria-label={label}
        aria-pressed={muted}
        aria-expanded={open}
        title={t('{label} · volumen {percentage} %', { label, percentage: pct })}
      >
        {muted || pct === 0 ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
      </button>
      <div className={cx(s.volumePopBox, muted && s.volumePopMuted)}>
        <input
          className={s.volumeSlider}
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          aria-label={t('Volumen')}
          aria-valuetext={`${pct} %${muted ? t(', silenciado') : ''}`}
          onChange={(e) => {
            const v = Number(e.currentTarget.value)
            setValue(v)
            if (!commitOnRelease) onVolume(v)
          }}
          onPointerUp={release}
          onKeyUp={release}
          onBlur={release}
        />
        <span className={s.volumePopValue}>{muted ? t('Mudo') : `${pct} %`}</span>
      </div>
    </div>
  )
}

/** La cola: lo que ha sonado, lo que suena y lo que viene. */
function Queue() {
  const queue = useMusic((st) => st.queue)
  const index = useMusic((st) => st.index)
  const ref = useRef<HTMLOListElement>(null)
  // La que suena, a la vista dentro de la lista (sin mover el resto del panel).
  useEffect(() => {
    const list = ref.current
    const item = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!list || !item) return
    const top = item.offsetTop
    if (top < list.scrollTop || top + item.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = Math.max(0, top - 4)
  }, [index])
  const left = Math.max(0, queue.length - index - 1)
  return (
    <section className={s.queue} aria-label={t('Cola de reproducción')}>
      <div className={s.resultsHead}>
        <span>
          <ListMusic size={14} aria-hidden="true" /> {t('Cola ·')} {left === 1 ? t('queda 1') : t('quedan {n}', { n: left })}
        </span>
        <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={clearQueue} title={t('Quitar todas menos la que suena')}>
          {t('Vaciar')}
        </button>
      </div>
      <ol ref={ref} className={s.queueList}>
        {queue.map((item, i) => (
          <li key={`${item.videoId}-${i}`} className={cx(s.queueRow, i === index && s.queueCurrent, i < index && s.queuePast)} aria-current={i === index ? 'true' : undefined}>
            <button
              type="button"
              className={s.queueItem}
              onClick={() => {
                ensureAudioSync()
                playIndex(i)
              }} title={t('Reproducir «{title}»', { title: item.title || item.videoId })}>
              <span className={s.queueNum}>{i === index ? <Music size={12} aria-hidden="true" /> : i + 1}</span>
              <span className={s.resultMain}>
                <span className={s.resultTitle}>{item.title || t('Vídeo de YouTube')}</span>
                {(item.artist || item.via) && (
                  <span className={s.resultSub}>{[item.artist, item.via && t('otra versión ({via})', { via: item.via })].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              {item.durationSec ? <span className={s.resultTime}>{clock(item.durationSec)}</span> : null}
            </button>
            {i !== index && (
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => removeFromQueue(i)} aria-label={t('Quitar «{title}» de la cola', { title: item.title })} title={t('Quitar de la cola')}>
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Resumen plegado de las luces: BPM y si están activas. */
/** Las luces siguen el sonido real: compartiendo la ventana o pestaña, o porque suena el audio propio (las radios). */
function useHearsRealSound(): boolean {
  const shared = useAudioSync((st) => st.state === 'on')
  const own = useMusic((st) => musicSourceOf(st.videoId) !== 'youtube')
  return shared || own
}

function LightsSummary() {
  const track = useMusic((st) => (st.videoId ? st.tracks[st.videoId] : undefined))
  const lightsOn = useMusic((st) => st.lightsOn)
  const live = useHearsRealSound()
  const tempo = tempoOf(track)
  return (
    <span className={s.lightsSummary}>
      {t('Luces al ritmo ·')} {!lightsOn ? t('apagadas') : live ? t('con el sonido real') : tempo.bpm ? t('{bpm} BPM (estimado)', { bpm: tempo.bpm }) : t('sin BPM')}
    </span>
  )
}

function TrackInfo() {
  const track = useMusic((st) => (st.videoId ? st.tracks[st.videoId] : undefined))
  const searching = useMusic((st) => st.lookup === 'searching')
  const [editing, setEditing] = useState(false)
  const [artist, setArtist] = useState('')
  const [title, setTitle] = useState('')

  if (editing) {
    return (
      <form
        className={s.edit}
        onSubmit={(e) => {
          e.preventDefault()
          setTrackNames(artist, title)
          setEditing(false)
          void lookupTempo()
        }}
      >
        <input className={s.input} value={artist} onChange={(e) => setArtist(e.currentTarget.value)} placeholder={t('Artista')} aria-label={t('Artista')} />
        <input className={s.input} value={title} onChange={(e) => setTitle(e.currentTarget.value)} placeholder={t('Canción')} aria-label={t('Canción')} required />
        <div className={s.row}>
          <button type="submit" className={cx(u.btn, u.btnPrimary, u.btnSm)}>
            <Search size={14} aria-hidden="true" />
            {t('Buscar BPM')}
          </button>
          <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => setEditing(false)}>
            {t('Cancelar')}
          </button>
        </div>
      </form>
    )
  }

  return (
    <div className={s.track}>
      <div className={s.trackNames}>
        <span className={s.trackTitle}>{track?.title || t('Leyendo el título del vídeo…')}</span>
        {track?.artist && <span className={s.trackArtist}>{track.artist}</span>}
      </div>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm)}
        onClick={() => {
          setArtist(track?.artist ?? '')
          setTitle(track?.title ?? '')
          setEditing(true)
        }}
        aria-label={t('Corregir artista y canción')}
        title={t('Corregir artista y canción (para encontrar el BPM)')}
      >
        <Pencil size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm)}
        onClick={() => void lookupTempo()}
        disabled={searching || !track?.title}
        aria-label={t('Buscar el BPM otra vez')}
        title={t('Buscar el BPM otra vez')}
      >
        <Search size={14} aria-hidden="true" className={cx(searching && u.spin)} />
      </button>
    </div>
  )
}

function SyncControls({ playing }: { playing: boolean }) {
  const track = useMusic((st) => (st.videoId ? st.tracks[st.videoId] : undefined))
  const lightsOn = useMusic((st) => st.lightsOn)
  const searching = useMusic((st) => st.lookup === 'searching')
  const taps = useMusic((st) => st.taps.length)
  const tempo = tempoOf(track)
  const offsetMs = Math.round(tempo.offset * 1000)
  const live = useHearsRealSound()

  return (
    <div className={s.sync}>
      <div className={s.syncHead}>
        <BeatDot active={playing && lightsOn && (live || tempo.bpm > 0)} />
        <span className={s.bpm}>{live ? t('Sonido real') : tempo.bpm ? `${tempo.bpm} BPM` : t('Sin BPM')}</span>
        {!live && tempo.confidence && (
          <span className={cx(s.badge, s[`badge_${tempo.confidence}`])} title={confidenceHelp(tempo.confidence)}>
            {CONFIDENCE_LABEL[tempo.confidence]}
          </span>
        )}
        {!live && tempo.mode === 'auto' && tempo.match?.url && (
          <a className={s.source} href={tempo.match.url} target="_blank" rel="noreferrer" title={`${tempo.match.artist} — ${tempo.match.title}`}>
            Deezer <ExternalLink size={11} aria-hidden="true" />
          </a>
        )}
        <button
          type="button"
          role="switch"
          aria-checked={lightsOn}
          className={s.lightsSwitch}
          onClick={() => setLightsOn(!lightsOn)}
          title={t('Luces del espacio al ritmo de la música')}
        >
          <span className={cx(u.switch, lightsOn && u.switchOn)} aria-hidden="true" />
          {t('Luces')}
        </button>
      </div>

      <LiveSync />

      {!live && (
        <>
      {searching && <p className={s.note}>{t('Buscando el BPM de la canción…')}</p>}
      {!searching && tempo.mode === 'none' && (
        <p className={s.note}>
          {track?.note ? `${track.note.replace(/\.$/, '')}.` : t('Aún no hay BPM.')} {t('Marca el pulso a mano o escribe el BPM: las luces lo seguirán.')}
        </p>
      )}
      {!searching && tempo.confidence === 'baja' && (
        <p className={s.note}>{t('La canción encontrada podría no ser esta: comprueba que las luces van a tempo o márcalo a mano.')}</p>
      )}

      <div className={s.controls}>
        <BpmField bpm={tempo.bpm} />
        <div className={s.group} role="group" aria-label={t('Doble o mitad del BPM')}>
          <button type="button" className={cx(u.btn, u.btnSm, s.small)} onClick={() => scaleBpm(0.5)} disabled={!tempo.bpm} title={t('Mitad del BPM')}>
            ÷2
          </button>
          <button type="button" className={cx(u.btn, u.btnSm, s.small)} onClick={() => scaleBpm(2)} disabled={!tempo.bpm} title={t('Doble del BPM')}>
            ×2
          </button>
        </div>
        {tempo.mode === 'manual' && tempo.match && (
          <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => setManualBpm(null)} title={t('Volver a {bpm} BPM (Deezer)', { bpm: tempo.match.bpm })}>
            {t('Usar el encontrado')}
          </button>
        )}
      </div>

      <div className={s.controls}>
        <div className={s.group} role="group" aria-label={t('Desfase de las luces')}>
          <span className={s.label}>{t('Desfase')}</span>
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => nudgeOffset(-0.02)} disabled={!tempo.bpm} aria-label={t('Adelantar las luces 20 ms')} title={t('Adelantar 20 ms')}>
            <Minus size={14} aria-hidden="true" />
          </button>
          <span className={s.value} aria-live="polite">{offsetMs} ms</span>
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={() => nudgeOffset(0.02)} disabled={!tempo.bpm} aria-label={t('Retrasar las luces 20 ms')} title={t('Retrasar 20 ms')}>
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          data-no-click-sound
          className={cx(u.btn, u.btnSm, s.tap)}
          onPointerDown={(e) => {
            // Al pulsar (no al soltar): el toque cae en el pulso que se oye.
            if (e.button === 0) tapBeat(performance.now())
          }}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault()
              tapBeat(performance.now())
            }
          }}
          disabled={!playing}
          title={playing ? t('Pulsa al ritmo de la canción (4 veces o más)') : t('Reproduce la canción para marcar el pulso')}
        >
          <Hand size={14} aria-hidden="true" />
          {t('Marcar pulso')}{taps > 0 ? ` · ${taps}` : ''}
        </button>
      </div>
        </>
      )}
    </div>
  )
}

/** Luces con el sonido real, sin micrófono: en la app, solas; desde el navegador del PC, compartiendo la pestaña. */
function LiveSync() {
  const state = useAudioSync((st) => st.state)
  const error = useAudioSync((st) => st.error)
  const own = useMusic((st) => musicSourceOf(st.videoId) !== 'youtube')
  const on = state === 'on'
  if (own) {
    return (
      <div className={s.live}>
        <p className={s.note}>{t('Con las radios, las luces escuchan el sonido directamente: no hace falta compartir nada.')}</p>
      </div>
    )
  }
  if (!isWeb) {
    return (
      <div className={s.live}>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          className={s.lightsSwitch}
          onClick={() => (on ? stopAudioSync(true) : void startAudioSync())}
          disabled={state === 'starting'}
          title={t('Las luces siguen cada golpe de lo que suena (sin micrófono)')}
        >
          <span className={cx(u.switch, on && u.switchOn)} aria-hidden="true" />
          {t('Seguir el sonido real')}
        </button>
        <p className={s.note}>
          {on
            ? t('Las luces caen en cada golpe de la canción: kywai escucha lo que suena en su propia ventana, sin micrófono y sin grabar nada.')
            : state === 'starting'
              ? t('Preparando…')
              : t('Apagado: las luces van con el tempo estimado (BPM publicado y desfase).')}
        </p>
        {error && <p className={s.formError}>{error}</p>}
      </div>
    )
  }
  if (!canSyncWithAudio()) {
    return <p className={s.note}>{t('En el móvil las luces van con el tempo estimado: el navegador no puede compartir el sonido.')}</p>
  }
  if (on) {
    return (
      <div className={s.live}>
        <p className={s.note}>{t('Escuchando el sonido de esta pestaña: las luces caen en cada golpe.')}</p>
        <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => stopAudioSync(true)}>
          {t('Dejar de escuchar')}
        </button>
      </div>
    )
  }
  return (
    <div className={s.live}>
      <button type="button" className={cx(u.btn, u.btnPrimary, u.btnSm)} onClick={() => void startAudioSync()} disabled={state === 'starting'}>
        {t('Sincronizar con el sonido de esta pestaña')}
      </button>
      <p className={s.note}>
        {t('El navegador te pedirá compartir esta pestaña: elígela y deja marcado «Compartir también el audio». No se graba nada.')}
      </p>
      {error && <p className={s.formError}>{error}</p>}
    </div>
  )
}

function confidenceHelp(c: 'alta' | 'media' | 'baja' | 'manual'): string {
  if (c === 'manual') return t('BPM puesto a mano')
  return t('Coincidencia {c} entre el vídeo y la canción encontrada (artista, título y duración)', { c })
}

function BpmField({ bpm }: { bpm: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (): void => {
    if (draft === null) return
    const value = Number(draft.replace(',', '.'))
    if (draft.trim() && Number.isFinite(value)) setManualBpm(value)
    setDraft(null)
  }
  return (
    <label className={s.group}>
      <span className={s.label}>BPM</span>
      <input
        className={cx(s.input, s.bpmInput)}
        type="number"
        min={40}
        max={250}
        step={0.1}
        inputMode="decimal"
        value={draft ?? (bpm ? String(bpm) : '')}
        placeholder="—"
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
        title={t('BPM a mano (40–250)')}
      />
    </label>
  )
}

/** Punto que late con el reloj musical (el mismo que mueve las luces). */
function BeatDot({ active }: { active: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = useCowork((st) => st.reducedEffects)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!active) {
      el.style.opacity = '0.35'
      el.style.transform = 'scale(1)'
      return
    }
    let frame = 0
    const tick = (): void => {
      const level = musicLightLevel(performance.now(), reduced)
      el.style.opacity = String(0.35 + level * 0.65)
      el.style.transform = `scale(${1 + level * 0.45})`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active, reduced])
  return <span ref={ref} className={s.beatDot} aria-hidden="true" />
}

/**
 * Lo que antes ocupaba el pie del panel (de dónde sale el sonido de ytm-rs y cómo se sincronizan las luces), dentro de
 * un icono «i»: se lee al dejar el ratón encima o al pulsarlo (en pantallas táctiles), sin quitar sitio a la música.
 */
function InfoTip({ ytmrs }: { ytmrs: boolean }) {
  const [hover, setHover] = useState(false)
  const [pinned, setPinned] = useState(false)
  const leaveTimer = useRef<number | undefined>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const open = hover || pinned

  useEscape(pinned, () => setPinned(false))
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  useEffect(() => {
    if (!pinned) return
    const onDown = (e: globalThis.PointerEvent): void => {
      if (!root.current?.contains(e.target as Node)) setPinned(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [pinned])

  const enter = (e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(leaveTimer.current)
    setHover(true)
  }
  const leave = (e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(leaveTimer.current)
    leaveTimer.current = window.setTimeout(() => setHover(false), VOLUME_LEAVE_MS)
  }

  return (
    <div ref={root} className={cx(s.infoTip, open && s.infoTipOpen)} onPointerEnter={enter} onPointerLeave={leave}>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm)}
        onClick={() => setPinned((v) => !v)}
        aria-expanded={open}
        aria-controls="music-info"
        aria-label={t('Información')}
        title={open ? undefined : t('Información')}
      >
        <Info size={15} aria-hidden="true" />
      </button>
      <div id="music-info" className={s.infoCard} role="note">
        {ytmrs && (
          <p className={s.note}>
            {t('Suena en ytm-rs, que kywai lleva por dentro en este ordenador. Las luces del espacio no oyen este sonido.')}{' '}
            <a href={YTMRS_SOURCE} target="_blank" rel="noreferrer">
              {t('Código de ytm-rs (GPL-3.0)')}
            </a>
          </p>
        )}
        <p className={s.infoTitle}>{t('Cómo se sincronizan las luces')}</p>
        <ul>
          <li>
            {t('Es una estimación: no se escucha ni se analiza el audio (YouTube no lo permite y no se usa el micrófono). Se usa el BPM publicado de la canción (Deezer) y la posición del reproductor.')}
          </li>
          <li>{t('Con las radios, las luces escuchan el sonido de verdad: llega directamente a kywai, sin micrófono y sin compartir nada.')}</li>
          <li>
            {t('Se ajusta solo al pausar, reanudar, saltar o cambiar la velocidad. El primer pulso no se conoce: si las luces van desplazadas, usa «Marcar pulso» o el desfase.')}
          </li>
          <li>{t('Las canciones en directo, con tempo variable, remezclas o vídeos con introducción pueden desalinearse.')}</li>
          <li>
            {t('YouTube exige que su reproductor esté a la vista: al cerrar este panel la música se pausa.')}
          </li>
        </ul>
      </div>
    </div>
  )
}

/** La fuente de la música junto al título; las otras dos esperan escondidas en una tarjetita al pulsarla. */
function SourcePicker({ source, onSource }: { source: MusicTab; onSource: (tab: MusicTab) => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEscape(open, () => setOpen(false))
  useEffect(() => {
    if (!open) return
    const onDown = (e: globalThis.PointerEvent): void => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])
  const others = SEARCH_SOURCES.filter((src) => src !== source && (src !== 'ytmrs' || ytmrsDisponible()))

  return (
    <div ref={root} className={s.sourcePick}>
      <button
        type="button"
        className={s.sourcePickBtn}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('Fuente de la música: {source}', { source: tabLabel(source) })}
        title={t('Cambiar de fuente')}
      >
        {tabLabel(source)}
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className={s.sourceCard} role="menu" aria-label={t('Fuente de la música')}>
          <div className={s.sourceItemOn} aria-hidden="true">
            <Check size={13} />
            {tabLabel(source)}
          </div>
          {others.map((src) => (
            <button
              key={src}
              type="button"
              role="menuitem"
              className={s.sourceItem}
              onClick={() => {
                setOpen(false)
                onSource(src)
              }}
            >
              <span className={s.sourceItemName}>{tabLabel(src)}</span>
              <span className={s.sourceItemHelp}>{SOURCE_HELP[src]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** En la pestaña ytm-rs, la nota musical (solo la portada) y el icono de vídeo (el videoclip) en la cabecera. */
function ViewSwitch() {
  const video = useYtmrsVideo()
  return (
    <span className={s.viewSwitch} role="group" aria-label={t('Portada o vídeo')}>
      <button
        type="button"
        className={cx(s.viewBtn, !video && s.viewBtnOn)}
        onClick={() => setYtmrsVideo(false)}
        aria-pressed={!video}
        aria-label={t('Solo la portada')}
        title={t('Solo la portada')}
      >
        <Music size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={cx(s.viewBtn, video && s.viewBtnOn)}
        onClick={() => setYtmrsVideo(true)}
        aria-pressed={video}
        aria-label={t('Ver el vídeo')}
        title={t('El videoclip, sin sonido y al compás de ytm-rs')}
      >
        <SquarePlay size={15} aria-hidden="true" />
      </button>
    </span>
  )
}

function tabLabel(src: MusicTab): string {
  return src === 'radio' ? t('Radios') : src === 'ytmrs' ? 'ytm-rs' : SOURCE_LABEL[src]
}
