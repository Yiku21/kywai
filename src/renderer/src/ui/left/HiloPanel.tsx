// Los hilos en el panel de la derecha (vistas 1 y 2 que eligió el equipo, 26 dic 2026, al estilo de Claude Projects): la
// lista de hilos de este chat agrupada por cómo va y, al pulsar uno, su conversación ahí mismo, con el chat principal
// a la izquierda. Así se ven a la vez lo que dice el orquestador y lo que hace cada hilo.
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronRight, GitPullRequest, Maximize2, Search } from 'lucide-react'
import type { ConversationSummary } from '@shared/types'
import { hiloSections, prNumber, type HiloGroup, type HiloNeed, type HiloSection } from '@shared/hilos'
import { hiloPaneUrl, isPaneMessage } from '@/lib/chatPane'
import { serverNow } from '@/lib/serverClock'
import { lang, t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { cx } from '../common/util'
import { Dot, HiloNow, HiloTeam, hiloStateLabel, openChat, useAgentName } from './HiloBar'
import { useWorkspace } from './workspaceStore'
import s from './HiloPanel.module.css'

const SECTION_LABEL: Record<HiloSection, () => string> = {
  te_espera: () => t('Esperando tu respuesta'),
  trabajando: () => t('Trabajando'),
  sin_actividad: () => t('Sin actividad')
}

/** Qué espera de ti, en una frase. */
export function needText(need: HiloNeed | undefined): string {
  if (!need) return t('Te necesita')
  switch (need.kind) {
    case 'pregunta':
      return need.text ?? t('Te hace una pregunta')
    case 'permiso':
      return need.text ? t('Pide permiso: {text}', { text: need.text }) : t('Pide permiso')
    case 'plan':
      return t('Un plan espera tu visto bueno')
    case 'clave':
      return t('Necesita una clave')
    case 'bloqueo':
      return need.text ?? t('Se bloqueó y te necesita')
  }
}

/** La línea de debajo del título: lo que más importa de ese hilo según cómo va. */
function useHiloLine(): (c: ConversationSummary, group: HiloGroup) => string {
  const name = useAgentName()
  return (c, group) => {
    const h = c.hilo!
    const team = h.team ?? []
    const names = [...new Set(team.map((m) => name(m.agentId)))].join(' · ')
    if (group === 'te_necesita') return needText(h.need)
    if (group === 'espera') {
      const n = h.waitsFor?.length ?? 0
      return n === 1 ? t('Empieza cuando acabe 1 hilo') : t('Empieza cuando acaben {n} hilos', { n })
    }
    if (group === 'trabajando') {
      const now = team.find((m) => m.working)
      if (now) return `${name(now.agentId)} · ${now.parts[0] ?? t('Trabajando')}`
      return names || t('Preparando el plan')
    }
    if (group === 'listo') return names ? t('Para revisar · {names}', { names }) : t('Terminó: queda por mirar')
    if (group === 'fallo') return h.notStarted ? t('No llegó a empezar: escríbele para lanzarlo') : t('No pudo terminar: escríbele para seguir')
    const when = h.resolvedAt ?? c.updatedAt
    return t('Resuelto el {date}', { date: new Date(when).toLocaleDateString(lang(), { day: 'numeric', month: 'short' }) })
  }
}

/** Cuándo fue, corto como en Claude («ahora», «5 min», «2 h», «3 d» o la fecha): la hora no aprieta el título. */
export function shortAgo(ts: number, now = serverNow()): string {
  const m = Math.floor((now - ts) / 60_000)
  if (m < 1) return t('ahora')
  if (m < 60) return t('{m} min', { m })
  const h = Math.floor(m / 60)
  if (h < 24) return t('{h} h', { h })
  const d = Math.floor(h / 24)
  if (d < 7) return t('{d} d', { d })
  return new Date(ts).toLocaleDateString(lang(), { day: 'numeric', month: 'short' })
}

/** Cuántos hilos de este chat esperan al usuario (para la pestaña «Hilos · 1 te espera»). */
export function hilosWaitingIn(list: ConversationSummary[], parentId: string | undefined): number {
  return list.filter((c) => c.hilo && c.hilo.parentId === parentId && !c.hilo.resolved && c.hilo.state === 'te_necesita').length
}

/** Vista 1: los hilos de este chat por grupos. Los abre quien coordina (27 dic 2026): no hay «+ Hilo». */
export function HilosList({ projectId, parentId, hilos, current }: { projectId: string; parentId?: string; hilos: ConversationSummary[]; current?: string }) {
  const showHilo = useWorkspace((w) => w.showHilo)
  const [folded, setFolded] = useState<Partial<Record<HiloSection, boolean>>>({})
  const [query, setQuery] = useState('')
  const line = useHiloLine()
  // La hora de cada fila («5 min») se pone al día sola cada minuto.
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  const all = hiloSections(hilos, parentId)
  const any = all.some((x) => x.items.length > 0)
  const sections = query.trim() ? hiloSections(hilos, parentId, query) : all
  const found = sections.some((x) => x.items.length > 0)
  return (
    <div className={s.list} data-testid="hilos-panel">
      {!any && <p className={s.empty}>{t('Cuando pidas un trabajo, el orquestador lo pondrá en un hilo y lo verás aquí, junto a cómo va.')}</p>}
      {any && (
        <label className={s.search}>
          <Search size={13} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar hilos')} aria-label={t('Buscar hilos')} />
        </label>
      )}
      {any && !found && <p className={s.empty}>{t('Ningún hilo con ese nombre.')}</p>}
      {any &&
        sections.map(({ key, items }) => {
          if (!items.length) return null
          // Buscando, se ve todo lo que coincide aunque la sección estuviera plegada.
          const closed = !!folded[key] && !query.trim()
          const listId = `hilos-${key}`
          return (
            <section key={key} className={s.group} data-section={key}>
              <h3 className={s.groupH}>
                <button type="button" className={cx(s.groupHead, s.groupToggle)} aria-expanded={!closed} aria-controls={listId} onClick={() => setFolded((f) => ({ ...f, [key]: !closed }))}>
                  {SECTION_LABEL[key]()} <span className={s.groupCount}>{items.length}</span>
                  {closed ? <ChevronRight size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                </button>
              </h3>
              {!closed && (
                <ul className={s.cards} id={listId}>
                  {items.map(({ c, group: g }) => {
                    const pr = c.hilo!.mergedPr ?? c.hilo!.prUrl
                    const num = prNumber(pr)
                    return (
                      <li key={c.id} data-group={g}>
                        <button type="button" className={cx(s.card, current === c.id && s.cardCurrent)} onClick={() => showHilo(c.id)} title={c.title}>
                          <Dot state={g === 'espera' ? 'resuelto' : g === 'fallo' ? 'fallo' : c.hilo!.state} />
                          <span className={s.cardBody}>
                            <span className={s.cardTop}>
                              <span className={s.cardTitle}>{c.title}</span>
                              <span className={s.cardWhen}>{shortAgo(g === 'resuelto' ? (c.hilo!.resolvedAt ?? c.updatedAt) : c.updatedAt)}</span>
                            </span>
                            {g === 'trabajando' && c.hilo!.team?.some((m) => m.working) ? (
                              <HiloNow team={c.hilo!.team} compact />
                            ) : (
                              <span className={s.cardLine}>{line(c, g)}</span>
                            )}
                          </span>
                        </button>
                        {num && (
                          <a href={pr} target="_blank" rel="noreferrer" className={s.cardPr}>
                            <GitPullRequest size={12} aria-hidden="true" />
                            {num}
                            {c.hilo!.mergedPr ? ` · ${t('fusionado')}` : ''}
                          </a>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
    </div>
  )
}

/** Vista 2: un hilo abierto en el panel. Arriba lo suyo (equipo, encargo, rama); debajo, su chat con su caja de escribir. */
export function HiloOpen({ projectId, hilo }: { projectId: string; hilo: ConversationSummary }) {
  const showHilo = useWorkspace((w) => w.showHilo)
  const frame = useRef<HTMLIFrameElement>(null)
  const info = hilo.hilo!
  // La dirección del marco solo cambia al abrir otro hilo (al refrescar la lista no se recarga).
  const [src, setSrc] = useState(() => hiloPaneUrl({ projectId, conversationId: hilo.id }))
  const shown = useRef(hilo.id)
  // Mientras el marco carga otro hilo, el anterior aún puede avisar de su chat: esos avisos no cuentan.
  const loading = useRef(true)
  useEffect(() => {
    if (shown.current === hilo.id) return
    shown.current = hilo.id
    loading.current = true
    setSrc(hiloPaneUrl({ projectId, conversationId: hilo.id }))
  }, [projectId, hilo.id])

  // Un archivo del hilo se abre en la ventana principal, en grande (en el panel no cabe).
  useEffect(() => {
    const onMessage = (e: MessageEvent): void => {
      if (e.source !== frame.current?.contentWindow || !isPaneMessage(e.data)) return
      const msg = e.data
      if (msg.kywaiPane === 'close') showHilo(null)
      else if (msg.kywaiPane === 'switched' && msg.ref.conversationId === shown.current) {
        // Solo el marco nuevo anuncia el hilo nuevo: ya cargó (por si «load» tarda por una imagen lenta).
        loading.current = false
      } else if (msg.kywaiPane === 'switched' && !loading.current) {
        // Al bifurcar o reenviar dentro del hilo el marco pasa a otra conversación (que ya no es un hilo): se abre en
        // grande y el panel vuelve a la lista.
        showHilo(null)
        void openChat(msg.ref.projectId, msg.ref.conversationId)
      } else if (msg.kywaiPane === 'preview' && Array.isArray(msg.items) && msg.items.length > 0) {
        useCowork.getState().openPreview(msg.items, msg.index)
        useCowork.setState({ previewMaximized: true })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [showHilo])

  const big = t('Abrir grande, en el sitio del chat')
  return (
    <div className={s.open} data-testid="hilo-abierto">
      <div className={s.openHead}>
        <button type="button" className={s.back} onClick={() => showHilo(null)} aria-label={t('Volver a la lista de hilos')} title={t('Volver a la lista de hilos')}>
          <ArrowLeft size={14} aria-hidden="true" />
          {t('Hilos')}
        </button>
        <span className={s.headActions}>
          <button
            type="button"
            className={s.iconBtn}
            onClick={() => {
              showHilo(null)
              void openChat(projectId, hilo.id)
            }}
            aria-label={big}
            title={big}
          >
            <Maximize2 size={14} aria-hidden="true" />
          </button>
        </span>
      </div>
      <div className={s.titleRow}>
        <Dot state={info.state} />
        <h3 className={s.openTitle} title={hilo.title}>
          {hilo.title}
        </h3>
        <span className={cx(s.badge, s[`badge_${info.state}`])}>{hiloStateLabel(info.state)}</span>
      </div>
      <HiloTeam team={info.team} />
      {/* Como en Claude (27 dic 2026): ni la caja del encargo (es el primer mensaje del hilo) ni el nombre técnico
          de la rama; si hay PR, solo su enlace. */}
      {info.prUrl && (
        <p className={s.branch}>
          <a href={info.prUrl} target="_blank" rel="noreferrer" className={s.pr}>
            <GitPullRequest size={13} aria-hidden="true" />
            {t('Ver el PR')}
          </a>
        </p>
      )}
      <iframe ref={frame} className={s.frame} src={src} onLoad={() => (loading.current = false)} title={t('Conversación del hilo «{title}»', { title: hilo.title })} />
    </div>
  )
}
