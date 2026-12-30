import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, Sparkles } from 'lucide-react'
import { useCowork, useData } from '@/store/cowork'
import { AgentAvatar } from '../common/AgentBits'
import { MascotSticker } from '../common/MascotSticker'
import { useAgentLookup } from '../common/agents'
import { MessageItem } from './Messages'
import { useNow } from '../common/hooks'
import { agentVars, cx, formatDuration } from '../common/util'
import { DotMatrix } from '../common/DotMatrix'
import { patternFor } from '@/lib/dotMatrix'
import { useComposer } from './composerStore'
import { loadChatZoom, saveChatZoom, zoomAfterWheel } from './chatZoom'
import { markInElement } from '@/lib/searchText'
import { planningRowAgent, planningRowEngine } from '@shared/planningRow'
import { funcionOwner, siguientesPasos } from '@shared/funciones'
import { RobotAvatar } from '@/lib/RobotAvatar'
import s from './ChatView.module.css'
import { t } from '@/lib/i18n'

/**
 * Respuesta inmediata al enviar: mientras el coordinador prepara el plan (no escribe nada hasta tenerlo, de 10 s a
 * un minuto), se ve que la petición llegó, quién la está planificando y cuánto lleva. Desaparece con su respuesta.
 * Si la petición no pasa por un plan («/arreglar …», «@Agente …») ya tiene su tarea: se nombra a quien la empieza, que
 * es lo mismo que enseña el espacio 3D, y no al coordinador, que ahí no hace nada.
 */
function PlanningRow() {
  const messages = useData((d) => d.messages)
  const active = useData((d) => d.activeRunIds)
  const runtimes = useData((d) => d.runtimes)
  const tasks = useData((d) => d.tasks)
  const plannerOrder = useCowork((st) => st.config.plannerOrder)
  const lookup = useAgentLookup()
  const last = messages[messages.length - 1]
  const waiting = !!last && last.author.type === 'user' && !!last.runId && active.includes(last.runId)
  const now = useNow(1000, waiting)
  if (!waiting) return null
  // Quien planifica está «pensando» sin tarea; si no se ve, el primero del orden de coordinadores.
  const planner = Object.values(runtimes).find((r) => r.activity === 'thinking' && !r.taskId)?.agentId ?? plannerOrder[0]
  const who = planningRowAgent(last, Object.values(tasks), planner)
  const look = lookup(who.agentId)
  const draft = who.planning ? runtimes[who.agentId]?.draft : undefined
  // Charla y preguntas: quien coordina contesta él mismo, sin plan. Solo se dice «prepara el plan» cuando lo hace.
  const replying = who.planning && !!runtimes[who.agentId]?.replying
  // Planificar y contestar sin plan es cosa del orquestador: la fila dice «kywai», y el agente que lo piensa va aparte.
  const engine = who.planning ? planningRowEngine(who.agentId, look.robot.name) : undefined
  return (
    <div className={s.planning} role="status" style={agentVars(look.color)}>
      {who.planning ? <MascotSticker agent={look.robot} mood="piensa" size={40} className={s.planningMascot} /> : <AgentAvatar look={look} size={28} />}
      <div className={s.planningBody}>
        <span className={s.planningTitle}>
          {replying ? t('kywai te está contestando') : who.planning ? t('kywai prepara el plan') : t('{name} empieza la tarea', { name: look.name })}
          {engine && <span className={s.planningEngine}>{t('con {agent}', { agent: engine })}</span>}
          <DotMatrix pattern={who.planning ? 'spiral' : patternFor(who.agentId)} dot={2.4} gap={1.2} className={s.planningDots} />
          <span className={s.planningClock}>{formatDuration(now - last.createdAt)}</span>
        </span>
        {draft ? (
          // Lo que lleva escrito, según lo escribe: no hay que esperar al plan entero para saber por dónde va.
          <span className={s.planningDraft}>{draft}</span>
        ) : (
          <span className={s.planningSub}>
            {replying
              ? t('Recibido. Te contesta él mismo, sin plan.')
              : who.planning
                ? t('Recibido. Decide qué agentes lo hacen y cómo; cuando lo tenga, empiezan.')
                : t('Recibido. Va directo a este agente, sin plan: está leyendo el encargo.')}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * Siguientes pasos (fase 2, opción D): cuando termina lo que pidió la persona con una función (un vídeo, un guion…),
 * botones con lo que suele venir después, cada uno con quien lo hace. Pulsar uno lo deja elegido en el cuadro.
 */
function SiguientesPasos() {
  const messages = useData((d) => d.messages)
  const active = useData((d) => d.activeRunIds)
  const agentOrder = useData((d) => d.agentOrder)
  const liveAgents = useCowork((st) => st.live.agents)
  const pasos = siguientesPasos(messages, active.length > 0)
  if (!pasos) return null
  const mine = agentOrder.map((id) => liveAgents[id]).filter((a): a is NonNullable<typeof a> => !!a && !a.isSubagent)
  return (
    <div className={s.nextSteps} role="group" aria-label={t('Siguiente paso')}>
      <span className={s.nextStepsLabel}>{t('Siguiente paso')}</span>
      {pasos.next.map((fn) => {
        const who = funcionOwner(fn, mine) ?? liveAgents.kywai
        return (
          <button
            key={fn.command}
            type="button"
            className={s.nextStep}
            onClick={() => {
              const c = useComposer.getState()
              c.setText(`/${fn.command} `)
              c.requestFocus()
            }}
          >
            {who && <RobotAvatar agent={who} size={18} />}
            {t(fn.title)}
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

const EXAMPLES = [
  t('Revisa mi último PR y dime qué arreglarías'),
  t('Añade tests a la parte del código que no los tiene'),
  t('Encuentra la causa de este fallo con varios agentes'),
  t('Migra una dependencia a su última versión')
]

/** Lista de mensajes con autodesplazamiento (salvo si el usuario ha subido). */
export function ChatView() {
  const messages = useData((d) => d.messages)
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const prevLen = useRef(messages.length)
  const [showNew, setShowNew] = useState(false)
  const [flashId, setFlashId] = useState<string | null>(null)
  const focus = useCowork((st) => st.focusMessage)
  const unmark = useRef<() => void>(() => undefined)
  const flashTimer = useRef(0)
  const firstId = messages[0]?.id
  const wrapRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(loadChatZoom)
  const [zoomShown, setZoomShown] = useState(false)
  const zoomTimer = useRef(0)
  const lastStep = useRef(0)

  /**
   * Ctrl + rueda sobre el chat agranda o achica su letra (y no la de toda la ventana, que es lo que haría el navegador).
   * Como mucho un paso cada 90 ms: el gesto de pellizcar del trackpad (que llega como Ctrl + rueda) manda decenas de
   * avisos seguidos.
   */
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey) return
      e.preventDefault()
      if (Math.abs(e.deltaY) < 1 || e.timeStamp - lastStep.current < 90) return
      lastStep.current = e.timeStamp
      setZoom((z) => {
        const next = zoomAfterWheel(z, e.deltaY)
        saveChatZoom(next)
        return next
      })
      setZoomShown(true)
      window.clearTimeout(zoomTimer.current)
      zoomTimer.current = window.setTimeout(() => setZoomShown(false), 1500)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [messages.length === 0])

  useEffect(() => () => window.clearTimeout(zoomTimer.current), [])

  const resetZoom = (): void => {
    setZoom(100)
    saveChatZoom(100)
    window.clearTimeout(zoomTimer.current)
    zoomTimer.current = window.setTimeout(() => setZoomShown(false), 900)
  }

  const lastTop = useRef(0)

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    lastTop.current = el.scrollTop
  }, [])

  /*
   * Solo deja de seguir el final si TÚ subes (la posición baja). El aviso de scroll llega un fotograma tarde: si entre
   * medias el texto que se va revelando añadió de golpe un bloque alto (una tabla, una lista), la distancia al final
   * ya es grande aunque nadie haya subido. Antes eso soltaba el chat y se quedaba quieto con «Nuevos mensajes».
   */
  const onScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const top = el.scrollTop
    const atBottom = el.scrollHeight - top - el.clientHeight < 56
    if (atBottom) {
      stick.current = true
      setShowNew(false)
    } else if (top < lastTop.current - 2) stick.current = false
    lastTop.current = top
  }, [])

  // Nueva conversación (cambio de modo o de proyecto): empezar abajo.
  useLayoutEffect(() => {
    stick.current = true
    setShowNew(false)
    scrollToBottom()
  }, [firstId, scrollToBottom])

  useLayoutEffect(() => {
    const grew = messages.length > prevLen.current
    prevLen.current = messages.length
    const last = messages[messages.length - 1]
    // Tu propio mensaje siempre te lleva abajo.
    if (grew && last?.author.type === 'user') stick.current = true
    if (stick.current) scrollToBottom()
    else if (grew) setShowNew(true)
  }, [messages, scrollToBottom])

  // El contenido crece sin cambiar `messages` (imágenes, markdown): mantener abajo si procede.
  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      if (stick.current) scrollToBottom()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [scrollToBottom, messages.length === 0])

  // Lo pide el buscador: bajar hasta el mensaje encontrado, resaltarlo un momento y marcar lo buscado.
  useEffect(() => {
    if (!focus) return
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(focus.id)}"]`)
    if (!el) return
    stick.current = false
    setShowNew(false)
    el.scrollIntoView({ block: 'center' })
    unmark.current()
    unmark.current = markInElement(el, focus.terms)
    setFlashId(focus.id)
    useCowork.setState({ focusMessage: null })
    window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlashId(null), 2600)
  }, [focus, messages])

  useEffect(
    () => () => {
      window.clearTimeout(flashTimer.current)
      unmark.current()
    },
    []
  )

  if (messages.length === 0) {
    return (
      <div className={s.scroller}>
        <EmptyChat />
      </div>
    )
  }

  return (
    <div ref={wrapRef} className={s.wrap}>
      <div
        ref={scrollRef}
        className={s.scroller}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={t('Conversación')}
      >
        <div ref={contentRef} className={s.list} style={zoom === 100 ? undefined : { zoom: zoom / 100 }}>
          {messages.map((m) => (
            <div key={m.id} data-message-id={m.id} className={m.id === flashId ? cx(s.item, s.flash) : s.item}>
              <MessageItem message={m} />
            </div>
          ))}
          <PlanningRow />
          <SiguientesPasos />
        </div>
      </div>
      {zoomShown && (
        <button
          type="button"
          className={s.zoomPill}
          onClick={resetZoom}
          onMouseEnter={() => window.clearTimeout(zoomTimer.current)}
          onMouseLeave={() => (zoomTimer.current = window.setTimeout(() => setZoomShown(false), 900))}
          title={t('Volver al 100 %')}
          aria-live="polite"
        >
          {zoom} %
        </button>
      )}
      {showNew && (
        <button
          type="button"
          className={s.newBtn}
          onClick={() => {
            stick.current = true
            setShowNew(false)
            scrollToBottom()
          }}
        >
          {t('Nuevos mensajes')}
          <ArrowDown size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function EmptyChat() {
  const mode = useCowork((st) => st.mode)
  const agentOrder = useData((d) => d.agentOrder)
  const lookup = useAgentLookup()

  const fill = (text: string): void => {
    const c = useComposer.getState()
    c.setText(text)
    c.requestFocus()
  }

  return (
    <div className={s.empty}>
      <div className={s.emptyCard}>
        <MascotSticker mood="asoma" size={112} className={s.emptyMascot} />
        {agentOrder.length > 0 && (
          <div className={s.team} aria-hidden="true">
            {agentOrder.slice(0, 5).map((id) => (
              <AgentAvatar key={id} look={lookup(id)} size={30} className={s.teamAvatar} />
            ))}
          </div>
        )}
        <h2 className={s.emptyTitle}>{t('Pide algo a tu equipo')}</h2>
        <p className={s.emptyText}>
          {t('Describe una tarea: el equipo la dividirá en partes y cada agente se encargará de lo que mejor hace.')}
        </p>
        <div className={s.examples}>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className={s.example} onClick={() => fill(ex)}>
              <Sparkles size={13} aria-hidden="true" />
              {ex}
            </button>
          ))}
        </div>
        {mode === 'demo' && <p className={s.demoNote}>{t('Modo demo: verás una simulación, sin coste.')}</p>}
      </div>
    </div>
  )
}
