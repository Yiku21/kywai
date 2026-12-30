import { useEffect, useState } from 'react'
import { Laptop, X } from 'lucide-react'
import { useCowork } from '@/store/cowork'
import { api, clientBridge } from '@/lib/api'
import { adoptThisDevice, autoSetupLocal, canAutoSetup, sameDevice, useLocalSetup } from '@/lib/localAutoSetup'
import { LOCAL_ENGINE_LABEL, isLocalEngine } from '@shared/localEngines'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './LocalSetupToast.module.css'

const OFFER_KEY = 'kywai.equipoOferta.'
const AUTO_KEY = 'kywai.equipoAuto.'

/**
 * Avisos del agente local al cambiar de equipo (kywai cloud):
 * - «Ahora usas tu MacBook»: el espacio pasó los agentes locales a lo que hay en el equipo que tienes delante (y guardó
 *   lo del otro para cuando vuelvas). Llega con el evento bridge.device.
 * - En la app de escritorio de un equipo que aún no presta sus modelos, mientras el agente local usa los de otro: la
 *   primera vez se pasa solo a este equipo (adoptThisDevice); si después apagas el préstamo aquí, solo lo ofrece.
 */
export function DeviceSwitchToast() {
  const change = useCowork((st) => st.deviceSwitch)
  const agents = useCowork((st) => st.config.agents)
  const setupStep = useLocalSetup((st) => st.step)
  const [canSetup, setCanSetup] = useState(false)
  const [offer, setOffer] = useState<{ here: string; other: string } | null>(null)

  const localAgent = agents.find((a) => a.enabled && !a.isSubagent && isLocalEngine(a.provider))

  useEffect(() => {
    void canAutoSetup().then(setCanSetup, () => setCanSetup(false))
  }, [])

  // ¿Estás en un equipo que no presta sus modelos mientras el agente local usa los de otro?
  useEffect(() => {
    const cb = clientBridge()
    if (!cb?.info || !cb.lendState || !localAgent || !api) return
    let alive = true
    const look = async (): Promise<void> => {
      const [info, lend, engines] = await Promise.all([cb.info!().catch(() => null), cb.lendState!().catch(() => null), api!.listLocalEngines().catch(() => [])])
      if (!alive) return
      const other = engines.find((e) => !!e.device)?.device
      const here = info?.device
      let dismissed = false
      try {
        dismissed = !!here && localStorage.getItem(OFFER_KEY + here) === '1'
      } catch {
        /* sin almacenamiento: se ofrece igual */
      }
      const elsewhere = !!lend && !lend.lending && !!here && !!other && !sameDevice(here, other)
      // La primera vez en este equipo, sin preguntar: se presta y kywai aplica lo mejor que tenga (como pidió el equipo: que
      // detecte en qué equipo estás y se configure solo). Si luego apagas el préstamo aquí, ya solo se ofrece.
      let tried = true
      try {
        tried = !!here && localStorage.getItem(AUTO_KEY + here) === '1'
        if (elsewhere && !tried) localStorage.setItem(AUTO_KEY + here, '1')
      } catch {
        tried = true
      }
      if (elsewhere && !tried && localAgent) {
        setOffer(null)
        void adoptThisDevice(localAgent.id)
        return
      }
      setOffer(elsewhere && !dismissed ? { here: here!, other: other! } : null)
    }
    void look()
    const id = setInterval(() => void look(), 30_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [localAgent?.id])

  // El aviso del cambio se va solo al rato, salvo que haya algo que preparar.
  const nothingReady = !!change?.agents.some((a) => a.how === 'none')
  useEffect(() => {
    if (!change || nothingReady) return
    const id = setTimeout(() => useCowork.setState({ deviceSwitch: null }), 15_000)
    return () => clearTimeout(id)
  }, [change, nothingReady])

  // El aviso de preparación (LocalSetupToast) va en la misma esquina: mientras sale, este espera.
  if (setupStep) return null

  if (change) {
    const close = (): void => useCowork.setState({ deviceSwitch: null })
    const first = change.agents[0]
    return (
      <div className={s.toast} role="status" aria-live="polite">
        <span className={s.icon} aria-hidden="true">
          <Laptop size={15} />
        </span>
        <div className={s.body}>
          <span className={s.title}>{t('Ahora usas {device}', { device: change.device.name })}</span>
          {change.agents.map((a) => (
            <span key={a.agentId} className={s.text}>
              {a.how === 'none'
                ? t('{agent}: en este equipo no hay ningún programa de modelos encendido.', { agent: a.name })
                : t('{agent} usa aquí {model} de {engine}.', { agent: a.name, model: a.modelLabel, engine: LOCAL_ENGINE_LABEL[a.engine] })}
            </span>
          ))}
          {change.previous && <span className={s.text}>{t('Lo que elegiste en {device} queda guardado para cuando vuelvas.', { device: change.previous.name })}</span>}
          {canSetup && first && (
            <button
              type="button"
              className={cx(u.btn, u.btnSm, nothingReady && u.btnPrimary)}
              onClick={() => {
                close()
                void autoSetupLocal(first.agentId)
              }}
            >
              {nothingReady ? t('Prepararlo en este equipo') : t('Elegir otro modelo')}
            </button>
          )}
        </div>
        <button type="button" className={s.close} onClick={close} aria-label={t('Cerrar')}>
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    )
  }

  if (offer && localAgent && canSetup) {
    const dismiss = (): void => {
      try {
        localStorage.setItem(OFFER_KEY + offer.here, '1')
      } catch {
        /* sin almacenamiento: solo se cierra ahora */
      }
      setOffer(null)
    }
    return (
      <div className={s.toast} role="status" aria-live="polite">
        <span className={s.icon} aria-hidden="true">
          <Laptop size={15} />
        </span>
        <div className={s.body}>
          <span className={s.title}>{t('Estás en {device}', { device: offer.here })}</span>
          <span className={s.text}>{t('{agent} usa los modelos de {other}. ¿Usar los de este equipo? Lo de {other} queda guardado.', { agent: localAgent.name, other: offer.other })}</span>
          <button
            type="button"
            className={cx(u.btn, u.btnSm, u.btnPrimary)}
            onClick={() => {
              setOffer(null)
              void autoSetupLocal(localAgent.id)
            }}
          >
            {t('Usar los de este equipo')}
          </button>
        </div>
        <button type="button" className={s.close} onClick={dismiss} aria-label={t('Cerrar')}>
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    )
  }
  return null
}
