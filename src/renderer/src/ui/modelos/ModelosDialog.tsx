import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft, ChartColumn, Download, Radio, X } from 'lucide-react'
import type { UsageRun } from '@shared/types'
import { ASSISTANT_PROJECT, OLD_ASSISTANT_PROJECT } from '@shared/liveVoice'
import { useCowork } from '@/store/cowork'
import { t } from '@/lib/i18n'
import { summarize, usageCsv } from '@/lib/usageStats'
import { AddAgent } from '../setup/AddAgent'
import { useEscapeClose, useNow } from '../common/hooks'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { toBody } from '../common/toBody'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import { PeriodControls, useAllUsageRuns } from '../usage/usageShared'
import usage from '../usage/UsageDialog.module.css'
import r from '../header/RemoteAccess.module.css'
import { UsoTab } from './UsoTab'
import { CosteTab } from './CosteTab'
import { PeticionesTab } from './PeticionesTab'
import { LocalesTab } from './LocalesTab'
import { ProveedoresTab } from './ProveedoresTab'
import { ClavesTab } from './ClavesTab'
import s from './Modelos.module.css'

export type ModelosTab = 'uso' | 'coste' | 'peticiones' | 'locales' | 'proveedores' | 'claves'

const TABS: { id: ModelosTab; label: string }[] = [
  { id: 'uso', label: t('Uso') },
  { id: 'coste', label: t('Coste') },
  { id: 'peticiones', label: t('Peticiones') },
  { id: 'locales', label: t('Modelos locales') },
  { id: 'proveedores', label: t('Proveedores') },
  { id: 'claves', label: t('Claves') }
]

type Period = 'today' | '7' | '30' | '90' | 'all'

const PERIODS: { id: Period; label: string }[] = [
  { id: 'today', label: t('Hoy') },
  { id: '7', label: t('7 días') },
  { id: '30', label: t('30 días') },
  { id: '90', label: t('90 días') },
  { id: 'all', label: t('Todo') }
]

/** Desde la medianoche del primer día del periodo, igual que las gráficas; «Todo», desde siempre. */
function periodStart(p: Period, now: number): number {
  if (p === 'all') return 0
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  if (p !== 'today') d.setDate(d.getDate() - Number(p) + 1)
  return d.getTime()
}

const isPocket = (run: UsageRun): boolean => run.projectName === ASSISTANT_PROJECT || run.projectName === OLD_ASSISTANT_PROJECT

/** Lo gastado en el periodo elegido arriba (o en una sola petición): lo que comparten Uso, Coste y Peticiones. */
export interface Spent {
  runs: UsageRun[]
  sum: ReturnType<typeof summarize>
  from: number
  now: number
  today: boolean
  /** Con «Solo este proyecto». */
  projectId?: string
  /** Con el botón de kywai pocket: solo lo que se habló con él. */
  pocket: boolean
  single?: UsageRun
}

/** Abre «Añadir un agente», o «Configurar» uno que ya está en el equipo, encima de esta ventana. */
export type OpenAgent = (configure?: string) => void

/**
 * «Uso y modelos» (24 dic 2026: la fusión de «Uso y coste» y «Modelos»). Uso: lo que le queda a cada agente, tus
 * créditos y lo gastado, con sus gráficas. Coste: el dinero, las suscripciones y el presupuesto. Peticiones: cada una
 * paso a paso. Modelos locales: tu equipo, los que tienes y los que te recomienda. Proveedores: con cuál trabaja cada
 * agente y su reserva. Claves: las que tienes y añadir otra.
 */
export function ModelosDialog({ tab, onClose }: { tab: ModelosTab; onClose: () => void }) {
  const agents = useCowork((st) => st.config.agents)
  const costs = useCowork((st) => st.config.costs)
  const all = useCowork((st) => st.usageRuns)
  const project = useCowork((st) => st.live.project)
  // Abierto desde el contador de una petición del chat: solo esa petición, con sus pasos a la vista.
  const runId = useCowork((st) => st.usageRunId)
  const single = tab === 'peticiones' && runId ? all[runId] : undefined
  const rz = useResizableWin('modelos')
  const now = useNow(5000)
  const [period, setPeriod] = useState<Period>('30')
  const [onlyProject, setOnlyProject] = useState(false)
  const [pocket, setPocket] = useState(false)
  const [adding, setAdding] = useState<{ configure?: string } | null>(null)
  useAllUsageRuns()
  // Con «Añadir un agente» encima, Escape cierra esa ventana y no las dos.
  const escape = useCallback(() => (adding ? setAdding(null) : onClose()), [adding, onClose])
  useEscapeClose(escape)
  const openAgent = useCallback<OpenAgent>((configure) => setAdding({ configure }), [])
  const go = (id: ModelosTab): void => useCowork.setState({ modelosOpen: id, usageRunId: null })

  const from = periodStart(period, now)
  const projectId = onlyProject && !pocket ? project?.id : undefined
  const runs = useMemo(
    () =>
      single
        ? [single]
        : Object.values(all)
            .filter((run) => run.startedAt >= from && (!projectId || run.projectId === projectId) && (!pocket || isPocket(run)))
            .sort((a, b) => b.startedAt - a.startedAt),
    [all, single, from, projectId, pocket]
  )
  const sum = useMemo(() => summarize(runs, now), [runs, now])
  const spent: Spent = { runs, sum, from, now, today: period === 'today', projectId, pocket, single }

  function exportCsv(): void {
    const csv = usageCsv([...runs].reverse(), costs)
    // Con BOM para que Excel lea bien los acentos.
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `consumo-ai-cowork-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const bar = single ? (
    <div className={usage.controls}>
      <span className={usage.singleTitle} title={single.request}>
        {t('Solo esta petición')}: <strong>{single.request || t('(sin texto)')}</strong>
      </span>
      <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost, usage.export)} onClick={() => useCowork.setState({ usageRunId: null })}>
        <ArrowLeft size={13} aria-hidden="true" />
        {t('Ver todo el uso')}
      </button>
    </div>
  ) : tab === 'uso' || tab === 'coste' || tab === 'peticiones' ? (
    <div className={usage.controls}>
      <PeriodControls periods={PERIODS} period={period} onPeriod={setPeriod} projectName={pocket || project?.name === ASSISTANT_PROJECT ? undefined : project?.name} onlyProject={onlyProject} onOnlyProject={setOnlyProject} />
      <button type="button" className={cx(s.pocket, pocket && s.pocketOn)} aria-pressed={pocket} title={t('Ver solo lo que gastó kywai pocket')} onClick={() => setPocket((x) => !x)}>
        <Radio size={15} aria-hidden="true" />
        {t('kywai pocket')}
      </button>
      <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost, usage.export)} onClick={exportCsv} disabled={!runs.length}>
        <Download size={13} aria-hidden="true" />
        {t('Exportar CSV')}
      </button>
    </div>
  ) : null

  return (
    <>
      {toBody(
        <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="modelos-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <div ref={rz.ref} className={cx(r.dialog, s.dialog)} style={rz.style}>
            <header className={cx(r.head, s.head)} onDoubleClick={titleDoubleClick(rz)}>
              <ChartColumn size={20} aria-hidden="true" className={r.headIcon} />
              <h2 id="modelos-title" className={r.title}>
                {t('Uso y modelos')}
              </h2>
              <div className={s.tabs} role="tablist" aria-label={t('Uso y modelos')}>
                {TABS.map((x) => (
                  <button key={x.id} id={`modelos-tab-${x.id}`} type="button" role="tab" aria-selected={tab === x.id} aria-controls="modelos-panel" className={cx(s.tab, tab === x.id && s.tabOn)} onClick={() => go(x.id)}>
                    {x.label}
                  </button>
                ))}
              </div>
              <MaxButton rz={rz} />
              <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} title={t('Cerrar')} onClick={onClose}>
                <X size={18} />
              </button>
            </header>
            <div id="modelos-panel" role="tabpanel" aria-labelledby={`modelos-tab-${tab}`} className={s.body}>
              {bar}
              {tab === 'uso' && <UsoTab spent={spent} openAgent={openAgent} />}
              {tab === 'coste' && <CosteTab spent={spent} />}
              {tab === 'peticiones' && <PeticionesTab spent={spent} />}
              {tab === 'locales' && <LocalesTab />}
              {tab === 'proveedores' && <ProveedoresTab openAgent={openAgent} />}
              {tab === 'claves' && <ClavesTab openAgent={openAgent} />}
            </div>
          </div>
          {rz.grips}
        </div>
      )}
      {adding && <AddAgent existing={agents} configure={adding.configure} onClose={() => setAdding(null)} onAdded={() => undefined} />}
    </>
  )
}
