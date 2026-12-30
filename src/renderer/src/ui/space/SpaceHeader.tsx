import { useRef, useState } from 'react'
import { Building2, Globe, LayoutTemplate, MoreHorizontal, Monitor, Music, PanelRightClose, Pause, Play, RotateCcw, Users } from 'lucide-react'
import { setLivePresenceOn, useLivePresenceOn } from '@/lib/livePresencePref'
import { useAgentsOn } from '@/lib/agentsPref'
import { useLivePresence } from '@/lib/useLivePresence'
import { useCowork } from '@/store/cowork'
import { demoEngine } from '@/demo/engine'
import { useFriendsAlert } from '@/lib/friendsAlert'
import { toggleMusicPanel, useMusic } from '@/lib/music'
import { useDemoLabel, useDemoRunning } from '../common/useDemoEngine'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './SpaceHeader.module.css'
import { t } from '@/lib/i18n'
import { useMediaQuery } from '../common/hooks'
import { TABS_QUERY } from '../left/chatWidth'
import { setSpaceMode, useSpaceMode, type SpaceMode } from '@/lib/spaceMode'
import { Popover } from '../common/Popover'
import { apartarMusica } from './MusicPanel'
import { setRemolinoVista, useRemolinoVista } from './RemolinoPortada'

/**
 * Fila superior del panel del espacio digital (la demo se activa en ⚙ → Ajustes → «Modo demo»).
 * A la vista solo lo de cada día: 3D/2D, música, «⋯» y ocultar. Modo noche, navegador y los controles de la demo van
 * dentro de «⋯»; si está en vivo o en demo lo dice el punto junto al título. Con «Agentes» apagado (Ajustes → General)
 * no hay 3D/2D ni pestaña «Espacio»: quedan Amigos, kywai Colab, «En vivo» (no depende del interruptor), la música y lo demás.
 */
export function SpaceHeader() {
  const mode = useCowork((st) => st.mode)
  const reduced = useCowork((st) => st.reducedEffects)
  const isDemo = mode === 'demo'
  const friendsOpen = useCowork((st) => st.friendsOpen)
  const pizarrasOpen = useCowork((st) => st.pizarrasOpen)
  // Con las pestañas Espacio | Amigos | Pizarras a la vista ya llevan el mismo icono: el del título sobra (y quedaba medio tapado por ellas).
  const hasTabs = useFriendsAlert((st) => st.count) !== null
  const agents = useAgentsOn()
  const liveOpen = useCowork((st) => st.liveOpen)

  return (
    <div className={s.bar} data-refract="before">
      <div className={s.titleWrap} title={t('Espacio digital')}>
        {!hasTabs && (
          friendsOpen ? <Users size={20} aria-hidden="true" className={s.titleIcon} />
          : pizarrasOpen ? <LayoutTemplate size={20} aria-hidden="true" className={s.titleIcon} />
          : liveOpen ? <Monitor size={20} aria-hidden="true" className={s.titleIcon} />
          : <Building2 size={20} aria-hidden="true" className={s.titleIcon} />
        )}
        <h2 className={s.title}>{friendsOpen ? t('Colaboradores') : pizarrasOpen ? t('kywai Colab') : liveOpen ? t('Equipo en vivo') : t('Espacio digital')}</h2>
        {/* En la demo no se repite el aviso: ya lo dice el sello «Demo» de la cabecera. */}
        {agents && !isDemo && !friendsOpen && !liveOpen && (
          <span className={cx(s.status, s.statusLive)} title={t('Mostrando la actividad real de los agentes')}>
            <span className={cx(s.pillDot, !reduced && u.pulse)} aria-hidden="true" />
            <span className={s.statusText}>{t('En vivo')}</span>
          </span>
        )}
      </div>

      <div className={s.right}>
        <SpaceTabs />
        {agents && !friendsOpen && !pizarrasOpen && <SpaceModeToggle />}
        <LiveButton />
        <MusicButton reduced={reduced} />
        <MoreButton isDemo={isDemo} reduced={reduced} />
        <HideSpaceButton />
      </div>
    </div>
  )
}

/**
 * Espacio / Amigos / Pizarras: el panel del 3D tiene hasta tres pestañas. «Amigos» abre la lista y los chats en
 * este mismo sitio (sin ventana que tape el trabajo); «Pizarras» la lista de pizarras colaborativas y el lienzo;
 * «Espacio» vuelve al 3D. Amigos y Pizarras solo salen con kywai Cloud.
 */
function SpaceTabs() {
  const friendsOpen = useCowork((st) => st.friendsOpen)
  const pizarrasOpen = useCowork((st) => st.pizarrasOpen)
  const pizarrasAvailable = useCowork((st) => st.pizarrasAvailable)
  const count = useFriendsAlert((st) => st.count)
  const agents = useAgentsOn()
  const liveOpen = useCowork((st) => st.liveOpen)
  if (count === null) return null
  // Una sola cosa a la vez: la música abierta se aparta (con canción queda en su barra pequeña y sigue sonando).
  // Sin agentes no hay pestaña «Espacio»: volver a pulsar la pestaña abierta la cierra y deja el fondo de ondas.
  const pick = (view: 'espacio' | 'amigos' | 'pizarras') => {
    apartarMusica()
    const closing = !agents && ((view === 'amigos' && friendsOpen) || (view === 'pizarras' && pizarrasOpen))
    if (closing) view = 'espacio'
    useCowork.setState({ friendsOpen: view === 'amigos', pizarrasOpen: view === 'pizarras', liveOpen: false })
  }
  return (
    <div className={s.mode} data-tour="espacio-amigos" role="radiogroup" aria-label={t('Ver el espacio, a tus colaboradores o tus pizarras')}>
      {agents && (
        <button
          type="button"
          role="radio"
          aria-checked={!friendsOpen && !pizarrasOpen && !liveOpen}
          className={cx(s.modeOpt, s.tab, !friendsOpen && !pizarrasOpen && !liveOpen && s.modeOn)}
          onClick={() => pick('espacio')}
          title={t('Espacio digital')}
          aria-label={t('Espacio digital')}
        >
          <Building2 size={15} aria-hidden="true" />
          <span className={s.tabText}>{t('Espacio')}</span>
        </button>
      )}
      <button
        type="button"
        role="radio"
        aria-checked={friendsOpen}
        className={cx(s.modeOpt, s.tab, friendsOpen && s.modeOn)}
        onClick={() => pick('amigos')}
        title={t('Colaboradores: lista, chats y notas de voz')}
        aria-label={count ? `${t('Colaboradores')} (${count})` : t('Colaboradores')}
      >
        <Users size={15} aria-hidden="true" />
        <span className={s.tabText}>{t('Colaboradores')}</span>
        {count > 0 && <span className={s.tabBadge}>{count > 99 ? '99+' : count}</span>}
      </button>
      {pizarrasAvailable && (
        <button
          type="button"
          role="radio"
          aria-checked={pizarrasOpen}
          className={cx(s.modeOpt, s.tab, pizarrasOpen && s.modeOn)}
          onClick={() => pick('pizarras')}
          title={t('kywai Colab: pizarras colaborativas con tus colaboradores')}
          aria-label={t('kywai Colab')}
        >
          <LayoutTemplate size={15} aria-hidden="true" />
          <span className={s.tabText}>{t('kywai Colab')}</span>
        </button>
      )}
    </div>
  )
}

/** «⋯»: lo que se usa de vez en cuando (modo noche, navegador y, en la demo, pausar o reiniciar). */
function MoreButton({ isDemo, reduced }: { isDemo: boolean; reduced: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const label = t('Más opciones del espacio')
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={cx(s.iconPill, open && s.musicOn)}
        data-tour="mas-espacio"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
      >
        <MoreHorizontal size={17} aria-hidden="true" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={ref} align="end" role="dialog" ariaLabel={label} className={s.morePop}>
        <BrowserButton onOpen={() => setOpen(false)} />
        <LivePresenceToggle />
        {isDemo && (
          <div className={s.moreRow}>
            <span className={s.moreLabel}>{t('Demo')}</span>
            <DemoControls reduced={reduced} />
          </div>
        )}
      </Popover>
    </>
  )
}

/** «Equipo en vivo»: enseñar u ocultar la tarjeta con los agentes trabajando a la vez (de serie, a la vista). */
function LivePresenceToggle() {
  const on = useLivePresenceOn()
  const agents = useAgentsOn()
  const label = t('Ver a los agentes trabajando en vivo, cada uno con su cursor y su nombre')
  if (!agents) return null
  return (
    <button type="button" className={s.moreItem} role="switch" aria-checked={on} onClick={() => setLivePresenceOn(!on)} title={label}>
      <Users size={15} aria-hidden="true" />
      <span>{t('Equipo en vivo')}</span>
      <span className={cx(s.moreState, on && s.moreStateOn)}>{on ? t('Sí') : t('No')}</span>
    </button>
  )
}

/**
 * 3D o 2D: el mismo tema como escena 3D o dibujado en 2D (mucho más ligero). Se recuerda en este dispositivo.
 */
function SpaceModeToggle() {
  const mode = useSpaceMode()
  const liveOpen = useCowork((st) => st.liveOpen)
  // Con «En vivo» abierto no hay 3D ni 2D a la vista: ninguno sale marcado, y pulsar uno vuelve al espacio.
  const option = (value: SpaceMode, text: string, hint: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === value && !liveOpen}
      className={cx(s.modeOpt, mode === value && !liveOpen && s.modeOn)}
      onClick={() => {
        setSpaceMode(value)
        if (liveOpen) useCowork.setState({ liveOpen: false })
      }}
      title={hint}
    >
      {text}
    </button>
  )
  return (
    <div className={s.mode} data-tour="vista" role="radiogroup" aria-label={t('Ver el espacio en 3D o en 2D')}>
      {option('3d', '3D', t('Espacio en 3D'))}
      {option('2d', '2D', t('Espacio en 2D: el mismo tema dibujado, gasta mucho menos'))}
    </div>
  )
}

/**
 * «En vivo»: una opción más de la barra, junto a 3D / 2D y la música. Ocupa el panel del espacio con la pantalla de lo
 * que hace cada agente del proyecto y chat que miras; solo sale mientras alguien trabaja. Pulsarla otra vez vuelve al espacio.
 * Una sola cosa a la vez: la música abierta se aparta, y Amigos / kywai Colab se cierran al abrirla.
 */
function LiveButton() {
  const on = useCowork((st) => st.liveOpen)
  const working = useLivePresence().presence.length
  const reduced = useCowork((st) => st.reducedEffects)
  const label = on ? t('Volver al espacio') : t('En vivo: ver lo que hace cada agente')
  // Sin nadie en marcha no se ofrece (15 dic 2026): no hay nada que ver y así no se gasta en pintarlo.
  if (!on && working === 0) return null
  return (
    <button
      type="button"
      className={cx(s.livePill, on && s.musicOn)}
      onClick={() => {
        apartarMusica()
        useCowork.setState(on ? { liveOpen: false } : { liveOpen: true, friendsOpen: false, pizarrasOpen: false })
      }}
      aria-pressed={on}
      aria-label={label}
      title={label}
    >
      <Monitor size={15} aria-hidden="true" />
      <span className={s.liveText}>{t('En vivo')}</span>
      {working > 0 && <span className={cx(s.liveDot, !reduced && u.pulse)} aria-hidden="true" />}
    </button>
  )
}

/** Cierra el espacio 3D del todo: el chat ocupa toda la ventana y la escena se para hasta volver a abrirlo. */
function HideSpaceButton() {
  const setSpaceHidden = useCowork((st) => st.setSpaceHidden)
  // En la sección Chats con el 3D abierto, ocultarlo es volver a Chats (el chat ocupa todo).
  const vista = useRemolinoVista()
  // En ventana estrecha ya están las pestañas Chat / Espacio (y con Chat el 3D también se para).
  const narrow = useMediaQuery(TABS_QUERY)
  if (narrow) return null
  const label = t('Ocultar el espacio 3D (se para y el chat ocupa todo)')
  return (
    <button type="button" className={cx(u.iconBtn, u.iconBtnSm, s.hide)} data-tour="ocultar-espacio" onClick={() => (vista === 'equipo' ? setRemolinoVista('chats') : setSpaceHidden(true))} aria-label={label} title={label}>
      <PanelRightClose size={16} aria-hidden="true" />
    </button>
  )
}

/** Abre el navegador de kywai en el sitio del 3D (donde entras con tus cuentas para que los agentes las usen). */
function BrowserButton({ onOpen }: { onOpen: () => void }) {
  const setBrowserOpen = useCowork((st) => st.setBrowserOpen)
  const narrow = useMediaQuery(TABS_QUERY)
  if (narrow) return null
  const label = t('Navegador: entra con tus cuentas para que los agentes puedan leerlas y recorrerlas')
  return (
    <button
      type="button"
      className={s.moreItem}
      onClick={() => {
        onOpen()
        setBrowserOpen(true)
      }}
      title={label}
    >
      <Globe size={15} aria-hidden="true" />
      <span>{t('Navegador')}</span>
    </button>
  )
}

/** Abre la música; con una canción, minimiza / vuelve a abrir el reproductor. El punto indica que está sonando. */
function MusicButton({ reduced }: { reduced: boolean }) {
  const open = useMusic((st) => st.open)
  const mini = useMusic((st) => st.mini)
  const hasSong = useMusic((st) => !!st.videoId)
  const playing = useMusic((st) => st.status === 'playing')
  const label = !open ? t('Música con luces al ritmo (YouTube, radios y ytm-rs)') : mini ? t('Abrir el reproductor') : hasSong ? t('Minimizar el reproductor (sigue sonando)') : t('Cerrar la música')
  return (
    <button
      type="button"
      className={cx(s.iconPill, open && s.musicOn)}
      data-tour="musica"
      onClick={toggleMusicPanel}
      aria-pressed={open}
      aria-label={label}
      title={label}
    >
      <Music size={16} aria-hidden="true" />
      {playing && <span className={cx(s.musicDot, !reduced && u.pulse)} aria-hidden="true" />}
    </button>
  )
}

function DemoControls({ reduced }: { reduced: boolean }) {
  const running = useDemoRunning()
  const label = useDemoLabel()
  return (
    <div className={s.demo} role="group" aria-label={t('Controles de la demo')}>
      {label && (
        <span className={s.scene} title={label} aria-live="polite">
          {running && <span className={cx(s.sceneDot, !reduced && u.pulse)} aria-hidden="true" />}
          {label}
        </span>
      )}
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm, s.ctl)}
        onClick={() => (running ? demoEngine.stop() : demoEngine.start())}
        aria-label={running ? t('Pausar la demo') : t('Reproducir la demo')}
        title={running ? t('Pausar la demo') : t('Reproducir la demo')}
      >
        {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
      </button>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnSm, s.ctl)}
        onClick={() => demoEngine.restart()}
        aria-label={t('Reiniciar la demo')}
        title={t('Reiniciar la demo')}
      >
        <RotateCcw size={15} aria-hidden="true" />
      </button>
    </div>
  )
}
