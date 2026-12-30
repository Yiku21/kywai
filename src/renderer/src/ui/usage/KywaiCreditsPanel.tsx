import { useEffect, useState } from 'react'
import { Coins, ExternalLink, Gift, Radio } from 'lucide-react'
import type { KywaiCreditKind, KywaiCreditsState } from '@shared/types'
import type { LiveVoiceStatus } from '@shared/liveVoice'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './UsageDialog.module.css'
import { locale, t } from '@/lib/i18n'

/** En qué se gastan los créditos kywai (mismos tipos que el libro de movimientos del portal). */
const KIND_LABEL: Record<KywaiCreditKind | 'otro', string> = {
  imagen: t('Imágenes con IA (GPU de kywai)'),
  aspecto: t('Aspecto de agentes'),
  modelo3d: t('Modelos 3D de agentes'),
  voz: t('Hablar con kywai (voz)'),
  voz_paquete: t('Paquetes de minutos de voz'),
  apps: t('Acciones extra de Apps conectadas'),
  modelo: t('Agente kywai'),
  ajuste: t('Ajuste de administración'),
  devolucion: t('Devoluciones'),
  bienvenida: t('Regalo de bienvenida'),
  plan: t('Créditos del mes'),
  recarga: t('Recarga'),
  otro: t('Otros')
}

const n = (v: number): string => v.toLocaleString(locale())

/**
 * Prueba gratis de kywai Cloud (plan de 10 $): cuántos días quedan, cuándo y cuánto se cobrará, y el enlace a Mi cuenta para
 * cancelarla. Solo sale mientras la prueba está en curso (el portal manda `trial`).
 */
function TrialCard({ trial, planUrl }: { trial: { endsAt: number; canceled: boolean; price: number }; planUrl: string }) {
  const days = Math.max(0, Math.ceil((trial.endsAt - Date.now()) / 86_400_000))
  const date = new Date(trial.endsAt).toLocaleDateString(locale())
  return (
    <div className={s.trialCard} role="status">
      <Gift size={20} aria-hidden="true" className={s.trialIcon} />
      <div className={s.trialBody}>
        <strong>{t('Prueba gratis de kywai Cloud')}</strong>
        <span>{days === 1 ? t('Te queda 1 día de prueba') : t('Te quedan {n} días de prueba', { n: days })}</span>
        <span className={trial.canceled ? s.trialOk : s.trialCharge}>
          {trial.canceled
            ? t('Prueba cancelada: no se te cobrará nada. Sigues con tu espacio hasta el {date}.', { date })
            : t('El {date} se cobrarán {price} $ a tu tarjeta guardada, salvo que canceles antes. No hay reembolso tras el cobro.', { date, price: trial.price })}
        </span>
      </div>
      <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(planUrl)}>
        {trial.canceled ? t('Ver mi plan') : t('Gestionar o cancelar')}
        <ExternalLink size={12} aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * Los minutos de voz del mes, que comparten kywai pocket y «Hablar con kywai». Solo en kywai Cloud, que lleva la cuenta;
 * fuera no hay tarjeta.
 */
function VoiceCard({ label }: { label: string }) {
  const [st, setSt] = useState<LiveVoiceStatus | null>(null)
  useEffect(() => {
    let alive = true
    api?.liveVoiceStatus?.().then(
      (x) => alive && setSt(x),
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [])
  const used = st?.kywai?.usedMinutes ?? st?.usedMinutes
  const plan = st?.kywai?.freeMinutes ?? st?.limitMinutes
  const pack = st?.kywai?.packMinutes ?? st?.packMinutes ?? 0
  if (used === undefined || plan === undefined) return null
  return (
    <div className={s.card}>
      <span className={s.cardLabel}>{label}</span>
      <span className={s.cardBig}>{t('{used} de {plan} min', { used: n(used), plan: n(plan) })}</span>
      <span className={s.cardSub}>
        {pack > 0 ? t('de tu plan este mes, también al hablar con kywai · y {n} min de paquetes', { n: n(pack) }) : t('de tu plan este mes, también al hablar con kywai')}
      </span>
    </div>
  )
}

/** Solo kywai pocket: los créditos y los minutos de voz que gastó en el periodo, y los que quedan del plan. */
function PocketSpent({ pocket, from }: { pocket?: { credits: number; seconds: number; countedSince: number }; from: number }) {
  if (!pocket) return <p className={s.muted}>{t('Tu cuenta kywai aún no da este dato. Llegará con la próxima actualización de la nube.')}</p>
  const minutes = Math.round(pocket.seconds / 6) / 10
  return (
    <>
      <div className={s.cards} data-focus-blur="">
        <div className={cx(s.card, s.creditsCard)}>
          <span className={s.cardLabel}>{t('Hablado')}</span>
          <span className={s.cardBig}>{t('{n} min', { n: n(minutes) })}</span>
          <span className={s.cardSub}>{t('con kywai pocket en este periodo')}</span>
        </div>
        <div className={s.card}>
          <span className={s.cardLabel}>{t('Gastados')}</span>
          <span className={s.cardBig}>{t('{credits} créditos', { credits: n(pocket.credits) })}</span>
          <span className={s.cardSub}>{t('en voz, pasados los minutos de tu plan · 1 crédito = 0,01 $')}</span>
        </div>
        <VoiceCard label={t('Minutos de tu plan')} />
      </div>
      {(pocket.countedSince === 0 || from < pocket.countedSince) && (
        <p className={s.note}>
          {pocket.countedSince
            ? t('Los minutos de kywai pocket se apuntan por separado desde el {date}; lo hablado antes no sale aquí.', { date: new Date(pocket.countedSince).toLocaleDateString(locale()) })
            : t('Aún no hay minutos de kywai pocket apuntados. Saldrán aquí la próxima vez que hables con él.')}
        </p>
      )}
    </>
  )
}

/**
 * Créditos kywai en «Uso y coste»: cuántos quedan, cuántos se gastaron en el periodo y en qué, con el enlace para
 * recargar. Solo sale con cuenta kywai (en la nube, o en tu equipo enlazado por Apps conectadas).
 */
export function KywaiCreditsPanel({ from, pocket }: { from: number; /** Solo lo de kywai pocket. */ pocket?: boolean }) {
  const [state, setState] = useState<KywaiCreditsState | null>(null)
  // «7 días» se mueve con el reloj: redondeado al minuto para no preguntar al portal cada pocos segundos.
  const since = Math.floor(from / 60_000) * 60_000

  useEffect(() => {
    let alive = true
    const load = (): void => {
      api?.getKywaiCredits(since).then(
        (st) => alive && setState(st),
        () => alive && setState({ status: 'error', reason: 'down' })
      )
    }
    load()
    // Con la ventana abierta, se pone al día cada minuto (una imagen recién hecha se ve sin cerrar y abrir).
    const timer = window.setInterval(load, 60_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [since])

  if (!state) return null
  // Sin cuenta kywai (instalación propia sin enlazar): una línea para enlazarla, no un hueco sin explicación.
  if (state.status === 'none')
    return (
      <p className={s.note}>
        {t('Tus créditos kywai salen aquí cuando enlazas este equipo con tu cuenta kywai.')}{' '}
        <button type="button" className={s.link} onClick={() => useCowork.setState({ modelosOpen: null, usageRunId: null, settingsTab: 'extensions' })}>
          {t('Enlazar mi cuenta kywai')}
        </button>
      </p>
    )

  const top = state.status === 'ok' ? Math.max(1, ...state.byKind.map((k) => k.credits)) : 1
  const topUp = state.status === 'ok' && !state.unlimited ? state.topUpUrl : null

  return (
    <section className={s.section} aria-labelledby="usage-credits">
      <div className={s.creditsHead}>
        <h3 id="usage-credits" className={s.h3}>
          {pocket ? <Radio size={14} aria-hidden="true" className={s.creditsIcon} /> : <Coins size={14} aria-hidden="true" className={s.creditsIcon} />}
          {pocket ? t('Voz de kywai pocket') : t('Créditos kywai')}
        </h3>
        {topUp && (
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(topUp)}>
            {t('Recargar créditos')}
            <ExternalLink size={12} aria-hidden="true" />
          </button>
        )}
      </div>

      {state.status === 'error' ? (
        <p className={s.muted}>
          {state.reason === 'auth'
            ? t('Tu cuenta kywai no aceptó la conexión de este equipo. Vuelve a enlazarla en Ajustes → Conectores.')
            : state.reason === 'old'
              ? t('Tu cuenta kywai aún no da este dato. Llegará con la próxima actualización de la nube.')
              : t('No se pudo leer tu saldo de créditos kywai ahora. Se volverá a intentar en un minuto.')}
        </p>
      ) : pocket ? (
        <PocketSpent pocket={state.pocket} from={from} />
      ) : (
        <>
          {state.trial && <TrialCard trial={state.trial} planUrl={new URL('/cuenta/pagos', state.topUpUrl).href} />}
          <div className={s.cards} data-focus-blur="">
            <div className={cx(s.card, s.creditsCard)}>
              <span className={s.cardLabel}>{t('Te quedan')}</span>
              <span className={s.cardBig}>{state.unlimited ? t('Ilimitados') : n(state.total)}</span>
              <span className={s.cardSub}>
                {state.unlimited
                  ? t('cuenta de administración: no se descuenta nada')
                  : state.plan
                  ? t('{month} del plan {plan} este mes · {bought} comprados', { month: n(state.month), plan: state.plan, bought: n(state.bought) })
                  : t('{bought} comprados o de regalo (no caducan)', { bought: n(state.bought) })}
              </span>
            </div>
            <div className={s.card}>
              <span className={s.cardLabel}>{t('Gastados')}</span>
              <span className={s.cardBig}>{n(state.spent)}</span>
              <span className={s.cardSub}>
                {state.unlimited ? t('lo que habría costado en este periodo · 1 crédito = 0,01 $') : t('en este periodo · 1 crédito = 0,01 $')}
              </span>
            </div>
            <div className={s.card}>
              <span className={s.cardLabel}>{t('Añadidos')}</span>
              <span className={s.cardBig}>{n(state.added)}</span>
              <span className={s.cardSub}>{t('del plan, recargas y regalos en este periodo')}</span>
            </div>
            <VoiceCard label={t('Voz de kywai pocket')} />
          </div>

          {state.byKind.length ? (
            <ul className={s.creditKinds} aria-label={t('En qué se gastaron')}>
              {state.byKind.map((k) => (
                <li key={k.kind}>
                  <span className={s.creditKindName}>{KIND_LABEL[k.kind]}</span>
                  <span className={cx(u.track, s.creditTrack)} aria-hidden="true">
                    <span className={u.fill} style={{ width: `${Math.max(3, Math.round((k.credits / top) * 100))}%` }} />
                  </span>
                  <span className={s.creditKindNum}>
                    {t('{credits} créditos', { credits: n(k.credits) })}
                    {k.times > 0 && <span className={s.muted}> · {k.times === 1 ? t('1 vez') : t('{n} veces', { n: k.times })}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.muted}>{t('No has gastado créditos kywai en este periodo.')}</p>
          )}
          <p className={s.note}>
            {t('Los créditos kywai pagan lo que kywai hace con sus propias claves (imágenes con la GPU de kywai, aspecto de agentes, voz…). Lo que haces con tus suscripciones o tus claves no los gasta.')}
          </p>
        </>
      )}
    </section>
  )
}
