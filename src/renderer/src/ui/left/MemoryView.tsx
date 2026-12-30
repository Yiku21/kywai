import { useEffect, useId, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { Archive, BookOpen, Check, ChevronDown, EyeOff, Pencil, Pin, Reply, RotateCcw, Send, Trash2, X } from 'lucide-react'
import type { LearnedSkill, MemoryEntry, MemoryKind } from '@shared/types'
import { useCowork, useData } from '@/store/cowork'
import { api } from '@/lib/api'
import { MarkdownView } from '../common/MarkdownView'
import { ProjectMapSection } from './ProjectMapSection'
import { ObsidianSection } from './ObsidianSection'
import { cx, errorText } from '../common/util'
import { EmptyArt } from '../common/EmptyArt'
import u from '../common/ui.module.css'
import v from './Views.module.css'
import s from './MemoryView.module.css'
import { locale, t } from '@/lib/i18n'

export const MEMORY_KIND_LABEL: Record<MemoryKind, string> = {
  decision: t('Decisión'),
  fact: t('Dato'),
  preference: t('Preferencia'),
  pending: t('Pendiente'),
  ruled_out: t('Ya probado')
}

const KIND_TONE: Record<MemoryKind, string> = {
  decision: 'var(--cyan)',
  fact: '#8ea8ff',
  preference: 'var(--live)',
  pending: 'var(--warn)',
  ruled_out: 'var(--text-3)'
}

const KINDS: MemoryKind[] = ['decision', 'preference', 'fact', 'ruled_out', 'pending']

const day = (ts: number): string => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

function source(e: MemoryEntry): string {
  if (e.by === 'user') return e.via ? t('Tú (lo anotó {via})', { via: e.via }) : t('Tú')
  return e.taskTitle ? `${e.byName} · «${e.taskTitle}»` : e.byName
}

/** Pestaña Memoria: instrucciones del proyecto y decisiones, hechos, preferencias y pendientes con su procedencia. */
export function MemoryView() {
  const memory = useData((d) => d.memory)
  const instructions = useData((d) => d.instructions)
  const leanCode = useData((d) => d.leanCode)
  const adhdMode = useData((d) => d.adhdMode)
  const restateMode = useData((d) => d.restateMode)
  const [styleBusy, setStyleBusy] = useState(false)
  const [leanBusy, setLeanBusy] = useState(false)
  const project = useCowork((st) => st.live.project)
  const mode = useCowork((st) => st.mode)
  const editable = !!api && mode === 'live' && !!project
  const [showOld, setShowOld] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const idI = useId()
  const idM = useId()

  const active = useMemo(
    () =>
      memory
        .filter((e) => e.status !== 'superseded')
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [memory]
  )
  const old = useMemo(() => memory.filter((e) => e.status === 'superseded').sort((a, b) => b.updatedAt - a.updatedAt), [memory])
  const [skills, setSkills] = useState<LearnedSkill[]>([])
  // Solo las habilidades nuevas piden un vistazo (al confirmarlas pasan a todos tus proyectos); las notas de la
  // memoria valen desde que se anotan y se mantienen solas, como en Claude Projects.
  const toReview = skills.filter((x) => x.provisional).length
  const idS = useId()

  async function call(fn: () => Promise<unknown>): Promise<boolean> {
    setError(null)
    setNotice(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    }
  }

  const pid = project?.id ?? ''

  // Las habilidades aprendidas viven en archivos: se leen al abrir y cada vez que cambia la memoria (una tarea que
  // termina deja a la vez su resumen y, si la hay, su habilidad nueva).
  useEffect(() => {
    if (!api || mode !== 'live' || !pid || !api.learnedSkills) return setSkills([])
    let alive = true
    api.learnedSkills(pid).then(
      (list) => alive && setSkills(list),
      () => alive && setSkills([])
    )
    return () => {
      alive = false
    }
  }, [pid, mode, memory])

  async function skillCall(fn: () => Promise<unknown>): Promise<boolean> {
    const ok = await call(fn)
    if (ok && api?.learnedSkills) setSkills(await api.learnedSkills(pid).catch(() => skills))
    return ok
  }

  return (
    <div className={v.scroll}>
      <p className={s.intro}>
        {t('Lo que el equipo debe recordar en este proyecto. El coordinador y los agentes lo leen en cada encargo, también después de limpiar el chat o reiniciar. Se guarda y se mantiene solo: no tienes que confirmar nada. Los agentes anotan, corrigen y quitan lo suyo; lo que escribes o corriges tú queda')} <b>{t('fijado')}</b> {t('y ningún agente lo cambia. Puedes corregir o borrar cualquier nota cuando quieras.')}
      </p>

      <section className={v.section} aria-labelledby={idI}>
        <h3 className={u.sectionLabel} id={idI}>
          {t('Instrucciones para los agentes')}
        </h3>
        <Instructions text={instructions} editable={editable} onSave={(t) => call(() => api!.setInstructions(pid, t))} />
        <button
          type="button"
          role="switch"
          aria-checked={leanCode}
          className={s.leanRow}
          disabled={!editable || leanBusy}
          onClick={async () => {
            setLeanBusy(true)
            await call(() => api!.setLeanCode(pid, !leanCode))
            setLeanBusy(false)
          }}
        >
          <span className={s.leanText}>
            <span className={s.leanLabel}>{t('Código escueto (Ponytail)')}</span>
            <span className={s.leanHint}>
              {leanBusy && !leanCode
                ? t('Descargando las reglas de Ponytail…')
                : t('Los agentes escriben el código mínimo que resuelve la tarea, sin extras que nadie pidió, y el verificador señala lo que sobra. No recorta pruebas ni verificación.')}
            </span>
          </span>
          <span className={cx(u.switch, leanCode && u.switchOn)} aria-hidden="true" />
        </button>
        {(
          [
            { on: adhdMode, label: t('Respuestas para TDAH'), hint: t('Las respuestas empiezan por lo que puedes hacer ya, con pasos numerados y sin rodeos. Escribe «stop adhd mode» en un chat para quitarlas solo ahí.'), set: (v: boolean) => api!.setAdhdMode(pid, v) },
            { on: restateMode, label: t('Repetir lo que entendí'), hint: t('Si tu petición es larga o ambigua, la respuesta empieza con «Entendí: …» con sus palabras, para que corrijas a tiempo. Para quitarlo en todos los proyectos: Ajustes → Agentes.'), set: (v: boolean) => api!.setRestateMode(pid, v) }
          ] as const
        ).map((o) => (
          <button
            key={o.label}
            type="button"
            role="switch"
            aria-checked={o.on}
            className={s.leanRow}
            disabled={!editable || styleBusy}
            onClick={async () => {
              setStyleBusy(true)
              await call(() => o.set(!o.on))
              setStyleBusy(false)
            }}
          >
            <span className={s.leanText}>
              <span className={s.leanLabel}>{o.label}</span>
              <span className={s.leanHint}>{o.hint}</span>
            </span>
            <span className={cx(u.switch, o.on && u.switchOn)} aria-hidden="true" />
          </button>
        ))}
      </section>

      {editable && <ProjectMapSection projectId={pid} />}
      {editable && <ObsidianSection projectId={pid} />}

      <section className={v.section} aria-labelledby={idM}>
        <h3 className={u.sectionLabel} id={idM}>
          {t('Memoria')} <span className={u.count}>{active.length}</span>
          {toReview > 0 && <span className={s.review}>{toReview} {t('por revisar')}</span>}
        </h3>

        {editable && <AddForm onAdd={(kind, text) => call(() => api!.addMemory(pid, { kind, text }))} />}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={s.notice} role="status">
            {notice}
          </p>
        )}

        {active.length === 0 ? (
          <div className={u.empty}>
            <EmptyArt id="memoria" />
            <span className={u.emptyTitle}>{t('La memoria está vacía')}</span>
            <span className={u.emptyText}>
              {mode === 'demo'
                ? t('En la demo no hay memoria: aparece con los agentes reales.')
                : t('Se llena sola: el coordinador anota lo que decides o prefieres en tus mensajes y los agentes lo que descubren («Para la memoria»). También puedes añadirlo tú o escribir «/recuerda …» en el chat.')}
            </span>
          </div>
        ) : (
          <ul className={s.list} data-reflow="">
            {active.map((e) => (
              <Entry
                key={e.id}
                e={e}
                editable={editable}
                onUpdate={(patch) => call(() => api!.updateMemory(pid, e.id, patch))}
                onDelete={(forever) => call(() => api!.deleteMemory(pid, e.id, forever))}
                onAnswer={
                  api?.answerMemory
                    ? async (text) => {
                        const ok = await call(() => api!.answerMemory!(pid, e.id, text))
                        if (ok) setNotice(t('Respuesta enviada al coordinador: la verás en el chat. El pendiente {id} queda resuelto.', { id: e.id }))
                        return ok
                      }
                    : undefined
                }
              />
            ))}
          </ul>
        )}

        {old.length > 0 && (
          <button type="button" className={s.toggleOld} onClick={() => setShowOld((x) => !x)} aria-expanded={showOld}>
            {showOld ? t('Ocultar lo sustituido ({n})', { n: old.length }) : t('Ver lo sustituido ({n})', { n: old.length })}
          </button>
        )}
        {showOld && (
          <ul className={cx(s.list, s.oldList)}>
            {old.map((e) => (
              <Entry
                key={e.id}
                e={e}
                editable={editable}
                onUpdate={(patch) => call(() => api!.updateMemory(pid, e.id, patch))}
                onDelete={(forever) => call(() => api!.deleteMemory(pid, e.id, forever))}
              />
            ))}
          </ul>
        )}
      </section>

      {skills.length > 0 && (
        <section className={v.section} aria-labelledby={idS}>
          <h3 className={u.sectionLabel} id={idS}>
            {t('Habilidades aprendidas')} <span className={u.count}>{skills.length}</span>
          </h3>
          <p className={s.intro}>
            {t('Procedimientos que escribieron los agentes al terminar una tarea. Mientras son provisionales solo los ven los agentes de este proyecto; al confirmarlos, los de todos tus proyectos.')}
          </p>
          <ul className={s.list}>
            {skills.map((sk) => (
              <SkillEntry
                key={sk.name}
                sk={sk}
                editable={editable}
                onConfirm={() => skillCall(() => api!.confirmLearnedSkill(sk.name))}
                onDelete={() => skillCall(() => api!.removeLearnedSkill(sk.name))}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function SkillEntry({ sk, editable, onConfirm, onDelete }: { sk: LearnedSkill; editable: boolean; onConfirm: () => Promise<boolean>; onDelete: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <li className={cx(s.entry, s.skillEntry)} style={{ '--tone': 'var(--live)' } as CSSProperties}>
      <div className={s.entryMain}>
        <span className={s.kind}>
          <BookOpen size={11} aria-hidden="true" /> {sk.name}
        </span>
        <span className={s.text}>{sk.description}</span>
        <span className={s.meta}>
          <span className={cx(s.status, sk.provisional ? s.statusProv : s.statusOk)}>{sk.provisional ? t('Provisional') : t('Confirmada')}</span>
          <span>{sk.origin}</span>
          {sk.updatedAt > 0 && <span>{day(sk.updatedAt)}</span>}
        </span>
        <button type="button" className={s.skillToggle} aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          <ChevronDown size={13} aria-hidden="true" className={cx(s.chev, open && s.chevOpen)} />
          {open ? t('Ocultar los pasos') : t('Ver los pasos')}
        </button>
        {open && <MarkdownView text={sk.text || t('(sin texto)')} className={s.skillText} />}
      </div>
      {editable && (
        <div className={s.actions}>
          {sk.provisional && (
            <button type="button" className={cx(s.act, s.actOk)} title={t('Confirmar (la verán todos tus proyectos)')} aria-label={t('Confirmar')} onClick={() => void onConfirm()}>
              <Check size={15} />
            </button>
          )}
          <button
            type="button"
            className={cx(s.act, confirmDelete && s.actDanger)}
            title={confirmDelete ? t('Pulsa otra vez para borrarla') : t('Borrar')}
            aria-label={confirmDelete ? t('Confirmar borrado') : t('Borrar')}
            onBlur={() => setConfirmDelete(false)}
            onClick={() => {
              if (!confirmDelete) setConfirmDelete(true)
              else void onDelete()
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </li>
  )
}

function Instructions({ text, editable, onSave }: { text: string; editable: boolean; onSave: (t: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (draft !== null) {
    return (
      <form
        className={s.instrForm}
        onSubmit={(e) => {
          e.preventDefault()
          setBusy(true)
          void onSave(draft).then((ok) => {
            setBusy(false)
            if (ok) setDraft(null)
          })
        }}
      >
        <textarea
          className={s.textarea}
          value={draft}
          autoFocus
          rows={6}
          maxLength={8000}
          placeholder={t('Por ejemplo:\n- Todo en TypeScript.\n- Antes de terminar, ejecuta npm test.\n- No toques la carpeta legacy/.')}
          aria-label={t('Instrucciones para los agentes')}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setDraft(null)
            }
          }}
        />
        <div className={s.formRow}>
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setDraft(null)}>
            {t('Cancelar')}
          </button>
          <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy}>
            {t('Guardar')}
          </button>
        </div>
      </form>
    )
  }
  return (
    <div className={s.instr}>
      {text.trim() ? (
        <MarkdownView text={text} className={s.instrText} />
      ) : (
        <p className={s.instrEmpty}>{t('Sin instrucciones. Añade normas que todos los agentes deban seguir siempre en este proyecto: cómo probar, estilo, qué no tocar…')}</p>
      )}
      {editable && (
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setDraft(text)}>
          <Pencil size={13} aria-hidden="true" />
          {text.trim() ? t('Editar') : t('Escribir instrucciones')}
        </button>
      )}
    </div>
  )
}

function KindSelect({ value, onChange, label }: { value: MemoryKind; onChange: (k: MemoryKind) => void; label: string }) {
  return (
    <select className={s.select} value={value} aria-label={label} onChange={(e) => onChange(e.target.value as MemoryKind)}>
      {KINDS.map((k) => (
        <option key={k} value={k}>
          {MEMORY_KIND_LABEL[k]}
        </option>
      ))}
    </select>
  )
}

function AddForm({ onAdd }: { onAdd: (kind: MemoryKind, text: string) => Promise<boolean> }) {
  const [kind, setKind] = useState<MemoryKind>('decision')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  function submit(e: FormEvent): void {
    e.preventDefault()
    if (text.trim().length < 3) return
    setBusy(true)
    void onAdd(kind, text.trim()).then((ok) => {
      setBusy(false)
      if (ok) setText('')
    })
  }
  return (
    <form className={s.add} onSubmit={submit}>
      <KindSelect value={kind} onChange={setKind} label={t('Tipo de la nueva entrada')} />
      <input
        className={s.input}
        value={text}
        maxLength={400}
        placeholder={t('Añadir a la memoria…')}
        aria-label={t('Texto de la nueva entrada')}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || text.trim().length < 3}>
        {t('Añadir')}
      </button>
    </form>
  )
}

function Entry({
  e,
  editable,
  onUpdate,
  onDelete,
  onAnswer
}: {
  e: MemoryEntry
  editable: boolean
  onUpdate: (patch: { text?: string; kind?: MemoryKind; status?: MemoryEntry['status'] }) => Promise<boolean>
  /** Con `forever`: «No volver a recordarlo» (los agentes no podrán volver a anotarla). */
  onDelete: (forever?: boolean) => Promise<boolean>
  /** «Responder» en un pendiente (sin él, el servidor aún no lo sabe hacer). */
  onAnswer?: (text: string) => Promise<boolean>
}) {
  const [edit, setEdit] = useState<{ text: string; kind: MemoryKind } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmForget, setConfirmForget] = useState(false)
  const [reply, setReply] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const old = e.status === 'superseded'
  const canAnswer = editable && !old && e.kind === 'pending' && !!onAnswer

  function send(): void {
    const text = reply?.trim() ?? ''
    if (!text || sending || !onAnswer) return
    setSending(true)
    void onAnswer(text).then((ok) => {
      setSending(false)
      if (ok) setReply(null)
    })
  }

  if (edit) {
    return (
      <li className={s.entry}>
        <form
          className={s.editForm}
          onSubmit={(ev) => {
            ev.preventDefault()
            void onUpdate({ text: edit.text, kind: edit.kind }).then((ok) => ok && setEdit(null))
          }}
        >
          <KindSelect value={edit.kind} onChange={(kind) => setEdit({ ...edit, kind })} label={t('Tipo')} />
          <input
            className={s.input}
            value={edit.text}
            autoFocus
            maxLength={400}
            aria-label={t('Texto de la entrada')}
            onChange={(ev) => setEdit({ ...edit, text: ev.target.value })}
            onKeyDown={(ev) => {
              if (ev.key === 'Escape') {
                ev.preventDefault()
                setEdit(null)
              }
            }}
          />
          <button type="submit" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Guardar')} title={t('Guardar')}>
            <Check size={15} />
          </button>
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Cancelar')} title={t('Cancelar')} onClick={() => setEdit(null)}>
            <X size={15} />
          </button>
        </form>
      </li>
    )
  }

  return (
    <li className={cx(s.entry, old && s.entryOld)} style={{ '--tone': KIND_TONE[e.kind] } as CSSProperties}>
      <div className={s.entryMain}>
        <span className={s.kind}>{MEMORY_KIND_LABEL[e.kind]}</span>
        <span className={s.text}>{e.text}</span>
        <span className={s.meta}>
          {(e.status !== 'provisional' || e.by === 'user') && (
            <span className={cx(s.status, e.status !== 'superseded' && s.statusOk)}>
              {e.status !== 'superseded' ? t('Fijado') : e.answeredAt ? t('Respondido') : (e.supersededBy ? t('Sustituido por {id}', { id: e.supersededBy }) : t('Sustituido'))}
            </span>
          )}
          <span>{source(e)}</span>
          <span>{day(e.createdAt)}</span>
          <span className={s.id}>{e.id}</span>
        </span>
        {old && e.answer && <span className={s.answer}>{t('Tu respuesta: {text}', { text: e.answer })}</span>}
      </div>
      {editable && (
        <div className={s.side}>
          <div className={s.actions}>
            {e.status === 'provisional' && e.by !== 'user' && (
              <button type="button" className={s.act} title={t('Fijar: los agentes ya no podrán cambiarla ni quitarla')} aria-label={t('Fijar')} onClick={() => void onUpdate({ status: 'confirmed' })}>
                <Pin size={14} />
              </button>
            )}
            {!old && (
              <button type="button" className={s.act} title={t('Editar')} aria-label={t('Editar')} onClick={() => setEdit({ text: e.text, kind: e.kind })}>
                <Pencil size={14} />
              </button>
            )}
            {old ? (
              <button type="button" className={s.act} title={t('Volver a usarla')} aria-label={t('Volver a usarla')} onClick={() => void onUpdate({ status: 'provisional' })}>
                <RotateCcw size={14} />
              </button>
            ) : (
              <button
                type="button"
                className={s.act}
                title={t('Ya no vale (pasa a «sustituido»: los agentes dejan de verla)')}
                aria-label={t('Marcar como sustituida')}
                onClick={() => void onUpdate({ status: 'superseded' })}
              >
                <Archive size={14} />
              </button>
            )}
            <button
              type="button"
              className={cx(s.act, confirmDelete && s.actDanger)}
              title={confirmDelete ? t('Pulsa otra vez para borrarla') : t('Borrar')}
              aria-label={confirmDelete ? t('Confirmar borrado') : t('Borrar')}
              onBlur={() => setConfirmDelete(false)}
              onClick={() => {
                if (!confirmDelete) setConfirmDelete(true)
                else void onDelete()
              }}
            >
              <Trash2 size={14} />
            </button>
            <button
              type="button"
              className={cx(s.act, confirmForget && s.actDanger)}
              title={confirmForget ? t('Pulsa otra vez: se borra y los agentes no podrán volver a anotarlo') : t('No volver a recordarlo')}
              aria-label={confirmForget ? t('Confirmar: no volver a recordarlo') : t('No volver a recordarlo')}
              onBlur={() => setConfirmForget(false)}
              onClick={() => {
                if (!confirmForget) setConfirmForget(true)
                else void onDelete(true)
              }}
            >
              <EyeOff size={14} />
            </button>
          </div>
          {canAnswer && reply === null && (
            <button type="button" className={cx(u.btn, u.btnSm, s.replyBtn)} onClick={() => setReply('')} title={t('Contesta aquí: tu respuesta va al coordinador y el pendiente queda resuelto')}>
              <Reply size={13} aria-hidden="true" />
              {t('Responder')}
            </button>
          )}
        </div>
      )}
      {canAnswer && reply !== null && (
        <form
          className={s.replyBox}
          onSubmit={(ev) => {
            ev.preventDefault()
            send()
          }}
        >
          <textarea
            className={s.replyInput}
            value={reply}
            autoFocus
            rows={3}
            maxLength={20000}
            placeholder={t('Tu respuesta… (Intro envía, Mayús+Intro salto de línea)')}
            aria-label={t('Respuesta al pendiente {id}', { id: e.id })}
            onChange={(ev) => setReply(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Escape') {
                ev.preventDefault()
                setReply(null)
              } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing) {
                ev.preventDefault()
                send()
              }
            }}
          />
          <div className={s.formRow}>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setReply(null)}>
              {t('Cancelar')}
            </button>
            <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={sending || !reply.trim()}>
              <Send size={13} aria-hidden="true" />
              {sending ? t('Enviando…') : t('Enviar')}
            </button>
          </div>
        </form>
      )}
    </li>
  )
}
