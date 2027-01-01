import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Check, CircleCheck, CircleX, CornerDownLeft, FileCode2, FilePlus2, Globe, LoaderCircle, Maximize2, Minimize2, Minus, Monitor, Search, SquareTerminal, X } from 'lucide-react'
import { mentionText } from '@shared/directMessage'
import { useComposer } from '../left/composerStore'
import { api } from '@/lib/api'
import { paneTarget } from '../pane/paneTarget'
import { toBody } from '../common/toBody'
import { useEscapeClose } from '../common/hooks'
import { inkFor, presenceVerb } from '@shared/livePresence'
import { isFresh, screenText, screensLayout, type LiveScreen, type PastStep, type ScreenLine } from '@shared/liveScreen'
import { useCowork } from '@/store/cowork'
import { estadoDePresencia, PUNTOS, tareasQueEsperan, type EstadoAgente } from '@/lib/estadoAgente'
import { cx } from '../common/util'
import { DotMatrix } from '../common/DotMatrix'
import { HazDeTrabajo } from '../common/HazDeTrabajo'
import u from '../common/ui.module.css'
import s from './LiveScreens.module.css'
import { useLiveScreens, type AgentScreen } from '@/lib/useLiveScreens'
import { useTypewriter } from '@/lib/useTypewriter'
import { serverNow } from '@/lib/serverClock'
import { t } from '@/lib/i18n'
import { ago } from '../space/LivePresence'
import { flushSync } from 'react-dom'
import { canMorph, morph, morphBack } from '@/lib/detalles'

/** Reparte los caracteres ya «escritos» entre las líneas: las que faltan no salen y la última sale cortada. */
function cut(lines: ScreenLine[], n: number): ScreenLine[] {
  const out: ScreenLine[] = []
  let left = n
  for (const l of lines) {
    if (left < 0) break
    out.push(left >= l.text.length ? l : { ...l, text: l.text.slice(0, Math.max(0, left)) })
    left -= l.text.length + 1
  }
  return out
}

/** El cursor del agente: una barra parpadeante y, debajo, su nombre con su color. */
function Cursor({ name, live, reduced }: { name: string; live: boolean; reduced: boolean }) {
  return (
    <span className={cx(s.cur, !live && s.curIdle)} aria-hidden="true">
      <span className={cx(s.bar, live && !reduced && s.barBlink)} />
      <span className={s.curTag}>{name}</span>
    </span>
  )
}

function Lines({ lines, tip, name, live, reduced }: { lines: ScreenLine[]; tip: boolean; name: string; live: boolean; reduced: boolean }) {
  return (
    <pre className={s.code}>
      {lines.map((l, i) => (
        <span key={i} className={cx(s.line, l.mark === 'add' && s.add, l.mark === 'del' && s.del)}>
          <span className={s.mark} aria-hidden="true">
            {l.mark === 'add' ? '+' : l.mark === 'del' ? '−' : ''}
          </span>
          {l.text}
          {tip && i === lines.length - 1 && <Cursor name={name} live={live} reduced={reduced} />}
          {'\n'}
        </span>
      ))}
    </pre>
  )
}

/** Lo que ya hizo en esta tarea, una línea por paso, encima de lo que hace ahora. */
function Past({ steps }: { steps: PastStep[] }) {
  if (steps.length === 0) return null
  return (
    <ol className={s.past} aria-label={t('Pasos anteriores')}>
      {steps.map((p) => {
        const Icon = p.kind === 'file' ? FilePlus2 : p.ok === false ? X : p.ok ? Check : Minus
        return (
          <li key={p.id} className={cx(p.ok === false && s.pastBad, p.ok && s.pastOk)}>
            <Icon size={12} aria-hidden="true" />
            <span>{p.kind === 'think' ? t('Razonando') : p.title}</span>
          </li>
        )
      })}
    </ol>
  )
}

function ScreenBody({ screen, action, name, now, reduced }: { screen: LiveScreen; action: string | null; name: string; now: number; reduced: boolean }) {
  const text = screenText(screen)
  const shown = useTypewriter(screen.entryId, text, isFresh(screen.ts, now), reduced)
  const done = shown >= text.length
  // El cursor va donde se escribe: mientras teclea, y después donde el agente sigue (si sigue en marcha).
  const live = screen.running
  switch (screen.kind) {
    case 'code': {
      const lines = cut(screen.lines, shown)
      return (
        <>
          {screen.path && (
            <div className={s.file} title={screen.path}>
              <FileCode2 size={13} aria-hidden="true" />
              <span className={s.fileName}>{screen.path}</span>
            </div>
          )}
          {lines.length > 0 ? (
            <Lines lines={lines} tip={live || !done} name={name} live={live || !done} reduced={reduced} />
          ) : (
            <p className={s.soft}>{live ? <Cursor name={name} live reduced={reduced} /> : t('Sin cambios que mostrar')}</p>
          )}
        </>
      )
    }
    case 'terminal': {
      const cmd = screen.command ?? ''
      const cmdShown = cmd.slice(0, shown)
      const outLines = cut(
        screen.output.map((o) => ({ text: o })),
        Math.max(-1, shown - cmd.length - 1)
      )
      const typingCmd = shown < cmd.length
      return (
        <div className={s.term}>
          <pre className={s.code}>
            <span className={s.prompt}>$ </span>
            {cmdShown}
            {(typingCmd || (live && screen.output.length === 0)) && <Cursor name={name} live reduced={reduced} />}
            {'\n'}
            {!typingCmd &&
              outLines.map((l, i) => (
                <span key={i} className={s.out}>
                  {l.text}
                  {live && i === outLines.length - 1 && !done ? <Cursor name={name} live reduced={reduced} /> : null}
                  {'\n'}
                </span>
              ))}
          </pre>
          {screen.running ? (
            <span className={s.status}>
              <LoaderCircle size={12} className={cx(u.spin, reduced && s.still)} aria-hidden="true" />
              {t('Ejecutando…')}
            </span>
          ) : screen.ok === false ? (
            <span className={cx(s.status, s.bad)}>
              <CircleX size={12} aria-hidden="true" />
              {t('Falló')}
            </span>
          ) : screen.ok ? (
            <span className={cx(s.status, s.good)}>
              <CircleCheck size={12} aria-hidden="true" />
              {t('Salió bien')}
            </span>
          ) : null}
        </div>
      )
    }
    case 'think':
    case 'text': {
      const lines = cut(screen.lines, shown)
      return (
        <div className={cx(s.prose, screen.kind === 'think' && s.thinking)}>
          <Lines lines={lines} tip={live || !done} name={name} live={live || !done} reduced={reduced} />
        </div>
      )
    }
    case 'read':
      return (
        <p className={s.soft}>
          <Search size={13} aria-hidden="true" /> {t('Leyendo')} <b className={s.fileName}>{screen.path ?? screen.title}</b>
          {live && <Cursor name={name} live reduced={reduced} />}
        </p>
      )
    case 'web':
      return (
        <p className={s.soft}>
          <Globe size={13} aria-hidden="true" /> {screen.title}
          {live && <Cursor name={name} live reduced={reduced} />}
        </p>
      )
    default:
      return (
        <p className={s.soft}>
          {/* Un paso sin nada dentro: lo último que cuenta el agente («Razonando») dice más que el nombre del paso. */}
          {(live && action) || screen.title}
          {live && <Cursor name={name} live reduced={reduced} />}
        </p>
      )
  }
}

function verb(p: AgentScreen['presence']): string {
  switch (presenceVerb(p)) {
    case 'Editando':
      return t('Editando')
    case 'Leyendo':
      return t('Leyendo')
    case 'Ejecutando':
      return t('Ejecutando')
    case 'En la web':
      return t('En la web')
    case 'Pensando':
      return t('Pensando')
    case 'Esperando':
      return t('Esperando')
    default:
      return t('Trabajando')
  }
}

/** El marco común de cada agente: cabecera con su nombre y lo que hace, su terminal y un pie con su estado y la hora. */
function Card({
  agentId,
  name,
  color,
  className,
  chip,
  icon: Icon,
  status,
  statusClass,
  at,
  title,
  busy,
  estado,
  focused,
  onExpand,
  children
}: {
  agentId: string
  name: string
  color: string
  className?: string | false
  chip: string
  icon: typeof Monitor
  status: string
  statusClass?: string | false
  at?: number | null
  title?: string
  /** Si trabaja ahora (para distinguir su tarjeta de las de los que no hacen nada). */
  busy?: boolean
  /** Lo que hace, para sus puntos y para la luz del borde. */
  estado: EstadoAgente
  /** Se ve en grande, delante de todo (botón de ampliar), con un cuadro para escribirle. */
  focused?: boolean
  onExpand?: () => void
  children: ReactNode
}) {
  const select = useCowork((st) => st.select)
  const open = (): void => select({ type: 'agent', id: agentId })
  const expandLabel = focused ? t('Reducir') : t('Ampliar la terminal de {name}', { name })
  return (
    <section
      className={cx(s.screen, className, focused && s.focused)}
      data-busy={busy ? '' : undefined}
      style={{ '--c': color, '--ink': inkFor(color), viewTransitionName: focused ? AMPLIADA : undefined } as CSSProperties}
      aria-label={t('Pantalla de {name}', { name })}
    >
      <HazDeTrabajo dentro estado={estado === 'decide' ? 'espera' : estado === 'turno' ? null : 'trabaja'} />
      <header className={s.sHead}>
        <button type="button" className={s.who} onClick={open} title={title}>
          <DotMatrix pattern={PUNTOS[estado]} dot={2} gap={1} still={estado === 'turno'} color={estado === 'decide' ? 'var(--warn)' : 'var(--c)'} />
          <span className={s.name}>{name}</span>
        </button>
        <span className={s.chip}>
          <Icon size={11} aria-hidden="true" />
          {chip}
        </span>
        <button type="button" className={s.open} onClick={onExpand ?? open} title={expandLabel} aria-label={expandLabel}>
          {focused ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={13} aria-hidden="true" />}
        </button>
      </header>
      <div className={s.sBody}>{children}</div>
      {focused && <TerminalInput name={name} />}
      <footer className={s.sFoot}>
        <span className={cx(s.pill, statusClass)}>
          <span className={s.pillDot} aria-hidden="true" />
          {status}
        </span>
        {at != null && <span className={s.ago}>{t('hace {time}', { time: ago(Math.max(0, serverNow() - at)) })}</span>}
      </footer>
    </section>
  )
}

function iconFor(screen: LiveScreen | null): typeof Monitor {
  return screen?.kind === 'terminal' ? SquareTerminal : screen?.kind === 'code' ? FileCode2 : Monitor
}

function Screen({ item, now, reduced, focused, onExpand }: { item: AgentScreen; now: number; reduced: boolean; focused?: boolean; onExpand?: () => void }) {
  const { presence: p, screen, past } = item
  const waiting = p.state === 'waiting'
  const decide = useCowork((st) => !!p.taskId && tareasQueEsperan(st.inbox).has(p.taskId))
  return (
    <Card
      agentId={p.agentId}
      name={p.name}
      color={p.color}
      className={cx(s.busy, (waiting || decide) && s.waiting, p.state === 'quiet' && !decide && s.quiet)}
      estado={estadoDePresencia(p, decide)}
      chip={waiting && p.waitingFor ? t('Esperando a {name}', { name: p.waitingFor }) : verb(p)}
      icon={iconFor(screen)}
      status={decide ? t('Espera tu decisión') : waiting ? t('Esperando') : t('Trabajando')}
      statusClass={waiting || decide ? s.pillWait : s.pillWork}
      at={p.since}
      title={p.action ?? undefined}
      busy
      focused={focused}
      onExpand={onExpand}
    >
      <Past steps={past} />
      {screen ? (
        <ScreenBody key={screen.entryId} screen={screen} action={p.action} name={p.name} now={now} reduced={reduced} />
      ) : (
        <p className={s.soft}>{waiting ? t('Esperando su turno…') : t('Esperando su primer paso…')}</p>
      )}
    </Card>
  )
}

/**
 * «Pantalla en vivo»: una pestaña del panel del espacio (junto a 3D, 2D y la música) que ocupa todo el lado derecho y
 * enseña, literalmente, lo que hace cada agente del proyecto y del chat que miras: el código que va escribiendo (con
 * su cursor y su nombre), los comandos que ejecuta y lo que le devuelven. Se ve aunque nadie esté trabajando (los
 * agentes quedan con su último paso) y, al cambiar de proyecto o de chat, pasa sola al equipo de ese. Sale del registro
 * real de cada tarea (taskTrace): lo único «de adorno» es la velocidad con la que se enseña lo que ya llegó.
 * Se ve como una cuadrícula de terminales (7 dic 2026), pero solo de los agentes que trabajan ahora (15 dic 2026,
 * El equipo): los que no hacen nada no salen, y las pantallas se reparten a partes iguales (1 entera, 2 mitad y mitad, 3 dos
 * arriba y una abajo, 4 dos y dos…). Ver screensLayout.
 */
export function LiveScreensTab({ onEmpty }: { onEmpty?: () => void } = {}): ReactNode {
  const reduced = useCowork((st) => st.reducedEffects)
  const { screens, waiting, now } = useLiveScreens()
  const empty = screens.length === 0 && waiting.length === 0
  // Sin nadie en marcha no se enseña nada (15 dic 2026: «son recursos que se ahorra»): pasados unos segundos (por si
  // entre un paso y otro no queda nadie un instante) se cierra sola. Por defecto, la pestaña del panel del espacio.
  useEffect(() => {
    if (!empty) return
    const id = window.setTimeout(() => (onEmpty ? onEmpty() : useCowork.setState({ liveOpen: false })), CIERRE_SIN_NADIE_MS)
    return () => window.clearTimeout(id)
  }, [empty, onEmpty])
  const project = useCowork((st) => st[st.mode].project?.name)
  const chat = useCowork((st) => st[st.mode].conversation?.title)
  const place = [project, chat].filter(Boolean).join(' · ')
  const [focus, setFocus] = useState<string | null>(null)
  const focused = focus ? screens.find((it) => it.presence.agentId === focus) : undefined
  // Ampliar el mismo elemento (lib/detalles.ts, morph): la tarjeta crece hasta la terminal grande y al cerrar vuelve a
  // su sitio, en vez de que salga otra ventana encima.
  const tileOf = (id: string | null): Element | null => (id ? document.querySelector(`[data-live-tile="${CSS.escape(id)}"] > section`) : null)
  const openFocus = (id: string): void => morph(tileOf(id), AMPLIADA, () => flushSync(() => setFocus(id)))
  const closeFocus = (): void => {
    const id = focus
    morphBack(() => tileOf(id), AMPLIADA, () => flushSync(() => setFocus(null)))
  }
  const layout = screensLayout(screens.length)

  return (
    <section className={s.root} data-testid="live-screens" data-glass-text="" data-tab-panel="" aria-label={t('Pantalla en vivo')}>
      <header className={s.tabHead}>
        <span className={s.tabCount} aria-live="polite">
          {screens.length > 0 ? t('{n} en marcha', { n: screens.length }) : t('Nadie está trabajando ahora mismo')}
        </span>
        {place && (
          <span className={s.place} title={place}>
            {place}
          </span>
        )}
      </header>
      {screens.length === 0 ? (
        <div className={s.empty} role="status">
          <Monitor size={26} aria-hidden="true" />
          {waiting.length > 0 ? (
            <>
              <strong>{t('Esperando su turno: {names}', { names: waiting.join(', ') })}</strong>
              <span>{t('Su pantalla saldrá aquí en cuanto empiece.')}</span>
            </>
          ) : (
            <strong>{t('Nadie está trabajando ahora mismo')}</strong>
          )}
        </div>
      ) : (
        <div
          className={cx(s.scroll, s.tiles)}
          data-count={screens.length}
          style={{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${layout.rows}, minmax(160px, 1fr))` }}
        >
          {screens.map((it, i) => (
            <div key={it.presence.agentId} className={s.tile} data-live-tile={it.presence.agentId} style={{ gridColumn: `span ${layout.spans[i]}` }}>
              <Screen item={it} now={now} reduced={reduced} onExpand={() => openFocus(it.presence.agentId)} />
            </div>
          ))}
        </div>
      )}
      {focused && (
        <FocusLayer onClose={closeFocus}>
          <Screen item={focused} now={now} reduced={reduced} focused onExpand={closeFocus} />
        </FocusLayer>
      )}
    </section>
  )
}

/** Nombre de la transición de vista de la terminal ampliada (la tarjeta crece hasta ella). */
const AMPLIADA = 'kw-terminal-ampliada'

/** Cuánto espera «En vivo» sin nadie en marcha antes de cerrarse sola. */
export const CIERRE_SIN_NADIE_MS = 3000

/** La terminal ampliada: delante de todo, con el resto de kywai detrás y difuminado. Esc o clic fuera la cierra. */
function FocusLayer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEscapeClose(onClose)
  return toBody(
    <div
      className={s.focusLayer}
      role="dialog"
      aria-modal="true"
      aria-label={t('Terminal ampliada')}
      data-instant={canMorph() ? '' : undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>
  )
}

/**
 * Escribir directamente en la terminal de un agente: lo que pongas le llega a él solo, en el chat abierto, como un
 * mensaje directo («@Nombre …»), sin pasar por el plan del equipo.
 */
function TerminalInput({ name }: { name: string }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const submit = (e: FormEvent): void => {
    e.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    const message = mentionText('@', { id: name, name }) + body
    const st = useCowork.getState()
    const projectId = st[st.mode].project?.id
    setError(null)
    if (!api || !projectId) {
      // Demo o sin proyecto abierto: lo envía el cuadro de escribir, como si lo hubieras escrito tú.
      const c = useComposer.getState()
      c.requestSend(message, c.text)
      setText('')
      return
    }
    // Directo al motor: solo este texto, sin los adjuntos que tengas puestos en el cuadro de escribir.
    setSending(true)
    api
      .sendMessage({ projectId, text: message, filePaths: [], ...paneTarget() })
      .then(
        () => setText(''),
        (err: unknown) => setError(err instanceof Error ? err.message : String(err))
      )
      .finally(() => {
        setSending(false)
        ref.current?.focus()
      })
  }
  return (
    <form className={s.termInput} onSubmit={submit}>
      <span className={s.prompt} aria-hidden="true">
        ${' '}
      </span>
      <input
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={error ?? t('Escribe a {name} y pulsa Intro', { name })}
        aria-label={t('Escribir a {name}', { name })}
        aria-invalid={error ? true : undefined}
        spellCheck={false}
        autoComplete="off"
        disabled={sending}
      />
      <button type="submit" className={s.open} disabled={!text.trim() || sending} title={t('Enviar')} aria-label={t('Enviar')}>
        <CornerDownLeft size={14} aria-hidden="true" />
      </button>
      {error && (
        <span className={s.termError} role="alert">
          {error}
        </span>
      )}
    </form>
  )
}
