import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactElement, type RefObject } from 'react'
import { Brain, CalendarClock, ChevronDown, ChevronRight, ClipboardList, KeyRound, Package, Paperclip, Plus, Puzzle, SquareKanban, Users, X, type LucideIcon } from 'lucide-react'
import { useCowork, useData, type DataSlice, type LeftTab } from '@/store/cowork'
import { alternarFijada, panelTrabajo, type SeccionTrabajo } from '@shared/espacioTrabajo'
import type { TaskStatus } from '@shared/types'
import { Popover } from '../common/Popover'
import { cx } from '../common/util'
import { setLiveDock } from '@/lib/liveVoice'
import { t } from '@/lib/i18n'
import s from './WorkspacePanel.module.css'
import { HiloOpen, HilosList, hilosWaitingIn } from './HiloPanel'
import { useWorkspace } from './workspaceStore'

export { useWorkspace } from './workspaceStore'
import { useHilos } from './useHilos'
import { PANEL_MAX, PANEL_MAX_SHARE, PANEL_MIN, PANEL_WIDTH, clampPanelWidth, readPanelWidth } from '@shared/anchoPanel'

const WIDTH_KEY = { list: 'kywai.espacioTrabajo.ancho', hilo: 'kywai.espacioTrabajo.anchoHilo' } as const

/**
 * El borde izquierdo del panel se arrastra para ensancharlo o estrecharlo (también con las flechas, con el foco en él);
 * doble clic vuelve al ancho de siempre. Se guarda aparte el ancho con un hilo abierto dentro.
 */
function usePanelWidth(mode: 'list' | 'hilo'): { width: number; handle: ReactElement; ref: RefObject<HTMLElement | null> } {
  const [widths, setWidths] = useState(() => ({
    list: readPanelWidth(localStorage.getItem(WIDTH_KEY.list), PANEL_WIDTH.list),
    hilo: readPanelWidth(localStorage.getItem(WIDTH_KEY.hilo), PANEL_WIDTH.hilo)
  }))
  // El tope sale del sitio que tiene el chat con el panel (su contenedor), no de la ventana: la barra lateral ya ocupa parte.
  const ref = useRef<HTMLElement>(null)
  const [winW, setWinW] = useState(() => window.innerWidth)
  const room = useRef(winW)
  room.current = winW
  useEffect(() => {
    const box = ref.current?.parentElement
    const on = (): void => setWinW(box?.clientWidth || window.innerWidth)
    on()
    const ro = box && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(on) : null
    if (box) ro?.observe(box)
    window.addEventListener('resize', on)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', on)
    }
  }, [])
  const width = clampPanelWidth(widths[mode], winW)
  const maxNow = Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.floor(winW * PANEL_MAX_SHARE)))
  // Al arrastrar, el ancho cambia en cada movimiento y se guarda al soltar; el modo es el del principio del arrastre.
  const set = (w: number, m: 'list' | 'hilo' = mode): number => {
    const v = clampPanelWidth(w, room.current)
    setWidths((x) => ({ ...x, [m]: v }))
    return v
  }
  const persist = (v: number, m: 'list' | 'hilo' = mode): void => {
    try {
      localStorage.setItem(WIDTH_KEY[m], String(v))
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
  }
  const save = (w: number): void => persist(set(w))
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX
    const startW = width
    const startMode = mode
    let last = startW
    const move = (ev: PointerEvent): void => {
      last = set(startW + (startX - ev.clientX), startMode)
    }
    const up = (): void => {
      persist(last, startMode)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const step = e.shiftKey ? 60 : 20
    if (e.key === 'ArrowLeft') save(width + step)
    else if (e.key === 'ArrowRight') save(width - step)
    else if (e.key === 'Home') save(PANEL_MIN)
    else if (e.key === 'End') save(maxNow)
    else if (e.key === 'Enter') save(PANEL_WIDTH[mode])
    else return
    e.preventDefault()
  }
  const handle = (
    <div
      className={s.resize}
      role="separator"
      aria-orientation="vertical"
      aria-label={t('Ancho del panel: arrastra o usa las flechas; Intro vuelve al de siempre')}
      aria-valuenow={width}
      aria-valuemin={PANEL_MIN}
      aria-valuemax={maxNow}
      tabIndex={0}
      title={t('Arrastra para cambiar el ancho; doble clic para volver al de siempre')}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => save(PANEL_WIDTH[mode])}
    />
  )
  return { width, handle, ref }
}

/** Las secciones que fijó la persona en este equipo. */
const PIN_KEY = 'kywai.espacioTrabajo.fijadas'

function readPins(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PIN_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

const META: Record<SeccionTrabajo, { label: string; Icon: LucideIcon }> = {
  files: { label: t('Archivos'), Icon: Paperclip },
  memory: { label: t('Memoria'), Icon: Brain },
  team: { label: t('Equipo'), Icon: Users },
  tasks: { label: t('Tareas'), Icon: ClipboardList },
  board: { label: t('Tablero'), Icon: SquareKanban },
  results: { label: t('Resultados'), Icon: Package },
  routines: { label: t('Rutinas'), Icon: CalendarClock },
  secrets: { label: t('Secretos'), Icon: KeyRound },
  mods: { label: t('Mods'), Icon: Puzzle }
}

const STATUS: Record<TaskStatus, string> = {
  running: t('en marcha'),
  pending: t('en cola'),
  blocked: t('esperando'),
  done: t('terminada'),
  failed: t('falló'),
  cancelled: t('cancelada')
}

type Item = { key: string; text: string; meta?: string; live?: boolean }

/** Hasta tres cosas de cada sección para verlas sin salir del chat (lo más reciente primero). */
function previewOf(id: SeccionTrabajo, d: DataSlice): Item[] {
  if (id === 'tasks') {
    const order = (x: { status: TaskStatus }): number => (x.status === 'running' ? 0 : x.status === 'blocked' || x.status === 'pending' ? 1 : 2)
    return Object.values(d.tasks)
      .sort((a, b) => order(a) - order(b) || b.createdAt - a.createdAt)
      .slice(0, 3)
      .map((x) => ({ key: x.id, text: x.title, meta: `${d.agents[x.agentId]?.name ?? x.agentId} · ${STATUS[x.status]}`, live: x.status === 'running' }))
  }
  if (id === 'results') {
    return Object.values(d.artifacts)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 3)
      .map((x) => ({ key: x.id, text: x.name, meta: x.agentId ? d.agents[x.agentId]?.name : undefined }))
  }
  if (id === 'memory') {
    return d.memory.filter((x) => x.status !== 'superseded').slice(-3).reverse().map((x) => ({ key: x.id, text: x.text, meta: x.byName }))
  }
  if (id === 'routines') {
    return d.routines.slice(0, 3).map((x) => ({ key: x.id, text: x.name, meta: x.enabled ? t('encendida') : t('apagada') }))
  }
  if (id === 'files') {
    return d.attachments.slice(-3).reverse().map((x) => ({ key: x.id, text: x.name }))
  }
  return []
}

function countsOf(d: DataSlice, mods: number): Record<SeccionTrabajo, number> {
  return {
    files: d.attachments.length,
    memory: d.memory.length,
    team: 0,
    tasks: Object.keys(d.tasks).length,
    board: 0,
    results: Object.keys(d.artifacts).length,
    routines: d.routines.length,
    secrets: 0,
    mods
  }
}

/**
 * Panel «Espacio de trabajo» a la derecha del chat (maqueta A2, 15 dic 2026). Sustituye a la fila de pestañas: cada
 * fila se despliega y enseña lo último de su sección; «Ver todo» la abre en grande en el sitio del chat.
 */
export function WorkspacePanel({ tab, mods, llega = false, onOpen, onClose }: { tab: LeftTab; mods: number; /** Lo acaba de abrir la persona: entra desde su borde. */ llega?: boolean; onOpen: (id: LeftTab) => void; onClose: () => void }) {
  const d = useData((x) => x)
  const [pins, setPins] = useState<string[]>(readPins)
  const [expanded, setExpanded] = useState<string | null>('tasks')
  const [addOpen, setAddOpen] = useState(false)
  const addRef = useRef<HTMLButtonElement>(null)
  const counts = countsOf(d, mods)
  const open = tab === 'chat' ? null : tab
  const panel = panelTrabajo(counts, pins, open)
  const running = Object.values(d.tasks).filter((x) => x.status === 'running').length
  // Pestaña «Hilos» (vistas 1 y 2, 26 dic 2026): los hilos de este chat; con los hilos apagados no sale.
  const hilosOn = useCowork((st) => st.config.hilos !== false)
  const project = useCowork((st) => st.live.project)
  const conversation = useCowork((st) => st.live.conversation)
  const hilos = useHilos(project?.id)
  const parentId = conversation?.hilo?.parentId ?? conversation?.id
  const view = useWorkspace((w) => w.view)
  const setView = useWorkspace((w) => w.setView)
  const openId = useWorkspace((w) => w.hilo)
  const withHilos = hilosOn && !!project
  const shown: 'hilos' | 'trabajo' = withHilos ? view : 'trabajo'
  const openHilo = shown === 'hilos' && openId && hilos.every((c) => c.projectId === project?.id) ? hilos.find((c) => c.id === openId && c.hilo) : undefined
  const panelWidth = usePanelWidth(openHilo ? 'hilo' : 'list')
  const waiting = hilosWaitingIn(hilos, parentId)
  // El hilo abierto en el panel es de este proyecto: al cambiar de proyecto vuelve la lista.
  const showHilo = useWorkspace((w) => w.showHilo)
  const lastProject = useRef(project?.id)
  useEffect(() => {
    if (lastProject.current === project?.id) return
    lastProject.current = project?.id
    showHilo(null)
  }, [project?.id, showHilo])

  const savePins = (next: string[]): void => {
    setPins(next)
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(next))
    } catch {
      /* sin almacenamiento */
    }
  }

  function badgeOf(id: SeccionTrabajo): { text: string; accent?: boolean } | null {
    if (id === 'tasks' && running > 0) return { text: String(running), accent: true }
    const n = counts[id]
    return n > 0 ? { text: String(n) } : null
  }

  function row(id: SeccionTrabajo) {
    const { label, Icon } = META[id]
    const items = previewOf(id, d)
    const canExpand = items.length > 0
    const isOpen = canExpand && expanded === id
    const badge = badgeOf(id)
    const pinned = pins.includes(id)
    return (
      <li key={id} className={s.item}>
        <button
          type="button"
          className={cx(s.row, (isOpen || open === id) && s.rowOn)}
          aria-expanded={canExpand ? isOpen : undefined}
          onClick={() => (canExpand ? setExpanded(isOpen ? null : id) : onOpen(id))}
        >
          <Icon size={16} aria-hidden="true" className={s.rowIcon} />
          <span className={s.rowLabel}>{label}</span>
          {badge && <span className={cx(s.count, badge.accent && s.countOn)}>{badge.text}</span>}
          {canExpand ? (
            <ChevronDown size={14} aria-hidden="true" className={cx(s.chev, isOpen && s.chevOpen)} />
          ) : (
            <ChevronRight size={14} aria-hidden="true" className={s.chev} />
          )}
        </button>
        {isOpen && (
          <div className={s.preview}>
            <ul className={s.subList}>
              {items.map((x) => (
                <li key={x.key} className={s.sub}>
                  <span className={cx(s.dot, x.live && s.dotLive)} aria-hidden="true" />
                  <span className={s.subText} title={x.text}>
                    {x.text}
                  </span>
                  {x.meta && <span className={s.subMeta}>{x.meta}</span>}
                </li>
              ))}
            </ul>
            <div className={s.previewActions}>
              <button type="button" className={s.link} onClick={() => onOpen(id)}>
                {t('Ver todo')}
              </button>
              {pinned && (
                <button type="button" className={cx(s.link, s.quiet)} onClick={() => savePins(alternarFijada(pins, id))}>
                  {t('Quitar del panel')}
                </button>
              )}
            </div>
          </div>
        )}
      </li>
    )
  }

  return (
    <aside ref={panelWidth.ref} className={s.panel} aria-label={t('Panel')} data-tour="pestanas" data-llega={llega ? '' : undefined} data-hilo={openHilo ? '' : undefined} style={{ '--ws-w': `${panelWidth.width}px` } as CSSProperties}>
      {panelWidth.handle}
      <div className={s.head}>
        {withHilos ? (
          <div className={s.tabs} role="group" aria-label={t('Panel')}>
            <button type="button" aria-pressed={shown === 'hilos'} className={cx(s.tab, shown === 'hilos' && s.tabOn)} onClick={() => setView('hilos')}>
              {t('Hilos')}
              {waiting > 0 && <span className={s.tabNote}>· {waiting === 1 ? t('1 te espera') : t('{n} te esperan', { n: waiting })}</span>}
            </button>
            <button type="button" aria-pressed={shown === 'trabajo'} className={cx(s.tab, shown === 'trabajo' && s.tabOn)} onClick={() => setView('trabajo')}>
              {t('Trabajo')}
            </button>
          </div>
        ) : (
          <div>
            <h2 className={s.title}>{t('Panel')}</h2>
            <p className={s.sub0}>{t('Se arma solo con lo que usan los agentes')}</p>
          </div>
        )}
        <button type="button" className={s.close} onClick={onClose} aria-label={t('Cerrar el panel')} title={t('Cerrar el panel')}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      {shown === 'hilos' && project ? (
        openHilo ? (
          <HiloOpen projectId={project.id} hilo={openHilo} />
        ) : (
          <div className={s.scroll}>
            <HilosList projectId={project.id} parentId={parentId} hilos={hilos} current={conversation?.id} />
          </div>
        )
      ) : (
      <div className={s.scroll}>
        {withHilos && <p className={s.sub0}>{t('Se arma solo con lo que usan los agentes')}</p>}
        <section>
          <h3 className={s.sec}>{t('Entorno')}</h3>
          <ul className={s.list}>{panel.entorno.map(row)}</ul>
        </section>
        <div className={s.rule} />
        <section>
          <h3 className={s.sec}>{t('Lo que van haciendo')}</h3>
          {panel.trabajo.length ? <ul className={s.list}>{panel.trabajo.map(row)}</ul> : <p className={s.empty}>{t('Aquí irá saliendo lo que hagan los agentes: tareas, resultados y rutinas.')}</p>}
        </section>
      </div>
      )}
      <div ref={setLiveDock} className={s.call} />
      {shown === 'trabajo' && panel.sinUsar.length > 0 && (
        <div className={s.foot}>
          <button ref={addRef} type="button" className={s.add} aria-haspopup="menu" aria-expanded={addOpen} onClick={() => setAddOpen((o) => !o)}>
            <Plus size={15} aria-hidden="true" />
            {t('Añadir al panel')}
          </button>
          <Popover open={addOpen} onClose={() => setAddOpen(false)} anchorRef={addRef} side="above" role="menu" ariaLabel={t('Añadir al panel')} className={s.menu} initialFocus="first">
            <p className={s.menuNote}>{t('Aún sin usar en este proyecto')}</p>
            {panel.sinUsar.map((id) => {
              const { label, Icon } = META[id]
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  className={s.menuItem}
                  onClick={() => {
                    setAddOpen(false)
                    savePins(alternarFijada(pins, id))
                    if (!previewOf(id, d).length) onOpen(id)
                    else setExpanded(id)
                  }}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              )
            })}
          </Popover>
        </div>
      )}
    </aside>
  )
}

/** Nombre de cada sección, para la cabecera cuando una se abre en grande. */
export function workspaceLabel(id: LeftTab): string {
  return id === 'chat' ? t('Chat') : META[id].label
}
