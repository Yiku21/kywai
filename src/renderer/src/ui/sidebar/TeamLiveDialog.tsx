import { useCallback, useEffect, useMemo, useState } from 'react'
import { Network, X } from 'lucide-react'
import type { TeamAgent, TeamAgentState, TeamLive } from '@shared/teamLive'
import type { ProjectSummary } from '@shared/types'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import s from './SearchDialog.module.css'
import f from './FriendsDialog.module.css'
import d from './TeamLiveDialog.module.css'
import { toBody } from '../common/toBody'
import { TeamBoardPanel } from './TeamBoardPanel'
import { TeamContextPanel } from './TeamContextPanel'

/** Cada cuánto se vuelve a pedir lo que sabe esta copia mientras el panel está abierto. */
const REFRESH_MS = 3_000

const STATE_LABEL: Record<TeamAgentState, () => string> = {
  trabajando: () => t('Trabajando'),
  callado: () => t('Callado'),
  espera: () => t('Espera aprobación'),
  libre: () => t('Libre')
}

export function ago(sec: number): string {
  return sec < 60 ? t('hace {s} s', { s: sec }) : t('hace {m} min', { m: Math.floor(sec / 60) })
}

/** Archivos que tocan dos agentes (o más) a la vez. */
export function overlaps(agents: readonly TeamAgent[]): string[] {
  const by = new Map<string, Set<string>>()
  for (const a of agents) {
    if (!a.archivo || a.estado === 'libre') continue
    const who = by.get(a.archivo) ?? new Set<string>()
    who.add(a.persona.clave + '/' + a.agente)
    by.set(a.archivo, who)
  }
  return [...by.entries()].filter(([, who]) => who.size > 1).map(([file]) => file)
}

export interface Group {
  clave: string
  nombre: string
  mio: boolean
  agentes: TeamAgent[]
}

export function groupByPerson(agents: readonly TeamAgent[]): Group[] {
  const out = new Map<string, Group>()
  for (const a of agents) {
    const g = out.get(a.persona.clave) ?? { clave: a.persona.clave, nombre: a.persona.nombre, mio: a.mio, agentes: [] }
    g.agentes.push(a)
    out.set(a.persona.clave, g)
  }
  return [...out.values()].sort((x, y) => Number(y.mio) - Number(x.mio) || x.nombre.localeCompare(y.nombre))
}

const GRAPH_W = 560
const GRAPH_H = 340
const GRAPH_PAD = 12
const PROJECT_W = 88
const PROJECT_H = 44
const PERSON_R = 22
const AGENT_R = 15

interface PlacedAgent {
  a: TeamAgent
  x: number
  y: number
}
interface PlacedPerson {
  g: Group
  x: number
  y: number
  agents: PlacedAgent[]
}

/**
 * Dónde va cada nodo del grafo y qué parte se ve (viewBox). El recuadro se ajusta a todo lo dibujado, con margen y
 * centrado, para que ningún círculo quede cortado por el borde, sea cual sea el número de personas y agentes.
 */
export function graphLayout(groups: readonly Group[]): { people: PlacedPerson[]; cx: number; cy: number; viewBox: string } {
  const cx0 = GRAPH_W / 2
  const cy0 = GRAPH_H / 2
  const people = groups.map((g, i): PlacedPerson => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(groups.length, 1) + (groups.length === 1 ? Math.PI / 2 : 0)
    const x = cx0 + Math.cos(ang) * 190
    const y = cy0 + Math.sin(ang) * 105
    // Con muchos agentes se juntan un poco más para que no den la vuelta entera a la persona.
    const step = g.agentes.length > 1 ? Math.min(0.7, 2.4 / (g.agentes.length - 1)) : 0
    const agents = g.agentes.map((a, j) => {
      const spread = (j - (g.agentes.length - 1) / 2) * step
      return { a, x: x + Math.cos(ang + spread) * 78, y: y + Math.sin(ang + spread) * 52 }
    })
    return { g, x, y, agents }
  })
  let minX = cx0 - PROJECT_W / 2
  let maxX = cx0 + PROJECT_W / 2
  let minY = cy0 - PROJECT_H / 2
  let maxY = cy0 + PROJECT_H / 2
  const fit = (x: number, y: number, r: number): void => {
    minX = Math.min(minX, x - r)
    maxX = Math.max(maxX, x + r)
    minY = Math.min(minY, y - r)
    maxY = Math.max(maxY, y + r)
  }
  for (const p of people) {
    fit(p.x, p.y, PERSON_R)
    for (const a of p.agents) fit(a.x, a.y, AGENT_R)
  }
  // Nunca más pequeño que el tamaño de siempre (para que no se vea enorme) y siempre con la misma proporción.
  let w = Math.max(maxX - minX + GRAPH_PAD * 2, GRAPH_W)
  let h = Math.max(maxY - minY + GRAPH_PAD * 2, GRAPH_H)
  if (w / h > GRAPH_W / GRAPH_H) h = (w * GRAPH_H) / GRAPH_W
  else w = (h * GRAPH_W) / GRAPH_H
  const midX = (minX + maxX) / 2
  const midY = (minY + maxY) / 2
  const r = (n: number): number => Math.round(n * 10) / 10
  return { people, cx: cx0, cy: cy0, viewBox: `${r(midX - w / 2)} ${r(midY - h / 2)} ${r(w)} ${r(h)}` }
}

/** El grafo: el proyecto en el centro, las personas alrededor y sus agentes colgando. */
function Graph({ name, groups }: { name: string; groups: Group[] }) {
  const { people, cx: cx0, cy: cy0, viewBox } = graphLayout(groups)
  return (
    <svg className={d.graph} viewBox={viewBox} role="img" aria-label={t('Colaboradores en vivo en «{name}»', { name })}>
      {people.map(({ g, x, y, agents }) => (
        <g key={g.clave}>
          <line x1={cx0} y1={cy0} x2={x} y2={y} className={cx(d.edge, g.agentes.some((a) => a.estado === 'trabajando') && d.edgeLive)} />
          {agents.map(({ a, x: ax, y: ay }) => (
            <g key={a.agente}>
              <line x1={x} y1={y} x2={ax} y2={ay} className={d.edge} />
              <circle cx={ax} cy={ay} r={AGENT_R} className={cx(d.agent, d[a.estado])} />
              <text x={ax} y={ay + 4} textAnchor="middle" className={d.letter}>
                {a.nombre.slice(0, 1).toUpperCase()}
              </text>
            </g>
          ))}
          <circle cx={x} cy={y} r={PERSON_R} className={d.person} />
          <text x={x} y={y + 4} textAnchor="middle" className={d.personText}>
            {g.nombre.slice(0, 6)}
          </text>
        </g>
      ))}
      <rect x={cx0 - PROJECT_W / 2} y={cy0 - PROJECT_H / 2} width={PROJECT_W} height={PROJECT_H} rx={12} className={d.project} />
      <text x={cx0} y={cy0 + 4} textAnchor="middle" className={d.projectLabel}>
        {name.slice(0, 11)}
      </text>
    </svg>
  )
}

/**
 * «Colaboradores en vivo»: qué hace ahora cada agente de cada persona en un proyecto compartido (fase 1). El dueño puede apagar la
 * actividad (viene encendida); cada persona puede ponerse en modo discreto. Lo que llega de otras personas es solo texto.
 */
export function TeamLiveDialog({ project, onClose }: { project: ProjectSummary; onClose: () => void }) {
  const live = useCowork((st) => st.projects.find((p) => p.id === project.id)) ?? project
  const link = live.shared && !live.shared.cerrado ? live.shared : undefined
  const [state, setState] = useState<TeamLive | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'ahora' | 'tablero' | 'contexto'>('ahora')
  const owner = link?.soy === 'dueno'

  useEscape(true, onClose)

  const load = useCallback(async () => {
    if (!api?.teamLiveGet) return
    try {
      setState(await api.teamLiveGet(project.id))
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [project.id])

  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  const agents = state?.agentes ?? []
  const groups = useMemo(() => groupByPerson(agents), [agents])
  const clashes = useMemo(() => overlaps(agents), [agents])

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      await load()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return toBody(
    <div className={s.backdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx(s.box, d.box)} role="dialog" aria-modal="true" aria-label={t('Colaboradores en vivo en «{name}»', { name: live.name })}>
        <div className={f.head}>
          <Network size={18} aria-hidden="true" className={f.headIcon} />
          <h2 className={f.title}>{t('Colaboradores en vivo en «{name}»', { name: live.name })}</h2>
          <button type="button" className={cx(f.icon, f.close)} onClick={onClose} aria-label={t('Cerrar')}>
            <X size={17} />
          </button>
        </div>
        <div className={d.content}>
          {!link && <p className={d.lead}>{t('Colaboradores en vivo solo está en proyectos compartidos de kywai Cloud.')}</p>}
          {link && (
            <div className={d.tabs} role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'ahora'} className={cx(d.tab, tab === 'ahora' && d.tabOn)} onClick={() => setTab('ahora')}>
                {t('Ahora mismo')}
              </button>
              <button type="button" role="tab" aria-selected={tab === 'tablero'} className={cx(d.tab, tab === 'tablero' && d.tabOn)} onClick={() => setTab('tablero')}>
                {t('Tablero')}
              </button>
              <button type="button" role="tab" aria-selected={tab === 'contexto'} className={cx(d.tab, tab === 'contexto' && d.tabOn)} onClick={() => setTab('contexto')}>
                {t('Contexto')}
              </button>
            </div>
          )}
          {link && tab === 'tablero' && <TeamBoardPanel projectId={project.id} canWrite={link.permiso === 'colaborar'} owner={owner} />}
          {link && tab === 'contexto' && <TeamContextPanel projectId={project.id} canWrite={link.permiso === 'colaborar'} owner={owner} />}
          {link && tab === 'ahora' && (
            <>
              <p className={d.lead}>{t('Qué hace cada agente de cada persona, ahora. Se actualiza solo.')}</p>
              {owner && (
                <label className={d.switch}>
                  <input type="checkbox" checked={!!state?.activa} disabled={busy || !state} onChange={(e) => void run(() => api!.teamLiveSetActive(project.id, e.target.checked))} />
                  <span>{t('Mostrar al equipo lo que hace cada agente')}</span>
                </label>
              )}
              {!state?.activa && state && <p className={d.hint}>{owner ? t('La actividad en vivo está apagada. Enciéndela para que se vea.') : t('La actividad en vivo está apagada. Quien compartió el proyecto puede encenderla.')}</p>}
              {state?.activa && (
                <>
                  {link.permiso === 'colaborar' && (
                    <label className={d.switch}>
                      <input type="checkbox" checked={state.discreto} disabled={busy} onChange={(e) => void run(() => api!.teamLiveSetDiscreet(project.id, e.target.checked))} />
                      <span>{t('Modo discreto: mi equipo solo ve «trabajando»')}</span>
                    </label>
                  )}
                  {clashes.map((file) => (
                    <p key={file} className={d.clash} role="status">
                      {t('Dos agentes tocan {file} a la vez', { file })}
                    </p>
                  ))}
                  {groups.length === 0 && <p className={d.hint}>{t('Nadie está trabajando ahora mismo.')}</p>}
                  {groups.length > 0 && (
                    <>
                      <Graph name={live.name} groups={groups} />
                      <ul className={d.list}>
                        {groups.flatMap((g) =>
                          g.agentes.map((a) => (
                            <li key={g.clave + a.agente} className={d.card}>
                              <div className={d.cardHead}>
                                <strong>{a.mio ? t('{agent} (tuyo)', { agent: a.nombre }) : t('{agent} de {name}', { agent: a.nombre, name: g.nombre })}</strong>
                                <span className={cx(d.pill, d[a.estado])}>
                                  {STATE_LABEL[a.estado]()} · {ago(a.hace)}
                                </span>
                              </div>
                              {(a.accion || a.archivo) && <div className={d.action}>{a.accion || a.archivo}</div>}
                              {a.tarea && <small className={d.task}>«{a.tarea}»</small>}
                              {a.aviso && <small className={d.note}>{t('Dice: {text}', { text: a.aviso })}</small>}
                            </li>
                          ))
                        )}
                      </ul>
                    </>
                  )}
                  <p className={d.hint}>{t('Solo se comparte el estado, la acción y el archivo del proyecto. Nunca claves, rutas de fuera del proyecto ni cuentas.')}</p>
                </>
              )}
            </>
          )}
          {error && (
            <p className={f.noteError} role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
