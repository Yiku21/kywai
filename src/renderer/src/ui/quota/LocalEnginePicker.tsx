// Con qué programa corre el agente «Modelo local»: Ollama, LM Studio, Strata, Colibri o AirLLM, cada uno con lo que es, cómo
// está en el equipo y su botón para dejarlo listo en un clic (prepareLocalEngine: instala, enciende y deja elegir el
// modelo). El que mejor encaja con el equipo va marcado como «Recomendado». Sale en «Configura Modelo local» y en el
// aviso de la esquina cuando el equipo aún no tiene ningún modelo. Antes solo se podía instalar Ollama.
import { useCallback, useEffect, useState } from 'react'
import { Check, Download, Loader2, Play } from 'lucide-react'
import type { AgentId, LocalEngineStatus } from '@shared/types'
import { AIRLLM_URL, choiceUrl, ENGINE_REASON_TEXT, isLocalEngine, LOCAL_CHOICES, LOCAL_CHOICE_LABEL, LOCAL_ENGINE_BLURB, recommendLocalEngine, type LocalChoice } from '@shared/localEngines'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { prepareLocalEngine, useLocalSetup } from '@/lib/localAutoSetup'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './LocalEnginePicker.module.css'

/**
 * Cómo está cada opción en el equipo (AirLLM y Strata se ven por su servidor, que responde por la dirección de
 * Colibri; Strata comparte el puerto 8080 con llama.cpp, así que cuenta solo si se reconoce como Strata).
 */
function stateOf(choice: LocalChoice, engines: LocalEngineStatus[], colibriUrl: string): 'ready' | 'off' | 'missing' | 'unknown' {
  const url = choiceUrl(choice)
  if (url) {
    const col = engines.find((e) => e.engine === 'colibri')
    const on = (colibriUrl === url && !!col?.running) || !!col?.found?.some((f) => f.url === url && (choice !== 'strata' || f.name === 'Strata'))
    return on ? 'ready' : 'missing'
  }
  const st = engines.find((e) => e.engine === choice)
  if (!st) return 'unknown'
  if (choice === 'colibri' && (colibriUrl === AIRLLM_URL || colibriUrl === choiceUrl('strata'))) return st.installed && !st.bridge ? 'off' : 'missing'
  return st.running ? 'ready' : st.installed ? 'off' : 'missing'
}

export function LocalEnginePicker({ agentId, engines, colibriUrl = '', compact = false, inUse = null }: { agentId: AgentId; engines: LocalEngineStatus[]; colibriUrl?: string; compact?: boolean; inUse?: LocalChoice | null }) {
  const busyStep = useLocalSetup((st) => st.step)
  const working = busyStep === 'lending' || busyStep === 'install' || busyStep === 'start' || busyStep === 'download'
  const [picked, setPicked] = useState<LocalChoice | null>(null)
  // Colibri pide un segundo toque: su instalación baja un modelo de 19 GB o más.
  const [confirm, setConfirm] = useState<LocalChoice | null>(null)
  const rec = recommendLocalEngine(engines)

  async function go(choice: LocalChoice): Promise<void> {
    const state = stateOf(choice, engines, colibriUrl)
    if ((choice === 'colibri' || choice === 'airllm' || choice === 'strata') && state === 'missing' && confirm !== choice) {
      setConfirm(choice)
      return
    }
    setConfirm(null)
    setPicked(choice)
    await prepareLocalEngine(agentId, choice)
  }

  return (
    <div className={cx(s.list, compact && s.compact)} role="list" aria-label={t('Programas para el modelo local')}>
      {LOCAL_CHOICES.map((choice) => {
        const state = stateOf(choice, engines, colibriUrl)
        const recommended = choice === rec.engine
        const busy = working && picked === choice
        const using = inUse === choice
        return (
          <div key={choice} role="listitem" className={cx(s.card, (using || (!inUse && recommended)) && s.cardRec)} aria-current={using || undefined}>
            <div className={s.head}>
              <span className={s.name}>{LOCAL_CHOICE_LABEL[choice]}</span>
              {using && <span className={cx(s.badge, s.badgeUse)}>{t('En uso')}</span>}
              {recommended && <span className={s.badge}>{t('Recomendado')}</span>}
              <span className={cx(s.state, s[`state_${state}`])}>
                {state === 'ready' ? t('listo') : state === 'off' ? t('instalado') : state === 'missing' ? t('no instalado') : '…'}
              </span>
            </div>
            {!compact && <p className={s.blurb}>{t(LOCAL_ENGINE_BLURB[choice])}</p>}
            {recommended && <p className={s.why}>{t(ENGINE_REASON_TEXT[rec.reason])}</p>}
            {confirm === choice && (
              <p className={s.warn}>
                {choice === 'colibri'
                  ? t('Colibri baja el motor y el modelo que mejor cabe en tu equipo (19 GB o más, puede tardar horas). Pulsa otra vez para empezar.')
                  : choice === 'strata'
                  ? t('Strata se instala con su instalador oficial y baja su motor y un modelo Qwen (varios GB, puede tardar un buen rato). Necesita una tarjeta gráfica NVIDIA o AMD, o un Mac con chip Apple. Pulsa otra vez para empezar.')
                  : t('AirLLM instala PyTorch (varios GB) y baja el modelo la primera vez que le pides algo. Va muy lento y no usa herramientas. Pulsa otra vez para empezar.')}
              </p>
            )}
            <button
              type="button"
              className={cx(u.btn, u.btnSm, ((!inUse && recommended) || confirm === choice) && u.btnPrimary)}
              disabled={working || (using && state === 'ready')}
              onClick={() => void go(choice)}
            >
              {busy ? (
                <Loader2 size={13} className={s.spin} aria-hidden="true" />
              ) : state === 'ready' ? (
                <Check size={13} aria-hidden="true" />
              ) : state === 'off' ? (
                <Play size={13} aria-hidden="true" />
              ) : (
                <Download size={13} aria-hidden="true" />
              )}
              {busy
                ? t('Preparando…')
                : confirm === choice
                  ? t('Sí, instalar')
                  : using && state === 'ready'
                    ? t('En uso')
                    : state === 'ready'
                    ? t('Usar este')
                    : state === 'off'
                      ? t('Encender y usar')
                      : t('Instalar en un clic')}
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** El selector con sus datos: pide a la app cómo está cada programa (y lo vuelve a mirar al terminar cada paso). */
export function LocalEngineChooser({ agentId }: { agentId: AgentId }) {
  const [engines, setEngines] = useState<LocalEngineStatus[] | null>(null)
  const colibriUrl = useCowork((st) => st.config.colibriUrl) ?? ''
  // El programa que usa ahora el agente (su proveedor guarda el motor; AirLLM va por la dirección de Colibri).
  const provider = useCowork((st) => st.config.agents.find((x) => x.id === agentId)?.provider)
  const inUse: LocalChoice | null =
    provider === 'colibri' && colibriUrl === AIRLLM_URL ? 'airllm' : provider === 'colibri' && colibriUrl === choiceUrl('strata') ? 'strata' : isLocalEngine(provider) ? provider : null
  const step = useLocalSetup((st) => st.step)
  const load = useCallback(async () => {
    if (!api) return
    const list = await api.listLocalEngines().catch(() => [] as LocalEngineStatus[])
    setEngines(list)
  }, [])
  useEffect(() => {
    void load()
  }, [load, step])
  if (!engines) {
    return (
      <p className={s.loading}>
        <Loader2 size={13} className={s.spin} aria-hidden="true" /> {t('Mirando qué programas hay en tu equipo…')}
      </p>
    )
  }
  return (
    <>
      <p className={s.intro}>{t('Elige con qué programa corre tu modelo local. kywai lo instala, lo enciende y te deja elegir el modelo; «Recomendado» es el que mejor encaja con tu equipo.')}</p>
      <LocalEnginePicker agentId={agentId} engines={engines} colibriUrl={colibriUrl} inUse={inUse} />
    </>
  )
}
