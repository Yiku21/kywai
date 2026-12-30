import { useEffect, useState, type CSSProperties } from 'react'
import { Check, Cpu, Loader2, X } from 'lucide-react'
import { useCowork } from '@/store/cowork'
import { autoSetupLocal, chooseLocalModel, useLocalSetup, type LocalSetupOption } from '@/lib/localAutoSetup'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './LocalSetupToast.module.css'
import { LocalEnginePicker } from './LocalEnginePicker'

const ENGINE_NAME = { ollama: 'Ollama', lmstudio: 'LM Studio', colibri: 'Colibri' } as const
const key = (o: LocalSetupOption): string => `${o.engine}:${o.model}`

/** Elegir el modelo entre los de tu equipo (de cualquier programa), con el sugerido marcado. */
function Chooser({ options, suggested }: { options: LocalSetupOption[]; suggested: string | null }) {
  const [pick, setPick] = useState<string>(suggested ?? key(options[0]))
  const [busy, setBusy] = useState(false)
  const chosen = options.find((o) => key(o) === pick)
  return (
    <>
      <div className={s.list} role="radiogroup" aria-label={t('Modelos de tu equipo')}>
        {options.map((o) => {
          const k = key(o)
          return (
            <button key={k} type="button" role="radio" aria-checked={pick === k} className={cx(s.option, pick === k && s.optionOn)} onClick={() => setPick(k)} title={o.model}>
              <span className={s.optionName}>{o.label}</span>
              <span className={s.tag}>{ENGINE_NAME[o.engine]}</span>
              {k === suggested ? (
                <span className={s.badge}>{t('Sugerido')}</span>
              ) : o.fit === 'tooBig' ? (
                <span className={cx(s.badge, s.badgeWarn)}>{t('No cabe')}</span>
              ) : o.fit === 'slow' ? (
                <span className={cx(s.badge, s.badgeWarn)}>{t('Lento aquí')}</span>
              ) : null}
            </button>
          )
        })}
      </div>
      {suggested && <span className={s.hint}>{t('«Sugerido» es el que mejor le va a tu equipo; puedes elegir cualquiera.')}</span>}
      <button
        type="button"
        className={cx(u.btn, u.btnSm, u.btnPrimary)}
        disabled={!chosen || busy}
        onClick={async () => {
          if (!chosen) return
          setBusy(true)
          await chooseLocalModel(chosen)
          setBusy(false)
        }}
      >
        {busy ? <Loader2 size={13} className={s.spin} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
        {chosen?.pull ? t('Descargar y usar') : t('Usar este modelo')}
      </button>
    </>
  )
}

/** Cómo va la preparación automática del agente local (localAutoSetup.ts), en una esquina, sin abrir nada. */
export function LocalSetupToast() {
  const { step, text, options, suggested, engines, agentId, setState } = useLocalSetup()
  const colibriUrl = useCowork((st) => st.config.colibriUrl) ?? ''
  const pull = useCowork((st) => st.localPull)
  const downloading = step === 'download' && pull && pull.status !== 'done' && pull.status !== 'error' && pull.status !== 'cancelled'
  const pct = pull?.total ? Math.min(100, ((pull.completed ?? 0) / pull.total) * 100) : null

  // La descarga terminó (o falló): se dice y, si fue bien, se va sola.
  useEffect(() => {
    if (step !== 'download' || !pull) return
    if (pull.status === 'done') setState({ step: 'done', text: t('Listo: tu agente local usa {model} en tu equipo.', { model: pull.model }) })
    else if (pull.status === 'error') setState({ step: 'error', text: pull.message || t('No se pudo descargar {model}', { model: pull.model }) })
    else if (pull.status === 'cancelled') setState({ step: null })
  }, [step, pull, setState])
  useEffect(() => {
    if (step !== 'done') return
    const id = setTimeout(() => setState({ step: null }), 8000)
    return () => clearTimeout(id)
  }, [step, setState])

  if (!step) return null
  const busy = step === 'lending' || step === 'start' || step === 'install' || step === 'download'
  return (
    <div className={cx(s.toast, step === 'error' && s.error)} role="status" aria-live="polite" data-exit-motion="">
      <span className={s.icon} aria-hidden="true">
        {busy ? <Loader2 size={15} className={s.spin} /> : step === 'done' ? <Check size={15} /> : <Cpu size={15} />}
      </span>
      <div className={s.body}>
        <span className={s.title}>{t('Agente local')}</span>
        <span className={s.text}>{text}</span>
        {step === 'choose' && options.length > 0 && <Chooser key={options.map(key).join('|')} options={options} suggested={suggested} />}
        {step === 'choose' && engines.length > 0 && (
          <button type="button" className={s.other} onClick={() => setState({ step: 'engine', text: t('Elige con qué programa corre tu modelo local. kywai lo instala en un clic:') })}>
            {t('Usar otro programa (Ollama, LM Studio, Colibri o AirLLM)…')}
          </button>
        )}
        {step === 'error' && agentId && (
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void autoSetupLocal(agentId)}>
            {t('Volver a probar')}
          </button>
        )}
        {step === 'engine' && agentId && <LocalEnginePicker agentId={agentId} engines={engines} colibriUrl={colibriUrl} compact />}
        {downloading && (
          <>
            <div className={cx(u.track, u.trackThin, u.trackMarca)}>
              <span className={cx(u.fill, u.fillMarca)} style={{ '--pct': `${pct ?? 3}%` } as CSSProperties} />
            </div>
            {pct != null && <span className={s.pct}>{Math.round(pct)}%</span>}
          </>
        )}
      </div>
      {!busy && (
        <button type="button" className={s.close} onClick={() => setState({ step: null })} aria-label={t('Cerrar')}>
          <X size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
