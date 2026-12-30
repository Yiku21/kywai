import { Fragment, useMemo, useState } from 'react'
import { Award, X } from 'lucide-react'
import { agentQuality, agentScore, DIFFICULTY_LABEL, QUALITY_MIN_TASKS, type QualityStats, type ScoreTip } from '@shared/agentQuality'
import type { TaskCategory } from '@shared/taskCategory'
import { useCowork } from '@/store/cowork'
import { compactTokens, shortDuration } from '@/lib/usageStats'
import { useEscapeClose, useNow } from '../common/hooks'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import s from './UsageDialog.module.css'
import q from './QualityDialog.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'
import { PeriodControls, useAllUsageRuns } from './usageShared'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'

type Period = '7d' | '30d' | 'all'

const PERIODS: { id: Period; label: string }[] = [
  { id: '7d', label: t('7 días') },
  { id: '30d', label: t('30 días') },
  { id: 'all', label: t('Todo') }
]

const DAY = 24 * 3600_000

/** «78 %» con «7 de 9» debajo, o «—» sin base. */
function Pct({ value, part, total, bad }: { value: number | null; part: number; total: number; bad?: boolean }) {
  if (value == null) return <span className={q.none}>—</span>
  return (
    <>
      <span className={cx(q.pct, bad && s.bad)}>{value} %</span>
      <span className={q.of}>
        {part} {t('de')} {total}
      </span>
    </>
  )
}

/** Celdas de una fila (agente o dificultad). En el móvil cada celda lleva su nombre delante (data-label). */
function Cells({ st }: { st: QualityStats }) {
  return (
    <>
      <td data-label={t('Tareas')}>{st.tasks}</td>
      <td data-label={t('Le sirvió')}>
        <Pct value={st.likedPct} part={st.liked} total={st.rated} bad={st.likedPct != null && st.likedPct < 60} />
      </td>
      <td data-label={t('Verificada a la primera')}>
        <Pct value={st.firstPassPct} part={st.firstPass} total={st.verified} />
      </td>
      <td data-label={t('Necesitó corrección')}>
        <Pct value={st.fixedPct} part={st.fixed} total={st.verified} bad={st.fixedPct != null && st.fixedPct >= 40} />
      </td>
      <td data-label={t('Aprobada tras corregir')}>
        <Pct value={st.passedAfterFixPct} part={st.passedAfterFix} total={st.verified} />
      </td>
      <td data-label={t('Sin superar la revisión')}>
        <Pct value={st.reviewFailedPct} part={st.reviewFailed} total={st.verified} bad={st.reviewFailedPct != null && st.reviewFailedPct >= 20} />
      </td>
      <td data-label={t('Sin verificar')}>
        <Pct value={st.unverifiedPct} part={st.unverified} total={st.tasks} bad={st.unverifiedPct != null && st.unverifiedPct >= 20} />
      </td>
      <td data-label={t('Falló o pasó a otro')}>
        <Pct value={st.failedPct} part={st.failed} total={st.tasks} bad={st.failedPct != null && st.failedPct >= 20} />
      </td>
      <td data-label={t('Tiempo (mediana)')}>{st.medianMs == null ? '—' : shortDuration(st.medianMs)}</td>
      <td data-label={t('Tokens (mediana)')}>{st.medianTokens == null ? '—' : compactTokens(st.medianTokens)}</td>
    </>
  )
}

/** ⚙ → Cómo rinde cada agente: calidad de cada uno (👍, verificación, correcciones, fallos) por dificultad. */

/** Filas por tipo de tarea: qué agente rinde mejor en imágenes, webs, código, textos o investigar. */
const CATEGORY_NAME: Record<TaskCategory, string> = {
  visual: t('Imágenes y piezas visuales'),
  web: t('Webs e interfaces'),
  code: t('Código y scripts'),
  text: t('Textos y documentos'),
  research: t('Investigar y analizar'),
  other: t('Otras')
}
const TIP: Record<ScoreTip, () => string> = {
  few: () => t('Aún hay pocas tareas para juzgarlo.'),
  fails: () => t('Falla a menudo: dale tareas más fáciles o pásalas a otro.'),
  fixes: () => t('Suele necesitar corrección: que otro revise lo suyo.'),
  reliable: () => t('Muy fiable: dale lo más difícil.'),
  ok: () => t('Va bien.')
}

/** Tarjetas de puntuación (idea de OpenCognit): una nota de 0 a 100 por agente, su letra y qué hacer con él. */
function ScoreCards({ agents }: { agents: Array<QualityStats & { agentId: string; agentName: string }> }) {
  return (
    <div className={q.scoreCards}>
      {agents.map((a) => {
        const { score, grade, tip } = agentScore(a)
        return (
          <div key={a.agentId} className={cx(q.scoreCard, grade && q[`g${grade}`])}>
            <span className={q.scoreLetter} aria-hidden="true">
              {grade ?? '—'}
            </span>
            <span className={q.scoreText}>
              <b>{a.agentName}</b>
              <span className={q.scoreNum}>{score == null ? t('Sin nota') : t('{n} / 100', { n: score })}</span>
              <span className={q.scoreTip}>{TIP[tip]()}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function QualityDialog({ onClose }: { onClose: () => void }) {
  const all = useCowork((st) => st.usageRuns)
  const project = useCowork((st) => st.live.project)
  // Se estira desde los bordes y esquinas, se maximiza y recuerda su tamaño (ResizableWin.tsx).
  const rz = useResizableWin('calidad')
  const [period, setPeriod] = useState<Period>('30d')
  const [onlyProject, setOnlyProject] = useState(false)
  const now = useNow(30_000)

  useAllUsageRuns()

  useEscapeClose(onClose)

  const from = period === 'all' ? 0 : now - (period === '7d' ? 7 : 30) * DAY
  const agents = useMemo(
    () => agentQuality(Object.values(all).filter((run) => !onlyProject || run.projectId === project?.id), from),
    [all, from, onlyProject, project?.id]
  )

  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="quality-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(r.dialog, s.dialog)} style={rz.style}>
        <header className={r.head} onDoubleClick={titleDoubleClick(rz)}>
          <Award size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id="quality-title" className={r.title}>
              {t('Cómo rinde cada agente')}
            </h2>
            <p className={r.subtitle}>
              {t('Lo que te sirvió, lo que pasó la verificación de otro agente a la primera o tras corregir, lo que no la superó, lo que quedó sin verificar y lo que falló. Por agente y por dificultad.')}
            </p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          <div className={s.controls}>
            <PeriodControls periods={PERIODS} period={period} onPeriod={setPeriod} projectName={project?.name} onlyProject={onlyProject} onOnlyProject={setOnlyProject} />
          </div>

          {!agents.length ? (
            <p className={s.empty}>{t('Todavía no hay tareas en este periodo. Cada tarea que haga un agente cuenta aquí en cuanto termine.')}</p>
          ) : (
            <>
              <ScoreCards agents={agents} />
              <div className={cx(s.tableWrap, q.wrap)}>
                <table className={cx(s.table, q.table)}>
                  <thead>
                    <tr>
                      <th scope="col">{t('Agente')}</th>
                      <th scope="col">{t('Tareas')}</th>
                      <th scope="col" title={t('De las que valoraste con 👍/👎, las que te sirvieron')}>
                        {t('Le sirvió 👍')}
                      </th>
                      <th scope="col" title={t('De las que comprobó otro agente, las que cumplían a la primera')}>
                        {t('Verificada a la primera')}
                      </th>
                      <th scope="col" title={t('De las que comprobó otro agente, las que tuvo que corregir')}>
                        {t('Necesitó corrección')}
                      </th>
                      <th scope="col" title={t('De las que comprobó otro agente con fallos, las que pasaron tras corregirlas')}>
                        {t('Aprobada tras corregir')}
                      </th>
                      <th scope="col" title={t('De las que comprobó otro agente, las que acabaron con fallos (relevo o «requiere intervención»)')}>
                        {t('Sin superar la revisión')}
                      </th>
                      <th scope="col" title={t('El verificador no dio un veredicto claro ni al pedírselo otra vez: ni aprobada ni suspendida')}>
                        {t('Sin verificar')}
                      </th>
                      <th scope="col" title={t('No pudo hacerla, o la terminó otro agente')}>
                        {t('Falló o pasó a otro')}
                      </th>
                      <th scope="col">{t('Tiempo (mediana)')}</th>
                      <th scope="col">{t('Tokens (mediana)')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agents.map((a) => (
                      <Fragment key={a.agentId}>
                        <tr className={q.agentRow}>
                          <th scope="row">
                            {a.agentName}
                            {a.tasks < QUALITY_MIN_TASKS && <span className={q.few}>{t('pocos datos')}</span>}
                          </th>
                          <Cells st={a} />
                        </tr>
                        {a.byDifficulty.length > 1 &&
                          a.byDifficulty.map((g) => (
                            <tr key={g.difficulty} className={q.subRow}>
                              <th scope="row">
                                <span className={q.subName}>{a.agentName} · </span>
                                {DIFFICULTY_LABEL[g.difficulty]}
                              </th>
                              <Cells st={g} />
                            </tr>
                          ))}
                        {a.byCategory
                          .filter((g) => g.category !== 'other')
                          .map((g) => (
                            <tr key={g.category} className={q.subRow}>
                              <th scope="row">
                                <span className={q.subName}>{a.agentName} · </span>
                                {CATEGORY_NAME[g.category]}
                              </th>
                              <Cells st={g} />
                            </tr>
                          ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={s.note}>
                {t('Cada tarea cuenta una vez por agente, aunque tuviera varios intentos o una corrección (su tiempo y sus tokens se suman). «Le sirvió» sale de tus 👍/👎 en el chat; «verificada» y «corrección», de la comprobación por otro agente (solo las tareas que cambian archivos). Las tareas que detuviste no cuentan. «Sin dato»: tareas anteriores a que se guardara la dificultad.')}
              </p>
              <p className={s.note}>
                {t('El coordinador ve estas cifras en la ficha de cada agente cuando tiene')} {QUALITY_MIN_TASKS} {t('tareas o más en 30 días, y las usa al repartir: la calidad pesa más que la velocidad y el coste.')}
              </p>
            </>
          )}
        </div>
      </div>
      {rz.grips}
    </div>
  )
}
