import { useMemo, useRef, type CSSProperties } from 'react'
import { AlertTriangle, AppWindow, ChevronDown, FileText, Globe, Monitor, Users } from 'lucide-react'
import { buildStage, inkFor, presenceVerb, stableRows, type AgentPresence, type StageRow } from '@shared/livePresence'
import { useCowork } from '@/store/cowork'
import { setLivePresenceFolded, useLivePresenceFolded, useLivePresenceOn } from '@/lib/livePresencePref'
import { useLivePresence } from '@/lib/useLivePresence'
import { t } from '@/lib/i18n'
import { estadoDePresencia, PUNTOS, tareasQueEsperan } from '@/lib/estadoAgente'
import { cx } from '../common/util'
import { DotMatrix } from '../common/DotMatrix'
import s from './LivePresence.module.css'

/** Alto de una fila del escenario y cuánto se solapan los cursores que comparten fila (px). */
export const ROW_H = 34
/** Ancho aproximado de la etiqueta de un cursor (flecha + nombre, con tope): para repartir los que comparten fila. */
export const tagWidth = (name: string): number => 24 + Math.min(86, Math.round(name.length * 6.6) + 14)

/** «8 s», «4 min». */
export function ago(ms: number): string {
  const m = Math.floor(ms / 60_000)
  return m < 1 ? `${Math.max(0, Math.floor(ms / 1000))} s` : `${m} min`
}

function verbText(p: AgentPresence): string {
  switch (presenceVerb(p)) {
    case 'Editando':
      return t('Editando')
    case 'Leyendo':
      return t('Leyendo')
    case 'Ejecutando':
      return t('Ejecutando')
    case 'En la web':
      return t('En la web')
    case 'En el equipo':
      return t('En el equipo')
    case 'Pensando':
      return t('Pensando')
    case 'Esperando':
      return t('Esperando')
    default:
      return t('Trabajando')
  }
}

const baseName = (path: string): string => path.split(/[\\/]/).pop() || path
const dirName = (path: string): string => {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return i > 0 ? path.slice(0, i + 1) : ''
}

function rowLabel(row: StageRow): string {
  switch (row.kind) {
    case 'web':
      return t('Web')
    case 'computer':
      return t('En el equipo')
    default:
      return row.path ?? ''
  }
}

function RowIcon({ kind }: { kind: StageRow['kind'] }) {
  const p = { size: 13, 'aria-hidden': true as const }
  switch (kind) {
    case 'web':
      return <Globe {...p} />
    case 'computer':
      return <AppWindow {...p} />
    default:
      return <FileText {...p} />
  }
}

/** El estado de un agente en una rejilla de 3×3 (con 5×5 costaba de más). Quien solo espera su turno no gasta nada: quieto. */
function Puntos({ p, decide, quieto }: { p: AgentPresence; decide: boolean; quieto: boolean }) {
  const estado = estadoDePresencia(p, decide)
  return <DotMatrix pattern={PUNTOS[estado]} size={3} dot={decide ? 1.8 : 2.6} gap={decide ? 0.9 : 1.4} still={quieto || estado === 'turno'} color={decide ? 'var(--warn)' : 'var(--c)'} />
}

/**
 * «Equipo en vivo»: una tarjeta sobre el espacio (3D, 2D y cristal) donde se ve a los agentes trabajando a la vez.
 * Arriba, una tira con cada agente (su color, su nombre y lo que hace); debajo, un escenario con los archivos que
 * están tocando y, sobre cada uno, el cursor con el nombre de quien está ahí: el cursor se desliza solo de un archivo
 * a otro cuando el agente cambia. Todo sale de lo que los agentes ya cuentan (no gasta modelo ni servidor). El cursor
 * con el nombre solo sale cuando el agente maneja algo a la vista como una persona (una página web, el equipo o un
 * programa), para ver cómo trabaja; en un archivo basta su punto de color, y pensar, esperar o lanzar comandos no
 * ponen cursor (ya lo dice la tira). Dos agentes en el mismo archivo se marcan con un aviso naranja. Sin nadie
 * trabajando, no se ve.
 */
export function LivePresence() {
  const on = useLivePresenceOn()
  const folded = useLivePresenceFolded()
  const reduced = useCowork((st) => st.reducedEffects)
  const select = useCowork((st) => st.select)
  const { presence, tasks, now } = useLivePresence()
  const inbox = useCowork((st) => st.inbox)
  const decide = useMemo(() => tareasQueEsperan(inbox), [inbox])
  const order = useRef<string[]>([])

  if (!on || presence.length === 0) return null

  const rows = stableRows(order.current, buildStage(presence, tasks, now))
  order.current = rows.map((r) => r.key)
  const rowIndex = new Map(rows.map((r, i) => [r.key, i]))
  // Dónde está cada agente: su fila y su sitio entre los que comparten fila.
  const byId = new Map(presence.map((p) => [p.agentId, p]))
  const spot = new Map<string, { row: number; x: number; k: number }>()
  for (const r of rows) {
    if (r.kind === 'file') continue
    let x = 8
    r.cursors.forEach((id, k) => {
      spot.set(id, { row: rowIndex.get(r.key)!, x, k })
      x += tagWidth(byId.get(id)?.name ?? '') + 4
    })
  }
  const clashes = rows.filter((r) => r.clash).length

  const openFile = (row: StageRow): void => {
    if (row.kind !== 'file' || !row.path) return
    const owner = [...row.cursors, ...row.touched].map((id) => byId.get(id)?.taskId).find(Boolean)
    const task = owner ? tasks[owner] : undefined
    if (!task) return
    useCowork.getState().openPreview([{ projectId: task.projectId, relPath: row.path, name: baseName(row.path) }])
  }

  return (
    <section className={s.card} data-testid="live-presence" data-reduced={reduced || undefined} aria-label={t('Equipo en vivo')}>
      <div className={s.headRow}>
      <button type="button" className={s.head} onClick={() => setLivePresenceFolded(!folded)} aria-expanded={!folded} title={folded ? t('Ver los archivos que tocan') : t('Plegar')}>
        <Users size={14} aria-hidden="true" />
        <span className={s.title}>{t('Equipo en vivo')}</span>
        <span className={s.count}>{t('{n} en marcha', { n: presence.length })}</span>
        {clashes > 0 && (
          <span className={s.clashPill} title={t('Dos agentes tocan el mismo archivo')}>
            <AlertTriangle size={11} aria-hidden="true" />
            {clashes}
          </span>
        )}
        <ChevronDown size={14} aria-hidden="true" className={cx(s.chev, folded && s.chevFolded)} />
      </button>
      <button
        type="button"
        className={s.screenBtn}
        onClick={() => useCowork.setState({ liveOpen: true })}
        title={t('Ver lo que escribe y ejecuta cada agente, en directo')}
        aria-label={t('Pantalla en vivo')}
      >
        <Monitor size={13} aria-hidden="true" />
        {t('En vivo')}
      </button>
      </div>

      <ul className={s.chips}>
        {presence.map((p) => (
          <li key={p.agentId}>
            <button
              type="button"
              className={cx(s.chip, p.state === 'quiet' && s.chipQuiet, p.state === 'waiting' && s.chipWait)}
              style={{ '--c': p.color } as CSSProperties}
              onClick={() => select({ type: 'agent', id: p.agentId })}
              title={[p.action ?? verbText(p), p.since != null ? t('hace {time}', { time: ago(Math.max(0, now - p.since)) }) : ''].filter(Boolean).join(' · ')}
            >
              <Puntos p={p} decide={!!p.taskId && decide.has(p.taskId)} quieto={reduced} />
              <span className={s.chipName}>{p.name}</span>
              <span className={s.chipAct}>{p.state === 'waiting' && p.waitingFor ? t('Esperando a {name}', { name: p.waitingFor }) : verbText(p)}</span>
            </button>
          </li>
        ))}
      </ul>

      {!folded && rows.length > 0 && (
        <div className={s.stage} style={{ height: rows.length * ROW_H }}>
          {rows.map((row, i) => (
            <div
              key={row.key}
              className={cx(s.row, row.clash && s.rowClash, row.cursors.length === 0 && s.rowCold, row.kind === 'file' && s.rowFile)}
              style={{ top: i * ROW_H, height: ROW_H }}
              onClick={() => openFile(row)}
              title={row.kind === 'file' ? row.path : undefined}
            >
              <span className={s.rowIcon}>
                <RowIcon kind={row.kind} />
              </span>
              {row.kind === 'file' ? (
                <span className={s.path}>
                  <span className={s.dir}>{dirName(row.path ?? '')}</span>
                  <span className={s.fname}>{baseName(row.path ?? '')}</span>
                </span>
              ) : (
                <span className={s.fname}>{rowLabel(row)}</span>
              )}
              <span className={s.touched}>
                {(row.kind === 'file' ? [...row.cursors, ...row.touched] : row.touched).map((id) => (
                  <i key={id} className={s.touchDot} style={{ '--c': byId.get(id)?.color } as CSSProperties} title={byId.get(id)?.name} />
                ))}
              </span>
              {row.clash && <AlertTriangle size={12} className={s.clashIcon} aria-label={t('Dos agentes tocan el mismo archivo')} />}
            </div>
          ))}
          {presence.map((p) => {
            const at = spot.get(p.agentId)
            if (!at) return null
            return (
              <div
                key={p.agentId}
                className={cx(s.cursor, p.state === 'quiet' && s.cursorQuiet)}
                style={{ '--c': p.color, '--ink': inkFor(p.color), top: at.row * ROW_H + 4, right: at.x, zIndex: 20 - at.k } as CSSProperties}
                aria-hidden="true"
              >
                {/* Una onda cada vez que el agente hace algo nuevo de verdad (cambia su última acción). */}
                {!reduced && p.since != null && <span key={p.since} className={s.ripple} />}
                <svg className={s.arrow} width="12" height="15" viewBox="0 0 12 15">
                  <path d="M1 1 L1 12.2 L4.1 9.4 L6.3 14 L8.4 13 L6.2 8.5 L10.4 8.4 Z" fill="var(--c)" stroke="rgba(0,0,0,.55)" strokeWidth="0.8" strokeLinejoin="round" />
                </svg>
                <span className={s.tag}>
                  {p.name}
                  {p.kind === 'edit' && p.state === 'working' && !reduced && <span className={s.caret} />}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
