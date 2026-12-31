import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Copy, KeyRound, LayoutTemplate, LoaderCircle, Pencil, Play, Plus, Target, Trash2, Users, Webhook } from 'lucide-react'
import type { AppTriggerOption, Routine, RoutineInput, RoutineRun, RoutineTrigger, RoutineTriggerType, RoutineWebhookInfo } from '@shared/types'
import { dateOf, normalizeDate, dayName, dayShort, describeTrigger, describeWhen, GOAL_EVERY_HOURS, MAX_INTERVAL_HOURS, MAX_ROUTINE_NAME, MAX_ROUTINE_REQUEST, WEEK_ORDER } from '@shared/routines'
import { fillHere, readyTeams } from '@shared/readyTeams'
import { useCowork, useData } from '@/store/cowork'
import { api } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { cx, errorText } from '../common/util'
import { EmptyArt } from '../common/EmptyArt'
import { RoutinesCalendar } from './RoutinesCalendar'
import u from '../common/ui.module.css'
import { PlantillasRutinas } from './PlantillasRutinas'
import { plantillasRutinas } from './rutinasListas'
import { shake } from '@/lib/shake'
import v from './Views.module.css'
import s from './RoutinesView.module.css'
import { locale, t } from '@/lib/i18n'

const TYPE_LABEL: Record<RoutineTriggerType, string> = {
  daily: t('Cada día a una hora'),
  weekly: t('Unos días de la semana'),
  interval: t('Cada N horas'),
  once: t('Una sola vez (un día a una hora)'),
  webhook: t('Al llegar un webhook'),
  folder: t('Al cambiar archivos de una carpeta'),
  app: t('Cuando pase algo en una app conectada')
}
const TYPES: RoutineTriggerType[] = ['daily', 'weekly', 'interval', 'once', 'webhook', 'folder', ...(api?.appTriggerApps ? (['app'] as const) : [])]

const STATUS_LABEL: Record<RoutineRun['status'], string> = {
  running: t('En marcha'),
  waiting: t('Esperando tu visto bueno'),
  ok: t('Hecha'),
  failed: t('Falló'),
  skipped: t('Saltada'),
  interrupted: t('Interrumpida')
}

const REASON_LABEL: Record<RoutineRun['reason'], string> = {
  schedule: t('a su hora'),
  catchup: t('hora perdida'),
  webhook: 'webhook',
  folder: t('cambios en la carpeta'),
  app: t('aviso de una app'),
  manual: t('a mano')
}

function when(ts: number): string {
  return new Date(ts).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Pestaña Rutinas: peticiones que se lanzan solas (a una hora, por webhook o al cambiar archivos) y su historial. */
export function RoutinesView({ plantilla }: { plantilla?: string } = {}) {
  const routines = useData((d) => d.routines)
  const project = useCowork((st) => st.live.project)
  const mode = useCowork((st) => st.mode)
  const editable = !!api && mode === 'live' && !!project
  const [creating, setCreating] = useState(!!plantilla)
  const [seed, setSeed] = useState<RoutineSeed | undefined>(() => (plantilla ? seedOf(plantilla) : undefined))
  const [showTemplates, setShowTemplates] = useState(false)
  const [showTeams, setShowTeams] = useState(false)
  const [calendar, setCalendar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const idL = useId()
  const pid = project?.id ?? ''

  async function call<T>(fn: () => Promise<T>): Promise<T | null> {
    setError(null)
    try {
      return await fn()
    } catch (e) {
      setError(errorText(e))
      return null
    }
  }

  return (
    <div className={v.scroll}>
      <p className={s.intro}>
        {t('Peticiones que se envían solas al chat de este proyecto, como si las escribieras tú: pasan por el plan, los agentes y la verificación. Se lanzan a una hora, al llegar un webhook o al cambiar archivos, mientras kywai esté abierto en el servidor. Nunca hay dos a la vez de la misma rutina. También puedes escribir')} <b>{t('/rutina cada día a las 9:00: …')}</b> {t('en el chat.')}
      </p>

      <section className={v.section} aria-labelledby={idL}>
        <h3 className={u.sectionLabel} id={idL}>
          {t('Rutinas')} <span className={u.count}>{routines.length}</span>
        </h3>

        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}

        {editable &&
          (creating ? (
            <RoutineForm
              seed={seed}
              onCancel={() => setCreating(false)}
              onSave={async (input) => {
                const ok = await call(() => api!.createRoutine(pid, input))
                if (ok) setCreating(false)
                return !!ok
              }}
            />
          ) : (
            <div className={s.newRow}>
              <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary, s.newBtn)} onClick={() => {
                  setSeed(undefined)
                  setCreating(true)
                }}
              >
                <Plus size={14} aria-hidden="true" />
                {t('Nueva rutina')}
              </button>
              <button
                type="button"
                className={cx(u.btn, u.btnSm, s.newBtn)}
                title={t('Un objetivo en el que el equipo sigue trabajando solo, por turnos, aunque no estés')}
                onClick={() => {
                  setSeed(GOAL_SEED())
                  setCreating(true)
                }}
              >
                <Target size={14} aria-hidden="true" />
                {t('Objetivo del equipo')}
              </button>
              <button type="button" className={cx(u.btn, u.btnSm, s.newBtn)} aria-expanded={showTeams} onClick={() => (setShowTeams((x) => !x), setShowTemplates(false))}>
                <Users size={14} aria-hidden="true" />
                {t('Equipos listos')}
              </button>
              {routines.length > 0 && (
                <button type="button" className={cx(u.btn, u.btnSm, s.newBtn)} aria-expanded={showTemplates} onClick={() => (setShowTemplates((x) => !x), setShowTeams(false))}>
                  <LayoutTemplate size={14} aria-hidden="true" />
                  {t('Plantillas')}
                </button>
              )}
            </div>
          ))}

        {editable && !creating && showTeams && (
          <ul className={s.teams} aria-label={t('Equipos listos')}>
            {readyTeams().map((team) => (
              <li key={team.id} className={s.team}>
                <span className={s.teamIcon} aria-hidden="true">
                  {team.icon}
                </span>
                <span className={s.teamText}>
                  <b>{team.name}</b>
                  <span>{team.about}</span>
                </span>
                <button
                  type="button"
                  className={cx(u.btn, u.btnSm)}
                  onClick={() => {
                    setSeed({ name: team.name, label: team.name, request: team.goal, trigger: { type: 'interval', hours: team.everyHours }, goal: true })
                    setShowTeams(false)
                    setCreating(true)
                  }}
                >
                  {t('Usar este equipo')}
                </button>
              </li>
            ))}
          </ul>
        )}

        {editable && !creating && (showTemplates || (routines.length === 0 && !showTeams)) && (
          <PlantillasRutinas
            onElegir={(id) => {
              setSeed(seedOf(id))
              setShowTemplates(false)
              setCreating(true)
            }}
          />
        )}

        {routines.length === 0 && !creating && !editable ? (
          <div className={u.empty}>
            <EmptyArt id="rutinas" />
            <span className={u.emptyTitle}>{t('Sin rutinas')}</span>
            <span className={u.emptyText}>
              {mode === 'demo'
                ? t('En la demo no hay rutinas: aparecen con los agentes reales.')
                : t('Abre o crea un proyecto para programar una rutina.')}
            </span>
          </div>
        ) : routines.length === 0 ? null : (
          <>
            <div className={s.viewSwitch} role="group" aria-label={t('Cómo ver las rutinas')}>
              <button type="button" className={cx(u.btn, u.btnSm, !calendar && u.btnPrimary)} aria-pressed={!calendar} onClick={() => setCalendar(false)}>
                {t('En lista')}
              </button>
              <button type="button" className={cx(u.btn, u.btnSm, calendar && u.btnPrimary)} aria-pressed={calendar} onClick={() => setCalendar(true)}>
                {t('En calendario')}
              </button>
            </div>
            {calendar ? (
              <RoutinesCalendar routines={routines} />
            ) : (
          <ul className={s.list}>
            {routines.map((r) => (
              <RoutineCard key={r.id} r={r} projectId={pid} editable={editable} call={call} />
            ))}
          </ul>
            )}
          </>
        )}
      </section>
    </div>
  )
}

type Call = <T>(fn: () => Promise<T>) => Promise<T | null>

function RoutineCard({ r, projectId, editable, call }: { r: Routine; projectId: string; editable: boolean; call: Call }) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showHook, setShowHook] = useState(false)
  const [running, setRunning] = useState(false)
  const [ran, setRan] = useState<string | null>(null)
  // La calcula el servidor (con su reloj y su zona horaria).
  const next = r.nextAt ?? null
  const last = r.runs[r.runs.length - 1]

  if (editing) {
    return (
      <li className={s.card}>
        <RoutineForm
          initial={r}
          onCancel={() => setEditing(false)}
          onSave={async (input) => {
            const ok = await call(() => api!.updateRoutine(projectId, r.id, input))
            if (ok) setEditing(false)
            return !!ok
          }}
        />
      </li>
    )
  }

  return (
    <li className={cx(s.card, !r.enabled && s.cardOff)}>
      <div className={s.head}>
        <div className={s.headText}>
          <span className={s.name}>{r.name}</span>
          <span className={s.trigger}>
            {r.goal ? t('Objetivo del equipo · ') : ''}
            {describeTrigger(r.trigger)}
            {r.askApproval ? t(' · con tu visto bueno') : ''}
            {r.allowMain ? t(' · puede publicar en la rama principal') : ''}
            {r.observe ? t(' · solo observa (cuenta lo que haría)') : ''}
            {!r.enabled && r.autoPausedAt ? t(' · se pausó sola: falló 3 veces seguidas') : ''}
            {!r.enabled && r.goalDoneAt ? t(' · cumplido el {when}', { when: when(r.goalDoneAt) }) : ''}
            {r.radar ? t(' · radar: {temas}', { temas: r.radar }) : ''}
            {r.onlyIfChanged ? t(' · solo si cambia la página') : ''}
            {r.onlyIfChanged && r.lastQuietCheckAt ? t(' (sin cambios al mirarla sin IA el {when})', { when: when(r.lastQuietCheckAt) }) : ''}
            {r.enabled ? (next ? t(' · próxima {when}', { when: describeWhen(next) }) : '') : r.trigger.type === 'once' && last ? t(' · ya se lanzó') : t(' · desactivada')}
          </span>
        </div>
        {editable && (
          <button
            type="button"
            role="switch"
            aria-checked={r.enabled}
            aria-label={r.enabled ? t('Desactivar la rutina') : t('Activar la rutina')}
            title={r.enabled ? t('Activa: pulsa para desactivarla') : t('Desactivada: pulsa para activarla')}
            className={s.switchBtn}
            onClick={() => void call(() => api!.updateRoutine(projectId, r.id, { enabled: !r.enabled }))}
          >
            <span className={cx(u.switch, r.enabled && u.switchOn)} aria-hidden="true" />
          </button>
        )}
      </div>

      <p className={s.request}>{r.request}</p>

      {last && (
        <p className={s.lastRun}>
          {t('Última:')} <StatusPill status={last.status} /> {when(last.at)} · {REASON_LABEL[last.reason]}
          {r.goal && last.summary ? <span className={s.summary}>{last.summary}</span> : null}
        </p>
      )}

      {editable && (
        <div className={s.actions}>
          <button
            type="button"
            className={cx(u.btn, u.btnSm)}
            disabled={running}
            onClick={() => {
              setRunning(true)
              setRan(null)
              void call(() => api!.runRoutineNow(projectId, r.id)).then((run) => {
                setRunning(false)
                if (run) setRan(run.status === 'skipped' ? t('Saltada: la anterior sigue en marcha') : run.status === 'failed' ? (run.note ?? t('No se pudo lanzar')) : t('Lanzada: mírala en el chat'))
              })
            }}
          >
            {running ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            {t('Ejecutar ahora')}
          </button>
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setEditing(true)}>
            <Pencil size={13} aria-hidden="true" />
            {t('Editar')}
          </button>
          {r.trigger.type === 'webhook' && (
            <button type="button" className={cx(u.btn, u.btnSm)} aria-expanded={showHook} onClick={() => setShowHook((x) => !x)}>
              <Webhook size={13} aria-hidden="true" />
              Webhook
            </button>
          )}
          <button
            type="button"
            className={cx(u.btn, u.btnSm, confirmDelete && u.btnDanger)}
            onBlur={() => setConfirmDelete(false)}
            onClick={() => {
              if (!confirmDelete) setConfirmDelete(true)
              else void call(() => api!.deleteRoutine(projectId, r.id))
            }}
          >
            <Trash2 size={13} aria-hidden="true" />
            {confirmDelete ? t('Pulsa otra vez para borrarla') : t('Borrar')}
          </button>
        </div>
      )}
      {ran && (
        <p className={s.ran} role="status">
          {ran}
        </p>
      )}

      {showHook && editable && <WebhookBox projectId={projectId} routineId={r.id} call={call} />}

      {r.runs.length > 0 && (
        <>
          <button type="button" className={s.historyToggle} aria-expanded={showHistory} onClick={() => setShowHistory((x) => !x)}>
            <ChevronDown size={14} className={cx(s.chev, showHistory && s.chevOpen)} aria-hidden="true" />
            {r.goal ? t('Turnos ({n})', { n: r.runs.length }) : t('Historial ({n})', { n: r.runs.length })}
          </button>
          {showHistory && (
            <ol className={s.history}>
              {[...r.runs].reverse().map((run, i) => (
                <li key={`${run.at}-${i}`} className={s.historyItem}>
                  <span className={s.historyHead}>
                    <StatusPill status={run.status} />
                    <span>{when(run.at)}</span>
                    <span className={s.muted}>{REASON_LABEL[run.reason]}</span>
                  </span>
                  {run.summary && <span className={s.summary}>{run.summary}</span>}
                  {run.note && <span className={s.note}>{run.note}</span>}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </li>
  )
}

function StatusPill({ status }: { status: RoutineRun['status'] }) {
  return <span className={cx(s.pill, s[`pill_${status}`])}>{STATUS_LABEL[status]}</span>
}

function WebhookBox({ projectId, routineId, call }: { projectId: string; routineId: string; call: Call }) {
  const [info, setInfo] = useState<RoutineWebhookInfo | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [confirmNew, setConfirmNew] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  // La dirección (con el secreto) se pide solo al abrir este recuadro: no viaja con el proyecto.
  useEffect(() => {
    let alive = true
    void call(() => api!.getRoutineWebhook(projectId, routineId)).then((x) => alive && x && setInfo(x))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, routineId])

  async function copy(text: string): Promise<void> {
    setCopyError(null)
    try {
      await copyText(text, t('No se pudo copiar: mantén pulsada la dirección y cópiala a mano'))
      setCopied(text)
      window.setTimeout(() => setCopied(null), 1600)
    } catch (e) {
      setCopyError(errorText(e))
    }
  }

  if (!info) {
    return (
      <div className={s.hook}>
        <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Cargando…')}
      </div>
    )
  }
  return (
    <div className={s.hook}>
      {!info.webAccess ? (
        <p className={s.warn}>
          {t('El acceso web está apagado: actívalo en ⚙ → Ajustes → «Acceso desde otros dispositivos…» para que este webhook reciba avisos.')}
        </p>
      ) : (
        <>
          <p className={s.hint}>
            {t('Envía un')} <b>POST</b> {t('a esta dirección (lleva el secreto: no la compartas). El cuerpo (por ejemplo, el evento de un PR de GitHub) se añade a la petición como datos externos, recortado. Solo llega desde tu red de Tailscale.')}
          </p>
          {info.urls.map((url) => (
            <div key={url} className={s.urlRow}>
              <input className={s.url} value={url} readOnly aria-label={t('Dirección del webhook')} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Copiar la dirección')} title={t('Copiar')} onClick={() => void copy(url)}>
                {copied === url ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          ))}
          <p className={s.hint}>
            {t('Para GitHub: usa la dirección sin el secreto (')}{info.bareUrls[0] ?? '…'}{t('), tipo de contenido')} <b>application/json</b> {t('y el secreto en «Secret» (se comprueba la firma). Otros servicios pueden mandarlo en la cabecera')} <b>X-Cowork-Secret</b>.
          </p>
          <div className={s.urlRow}>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void copy(info.bareUrls[0] ?? '')} disabled={!info.bareUrls[0]}>
              {copied === info.bareUrls[0] ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {t('Copiar sin secreto')}
            </button>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void copy(info.secret)}>
              {copied === info.secret ? <Check size={13} aria-hidden="true" /> : <KeyRound size={13} aria-hidden="true" />}
              {t('Copiar el secreto')}
            </button>
          </div>
        </>
      )}
      {copyError && (
        <p className={s.error} role="alert">
          {copyError}
        </p>
      )}
      <button
        type="button"
        className={cx(u.btn, u.btnSm, confirmNew && u.btnDanger, s.newSecret)}
        onBlur={() => setConfirmNew(false)}
        onClick={() => {
          if (!confirmNew) {
            setConfirmNew(true)
            return
          }
          setConfirmNew(false)
          void call(() => api!.getRoutineWebhook(projectId, routineId, true)).then((x) => x && setInfo(x))
        }}
      >
        <KeyRound size={13} aria-hidden="true" />
        {confirmNew ? t('Pulsa otra vez: la dirección anterior dejará de valer') : t('Cambiar el secreto')}
      </button>
    </div>
  )
}

function defaultTrigger(type: RoutineTriggerType, prev?: RoutineTrigger): RoutineTrigger {
  const time = prev && 'time' in prev ? prev.time : '09:00'
  switch (type) {
    case 'daily':
      return { type, time }
    case 'weekly':
      return { type, time, days: prev?.type === 'weekly' ? prev.days : [1, 2, 3, 4, 5] }
    case 'interval':
      return { type, hours: prev?.type === 'interval' ? prev.hours : 6 }
    case 'once':
      // Por defecto, mañana a la misma hora.
      return { type, time, date: prev?.type === 'once' ? prev.date : dateOf(Date.now() + 86_400_000) }
    case 'webhook':
      return { type }
    case 'folder':
      return { type, path: prev?.type === 'folder' ? prev.path : '' }
    case 'app':
      return prev?.type === 'app' ? prev : { type, app: '', slug: '', triggerId: '', label: '' }
  }
}

/** Elegir la app conectada y lo que tiene que pasar en ella (lo que ofrece Composio sin campos que rellenar). */
function AppTriggerPicker({ trigger, onChange }: { trigger: Extract<RoutineTrigger, { type: 'app' }>; onChange: (t: RoutineTrigger) => void }) {
  const [apps, setApps] = useState<string[] | null>(null)
  const [options, setOptions] = useState<AppTriggerOption[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const id = useId()
  useEffect(() => {
    void api?.appTriggerApps?.().then(setApps, (e) => setErr(errorText(e)))
  }, [])
  useEffect(() => {
    setOptions(null)
    if (!trigger.app) return
    let alive = true
    void api?.appTriggerOptions?.(trigger.app).then(
      (o) => alive && setOptions(o),
      (e) => alive && setErr(errorText(e))
    )
    return () => {
      alive = false
    }
  }, [trigger.app])
  if (apps && !apps.length) return <p className={s.hint}>{t('Aún no tienes apps conectadas: conéctalas en Ajustes → Conectores (Gmail, Calendar, GitHub…).')}</p>
  return (
    <>
      <label className={s.field} htmlFor={`${id}-app`}>
        <span className={s.label}>{t('App')}</span>
        <select id={`${id}-app`} className={s.input} value={trigger.app} onChange={(e) => onChange({ type: 'app', app: e.target.value, slug: '', triggerId: '', label: '' })}>
          <option value="">{apps ? t('Elige una app…') : t('Cargando…')}</option>
          {(apps ?? []).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </label>
      {trigger.app && (
        <label className={s.field} htmlFor={`${id}-ev`}>
          <span className={s.label}>{t('Qué tiene que pasar')}</span>
          <select
            id={`${id}-ev`}
            className={s.input}
            value={trigger.slug}
            onChange={(e) => {
              const o = options?.find((x) => x.slug === e.target.value)
              onChange({ ...trigger, slug: e.target.value, label: o?.name ?? e.target.value, triggerId: '' })
            }}
          >
            <option value="">{options ? (options.length ? t('Elige…') : t('Esta app no tiene avisos que se puedan usar todavía')) : t('Cargando…')}</option>
            {(options ?? []).map((o) => (
              <option key={o.slug} value={o.slug} title={o.description}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className={s.hint}>{t('Composio vigila la app y avisa a kywai; kywai lo recoge cada minuto y lanza la rutina con los datos del aviso (como mucho una vez por minuto, juntando los que lleguen seguidos).')}</p>
      {err && <p className={s.fieldError}>{err}</p>}
    </>
  )
}

/** Un ejemplo que rellena el formulario de una rutina nueva. */
type RoutineSeed = { name: string; label: string; request: string; trigger: RoutineTrigger; goal?: boolean; observe?: boolean; radar?: string }

/** «Objetivo del equipo» (v1.27.0): cada pocas horas, actuando (lo grande lo pregunta igual). */
const GOAL_SEED = (): RoutineSeed => ({ name: t('Objetivo del equipo'), label: t('Objetivo del equipo'), request: '', trigger: { type: 'interval', hours: GOAL_EVERY_HOURS }, goal: true })

/** La plantilla elegida, lista para el formulario (null: en blanco). Solo miran y cuentan: no necesitan «Primero observa». */
function seedOf(plantilla: string): RoutineSeed | undefined {
  const p = plantillasRutinas().find((x) => x.id === plantilla)
  return p && { name: p.nombre, label: p.nombre, request: p.peticion, trigger: p.cuando, observe: false, radar: p.radar }
}

function RoutineForm({ initial, seed, onSave, onCancel }: { initial?: Routine; seed?: RoutineSeed; onSave: (input: RoutineInput) => Promise<boolean>; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? seed?.name ?? '')
  const [request, setRequest] = useState(initial?.request ?? seed?.request ?? '')
  const [trigger, setTrigger] = useState<RoutineTrigger>(initial?.trigger ?? seed?.trigger ?? { type: 'daily', time: '09:00' })
  const [askApproval, setAskApproval] = useState(initial?.askApproval === true)
  const [allowMain, setAllowMain] = useState(initial?.allowMain === true)
  // Las rutinas nuevas empiezan observando (v1.21.8): tras 3 pasadas buenas, kywai propone que actúen.
  const [goal, setGoal] = useState(initial ? initial.goal === true : seed?.goal === true)
  const [observe, setObserve] = useState(initial ? initial.observe === true : (seed?.observe ?? seed?.goal !== true))
  const [watchUrl, setWatchUrl] = useState(initial?.onlyIfChanged ?? '')
  const [radar, setRadar] = useState(initial?.radar ?? seed?.radar ?? '')
  // Solo en las que nacieron como radar: vaciar los temas la dejaría sin nada que mirar.
  const hasRadar = !!(initial ? initial.radar : seed?.radar)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const [appErr, setAppErr] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const radarRef = useRef<HTMLInputElement>(null)
  const requestRef = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const badName = tried && !name.trim()
  const badRequest = tried && request.trim().length < 3
  const badRadar = tried && hasRadar && !radar.trim()
  // Un equipo listo trae «[escríbelo aquí]»: hay que cambiarlo por lo de cada uno antes de guardar.
  const unfilled = tried && request.includes(fillHere())

  function submit(e: FormEvent): void {
    e.preventDefault()
    // Antes no pasaba nada al guardar sin nombre o sin petición: ahora el campo se marca y dice qué falta.
    if (!name.trim() || request.trim().length < 3 || request.includes(fillHere())) {
      setTried(true)
      shake(!name.trim() ? nameRef.current : requestRef.current)
      return
    }
    if (hasRadar && !radar.trim()) {
      setTried(true)
      shake(radarRef.current)
      return
    }
    if (trigger.type === 'app' && !trigger.slug) {
      setTried(true)
      return
    }
    setBusy(true)
    // Una rutina de app nueva (o con otro aviso) activa antes su disparador en el portal.
    if (trigger.type === 'app' && !trigger.triggerId) {
      void (api?.createAppTrigger?.(trigger.slug) ?? Promise.reject(new Error(t('No disponible'))))
        .then((r) => {
          const ready: RoutineTrigger = { ...trigger, triggerId: r.id }
          setTrigger(ready)
          return onSave({ name: name.trim(), request: request.trim(), trigger: ready, askApproval, allowMain, observe, ...(goal || initial?.goal ? { goal } : {}), enabled: true, ...(initial?.onlyIfChanged ? { onlyIfChanged: '' } : {}), ...(hasRadar ? { radar: radar.trim() } : {}) })
        })
        .catch((e: unknown) => setAppErr(errorText(e)))
        .finally(() => setBusy(false))
      return
    }
    // Al reprogramar una de una sola vez (se desactiva sola al lanzarse), vuelve a quedar activa.
    const replanned = !!initial && trigger.type === 'once' && JSON.stringify(trigger) !== JSON.stringify(initial.trigger)
    const scheduled = trigger.type === 'daily' || trigger.type === 'weekly' || trigger.type === 'interval'
    void onSave({ name: name.trim(), request: request.trim(), trigger, askApproval, allowMain, observe, ...(goal || initial?.goal ? { goal } : {}), ...(initial?.onlyIfChanged || (scheduled && watchUrl.trim()) ? { onlyIfChanged: scheduled ? watchUrl.trim() : '' } : {}), ...(hasRadar ? { radar: radar.trim() } : {}), ...(!initial || replanned ? { enabled: true } : {}) }).then(() => setBusy(false))
  }

  return (
    <form className={s.form} onSubmit={submit}>
      <label className={s.field} htmlFor={`${id}-name`}>
        <span className={s.label}>{t('Nombre')}</span>
        <input
          id={`${id}-name`}
          ref={nameRef}
          className={s.input}
          aria-invalid={badName || undefined}
          aria-describedby={badName ? `${id}-name-err` : undefined}
          value={name}
          maxLength={MAX_ROUTINE_NAME}
          placeholder={t('Revisión de dependencias')}
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
        {badName && (
          <p className={s.fieldError} role="alert" id={`${id}-name-err`}>
            {t('Ponle un nombre para encontrarla luego.')}
          </p>
        )}
      </label>
      {hasRadar && (
        <label className={s.field} htmlFor={`${id}-radar`}>
          <span className={s.label}>{t('Temas (separados por comas)')}</span>
          <input
            id={`${id}-radar`}
            ref={radarRef}
            className={s.input}
            value={radar}
            maxLength={300}
            aria-invalid={badRadar || undefined}
            aria-describedby={badRadar ? `${id}-radar-err` : `${id}-radar-hint`}
            onChange={(e) => setRadar(e.target.value)}
          />
          {badRadar ? (
            <p className={s.fieldError} role="alert" id={`${id}-radar-err`}>
              {t('Escribe al menos un tema.')}
            </p>
          ) : (
            <span className={s.hint} id={`${id}-radar-hint`}>
              {t('Hasta cinco. De inteligencia artificial, kywai mira sin IA Hacker News, GitHub y los blogs de quienes la hacen, y si no hay nada nuevo no gasta cuota. De los demás temas, los agentes buscan las noticias en internet.')}
            </span>
          )}
        </label>
      )}
      <label className={s.field} htmlFor={`${id}-req`}>
        <span className={s.label}>{goal ? t('Objetivo (lo que el equipo tiene que conseguir)') : t('Petición (lo que se enviará al chat)')}</span>
        <textarea
          id={`${id}-req`}
          ref={requestRef}
          className={s.textarea}
          aria-invalid={badRequest || unfilled || undefined}
          aria-describedby={badRequest || unfilled ? `${id}-req-err` : undefined}
          value={request}
          rows={4}
          maxLength={MAX_ROUTINE_REQUEST}
          placeholder={goal ? t('Lanzar mi tienda online y conseguir las primeras 10 ventas.') : t('Revisa las dependencias del proyecto y dime cuáles tienen fallos de seguridad o versiones nuevas importantes.')}
          onChange={(e) => setRequest(e.target.value)}
        />
        {badRequest && (
          <p className={s.fieldError} role="alert" id={`${id}-req-err`}>
            {t('Escribe lo que tiene que pedir (al menos 3 letras).')}
          </p>
        )}
        {!badRequest && unfilled && (
          <p className={s.fieldError} role="alert" id={`${id}-req-err`}>
            {t('Cambia «{here}» por lo tuyo (tu campo, tu tienda o tu negocio).', { here: fillHere() })}
          </p>
        )}
      </label>
      <label className={s.field} htmlFor={`${id}-type`}>
        <span className={s.label}>{t('Cuándo se lanza')}</span>
        <select id={`${id}-type`} className={s.input} value={trigger.type} onChange={(e) => setTrigger(defaultTrigger(e.target.value as RoutineTriggerType, trigger))}>
          {TYPES.map((trigger) => (
            <option key={trigger} value={trigger}>
              {TYPE_LABEL[trigger]}
            </option>
          ))}
        </select>
      </label>

      {trigger.type === 'weekly' && (
        <div className={s.field} role="group" aria-label={t('Días de la semana')}>
          <span className={s.label}>{t('Días')}</span>
          <div className={s.days}>
            {WEEK_ORDER.map((d) => {
              const on = trigger.days.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  className={cx(s.day, on && s.dayOn)}
                  aria-pressed={on}
                  aria-label={dayName(d)}
                  title={dayName(d)}
                  onClick={() => setTrigger({ ...trigger, days: on ? trigger.days.filter((x) => x !== d) : [...trigger.days, d].sort() })}
                >
                  {dayShort(d)}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {trigger.type === 'once' && (
        <label className={s.field} htmlFor={`${id}-date`}>
          <span className={s.label}>{t('Día')}</span>
          <input id={`${id}-date`} type="date" className={cx(s.input, s.short)} value={trigger.date} min={dateOf(Date.now())} required onChange={(e) => setTrigger({ ...trigger, date: e.target.value })} />
        </label>
      )}
      {(trigger.type === 'daily' || trigger.type === 'weekly' || trigger.type === 'once') && (
        <label className={s.field} htmlFor={`${id}-time`}>
          <span className={s.label}>{t('Hora (la del servidor)')}</span>
          <input id={`${id}-time`} type="time" className={cx(s.input, s.short)} value={trigger.time} required onChange={(e) => setTrigger({ ...trigger, time: e.target.value })} />
        </label>
      )}
      {trigger.type === 'interval' && (
        <label className={s.field} htmlFor={`${id}-hours`}>
          <span className={s.label}>{t('Cada cuántas horas')}</span>
          <input
            id={`${id}-hours`}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_INTERVAL_HOURS}
            className={cx(s.input, s.short)}
            value={trigger.hours}
            onChange={(e) => setTrigger({ ...trigger, hours: Math.round(Number(e.target.value)) || 1 })}
          />
        </label>
      )}
      {trigger.type === 'webhook' && (
        <p className={s.hint}>{t('Al guardarla tendrá su propia dirección con un secreto (botón «Webhook»). El cuerpo que llegue se añade a la petición como datos.')}</p>
      )}
      {trigger.type === 'folder' && (
        <label className={s.field} htmlFor={`${id}-folder`}>
          <span className={s.label}>{t('Carpeta (dentro de la del proyecto; vacío = toda)')}</span>
          <input
            id={`${id}-folder`}
            className={s.input}
            value={trigger.path}
            placeholder="entrada/"
            onChange={(e) => setTrigger({ ...trigger, path: e.target.value })}
          />
          <span className={s.hint}>{t('Se lanza cuando cambian archivos y llevan un minuto quietos (no mientras el equipo trabaja en el proyecto); como mucho una vez cada 5 minutos.')}</span>
        </label>
      )}
      {trigger.type === 'app' && <AppTriggerPicker trigger={trigger} onChange={setTrigger} />}
      {(trigger.type === 'daily' || trigger.type === 'weekly' || trigger.type === 'interval') && (
        <label className={s.field} htmlFor={`${id}-watch`}>
          <span className={s.label}>{t('Solo si cambia esta página (opcional)')}</span>
          <input id={`${id}-watch`} className={s.input} type="url" inputMode="url" value={watchUrl} placeholder="https://tienda.com/producto" onChange={(e) => setWatchUrl(e.target.value)} />
          <span className={s.hint}>{t('Vigía barato: a su hora kywai lee la página sin IA y solo despierta a un agente si cambió desde la vez anterior. No gasta nada mientras siga igual.')}</span>
        </label>
      )}
      {appErr && (
        <p className={s.fieldError} role="alert">
          {appErr}
        </p>
      )}
      <p className={s.hint}>{describeTriggerSafe(trigger)}</p>
      <label className={s.check}>
        <input type="checkbox" checked={goal} onChange={(e) => setGoal(e.target.checked)} />
        <span>{t('Objetivo del equipo: en cada turno Hermes recuerda lo hecho, da el siguiente paso, te pide el visto bueno para lo grande (gastar, publicar, enviar fuera) y se para solo al cumplirlo')}</span>
      </label>
      <label className={s.check}>
        <input type="checkbox" checked={askApproval} onChange={(e) => setAskApproval(e.target.checked)} />
        <span>{t('Pedir mi visto bueno a su plan antes de empezar (si no, la rutina sigue sola aunque no estés)')}</span>
      </label>
      <label className={s.check}>
        <input type="checkbox" checked={observe} onChange={(e) => setObserve(e.target.checked)} />
        <span>{t('Primero observa: cuenta lo que haría sin hacerlo. Tras 3 pasadas buenas te propongo que actúe')}</span>
      </label>
      <label className={s.check}>
        <input type="checkbox" checked={allowMain} onChange={(e) => setAllowMain(e.target.checked)} />
        <span>{t('Puede publicar en la rama principal (push a main o master, etiquetas y versiones). Si no, deja sus cambios en una rama con su PR')}</span>
      </label>
      <div className={s.formRow}>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={onCancel}>
          {t('Cancelar')}
        </button>
        <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy}>
          {initial ? t('Guardar') : t('Crear rutina')}
        </button>
      </div>
    </form>
  )
}

function describeTriggerSafe(trigger: RoutineTrigger): string {
  if (trigger.type === 'weekly' && !trigger.days.length) return t('Elige al menos un día.')
  if (trigger.type === 'once' && !normalizeDate(trigger.date)) return t('Elige el día.')
  if (trigger.type === 'app' && !trigger.slug) return t('Elige la app y lo que tiene que pasar en ella.')
  return `${describeTrigger(trigger)}.`
}
