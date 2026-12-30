import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Bell, CalendarClock, CheckCircle2, CircleAlert, X } from 'lucide-react'
import type { DayBrief as Brief } from '@shared/types'
import { avisosPendientes } from '@shared/inbox'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { useInboxAlert } from '@/lib/inboxAlert'
import { MascotSticker } from '../common/MascotSticker'
import { locale, t } from '@/lib/i18n'
import s from './DayBrief.module.css'

/** Dónde se apunta la última vez que tuviste kywai abierto (solo en este dispositivo). */
const SEEN_KEY = 'kywai.dayBrief.lastSeen'
/** Tras cuánto tiempo sin abrir kywai vuelve a salir la tarjeta (aunque sea el mismo día). */
export const AWAY_MS = 3 * 60 * 60 * 1000

function readSeen(): number {
  try {
    const n = Number(localStorage.getItem(SEEN_KEY))
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

function writeSeen(ts: number): void {
  try {
    localStorage.setItem(SEEN_KEY, String(ts))
  } catch {
    /* sin almacenamiento: la tarjeta sale cada vez que abres */
  }
}

/** ¿Sale la tarjeta? La primera vez no (la bienvenida ya tiene lo suyo); luego, al cambiar de día o tras 3 h fuera. */
export function shouldShowBrief(lastSeen: number, now: number): boolean {
  if (!lastSeen || lastSeen >= now) return false
  return new Date(lastSeen).toDateString() !== new Date(now).toDateString() || now - lastSeen >= AWAY_MS
}

/** «Buenos días», «Buenas tardes» o «Buenas noches» según la hora local. */
export function greeting(now: number): string {
  const h = new Date(now).getHours()
  return h >= 5 && h < 13 ? t('Buenos días') : h >= 13 && h < 20 ? t('Buenas tardes') : t('Buenas noches')
}

const clock = (ts: number): string => new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

/**
 * «Tu día» (idea de Herald OS): al abrir kywai después de un rato, una tarjeta encima del chat con lo que espera tu sí,
 * las rutinas que se lanzan hoy, lo que terminaron los agentes mientras no estabas y un botón para seguir donde lo
 * dejaste. Se cierra con la X y no vuelve hasta la próxima vez que vuelvas.
 */
export function DayBrief() {
  const mode = useCowork((st) => st.mode)
  const project = useCowork((st) => st.live.project)
  const inbox = useCowork((st) => st.inbox)
  const waiting = useMemo(() => avisosPendientes(inbox), [inbox])
  const [brief, setBrief] = useState<Brief | null>(null)
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (mode !== 'live' || !api?.getDayBrief) return
    const prev = readSeen()
    const now = Date.now()
    writeSeen(now)
    // Mientras está abierta se va apuntando: «mientras no estabas» cuenta desde la última vez que la miraste.
    const keep = (): void => writeSeen(Date.now())
    const timer = window.setInterval(keep, 60_000)
    window.addEventListener('beforeunload', keep)
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') keep()
    }
    document.addEventListener('visibilitychange', onHide)
    let alive = true
    if (shouldShowBrief(prev, now)) {
      api.getDayBrief(prev).then(
        (b) => {
          if (alive) setBrief(b)
        },
        () => undefined
      )
    }
    return () => {
      alive = false
      window.clearInterval(timer)
      window.removeEventListener('beforeunload', keep)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [mode])

  if (!brief || closed) return null
  const away = brief.doneOk + brief.doneFailed
  const resume = brief.resume && brief.resume.projectId !== project?.id ? brief.resume : null
  // Sin nada que contar no se enseña: un saludo vacío solo estorba.
  if (!waiting.length && !brief.routinesTotal && !away && !resume) return null

  async function open(projectId: string): Promise<void> {
    if (!api) return
    setError(null)
    try {
      if (projectId !== useCowork.getState().live.project?.id) useCowork.getState().loadProjectState(await api.loadProject(projectId))
      setClosed(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const date = new Date(brief.now).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <section className={s.card} aria-label={t('Tu día')}>
      <header className={s.head}>
        <MascotSticker mood="asoma" size={40} className={s.mascot} />
        <div className={s.headText}>
          <h2 className={s.title}>{greeting(brief.now)}</h2>
          <p className={s.date}>{date}</p>
        </div>
        <button type="button" className={s.close} onClick={() => setClosed(true)} aria-label={t('Cerrar «Tu día»')} title={t('Cerrar «Tu día»')}>
          <X size={15} aria-hidden="true" />
        </button>
      </header>

      <ul className={s.rows}>
        {waiting.length > 0 && (
          <li className={s.row}>
            <Bell size={15} className={s.iconWarn} aria-hidden="true" />
            <span className={s.rowText}>
              {waiting.length === 1 ? t('1 cosa espera tu sí') : t('{n} cosas esperan tu sí', { n: waiting.length })}
              <span className={s.sub}>{waiting[0].title}</span>
            </span>
            <button type="button" className={s.action} onClick={() => useInboxAlert.getState().requestOpen()}>
              {t('Ver')}
            </button>
          </li>
        )}

        {brief.routinesTotal > 0 && (
          <li className={s.row}>
            <CalendarClock size={15} className={s.icon} aria-hidden="true" />
            <span className={s.rowText}>
              {brief.routinesTotal === 1 ? t('Hoy se lanza 1 rutina') : t('Hoy se lanzan {n} rutinas', { n: brief.routinesTotal })}
              {brief.routines.map((r) => (
                <span key={`${r.projectId}:${r.name}:${r.at}`} className={s.sub}>
                  {clock(r.at)} · {r.name} <span className={s.project}>({r.projectName})</span>
                </span>
              ))}
            </span>
          </li>
        )}

        {away > 0 && (
          <li className={s.row}>
            {brief.doneFailed ? <CircleAlert size={15} className={s.iconWarn} aria-hidden="true" /> : <CheckCircle2 size={15} className={s.iconOk} aria-hidden="true" />}
            <span className={s.rowText}>
              {t('Mientras no estabas')}: {brief.doneOk === 1 ? t('1 tarea terminada') : t('{n} tareas terminadas', { n: brief.doneOk })}
              {brief.doneFailed > 0 && <> · {brief.doneFailed === 1 ? t('1 con fallo') : t('{n} con fallo', { n: brief.doneFailed })}</>}
              {brief.done.map((d) => (
                <button key={`${d.projectId}:${d.title}:${d.at}`} type="button" className={s.link} onClick={() => void open(d.projectId)}>
                  {d.ok ? '✓' : '✗'} {d.title} <span className={s.project}>({d.projectName})</span>
                </button>
              ))}
            </span>
          </li>
        )}

        {resume && (
          <li className={s.row}>
            <ArrowRight size={15} className={s.icon} aria-hidden="true" />
            <span className={s.rowText}>
              {t('Seguir donde lo dejaste')}
              <span className={s.sub}>
                {resume.projectName}
                {resume.chatTitle ? ` · ${resume.chatTitle}` : ''}
              </span>
            </span>
            <button type="button" className={s.action} onClick={() => void open(resume.projectId)}>
              {t('Seguir')}
            </button>
          </li>
        )}
      </ul>
      {error && <p className={s.error}>{error}</p>}
    </section>
  )
}
