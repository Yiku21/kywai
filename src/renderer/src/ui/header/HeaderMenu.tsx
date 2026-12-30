import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Award, BarChart3, Boxes, Store, BookOpenText, Cloud, Coffee, Images, Compass, LogOut, Download, DownloadCloud, Globe, History, LifeBuoy, MessageSquareWarning, Monitor, Server, Settings, ShieldCheck, Shuffle, UserCheck, Volume2, VolumeX } from 'lucide-react'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { UpdateDialog } from './UpdateDialog'
import { HistorialNovedades } from './HistorialNovedades'
import { hasPendingUpdate } from '@/lib/updateWatch'
import { oneButtonMode, updateReady } from '@/lib/updateEquipo'
import { ROLE_TITLE, explainWhere, useWhere } from './useWhere'
import { AccessSelect } from '../settings/AccessSelect'
import { openDonate, openSettings } from '../settings/openSettings'
import { isMuted, isSfxMuted, isVoiceMuted, setMuted, setSfxMuted, setVoiceMuted, subscribeAudio } from '@/lib/audio'
import { openProblemReport } from '../settings/ProblemReportDialog'
import { INTRO_EVENT } from '../tour/introTourPasos'
import { menuKeyNav, Popover } from '../common/Popover'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './HeaderMenu.module.css'
import { t } from '@/lib/i18n'
import { faceSeed, faceUri, randomFace } from '@/lib/myFace'
import { myAccountUrl } from './myAccount'

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const SETTINGS_KEYS = MAC ? '⌘,' : 'Ctrl+,'

const everythingMuted = (): boolean => isMuted() && isSfxMuted() && isVoiceMuted()

/** Una fila de «Ajustes rápidos»: icono, nombre y su control a la derecha. */
function Quick({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className={cx(s.item, s.static, s.quick)}>
      <span className={s.itemIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={s.itemLabel}>{label}</span>
      <span className={s.quickCtl}>{children}</span>
    </div>
  )
}

function QuickSwitch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={s.switchBtn} onClick={onChange}>
      <span className={cx(u.switch, on && u.switchOn)} aria-hidden="true" />
    </button>
  )
}

/**
 * La rueda ⚙ del pie de la barra lateral. Arriba, los interruptores que más se tocan (sonido, permisos y visto bueno a
 * cada plan); debajo, «Uso y coste», la versión nueva si la hay y «Todos los ajustes…». Tema, Interfaz e Idioma solo
 * están en la ventana de Ajustes (23 nov 2026: «esos no tienen por qué estar ahí»), igual que el resto.
 */
export function HeaderMenu({
  sidebar
}: {
  sidebar: {
    button: string
    /** Barra horizontal: el menú se abre hacia abajo, no a la derecha. */
    below?: boolean
    /** Botón de cuenta (arriba a la derecha): tu cara en vez de la rueda, y el menú empieza con tu tarjeta. */
    account?: boolean
  }
}) {
  const mode = useCowork((st) => st.mode)
  const hasBackend = useCowork((st) => st.hasBackend)
  const approval = useCowork((st) => st.config.planApproval === true)
  const [open, setOpen] = useState(false)
  const [updateOpen, setUpdateOpen] = useState(false)
  const [novedadesOpen, setNovedadesOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const silent = useSyncExternalStore(subscribeAudio, everythingMuted, everythingMuted)
  // Versión nueva esperando: la rueda y la opción de actualizar brillan en amarillo.
  const pending = useCowork((st) => st.updatePending)
  const deviceUpdate = useCowork((st) => st.deviceUpdate)
  const deviceInfo = useCowork((st) => st.deviceInfo)
  const cloudVersion = useCowork((st) => st.cloudVersion)
  const glow = hasPendingUpdate({ updatePending: pending, deviceUpdate, deviceInfo, cloudVersion })
  // Un solo aviso para la nube y este equipo (cliente de escritorio con kywai Cloud): sale cuando las dos tienen lista la misma versión.
  const oneButton = oneButtonMode(pending)
  const serverPending = oneButton ? updateReady({ updatePending: pending, deviceUpdate, deviceInfo, cloudVersion }) : !!pending?.pending
  const pendingHint = pending?.version
    ? t('Versión {version} lista', { version: pending.version })
    : pending?.commits
      ? pending.commits === 1
        ? t('1 cambio nuevo en GitHub')
        : t('{n} cambios nuevos en GitHub', { n: pending.commits })
      : ''
  const where = useWhere()
  // Tu cara (la misma del chat) y tu nombre, para el botón de cuenta.
  const seed = useCowork((st) => (st.mode === 'live' ? faceSeed(st.config.face, st.config.serverName) : faceSeed()))
  const canChangeFace = mode === 'live' && !!api?.setFace
  const account = !!sidebar.account
  const accountName = where?.host || t('Tú')
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  const live = mode === 'live' && !!api
  // En un espacio de kywai Cloud (navegador o ventana de la app): volver al portal Mi cuenta.
  const accountPortal = myAccountUrl()
  const go = (fn: () => void) => () => {
    setOpen(false)
    fn()
  }
  const toggleSound = (): void => {
    const off = !everythingMuted()
    setMuted(off)
    setSfxMuted(off)
    setVoiceMuted(off)
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={cx(sidebar.button, glow && s.glowBtn)}
        aria-label={account ? t('Tu cuenta y ajustes') : glow ? t('Ajustes y más opciones · hay una actualización pendiente') : t('Ajustes y más opciones')}
        title={glow ? t('Hay una actualización pendiente') : account ? t('Tu cuenta y ajustes') : t('Ajustes y más opciones')}
        data-update-pending={glow || undefined}
        data-tour={account ? 'cuenta' : 'ajustes'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {account ? <img className={s.accountFace} src={faceUri(seed)} alt="" draggable={false} /> : <Settings size={17} aria-hidden="true" />}
      </button>

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={btnRef}
        align="end"
        side={sidebar.below ? 'below' : 'right'}
        role="menu"
        ariaLabel={account ? t('Tu cuenta y ajustes') : t('Ajustes y más opciones')}
        id={menuId}
        className={s.menu}
        initialFocus="first"
        onKeyDown={menuKeyNav}
      >
        {account && (
          <>
            <div className={s.accountCard}>
              <img className={s.accountCardFace} src={faceUri(seed)} alt="" width={44} height={44} draggable={false} />
              <span className={s.accountText}>
                <span className={s.accountName}>{accountName}</span>
                {where && <span className={s.itemHint}>{ROLE_TITLE[where.role]}</span>}
              </span>
            </div>
            {canChangeFace && (
              <button type="button" role="menuitem" className={s.item} onClick={() => void api?.setFace?.(randomFace()).catch(() => {})}>
                <Shuffle size={16} aria-hidden="true" className={s.itemIcon} />
                <span className={s.itemLabel}>{t('Otra cara')}</span>
              </button>
            )}
            <div className={s.sep} role="separator" />
          </>
        )}
        {where && !account && (
          <>
            <div
              role="menuitem"
              aria-disabled="true"
              className={cx(s.item, s.static, s.where, s[`where_${where.role}`])}
              data-role-badge={where.role}
              title={explainWhere(where)}
            >
              {where.role === 'server' ? (
                <Server size={16} aria-hidden="true" className={s.whereIcon} />
              ) : where.role === 'client' ? (
                <Monitor size={16} aria-hidden="true" className={s.whereIcon} />
              ) : where.role === 'cloud' ? (
                <Cloud size={16} aria-hidden="true" className={s.whereIcon} />
              ) : (
                <Globe size={16} aria-hidden="true" className={s.whereIcon} />
              )}
              <span className={cx(s.itemLabel, s.whereLabel)}>
                {ROLE_TITLE[where.role]}
                {where.role !== 'server' && where.host ? ` → ${where.host}` : where.host ? ` · ${where.host}` : ''}
              </span>
            </div>
            <div className={s.sep} role="separator" />
          </>
        )}

        <div role="group" aria-label={t('Ajustes rápidos')}>
          <Quick icon={silent ? <VolumeX size={16} /> : <Volume2 size={16} />} label={t('Sonido')}>
            <QuickSwitch on={!silent} label={t('Sonido')} onChange={toggleSound} />
          </Quick>
          {hasBackend && (
            <Quick icon={<ShieldCheck size={16} />} label={t('Permisos')}>
              <AccessSelect className={s.select} onError={setError} />
            </Quick>
          )}
          {hasBackend && (
            <Quick icon={<UserCheck size={16} />} label={t('Visto bueno a cada plan')}>
              <QuickSwitch
                on={approval}
                disabled={!live}
                label={t('Pedir mi visto bueno a cada plan')}
                onChange={() => {
                  setError(null)
                  void api?.setPlanApproval(!approval).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
                }}
              />
            </Quick>
          )}
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
        </div>
        <div className={s.sep} role="separator" />

        {hasBackend && (
          <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ modelosOpen: 'locales', usageRunId: null }))}>
            <Boxes size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemLabel}>{t('Modelos…')}</span>
          </button>
        )}
        {hasBackend && (
          <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ modelosOpen: 'uso', usageRunId: null }))}>
            <BarChart3 size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemLabel}>{t('Uso y coste…')}</span>
          </button>
        )}
        {hasBackend && (
          <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ storeOpen: true }))}>
            <Store size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemLabel}>{t('Tienda…')}</span>
          </button>
        )}
        <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ galleryOpen: true }))}>
          <Images size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Galería de resultados…')}</span>
        </button>
        {hasBackend && (
          <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ knowledgeOpen: true }))}>
            <BookOpenText size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemLabel}>{t('Qué sabe cada agente…')}</span>
          </button>
        )}
        {hasBackend && (
          <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ qualityOpen: true }))}>
            <Award size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemLabel}>{t('Cómo rinde cada agente…')}</span>
          </button>
        )}
        {hasBackend && serverPending && (
          <button type="button" role="menuitem" className={cx(s.item, s.glowItem)} onClick={go(() => setUpdateOpen(true))}>
            <Download size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>{t('Actualizar kywai…')}</span>
              {pendingHint && <span className={s.itemHint}>{pendingHint}</span>}
            </span>
          </button>
        )}
        {hasBackend && deviceUpdate && !oneButton && (
          <button type="button" role="menuitem" className={cx(s.item, s.glowItem)} onClick={go(() => openSettings('about'))}>
            <DownloadCloud size={16} aria-hidden="true" className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>{t('Actualizar este equipo…')}</span>
              <span className={s.itemHint}>{t('Versión {version} lista', { version: deviceUpdate })}</span>
            </span>
          </button>
        )}
        <button type="button" role="menuitem" className={s.item} onClick={go(() => openSettings())}>
          <Settings size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Todos los ajustes…')}</span>
          <kbd className={s.kbd}>{SETTINGS_KEYS}</kbd>
        </button>

        <div className={s.sep} role="separator" />
        <button type="button" role="menuitem" className={s.item} onClick={go(() => useCowork.setState({ helpOpen: true }))}>
          <LifeBuoy size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Ayuda y guía…')}</span>
        </button>
        <button type="button" role="menuitem" className={s.item} onClick={go(() => setNovedadesOpen(true))}>
          <History size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Novedades…')}</span>
        </button>
        <button type="button" role="menuitem" className={s.item} onClick={go(() => window.dispatchEvent(new Event(INTRO_EVENT)))}>
          <Compass size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Ver la introducción')}</span>
        </button>
        <button type="button" role="menuitem" className={s.item} onClick={go(openProblemReport)}>
          <MessageSquareWarning size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Reportar un problema…')}</span>
        </button>
        <button type="button" role="menuitem" className={s.item} onClick={go(openDonate)}>
          <Coffee size={16} aria-hidden="true" className={s.itemIcon} />
          <span className={s.itemLabel}>{t('Apoyar kywai')}</span>
        </button>
        {accountPortal && (
          <>
            <div className={s.sep} role="separator" />
            <button type="button" role="menuitem" className={s.item} onClick={go(() => window.location.assign(accountPortal))}>
              <LogOut size={16} aria-hidden="true" className={s.itemIcon} />
              <span className={s.itemLabel}>{t('Volver a Mi cuenta')}</span>
            </button>
          </>
        )}
      </Popover>
      {/* En el cuerpo de la página: dentro de la barra lateral quedaría debajo del chat (su capa la encierra). */}
      {updateOpen && createPortal(<UpdateDialog onClose={() => setUpdateOpen(false)} />, document.body)}
      {novedadesOpen && <HistorialNovedades onClose={() => setNovedadesOpen(false)} />}
    </>
  )
}
