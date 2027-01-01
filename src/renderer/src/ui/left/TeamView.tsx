import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ArrowRight, BellRing, Monitor } from 'lucide-react'
import type { EquipoDeProyecto, EstadoDeEquipo, HerramientasDeAgente, MiembroDeEquipo, PapelDeEquipo } from '@shared/equipoProyecto'
import { useCowork, useData } from '@/store/cowork'
import { api } from '@/lib/api'
import { relativeTime } from '@/lib/format'
import { t } from '@/lib/i18n'
import { AgentAvatar } from '../common/AgentBits'
import { useAgentLookup } from '../common/agents'
import { cx, errorText } from '../common/util'
import { useInboxAlert } from '@/lib/inboxAlert'
import u from '../common/ui.module.css'
import v from './Views.module.css'
import s from './TeamView.module.css'

const PAPEL: Record<PapelDeEquipo, string> = { build: t('Construye'), review: t('Revisa'), test: t('Prueba'), coordinate: t('Coordina') }
const ESTADO: Record<EstadoDeEquipo, string> = { needs: t('Te necesita'), working: t('Trabajando'), waiting: t('Esperando'), free: t('Libre'), off: t('No disponible') }

function herramientas(h: HerramientasDeAgente): string {
  return [h.archivos ? t('archivos y terminal') : t('solo texto'), ...(h.navegador ? [t('navegador')] : []), ...h.extensiones].join(', ')
}

/** «Equipo»: quién trabaja en este proyecto, con qué papel, con qué herramientas y quién lo relevaría. Solo mira. */
export function TeamView() {
  const project = useCowork((st) => st.live.project)
  const mode = useCowork((st) => st.mode)
  const tasks = useData((d) => d.tasks)
  const runtimes = useData((d) => d.runtimes)
  const agents = useData((d) => d.agents)
  const inbox = useCowork((st) => st.inbox)
  const lookup = useAgentLookup()
  const [equipo, setEquipo] = useState<EquipoDeProyecto | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pid = mode === 'live' ? project?.id : undefined

  // Lo que cambia son los agentes, las tareas y los avisos: con cada cambio se vuelve a pedir, juntando los seguidos.
  useEffect(() => {
    if (!pid || !api?.equipoDelProyecto) return
    let vivo = true
    const id = window.setTimeout(() => {
      api!.equipoDelProyecto!(pid).then(
        (e) => {
          if (!vivo) return
          setEquipo(e)
          setError(null)
        },
        (e) => vivo && setError(errorText(e))
      )
    }, 300)
    return () => {
      vivo = false
      window.clearTimeout(id)
    }
  }, [pid, tasks, runtimes, agents, inbox])
  useEffect(() => setEquipo(null), [pid])

  const cuentas = useMemo(() => {
    const n: Record<EstadoDeEquipo, number> = { needs: 0, working: 0, waiting: 0, free: 0, off: 0 }
    for (const m of equipo?.miembros ?? []) n[m.estado]++
    n.needs += equipo?.avisos.length ?? 0
    return n
  }, [equipo])

  if (!pid || !api?.equipoDelProyecto)
    return (
      <div className={u.empty}>
        <span className={u.emptyText}>{t('El equipo se ve con los agentes reales y un proyecto abierto.')}</span>
      </div>
    )

  return (
    <div className={v.scroll}>
      <div className={s.top}>
        <ul className={s.totals} aria-label={t('Cómo está el equipo')}>
          {(['needs', 'working', 'waiting', 'free', 'off'] as const).map((e) => (
            <li key={e} className={cx(s.total, cuentas[e] > 0 && s[e])}>
              <b>{cuentas[e]}</b> {ESTADO[e]}
            </li>
          ))}
        </ul>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => useCowork.setState({ liveOpen: true })} title={t('Ver lo que escribe y ejecuta cada agente, en directo')}>
          <Monitor size={14} aria-hidden="true" />
          {t('En vivo')}
        </button>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {equipo?.avisos.map((a) => (
        <p key={a.inboxId} className={s.now}>
          <BellRing size={13} aria-hidden="true" />
          <span>{a.title}</span>
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => useInboxAlert.getState().requestOpen()}>
            {t('Abrir «Te necesita»')}
          </button>
        </p>
      ))}
      <ul className={s.list}>
        {(equipo?.miembros ?? []).map((m) => (
          <Miembro key={m.agentId} m={m} role={agents[m.agentId]?.role} />
        ))}
      </ul>

      {!!equipo?.relevos.length && (
        <section className={v.section} aria-label={t('Últimos relevos')}>
          <h3 className={u.sectionLabel}>{t('Últimos relevos')}</h3>
          <ul className={s.relays}>
            {equipo.relevos.map((r) => (
              <li key={r.taskId}>
                <button type="button" className={s.relay} onClick={() => useCowork.getState().openTrace(r.taskId)}>
                  <span className={s.relayWho}>
                    {lookup(r.from).name} <ArrowRight size={13} aria-label={t('pasó a')} /> {lookup(r.to).name}
                  </span>
                  <span className={s.relayTitle}>{r.title}</span>
                  <span className={s.dim}>
                    {r.why ? `${r.why} · ` : ''}
                    {relativeTime(r.at)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Miembro({ m, role }: { m: MiembroDeEquipo; role?: string }) {
  const lookup = useAgentLookup()
  const look = lookup(m.agentId)
  return (
    <li className={s.card} style={{ '--agent': look.color } as CSSProperties}>
      <button type="button" className={s.head} onClick={() => useCowork.getState().select({ type: 'agent', id: m.agentId })} title={t('Ver a {name}', { name: look.name })}>
        <AgentAvatar look={look} size={32} dim={m.estado === 'off'} />
        <span className={s.name}>{look.name}</span>
        {m.papeles.map((p) => (
          <span key={p} className={s.role}>
            {PAPEL[p]}
          </span>
        ))}
        <span className={cx(s.state, s[m.estado])}>{m.fuera && m.estado === 'free' ? t('En otro proyecto') : ESTADO[m.estado]}</span>
      </button>
      {m.que && (
        <p className={s.now}>
          {m.que.inboxId && <BellRing size={13} aria-hidden="true" />}
          <span>{m.que.title}</span>
          {m.que.inboxId ? (
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => useInboxAlert.getState().requestOpen()}>
              {t('Abrir «Te necesita»')}
            </button>
          ) : (
            m.que.taskId && (
              <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => useCowork.getState().openTrace(m.que!.taskId!)}>
                {t('Ver')}
              </button>
            )
          )}
        </p>
      )}
      {m.motivo && <p className={s.dim}>{m.motivo}</p>}
      <dl className={s.facts}>
        {!m.papeles.length && role && (
          <>
            <dt>{t('Papel')}</dt>
            <dd>{t(role)}</dd>
          </>
        )}
        <dt>{t('Herramientas')}</dt>
        <dd>{herramientas(m.herramientas)}</dd>
        {m.habilidades.length > 0 && (
          <>
            <dt>{t('Habilidades usadas')}</dt>
            <dd>{m.habilidades.join(', ')}</dd>
          </>
        )}
        {m.relevo !== undefined && (
          <>
            <dt title={t('Quién seguiría ahora si se queda sin cuota o falla su proveedor')}>{t('Lo releva')}</dt>
            <dd>{m.relevo ? lookup(m.relevo).name : t('Nadie ahora mismo')}</dd>
          </>
        )}
      </dl>
    </li>
  )
}
