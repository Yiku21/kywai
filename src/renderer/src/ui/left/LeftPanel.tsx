import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Ban, ChevronLeft, Paperclip, X } from 'lucide-react'
import { ConversationScope, useCowork, type LeftTab } from '@/store/cowork'
import { api } from '@/lib/api'
import { cx } from '../common/util'
import { ChatView } from './ChatView'
import { DayBrief } from './DayBrief'
import { Composer } from './Composer'
import { HiloHeader } from './HiloBar'
import { FilesView } from './FilesView'
import { TasksView } from './TasksView'
import { BoardView } from './BoardView'
import { ResultsView } from './ResultsView'
import { MemoryView } from './MemoryView'
import { TeamView } from './TeamView'
import { RoutinesView } from './RoutinesView'
import { SecretsView } from './SecretsView'
import { ModsView, modPanels, useMods } from './ModsView'
import { WorkspacePanel, useWorkspace, workspaceLabel } from './WorkspacePanel'
import { useComposer } from './composerStore'
import { droppedPaths } from './dropFiles'
import { boundChat } from '@/lib/chatPane'
import s from './LeftPanel.module.css'
import u from '../common/ui.module.css'
import { t } from '@/lib/i18n'
import { playGhost, useSwitchMotion } from '../common/motion'
import { calm, reducedMotion } from '@/lib/motion'
import { playUi } from '@/lib/audio'

/** Orden de las secciones para el movimiento al cambiar (la nueva llega desde su lado). */
const SECTION_ORDER: LeftTab[] = ['chat', 'files', 'memory', 'team', 'tasks', 'results', 'board', 'routines', 'secrets', 'mods']

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files')
}

/** Panel del chat: la conversación y, a su derecha, el «Espacio de trabajo» (15 dic 2026, maqueta A2). Ya no hay fila de
 * pestañas: Tareas, Resultados, Archivos, Memoria, Rutinas, Secretos… salen en el panel según se usan, y «Ver todo» abre
 * cada una en grande en el sitio del chat, con «‹ Chat» para volver. */
/**
 * onClose: con dos chats a la vez, el principal también tiene su ✕ (arriba a la derecha, como el de al lado). Al cerrarlo,
 * el chat de al lado pasa a ser el principal.
 */
export function LeftPanel({ onClose }: { onClose?: () => void } = {}) {
  const tab = useCowork((st) => st.leftTab)
  const setLeftTab = useCowork((st) => st.setLeftTab)
  const mode = useCowork((st) => st.mode)
  const [dragging, setDragging] = useState(false)
  const depth = useRef(0)
  // Con la burbuja de adjuntar abierta, es ella la que dice «suelta aquí» (sin tapar el chat).
  const mods = modPanels(useMods()).length
  // El hilo abierto en el panel de otra ventana: solo su chat (sin cabeceras, sin panel).
  const inHiloPane = !!boundChat?.hilo
  const wsOpen = useWorkspace((w) => w.open) && !inHiloPane
  const setWsOpen = useWorkspace((w) => w.setOpen)
  useEffect(() => {
    if (tab === 'mods' && !mods) setLeftTab('chat')
  }, [tab, mods, setLeftTab])
  const body = useRef<HTMLDivElement>(null)
  // La zona de soltar archivos no desaparece de golpe: si sueltas, se encoge hacia la caja de escribir (ahí van los
  // adjuntos); si te vas sin soltar, solo funde.
  const dropZone = useRef<HTMLDivElement>(null)
  const leaveDrop = (dropped: boolean): void => {
    const el = dropZone.current
    if (dropped) playUi('drop')
    if (el && !reducedMotion()) playGhost(el, dropped && !calm() ? { y: Math.round(el.offsetHeight * 0.3), scale: 0.82 } : {})
    setDragging(false)
  }
  // El panel de la derecha entra desde su borde cuando lo abres tú; si ya estaba abierto al arrancar, no se mueve.
  const wsLlega = useRef(false)
  useEffect(() => {
    if (!wsOpen) wsLlega.current = true
  }, [wsOpen])
  // Al abrir una sección en grande, llega desde su lado y se asienta con muelle. Al abrir la app no se mueve nada.
  useSwitchMotion(body, tab, SECTION_ORDER, {})

  const canAttach = !!api && mode === 'live'
  return (
    <section
      className={s.panel}
      data-hilo-pane={inHiloPane ? '' : undefined}
      aria-label={t('Conversación y trabajo del equipo')}
      onDragEnter={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current++
        setDragging(true)
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = canAttach ? 'copy' : 'none'
      }}
      onDragLeave={(e) => {
        if (!hasFiles(e)) return
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) leaveDrop(false)
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current = 0
        leaveDrop(canAttach)
        const a = api
        if (!canAttach || !a) return
        const dropped = Array.from(e.dataTransfer.files)
        if (!dropped.length) return
        void droppedPaths(a, dropped).then(({ paths, error }) => {
          const c = useComposer.getState()
          if (paths.length) c.addFiles(paths)
          c.setError(error)
          c.requestFocus()
          setLeftTab('chat')
        })
      }}
    >

      <div className={s.work}>
      <div className={s.col}>
      {/* En el hilo del panel la barra sobra, salvo para volver al chat desde tareas, rutinas o secretos. */}
      {!(inHiloPane && tab === 'chat') && (
      <div className={s.topBar} data-closable={onClose ? true : undefined}>
        {tab !== 'chat' ? (
          <>
            <button type="button" className={s.back} onClick={() => setLeftTab('chat')} aria-label={t('Volver al chat')} title={t('Volver al chat')}>
              <ChevronLeft size={16} aria-hidden="true" />
              {t('Chat')}
            </button>
            <h2 className={s.sectionTitle}>{workspaceLabel(tab)}</h2>
          </>
        ) : (
          <span className={s.spacer} />
        )}
        {onClose && (
          <button
            type="button"
            className={cx(u.iconBtn, u.iconBtnSm)}
            onClick={onClose}
            aria-label={t('Cerrar este chat (el de al lado pasa a ser el principal)')}
            title={t('Cerrar este chat (el de al lado pasa a ser el principal)')}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      )}

      <div
        ref={body}
        className={s.body}
      >
        {tab === 'chat' ? (
          <>
            {!onClose && !inHiloPane && <DayBrief />}
            {!inHiloPane && <HiloHeader />}
            <ChatView />
            <Composer />
          </>
        ) : tab === 'files' ? (
          <FilesView />
        ) : tab === 'tasks' ? (
          <ScopedView tab="tasks" />
        ) : tab === 'board' ? (
          <ScopedView tab="board" />
        ) : tab === 'memory' ? (
          <MemoryView />
        ) : tab === 'team' ? (
          <TeamView />
        ) : tab === 'routines' ? (
          <RoutinesView />
        ) : tab === 'secrets' ? (
          <SecretsView />
        ) : tab === 'mods' ? (
          <ModsView />
        ) : (
          <ScopedView tab="results" />
        )}
      </div>

      </div>
      {wsOpen && <WorkspacePanel tab={tab} mods={mods} llega={wsLlega.current} onOpen={setLeftTab} onClose={() => setWsOpen(false)} />}
      </div>

      {dragging && (
        <div ref={dropZone} className={cx(s.drop, !canAttach && s.dropDisabled)} aria-hidden="true">
          <div className={s.dropCard}>
            {canAttach ? <Paperclip size={22} /> : <Ban size={22} />}
            <span className={s.dropTitle}>{canAttach ? t('Suelta para adjuntar') : t('No se puede adjuntar aquí')}</span>
            <span className={s.dropText}>
              {canAttach
                ? t('Los archivos se añadirán a tu próximo mensaje')
                : mode === 'demo'
                  ? t('Adjuntar archivos está disponible en modo real')
                  : t('Sin motor de agentes: abre la app de escritorio')}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}

/** Tareas, Tablero y Resultados: elige entre lo de esta conversación (por defecto) y lo de todo el proyecto. */
function ScopedView({ tab }: { tab: LeftTab }) {
  const [only, setOnly] = useState(true)
  return (
    <>
      <div className={s.scope} role="group" aria-label={t('Esta conversación') + ' / ' + t('Todo el proyecto')}>
        {([[true, t('Esta conversación')], [false, t('Todo el proyecto')]] as const).map(([v, label]) => (
          <button
            key={label}
            type="button"
            className={cx(u.btn, u.btnSm, only === v && u.btnPrimary)}
            aria-pressed={only === v}
            onClick={() => setOnly(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <ConversationScope.Provider value={only}>
        {tab === 'tasks' ? <TasksView /> : tab === 'board' ? <BoardView /> : <ResultsView />}
      </ConversationScope.Provider>
    </>
  )
}
