import { useEffect, useRef } from 'react'
import { Building2, MessageSquare } from 'lucide-react'
import { useCowork, useData, type DataSlice } from '@/store/cowork'
import { useMediaQuery } from './common/hooks'
import { TABS_QUERY } from './left/chatWidth'
import { cx } from './common/util'
import { CompactQuotas } from './header/CompactQuotas'
import { LogoMark } from './header/LogoMark'
import { ProjectSelector } from './header/ProjectSelector'
import { HeaderMenu } from './header/HeaderMenu'
import { TOGGLE_SIDEBAR_EVENT } from './sidebar/sidebarState'
import u from './common/ui.module.css'
import s from './Header.module.css'
import { t } from '@/lib/i18n'
import { keepFrameSymbols } from '@/lib/windowFrame'
import { RemolinoNav, setRemolinoVista, useRemolinoVista } from './space/RemolinoPortada'
import { WaitingPill } from './StatusBar'

function anyBusy(d: DataSlice): boolean {
  for (const id in d.runtimes) {
    const a = d.runtimes[id]?.activity
    if (a === 'thinking' || a === 'working') return true
  }
  return false
}

export function Header() {
  const mode = useCowork((st) => st.mode)
  const reduced = useCowork((st) => st.reducedEffects)
  const mobileView = useCowork((st) => st.mobileView)
  const setMobileView = useCowork((st) => st.setMobileView)
  const quotas = useData((d) => d.quotas)
  const busy = useData(anyBusy)
  const vista = useRemolinoVista()
  // Pestañas Chat / Espacio: también en ventanas de escritorio estrechas, donde el chat ocupa toda la ventana.
  const mobile = useMediaQuery(TABS_QUERY)
  // En la app de escritorio la cabecera es la barra de título: los símbolos de los botones de ventana se leen con cualquier tema.
  const headerRef = useRef<HTMLElement>(null)
  useEffect(() => (headerRef.current ? keepFrameSymbols(headerRef.current) : undefined), [])

  return (
    <header ref={headerRef} className={s.header}>
      <div className={s.brand}>
        {/* El logo abre y pliega la barra lateral (antes había un botón aparte arriba de la barra). */}
        <button
          type="button"
          className={s.logoBtn}
          data-kywai-logo
          onClick={(e) => {
            // Con el ratón no se queda marcado con el aro de foco (con el teclado sí).
            if (e.detail > 0) e.currentTarget.blur()
            // Una vuelta rápida sobre sí mismo, como el logo de la web (con «rotate» para no pisar su otro movimiento).
            if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
              e.currentTarget.querySelector('[data-logo-drops]')?.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 720, easing: 'cubic-bezier(0.3, 0.7, 0.15, 1)' })
            }
            // En Inicio, Calendario y Colab no hay barra lateral que plegar: el logo lleva a Chats, donde está.
            if (!mobile && (vista === 'inicio' || vista === 'calendario' || vista === 'grabaciones' || vista === 'colab')) return setRemolinoVista('chats')
            window.dispatchEvent(new Event(TOGGLE_SIDEBAR_EVENT))
          }}
          title={t('Abrir o plegar la barra lateral')}
          aria-label={t('Abrir o plegar la barra lateral')}
        >
          <LogoMark />
        </button>
        <span className={s.title}>kywai</span>
        {!mobile && <RemolinoNav />}
        <span className={s.divider} aria-hidden="true" />
        <span className={s.team} data-tour="equipo" title={busy ? t('Hay agentes trabajando') : t('El equipo está en espera')}>
          <span className={cx(s.teamDot, busy && s.teamDotBusy, busy && !reduced && u.pulse)} aria-hidden="true" />
          <span className={s.subtitle}>{t('Tu equipo de agentes')}</span>
          <span className="sr-only">{busy ? t('Equipo trabajando') : t('Equipo en espera')}</span>
        </span>
        {mode === 'demo' && (
          <span className={s.demoPill} title={t('Modo demo: datos simulados, sin llamadas a los agentes reales')}>
            {t('Demo')}
          </span>
        )}
        <ProjectSelector />
      </div>

      {mobile && (
        <div className={s.segmented} role="group" aria-label={t('Vista')}>
          <button
            type="button"
            className={s.segment}
            aria-pressed={mobileView === 'chat'}
            onClick={() => setMobileView('chat')}
          >
            <MessageSquare size={15} aria-hidden="true" />
            {t('Chat')}
          </button>
          <button
            type="button"
            className={s.segment}
            aria-pressed={mobileView === 'space'}
            onClick={() => setMobileView('space')}
          >
            <Building2 size={15} aria-hidden="true" />
            {t('Espacio')}
          </button>
        </div>
      )}

      {/* Una sola ficha de cuota: el resumen y, al pulsarla, cada suscripción con su detalle. */}
      <div className={s.actions} data-tour="cuota">
        {!mobile && <WaitingPill />}
        {quotas.length > 0 && <CompactQuotas quotas={quotas} />}
        {/* Tu cuenta: tu cara; abre tu tarjeta (nombre, otra cara) y los ajustes. */}
        <HeaderMenu sidebar={{ button: s.accountBtn, below: true, account: true }} />
      </div>
    </header>
  )
}
