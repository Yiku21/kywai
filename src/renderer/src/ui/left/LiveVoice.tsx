import { lazy, Suspense, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { AudioLines, ChevronDown, ChevronUp, ExternalLink, KeyRound, Mic, MicOff, PhoneOff, Settings2, X } from 'lucide-react'
import { liveSetupNeed, type LiveSetupNeed, type LiveVoiceStatus } from '@shared/liveVoice'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { pressLiveTalk, pttLabel, releaseLiveTalk, resumeLiveVoice, retryLiveVoice, startLiveVoice, stopLiveVoice, toggleLiveMute, toggleLiveTalk, useLiveDock, useLiveHalf, useLiveVoice } from '@/lib/liveVoice'
import { cx } from '../common/util'
import { DotMatrix } from '../common/DotMatrix'
import type { DotPattern } from '@/lib/dotMatrix'
import { useCowork } from '@/store/cowork'
import { DROPS } from '../header/LogoMark'
import { useVozAvatar } from '@/lib/vozAvatar'
import { HaloVoz } from './HaloVoz'
import { canWebGL } from '../glass/webgl'
import u from '../common/ui.module.css'
import cs from './Composer.module.css'
import s from './LiveVoice.module.css'
import { MIC_DENIED, MIC_MISSING } from '@shared/micPermission'
import { PermisoMicrofono } from '../setup/PermisoMicrofono'

/** El orbe de cristal (WebGL) solo se carga con la interfaz de Vidrio líquido. */
const GlassOrb = lazy(() => import('../glass/GlassOrb'))
/** La cara animada (de serie; se apaga en Ajustes › Sonido y voz): se carga aparte, al hablar. */
const LiveAvatar = lazy(() => import('./LiveAvatar'))

/**
 * «Hablar con kywai»: el logo de kywai en pequeño, a la derecha junto a enviar. Un toque abre la conversación por voz
 * en directo y el logo crece desde el botón hasta la tarjeta de la llamada (estado, silenciar el micro y colgar).
 */
export function LiveVoiceButton({ onSettings }: { onSettings?: () => void }) {
  const phase = useLiveVoice((v) => v.phase)
  const on = phase !== 'off' && phase !== 'error' && phase !== 'setup'
  const label = on ? t('Colgar la conversación por voz') : t('Hablar con kywai por voz')
  return (
    <span className={s.anchor}>
      <button
        type="button"
        className={cx(u.iconBtn, cs.tool, s.button, on && s.buttonOn)}
        data-tour="hablar"
        onClick={() => (on ? stopLiveVoice() : void startLiveVoice())}
        aria-label={label}
        aria-pressed={on}
        title={on ? label : t('Hablar con kywai: habla con el orquestador en vez de escribirle. Lo que dices le llega tal cual y te contesta por voz. Le puedes interrumpir.')}
      >
        <svg className={cx(s.mini, on && s.miniOn, phase === 'connecting' && s.miniFast)} viewBox="0 0 100 100" aria-hidden="true">
          {DROPS.map(([fill, d]) => (
            <path key={fill} fill={fill} d={d} />
          ))}
        </svg>
      </button>
      {phase === 'setup' ? <LiveSetupPanel onSettings={onSettings} /> : phase !== 'off' && <LiveCall onSettings={onSettings} />}
    </span>
  )
}

/** Sitio de la llamada en la columna de la derecha (el espacio, el otro chat o el navegador), sin tapar el chat. */
interface CallSpot {
  left: number
  width: number
  bottom: number
  /** La mitad de esa columna. */
  half: number
}

/** Separación entre lo de arriba y la llamada. */
const HALF_GAP = 12
/** Alto de la llamada recogida («kywai trabaja»). */
const WAITING_H = 62

const px = (v: string, or: number): number => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : or
}

/** Mide el hueco a la derecha de la columna del chat (data-live-chat-col). Sin hueco (chat a lo ancho, móvil): null. */
function useCallSpot(): CallSpot | null {
  const [spot, setSpot] = useState<CallSpot | null>(null)
  useLayoutEffect(() => {
    const measure = (): void => {
      const col = document.querySelector<HTMLElement>('[data-live-chat-col]')
      const body = col?.parentElement
      if (!col || !body) return setSpot(null)
      const c = col.getBoundingClientRect()
      const b = body.getBoundingClientRect()
      const cs = getComputedStyle(body)
      const padBottom = px(cs.paddingBottom, 14)
      const left = Math.round(c.right + px(cs.columnGap, 14))
      const width = Math.round(b.right - px(cs.paddingRight, 14) - left)
      const height = b.height - padBottom
      if (width < 312 || height < 480) return setSpot(null)
      setSpot({ left, width, bottom: Math.round(window.innerHeight - b.bottom + padBottom), half: Math.round((height - HALF_GAP) / 2) })
    }
    measure()
    const ro = new ResizeObserver(measure)
    const col = document.querySelector<HTMLElement>('[data-live-chat-col]')
    if (col) ro.observe(col)
    if (col?.parentElement) ro.observe(col.parentElement)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  return spot
}

/**
 * Con la columna de la derecha a la vista, la llamada se queda con su mitad de abajo y lo que haya en ella (el espacio con
 * sus botones y ventanas) con la de arriba: se ven las dos a la vez (22 dic 2026: antes flotaba encima y lo tapaba
 * todo). Si no hay esa columna, va dentro del «Espacio de trabajo»; y con ese panel cerrado, encima de la caja del chat,
 * lo más a la derecha que se pueda.
 */
function LiveCall({ onSettings }: { onSettings?: () => void }) {
  const spot = useCallSpot()
  const waiting = useLiveVoice((v) => v.waiting)
  const dock = useLiveDock((d) => d.el)
  const height = spot ? (waiting ? WAITING_H : spot.half) : 0
  useLayoutEffect(() => {
    useLiveHalf.setState({ h: height ? height + HALF_GAP : 0 })
    return () => useLiveHalf.setState({ h: 0 })
  }, [height])
  if (spot) {
    const style = { left: spot.left, width: spot.width, bottom: spot.bottom, height } as CSSProperties
    return createPortal(waiting ? <LiveWaiting floating={style} /> : <LiveVoicePanel onSettings={onSettings} floating={style} />, document.body)
  }
  if (dock) return createPortal(waiting ? <LiveWaiting docked /> : <LiveVoicePanel onSettings={onSettings} docked />, dock)
  return waiting ? <LiveWaiting /> : <LiveVoicePanel onSettings={onSettings} />
}

/**
 * La llamada recogida mientras el equipo trabaja en lo que encargaste: el logo de kywai girando, «kywai trabaja» y dos
 * botones, «Hablar» (vuelve a escucharte ya) y colgar. El micro está cerrado; cuando llega el resultado, se abre sola.
 */
function LiveWaiting({ floating, docked }: { floating?: CSSProperties; docked?: boolean }) {
  const jobs = useLiveVoice((v) => v.jobs)
  const reduced = useCowork((st) => st.reducedEffects)
  const avatar = useVozAvatar((a) => a.on)
  return (
    <div className={cx(s.waiting, floating && s.waitingFloat, docked && s.waitingDock)} style={floating} role="status" aria-live="polite" aria-label={t('Conversación por voz en pausa')}>
      {avatar ? (
        <span className={s.waitAvatar} aria-hidden="true">
          <Suspense fallback={null}>
            <LiveAvatar size={44} waiting />
          </Suspense>
        </span>
      ) : (
        <svg className={cx(s.waitLogo, !reduced && s.waitSpin)} viewBox="0 0 100 100" aria-hidden="true">
          {DROPS.map(([fill, d]) => (
            <path key={fill} fill={fill} d={d} />
          ))}
        </svg>
      )}
      <span className={s.waitText}>
        <span className={s.waitTitle}>
          {t('kywai trabaja')}
          <DotMatrix pattern="spiral" dot={2} gap={1} still={reduced} color="currentColor" className={s.dot} />
        </span>
        <span className={s.waitHint}>{jobs > 1 ? t('{n} encargos: te leo cada resultado', { n: jobs }) : t('Te leo el resultado cuando esté')}</span>
      </span>
      <button type="button" className={cx(u.btn, u.btnSm, s.waitTalk)} onClick={resumeLiveVoice} aria-label={t('Hablar')} title={t('Volver a hablar mientras el equipo trabaja')}>
        <Mic size={15} aria-hidden="true" />
        {!docked && t('Hablar')}
      </button>
      <button type="button" className={cx(u.iconBtn, s.round, s.hang, s.waitHang)} onClick={stopLiveVoice} aria-label={t('Colgar')} title={t('Colgar')}>
        <PhoneOff size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * Lo que se va diciendo en la llamada (tú a la derecha, kywai a la izquierda, el equipo en el centro). `compact` (sobre el
 * chat o en el «Espacio de trabajo»): recogida enseña solo lo último que se ha dicho y, al pasar el ratón, sale una flecha
 * que la despliega hacia arriba con todo en tiempo real; otro toque la recoge (22 dic 2026).
 */
function LiveTalk({ compact }: { compact: boolean }) {
  const all = useLiveVoice((v) => v.lines)
  const open = useLiveVoice((v) => v.talkOpen)
  const setOpen = useLiveVoice((v) => v.setTalkOpen)
  const ref = useRef<HTMLDivElement>(null)
  /** Al final del todo: sigue lo que se dice. Si has subido a leer algo, no se mueve. */
  const follow = useRef(true)
  const short = compact && !open
  useLayoutEffect(() => {
    follow.current = true
  }, [short])
  useLayoutEffect(() => {
    const el = ref.current
    if (el && (short || follow.current)) el.scrollTop = el.scrollHeight
  }, [all, short])
  const some = all.length > 0
  // Al cambiar el alto (más ancha, más estrecha, a la mitad), lo último sigue a la vista.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [some])
  if (!some) return null
  const last = all.findLast((l) => l.who !== 'team') ?? all[all.length - 1]
  const lines = short ? [last] : all
  const label = open ? t('Recoger la conversación') : t('Ver toda la conversación')
  return (
    <>
      {compact && (
        <button type="button" className={cx(s.talkToggle, open && s.talkToggleOn)} aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronUp size={18} aria-hidden="true" />}
        </button>
      )}
      <div
        ref={ref}
        className={cx(s.talk, short && s.talkShort)}
        role="log"
        tabIndex={short ? undefined : 0}
        aria-label={t('Lo que se va diciendo')}
        onClick={short ? () => setOpen(true) : undefined}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
        }}
      >
        {lines.map((l, i) => (
          <p key={short ? all.indexOf(l) : i} className={s.line} data-who={l.who}>
            {l.text}
          </p>
        ))}
      </div>
    </>
  )
}

/**
 * La llamada es el logo de kywai: gira con un latido de fondo mientras conecta, sigue girando en su sitio cuando ya está,
 * se encoge un poco mientras te escucha y, cuando habla, crece y mengua sin parar como si fuera su voz. Debajo, silenciar
 * y colgar, y lo que se va diciendo (los encargos van al chat al momento; el resto se guarda al colgar).
 */
/** El estado escrito lleva una carga de puntos que se mueve como lo que pasa: respira, escucha, piensa o habla. */
const VOICE_DOTS: Record<string, DotPattern> = {
  connecting: 'sweep',
  listening: 'breathe',
  hearing: 'wave',
  thinking: 'spiral',
  speaking: 'ring',
  muted: 'breathe'
}

function LiveVoicePanel({ onSettings, floating, docked }: { onSettings?: () => void; floating?: CSSProperties; docked?: boolean }) {
  const phase = useLiveVoice((v) => v.phase)
  const reduced = useCowork((st) => st.reducedEffects)
  const error = useLiveVoice((v) => v.error)
  const muted = useLiveVoice((v) => v.muted)
  const out = useLiveVoice((v) => v.outLevel)
  const mic = useLiveVoice((v) => v.micLevel)
  const ptt = useLiveVoice((v) => v.listen === 'ptt')
  const key = pttLabel(useLiveVoice((v) => v.pttKey))
  const once = useLiveVoice((v) => v.options.unaVez)
  const dormant = useLiveVoice((v) => v.dormant)
  // Con WebGL (y sin «Menos efectos»), un orbe de cristal rodea las gotas del logo.
  const orb = !reduced && canWebGL()
  // 19 dic 2026: con «Cara animada» (de serie), un avatar que cambia de color con cada emoción en vez del logo.
  const avatar = useVozAvatar((a) => a.on)
  // Con la conversación desplegada, la cara se encoge: el sitio es para leer.
  const talk = useLiveVoice((v) => v.lines.length > 0) && phase !== 'error'
  const open = useLiveVoice((v) => v.talkOpen)
  // En la mitad de abajo de la columna: si es ancha, la cara y los botones a la izquierda y lo que se dice al lado.
  const wide = !!floating && talk && Number(floating.width) >= 620
  const reading = talk && (floating ? !wide && Number(floating.height) < 440 : open)

  // Lo que pasa, siempre a la vista: lista para escucharte, te oye, piensa o habla (y suena un aviso al cambiar).
  const state =
    phase === 'connecting'
      ? t('Conectando…')
      : phase === 'speaking'
        ? ptt
          ? t('Hablando… pulsa {tecla} para interrumpirla', { tecla: key })
          : t('Hablando… puedes interrumpirla')
        : phase === 'error'
          ? t('No se pudo hablar: {error}', { error: t(error ?? '') })
          : muted
            ? t('Micrófono en silencio')
            : phase === 'hearing'
              ? ptt
                ? t('Te escucho… suelta para enviar')
                : t('Te escucho…')
              : phase === 'thinking'
                ? t('Pensando…')
                : ptt
                  ? dormant
                    ? (once ? t('En pausa: pulsa {tecla} para hablar (no gasta minutos)', { tecla: key }) : t('En pausa: mantén {tecla} para hablar (no gasta minutos)', { tecla: key }))
                    : (once ? t('Lista: pulsa {tecla} para hablar', { tecla: key }) : t('Lista: mantén {tecla} para hablar', { tecla: key }))
                  : t('Lista: habla cuando quieras')
  const tone = phase === 'error' ? 'error' : muted && phase !== 'speaking' && phase !== 'connecting' ? 'muted' : phase

  return (
    <div
      className={cx(s.panel, floating && s.floating, docked && s.docked, reading && s.reading, wide && s.wide)}
      role="dialog"
      aria-label={t('Conversación por voz')}
      style={{ ...floating, ['--level' as string]: out.toFixed(2), ['--mic' as string]: Math.min(1, mic * 4).toFixed(2) }}
    >
      {avatar ? (
        <div className={s.stageAvatar} aria-hidden="true">
          <HaloVoz detras />
          <Suspense fallback={null}>
            <LiveAvatar size={reading ? 72 : docked || floating ? 116 : 150} />
          </Suspense>
        </div>
      ) : (
      <div
        className={cx(
          s.stage,
          phase === 'connecting' && s.connecting,
          phase === 'listening' && !muted && s.listening,
          phase === 'hearing' && !muted && s.hearing,
          phase === 'thinking' && s.thinking,
          phase === 'speaking' && s.speaking,
          phase === 'error' && s.failed
        )}
        aria-hidden="true"
        data-orb={orb || undefined}
      >
        {orb && (
          <span className={s.orb}>
            <Suspense fallback={null}>
              <GlassOrb phase={phase} muted={muted} level={phase === 'speaking' ? out : mic} size={100} />
            </Suspense>
          </span>
        )}
        <HaloVoz />
        <span className={s.pulse} />
        <span className={s.ring} />
        {phase === 'thinking' && (
          <span className={s.orbit}>
            <i />
            <i />
            <i />
          </span>
        )}
        <span className={s.size}>
          <svg className={s.spin} viewBox="0 0 100 100">
            {DROPS.map(([fill, d]) => (
              <path key={fill} fill={fill} d={d} />
            ))}
          </svg>
        </span>
      </div>
      )}
      <span className={phase === 'error' ? s.error : s.state} data-tone={tone} role="status" aria-live="polite">
        {phase !== 'error' && <DotMatrix pattern={VOICE_DOTS[tone] ?? 'breathe'} dot={2.4} gap={1.2} still={tone === 'muted' || reduced} color="currentColor" className={s.dot} />}
        {state}
      </span>
      {/* El sistema no dejó abrir el micrófono: los pasos para darle permiso y el botón que abre el ajuste justo. */}
      {phase === 'error' && (error === MIC_DENIED || error === MIC_MISSING) && (
        <PermisoMicrofono compact start={error === MIC_DENIED ? 'denied' : 'missing'} />
      )}
      <div className={s.actions}>
        {phase === 'error' && onSettings && (
          <button type="button" className={cx(u.iconBtn, s.round)} onClick={onSettings} aria-label={t('Abrir los ajustes de la voz')} title={t('Ajustes de la voz')}>
            <Settings2 size={17} aria-hidden="true" />
          </button>
        )}
        {phase !== 'error' && ptt && <HoldToTalk />}
        {phase !== 'error' && (
          <button type="button" className={cx(u.iconBtn, s.round)} data-refract="self" onClick={toggleLiveMute} aria-pressed={muted} aria-label={muted ? t('Activar micro') : t('Silenciar micro')} title={muted ? t('Activar micro') : t('Silenciar micro')}>
            {muted ? <MicOff size={17} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
          </button>
        )}
        <button type="button" className={cx(u.iconBtn, s.round, s.hang)} data-refract="self" onClick={stopLiveVoice} aria-label={phase === 'error' ? t('Cerrar') : t('Colgar')} title={phase === 'error' ? t('Cerrar') : t('Colgar')}>
          <PhoneOff size={17} aria-hidden="true" />
        </button>
      </div>
      {phase !== 'error' && <LiveTalk compact={!floating} />}
    </div>
  )
}

/**
 * «Mantén para hablar»: el mismo efecto que mantener la tecla, con el ratón o el dedo. Con el puntero capturado, soltar
 * fuera del botón también envía.
 */
function HoldToTalk() {
  const talking = useLiveVoice((v) => v.talking)
  const once = useLiveVoice((v) => v.options.unaVez)
  const start = (): void => (once ? toggleLiveTalk() : pressLiveTalk())
  const end = (): void => {
    if (!once) releaseLiveTalk()
  }
  return (
    <button
      type="button"
      className={cx(s.holdTalk, talking && s.holdTalkOn)}
      aria-pressed={talking}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        start()
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') end()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Mic size={16} aria-hidden="true" />
      {once ? (talking ? t('Pulsa para enviar') : t('Pulsa para hablar')) : talking ? t('Suelta para enviar') : t('Mantén para hablar')}
    </button>
  )
}

const GEMINI_KEY_LINK = 'https://aistudio.google.com/apikey'

function openLink(url: string): void {
  if (api?.openExternal) void api.openExternal(url).catch(() => window.open(url, '_blank', 'noopener'))
  else window.open(url, '_blank', 'noopener')
}

/** Los pasos de cada caso, cortos y en orden: de dónde sale la clave, qué pulsar y dónde pegarla. */
function stepsFor(need: LiveSetupNeed): { lead: string; steps: string[]; key: 'gemini' | null } {
  switch (need) {
    case 'kywai-minutes':
      return {
        lead: t('Has usado los minutos gratis de este mes con la voz de kywai. Para seguir hablando:'),
        steps: [t('Recarga créditos kywai en Mi cuenta → Créditos kywai.'), t('O cambia a Gemini en Ajustes → Sonido y voz → «Hablar con kywai».')],
        key: null
      }
    case 'kywai-off':
      return {
        lead: t('La voz de kywai no contesta ahora mismo.'),
        steps: [t('Vuelve a probar en un momento.'), t('O cambia a Gemini en Ajustes → Sonido y voz → «Hablar con kywai».')],
        key: null
      }
    case 'cloud-minutes':
      return {
        lead: t('Has usado los minutos de voz de este mes. Compra un paquete de minutos en Mi cuenta → Créditos kywai, o sigue gratis con tu propia clave de Gemini:'),
        steps: [t('Abre Google AI Studio y entra con tu cuenta de Google.'), t('Pulsa «Create API key» y copia la clave (empieza por AIza).'), t('Pégala aquí debajo y pulsa Conectar.')],
        key: 'gemini'
      }
    default:
      return {
        lead: t('Para hablar con kywai hace falta una clave de Gemini. Es gratis y tardas un minuto:'),
        steps: [t('Abre Google AI Studio y entra con tu cuenta de Google.'), t('Pulsa «Create API key» y copia la clave (empieza por AIza).'), t('Pégala aquí debajo y pulsa Conectar.')],
        key: 'gemini'
      }
  }
}

/**
 * Falta configurar la voz: en vez de un error, un aviso con los pasos que tocan (sacar la clave, pegarla aquí mismo o
 * elegir otro modo) y un botón a Ajustes. Al conectar, la llamada empieza sola.
 */
function LiveSetupPanel({ onSettings }: { onSettings?: () => void }) {
  const st = useLiveVoice((v) => v.setup)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const need = liveSetupNeed(st)
  if (!st || !need) return null
  const { lead, steps, key: kind } = stepsFor(need)
  const close = (): void => useLiveVoice.setState({ phase: 'off', setup: null })

  async function run(fn: (() => Promise<LiveVoiceStatus>) | undefined): Promise<void> {
    if (!fn) return
    setBusy(true)
    setError(null)
    try {
      const next = await fn()
      setKey('')
      if (next.ready) retryLiveVoice()
      else useLiveVoice.setState({ setup: next })
    } catch (e) {
      setError(t((e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')))
    } finally {
      setBusy(false)
    }
  }

  const connect = (): void => {
    const k = key.trim()
    if (!k) return
    const a = api
    void run(a?.connectLiveVoice && (() => a.connectLiveVoice!(k)))
  }
  return (
    <div className={cx(s.panel, s.setup)} role="dialog" aria-labelledby="live-setup-title">
      <button type="button" className={cx(u.iconBtn, s.setupClose)} onClick={close} aria-label={t('Cerrar')} title={t('Cerrar')}>
        <X size={16} aria-hidden="true" />
      </button>
      <div className={s.setupHead}>
        <span className={s.setupIcon} aria-hidden="true">
          <AudioLines size={18} />
        </span>
        <h3 id="live-setup-title" className={s.setupTitle}>
          {t('Configura «Hablar con kywai»')}
        </h3>
      </div>
      <p className={s.setupLead}>{lead}</p>
      <ol className={s.setupSteps}>
        {steps.map((step, i) => (
          <li key={step}>
            <span className={s.setupNum} aria-hidden="true">
              {i + 1}
            </span>
            <span>
              {step}
              {i === 0 && kind && (
                <>
                  {' '}
                  <button type="button" className={s.setupLink} onClick={() => openLink(GEMINI_KEY_LINK)}>
                    {t('Abrir Google AI Studio')}
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
      {kind && (
        <form
          className={s.setupKey}
          onSubmit={(e) => {
            e.preventDefault()
            connect()
          }}
        >
          <KeyRound size={15} aria-hidden="true" className={s.setupKeyIcon} />
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={t('Clave de Gemini (AIza…)')}
            aria-label={t('Clave de Gemini para hablar con kywai')}
          />
          <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !key.trim()}>
            {busy ? t('Comprobando…') : t('Conectar')}
          </button>
        </form>
      )}
      {kind && <p className={s.setupNote}>{t('La clave se guarda cifrada y no sale de tu equipo.')}</p>}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.setupActions}>
        {onSettings && (
          <button
            type="button"
            className={cx(u.btn, u.btnSm, s.setupSettings)}
            onClick={() => {
              close()
              onSettings()
            }}
          >
            <Settings2 size={14} aria-hidden="true" />
            {t('Más opciones en Ajustes')}
          </button>
        )}
      </div>
    </div>
  )
}
