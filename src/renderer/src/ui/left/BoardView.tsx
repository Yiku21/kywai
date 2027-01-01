import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, ChevronsUp, LoaderCircle, MessageSquare, Moon, Pause, Pencil, Play, Plus, RotateCcw, Trash2, Info } from 'lucide-react'
import { BOARD_COLUMNS, cardsIn, MAX_BOARD_TEXT, type Board, type BoardCard, type BoardColumnId, type BoardCommand } from '@shared/board'
import type { AgentQuestionAnswer } from '@shared/types'
import { useBoard, useCowork, useData } from '@/store/cowork'
import { api } from '@/lib/api'
import { cx, errorText } from '../common/util'
import { EmptyArt } from '../common/EmptyArt'
import { HazDeTrabajo } from '../common/HazDeTrabajo'
import u from '../common/ui.module.css'
import { ExampleChips } from '../common/ExampleChips'
import v from './Views.module.css'
import s from './BoardView.module.css'
import { locale, t } from '@/lib/i18n'
import { setDragCard } from '@/lib/dragMotion'
import { playUi } from '@/lib/audio'
import { InboxQuestions } from '../header/InboxReply'
import { RepoPanel } from './RepoPanel'
import { NochePanel } from './NochePanel'
import { openChat } from './HiloBar'

const COLUMN_LABEL: Record<BoardColumnId, string> = {
  todo: t('Por hacer'),
  doing: t('En marcha'),
  waiting: t('Te espera'),
  done: t('Hecho')
}

const COLUMN_EMPTY: Record<BoardColumnId, string> = {
  todo: t('Nada en la cola.'),
  doing: t('El equipo está libre.'),
  waiting: t('Nada te espera.'),
  done: t('Aún no ha terminado ninguna.')
}

// Ejemplos del tablero vacío: un toque los deja escritos en «Nueva tarjeta».
const BOARD_EXAMPLES = [{ text: t('Haz la página de precios') }, { text: t('Escribe las pruebas del carrito') }, { text: t('Revisa la seguridad del inicio de sesión') }]

function when(ts: number | undefined): string {
  if (!ts) return ''
  return new Date(ts).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

const EMPTY: Board = { projectId: '', paused: false, cards: [] }

/** Tablero de ejemplo de la demo: una tarjeta en cada columna, como quedaría con el equipo trabajando. */
function demoBoard(): Board {
  const now = Date.now()
  const card = (id: string, text: string, status: BoardCard['status'], ago: number): BoardCard => ({
    id: `demo-${id}`,
    text,
    status,
    createdAt: now - ago,
    startedAt: status === 'todo' ? undefined : now - ago + 60_000,
    finishedAt: status === 'done' ? now - 120_000 : undefined
  })
  return {
    projectId: 'demo',
    paused: false,
    cards: [
      card('1', t('Escribir el texto de la página de inicio'), 'todo', 600_000),
      card('2', t('Preparar 5 publicaciones para redes'), 'todo', 500_000),
      card('3', t('Montar el prototipo de la app'), 'doing', 900_000),
      card('4', t('Revisar el plan de lanzamiento'), 'review', 1_200_000),
      card('5', t('Analizar a la competencia'), 'done', 1_800_000)
    ]
  }
}

/**
 * Pestaña Tablero (Kanban): dejas tareas en «Por hacer» y el equipo las va cogiendo solas, una tras otra. Cada tarjeta
 * va al chat como si la escribieras tú (plan de Hermes, agentes, verificación) y se mueve de columna sola.
 */
export function BoardView() {
  const project = useCowork((st) => st.live.project)
  const mode = useCowork((st) => st.mode)
  const pid = project?.id ?? ''
  const real = useBoard(pid) ?? EMPTY
  // En la demo se ve un tablero de ejemplo (solo para mirar) en vez de un hueco vacío.
  const board = mode === 'demo' && real.cards.length === 0 ? demoBoard() : real
  const noche = useCowork((st) => st.config?.turnoNoche)
  const editable = !!api && mode === 'live' && !!project
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const inputId = useId()
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Al abrir la pestaña (o cambiar de proyecto) se pide el tablero; lo demás llega por board.updated.
  useEffect(() => {
    const a = api
    if (!a || mode !== 'live' || !pid) return
    let alive = true
    a.getBoard(pid).then(
      (b) => {
        if (alive) useCowork.setState((st) => ({ boards: { ...st.boards, [pid]: b } }))
      },
      (e) => alive && setError(errorText(e))
    )
    return () => {
      alive = false
    }
  }, [pid, mode])

  async function run(cmd: BoardCommand): Promise<boolean> {
    if (!api || !pid) return false
    setError(null)
    try {
      const b = await api.boardCommand(pid, cmd)
      useCowork.setState((st) => ({ boards: { ...st.boards, [pid]: b } }))
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    }
  }

  async function add(night = false): Promise<void> {
    const text = draft.trim()
    if (!text || busy) return
    setBusy(true)
    if (await run({ type: 'add', text, ask: true, ...(night ? { night: true } : {}) })) {
      setDraft('')
      // Si le faltan datos, se queda en «Te espera»: se enseña para que contestes sin buscarla.
      const last = useCowork.getState().boards[pid]?.cards.at(-1)
      if (last?.ask) requestAnimationFrame(() => document.getElementById(cardDomId(last.id))?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }))
    }
    setBusy(false)
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>): void {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void add()
    }
  }

  // Arrastrar una terminada o una que no salió a «Por hacer» la vuelve a poner en la cola (como «Reintentar»).
  function onDrop(e: DragEvent): void {
    e.preventDefault()
    setDragOver(false)
    const id = e.dataTransfer.getData('application/x-kywai-card')
    if (id) void run({ type: 'retry', id })
  }

  const total = board.cards.length
  const queued = cardsIn(board, 'todo').length

  return (
    <div className={v.scroll}>
      <p className={s.intro}>
        {/* Una línea; la explicación entera, al pasar el ratón o con el lector de pantalla. */}
        <span title={t('Deja aquí lo que quieras que haga el equipo. El coordinador coge la primera de «Por hacer», la reparte entre los agentes, la verifica y, cuando acaba, pasa a la siguiente, aunque no estés delante. Cada tarjeta sale en el chat como si la escribieras tú (también valen órdenes como /arreglar).')}>
          {t('Lo que dejes aquí, el equipo lo hace en orden.')}
          <Info size={13} aria-hidden="true" className={s.introInfo} />
        </span>
      </p>

      {editable && (
        <div className={s.addBox}>
          <label htmlFor={inputId} className={s.srOnly}>
            {t('Nueva tarjeta')}
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            className={s.textarea}
            value={draft}
            maxLength={MAX_BOARD_TEXT}
            rows={2}
            placeholder={t('Qué hay que hacer… (Ctrl + Intro para añadir)')}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
          />
          <div className={s.addRow}>
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!draft.trim() || busy} onClick={() => void add()}>
              {busy ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
              {t('Añadir a «Por hacer»')}
            </button>
            {noche && (
              <button type="button" className={cx(u.btn, u.btnSm)} disabled={!draft.trim() || busy} onClick={() => void add(true)} title={t('Espera al turno de noche')}>
                <Moon size={14} aria-hidden="true" />
                {t('Para la noche')}
              </button>
            )}
            <button
              type="button"
              className={cx(u.btn, u.btnSm, board.paused && s.pausedBtn)}
              aria-pressed={board.paused}
              onClick={() => void run({ type: 'pause', paused: !board.paused })}
              title={board.paused ? t('El equipo vuelve a coger tarjetas') : t('El equipo termina la que tiene y no coge más')}
            >
              {board.paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
              {board.paused ? t('Reanudar el tablero') : t('Pausar el tablero')}
            </button>
          </div>
          {board.paused && queued > 0 && <p className={s.pausedNote}>{t('En pausa: el equipo no cogerá ninguna tarjeta nueva.')}</p>}
        </div>
      )}

      {editable && <RepoPanel projectId={pid} onAdd={(text) => run({ type: 'add', text })} />}

      {editable && <NochePanel cards={board.cards} />}

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {total === 0 ? (
        <div className={u.empty}>
          <EmptyArt id="tablero" />
          <span className={u.emptyTitle}>{t('El tablero está vacío')}</span>
          <span className={u.emptyText}>
            {t('Déjalas todas y vuelve luego a ver los resultados.')}
          </span>
          {editable && (
            <ExampleChips
              examples={BOARD_EXAMPLES}
              onPick={(text) => {
                setDraft(text)
                inputRef.current?.focus()
              }}
            />
          )}
        </div>
      ) : (
        <div className={s.columns}>
          {BOARD_COLUMNS.map((col) => {
            const list = cardsIn(board, col)
            return (
              <section
                key={col}
                className={cx(s.column, s[`col_${col}`], col === 'todo' && dragOver && s.dropping)}
                aria-label={COLUMN_LABEL[col]}
                onDragOver={
                  col === 'todo' && editable
                    ? (e) => {
                        if (!e.dataTransfer.types.includes('application/x-kywai-card')) return
                        e.preventDefault()
                        setDragOver(true)
                      }
                    : undefined
                }
                onDragLeave={col === 'todo' ? () => setDragOver(false) : undefined}
                onDrop={col === 'todo' && editable ? onDrop : undefined}
              >
                <header className={s.colHead}>
                  <h3 className={s.colTitle}>
                    {COLUMN_LABEL[col]} <span className={u.count}>{list.length}</span>
                  </h3>
                  {col === 'done' && editable && list.length > 0 && (
                    <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void run({ type: 'clearDone' })}>
                      {t('Quitar terminadas')}
                    </button>
                  )}
                </header>
                {list.length === 0 ? (
                  <p className={s.colEmpty}>{COLUMN_EMPTY[col]}</p>
                ) : (
                  <ol className={s.list}>
                    {list.map((c, i) => (
                      <CardItem key={c.id} c={c} index={i} count={list.length} editable={editable} noche={!!noche} run={run} />
                    ))}
                  </ol>
                )}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

const cardDomId = (id: string): string => `tarjeta-${id}`

const STATUS_LABEL: Record<BoardCard['status'], string> = {
  todo: t('Por hacer'),
  doing: t('El equipo trabaja en ella'),
  review: t('Su plan espera tu visto bueno en el chat'),
  done: t('Terminada'),
  failed: t('No salió')
}

function CardItem({ c, index, count, editable, noche, run }: { c: BoardCard; index: number; count: number; editable: boolean; noche: boolean; run: (cmd: BoardCommand) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(c.text)
  const [confirm, setConfirm] = useState(false)
  const [sending, setSending] = useState(false)
  const messages = useData((d) => d.messages)
  const project = useCowork((st) => st.live.project)
  const setLeftTab = useCowork((st) => st.setLeftTab)
  const draggable = editable && (c.status === 'done' || c.status === 'failed')

  async function answer(answers?: AgentQuestionAnswer[]): Promise<void> {
    setSending(true)
    await run({ type: 'answer', id: c.id, ...(answers ? { answers } : {}) })
    setSending(false)
  }

  function openInChat(): void {
    // Las de la noche se hacen en su propio hilo.
    if (c.conversationId && project) return void openChat(project.id, c.conversationId)
    const m = c.runId ? messages.find((x) => x.runId === c.runId && x.author.type === 'user') : undefined
    setLeftTab('chat')
    if (m) useCowork.setState({ focusMessage: { id: m.id, terms: [], nonce: Date.now() } })
  }

  if (editing) {
    return (
      <li className={cx(s.card, s[`card_${c.status}`])}>
        <textarea className={s.textarea} value={text} maxLength={MAX_BOARD_TEXT} rows={3} onChange={(e) => setText(e.target.value)} aria-label={t('Texto de la tarjeta')} />
        <div className={s.actions}>
          <button
            type="button"
            className={cx(u.btn, u.btnSm, u.btnPrimary)}
            disabled={!text.trim()}
            onClick={() => void run({ type: 'edit', id: c.id, text }).then((ok) => ok && setEditing(false))}
          >
            {t('Guardar')}
          </button>
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setEditing(false)}>
            {t('Cancelar')}
          </button>
        </div>
      </li>
    )
  }

  const at = c.status === 'todo' ? c.createdAt : c.status === 'done' || c.status === 'failed' ? c.finishedAt : c.startedAt
  return (
    <li
      id={cardDomId(c.id)}
      className={cx(s.card, c.ask ? s.card_review : s[`card_${c.status}`])}
      draggable={draggable}
      onDragStart={
        draggable
          ? (e) => {
              e.dataTransfer.setData('application/x-kywai-card', c.id)
              // Lo que llevas cogido: una tarjeta con el texto de la tarea.
              setDragCard(e, c.text.trim().split('\n')[0].slice(0, 60))
              playUi('pick')
            }
          : undefined
      }
      title={draggable ? t('Arrástrala a «Por hacer» para hacerla otra vez') : undefined}
    >
      <HazDeTrabajo estado={c.ask || c.status === 'review' ? 'espera' : c.status === 'doing' ? 'trabaja' : c.status === 'failed' ? 'falla' : null} />
      <p className={s.text}>{c.text}</p>
      <p className={s.meta}>
        {c.status === 'doing' && <LoaderCircle size={12} className={u.spin} aria-hidden="true" />}
        {c.night && c.status === 'todo' && <Moon size={12} aria-hidden="true" />}
        <span>{c.ask ? t('Dime esto y el equipo empieza') : c.night && c.status === 'todo' ? (noche ? t('Para la noche') : t('Para la noche (turno apagado)')) : STATUS_LABEL[c.status]}</span>
        {at ? <span className={s.time}>· {when(at)}</span> : null}
      </p>
      {c.note && <p className={s.note}>{c.note}</p>}
      {c.ask && editable && <InboxQuestions key={c.text} questions={c.ask} busy={sending} label={t('Contestar')} onSend={(a) => void answer(a)} />}
      {editable && (
        <div className={s.actions}>
          {c.ask && (
            <button type="button" className={cx(u.btn, u.btnSm)} disabled={sending} onClick={() => void answer()}>
              {t('Hacerla así')}
            </button>
          )}
          {c.status === 'todo' && !c.ask && (
            <>
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={index === 0} aria-label={t('Ponerla la primera')} title={t('Ponerla la primera')} onClick={() => void run({ type: 'move', id: c.id, to: 'top' })}>
                <ChevronsUp size={14} />
              </button>
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={index === 0} aria-label={t('Subir')} title={t('Subir')} onClick={() => void run({ type: 'move', id: c.id, to: 'up' })}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={index === count - 1} aria-label={t('Bajar')} title={t('Bajar')} onClick={() => void run({ type: 'move', id: c.id, to: 'down' })}>
                <ArrowDown size={14} />
              </button>
            </>
          )}
          {c.status === 'todo' && (noche || c.night) && (
            <button
              type="button"
              className={cx(u.iconBtn, u.iconBtnSm, c.night && s.night)}
              aria-pressed={!!c.night}
              aria-label={t('Dejarla para la noche')}
              title={c.night ? t('Hacerla ya, sin esperar a la noche') : t('Dejarla para la noche')}
              onClick={() => void run({ type: 'night', id: c.id, on: !c.night })}
            >
              <Moon size={14} />
            </button>
          )}
          {c.status === 'todo' && (
            <button
              type="button"
              className={cx(u.iconBtn, u.iconBtnSm)}
              aria-label={t('Editar')}
              title={t('Editar')}
              onClick={() => {
                setText(c.text)
                setEditing(true)
              }}
            >
              <Pencil size={14} />
            </button>
          )}
          {(c.status === 'doing' || c.status === 'review' || ((c.status === 'done' || c.status === 'failed') && c.runId)) && (
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={openInChat}>
              <MessageSquare size={14} aria-hidden="true" />
              {c.status === 'review' ? t('Revisar en el chat') : t('Ver en el chat')}
            </button>
          )}
          {(c.status === 'done' || c.status === 'failed') && (
            <button type="button" className={cx(u.btn, u.btnSm, c.status === 'failed' && u.btnPrimary)} onClick={() => void run({ type: 'retry', id: c.id })}>
              <RotateCcw size={14} aria-hidden="true" />
              {c.status === 'failed' ? t('Reintentar') : t('Otra vez')}
            </button>
          )}
          {c.status !== 'doing' && c.status !== 'review' && (
            <button
              type="button"
              className={cx(u.iconBtn, u.iconBtnSm, confirm && s.danger)}
              aria-label={confirm ? t('Pulsa otra vez para quitarla') : t('Quitar')}
              title={confirm ? t('Pulsa otra vez para quitarla') : t('Quitar')}
              onBlur={() => setConfirm(false)}
              onClick={() => {
                if (!confirm) return setConfirm(true)
                void run({ type: 'remove', id: c.id })
              }}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      )}
    </li>
  )
}
