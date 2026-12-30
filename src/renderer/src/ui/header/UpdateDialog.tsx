import { useEffect, useState } from 'react'
import { CircleCheck, Download, GitCommitHorizontal, LoaderCircle, RefreshCw, X } from 'lucide-react'
import type { UpdateStatus } from '@shared/types'
import { useCowork, useData, type DataSlice } from '@/store/cowork'
import { api, deviceUpdater, enLaApp, isClient, isEscritorio } from '@/lib/api'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './RemoteAccess.module.css'
import { t } from '@/lib/i18n'
import { pendingFromStatus } from '@/lib/updateWatch'
import { toBody } from '../common/toBody'
import { CloudUpdateProgress } from '../quota/CloudUpdateProgress'
import { InstalandoEquipo } from './InstalandoEquipo'
import { instalarEnEsteEquipo } from '@/lib/instalarEquipo'
import { DescargaKywai2Progress, pedirAVentana } from './DescargaKywai2Progress'
import { cloudUpdateNow, isNewer, oneButtonMode, refreshDeviceUpdate, updatesThisDeviceToo, updateReady } from '@/lib/updateEquipo'

/** Buscar e instalar actualizaciones desde GitHub (⚙ → Buscar actualizaciones). */
/** Agentes pensando o trabajando ahora (en cualquier proyecto). */
export function agentesOcupados(d: Pick<DataSlice, 'runtimes'>): number {
  let n = 0
  for (const id in d.runtimes) {
    const a = d.runtimes[id]?.activity
    if (a === 'thinking' || a === 'working') n++
  }
  return n
}

export function UpdateDialog({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const log = useCowork((st) => st.updateLog)
  const cloudPending = useCowork((st) => (st.updatePending?.cloud ? st.updatePending : null))
  const [cloudAskedAt, setCloudAskedAt] = useState<number | null>(null)
  const cloudAsked = cloudAskedAt !== null || typeof cloudPending?.pedido === 'number'
  // Un solo botón: solo sale cuando el espacio y este equipo tienen lista la misma versión (27 nov 2026).
  const ready = useCowork((st) => updateReady(st, !!status?.cloud && updatesThisDeviceToo()))
  const deviceInfo = useCowork((st) => st.deviceInfo)
  const equipo = useCowork((st) => st.equipoInstalando)
  const instalando = !!equipo && !equipo.fallo
  const [deviceBusy, setDeviceBusy] = useState(false)
  const [logFrom, setLogFrom] = useState(0)

  async function check(): Promise<void> {
    const a = api
    if (!a) return
    setChecking(true)
    setError(null)
    try {
      const st = await a.checkForUpdates()
      setStatus(st)
      if (st.cloud) {
        // El aviso del espacio y la versión instalada son independientes. No depender
        // del sondeo periódico ni de que el primer aviso ya haya llegado.
        const pending = await a.updatePending()
        if (!pending?.cloud) throw new Error(t('No se pudo comprobar'))
        useCowork.setState({ cloudVersion: st.cloud.version, updatePending: pending })
        if (updatesThisDeviceToo()) await refreshDeviceUpdate(st.cloud.version)
        return
      }
      // Lo que se acaba de ver enciende o apaga el aviso amarillo del botón ⚙.
      const p = pendingFromStatus(st)
      if (p) useCowork.setState({ updatePending: p })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    void check()
    useCowork.setState({ dialogoActualizar: true })
    return () => useCowork.setState({ dialogoActualizar: false })
  }, [])

  // kywai 2.0: «Descargar actualización» e «Instalar y reiniciar» se los pide a la ventana; mientras baja o instala,
  // la barra pregunta cada segundo cómo va.
  const [pedido, setPedido] = useState<'descargar' | 'instalar' | null>(null)
  // «Instalar y reiniciar» con agentes trabajando: espera a que acaben y entonces instala (idea de Hermes 1.0, 15 dic
  // 2026: reiniciar a mitad cortaba sus tareas). «Instalar ya» no espera.
  const ocupados = useData(agentesOcupados)
  const [esperando, setEsperando] = useState(false)
  const instalar = (): void => {
    setEsperando(false)
    setPedido('instalar')
    pedirAVentana('instalar')
  }
  useEffect(() => {
    if (esperando && ocupados === 0) instalar()
  }, [esperando, ocupados])
  const estadoDescarga = status?.descarga?.state
  useEffect(() => {
    // La descarga ya empezó (o falló): el botón vuelve a depender de lo que diga la ventana.
    if (pedido === 'descargar' && estadoDescarga && estadoDescarga !== 'available') setPedido(null)
  }, [pedido, estadoDescarga])
  const bajando = estadoDescarga === 'downloading' || estadoDescarga === 'installing' || pedido !== null
  useEffect(() => {
    const a = api
    if (!bajando || !a) return
    const id = setInterval(() => {
      a.checkForUpdates().then(
        (st) => setStatus(st),
        () => undefined
      )
    }, 1000)
    return () => clearInterval(id)
  }, [bajando])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !updating) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, updating])

  async function update(setAside = false): Promise<void> {
    const a = api
    if (!a || updating) return
    setLogFrom(useCowork.getState().updateLog.length)
    setUpdating(true)
    setError(null)
    try {
      const msg = await a.applyUpdate(setAside)
      // Si va bien, la app se reinicia sola; si vuelve un mensaje, es que no se pudo.
      if (msg) {
        setError(msg)
        setUpdating(false)
        void check()
      } else if (status?.release && !status.release.selfInstall) {
        // Esta app no se cambia sola (un Mac con la app en el .dmg): solo se abre la página de descarga; sigue abierta.
        setUpdating(false)
      }
    } catch (e) {
      // Por web, la conexión se corta al reiniciarse: es lo esperado.
      setError(errorText(e))
      setUpdating(false)
    }
  }

  // Cliente con kywai Cloud, el espacio sin nada pendiente y este equipo con una versión nueva: solo falta este equipo.
  const deviceWaiting = !!status?.cloud && updatesThisDeviceToo() && !cloudPending?.pending && deviceInfo?.state === 'available' && !deviceInfo.manual
  // La app 2.0 con tu espacio dentro: la app y el espacio son una sola cosa, con una sola versión y un solo botón (el equipo,
  // 19 dic 2026: «que salgan juntos»). Las dos salen del mismo «Publicar escritorio». Si por un rato no coinciden, se
  // enseña la más vieja de las dos: es la que todavía tiene que ponerse al día.
  const unaSola = !!status?.cloud && deviceUpdater()?.ventana === true
  const falloEquipo = unaSola && !cloudPending?.pending && (!deviceInfo || deviceInfo.state === 'error' || deviceInfo.state === 'unsupported')
  const comprobado = !checking && !error && !falloEquipo

  async function updateDeviceOnly(): Promise<void> {
    const app = deviceUpdater()
    const install = app?.ventana ? () => instalarEnEsteEquipo(deviceInfo?.latest ?? '?') : app?.installUpdate
    if (!install || deviceBusy) return
    // En la app 2.0, la barra dice cómo va y el botón vuelve si falla.
    setDeviceBusy(!app?.ventana)
    setError(null)
    try {
      await install()
    } catch (e) {
      setError(errorText(e))
      setDeviceBusy(false)
    }
  }

  const n = status ? (status.commitCount ?? status.commits.length) : 0
  const lines = log.slice(logFrom)
  // Cambios o commits hechos en este equipo (por ejemplo, por un agente) que impiden actualizar: se apartan.
  const localCommits = status?.localCommits ?? []
  const blockedLocal = !!status && !status.canUpdate && (!!status.localChanges?.length || localCommits.length > 0)
  // App descargada de GitHub Releases: se actualiza desde ahí y el motor dice qué versión hay.
  const cloud = status?.cloud
  const release = status?.release
  const releaseAction = release && (release.state === 'downloading' || release.state === 'downloaded' || release.state === 'available')

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="update-title" onMouseDown={(e) => e.target === e.currentTarget && !updating && onClose()}>
      <div className={s.dialog}>
        <header className={s.head}>
          <Download size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="update-title" className={s.title}>
              {t('Actualizaciones')}
            </h2>
            <p className={s.subtitle}>
              {cloud
                ? unaSola
                  ? t('Versión de kywai: {current}', { current: deviceInfo?.current && isNewer(cloud.version, deviceInfo.current) ? deviceInfo.current : cloud.version })
                  : deviceInfo?.current && updatesThisDeviceToo()
                  ? t('Tu espacio: {space} · Esta app: {device}', { space: cloud.version, device: deviceInfo.current })
                  : t('Versión de tu espacio: {current}', { current: cloud.version })
                : release ? t('Versión instalada: {current}', { current: release.current }) : status?.current ? t('Versión actual: {hash} · {date} · {subject}', { hash: status.current.hash, date: status.current.date, subject: status.current.subject }) : status ? t('Comprueba si hay cambios nuevos en GitHub.') : null}
            </p>
          </div>
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose} disabled={updating}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {cloud ? <>
            {checking && <p className={s.rowHint} role="status"><LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Consultando GitHub…')}</p>}
            {!checking && !error && falloEquipo && <p className={s.warn} role="alert">{t('No se pudo comprobar')}</p>}
            {comprobado && !cloudPending?.pending && !deviceWaiting && !equipo && <p className={s.rowLabel}>{t('Tu espacio tiene la última versión disponible. Cuando haya una nueva, aparecerá aquí el botón «Actualizar ahora».')}</p>}
            {/* Solo este equipo tiene una versión nueva. Si el espacio ya la tiene, se instala aquí; si aún la prepara, se espera. */}
            {((comprobado && deviceWaiting) || (equipo && !cloudPending?.pending)) && (
              <>
                <p className={s.rowLabel}>
                  {unaSola
                    ? t('Hay una versión nueva de kywai ({version})', { version: equipo?.descarga.version ?? deviceInfo?.latest ?? '?' })
                    : deviceInfo?.current
                    ? t('Hay una versión nueva de la app de este equipo: {current} → {version}', { current: deviceInfo.current, version: deviceInfo?.latest ?? '?' })
                    : t('Hay una versión nueva para este equipo ({version})', { version: deviceInfo?.latest ?? '?' })}
                </p>
                {equipo && <InstalandoEquipo equipo={equipo} className={equipo.fallo ? s.warn : s.rowHint} />}
                {!equipo && <p className={s.rowHint}>{ready ? (unaSola ? t('Tarda unos segundos y kywai se reabre sola.') : t('Se instala en este equipo y kywai se reabre sola. Tu espacio no se toca.')) : t('La versión {version} ya salió, pero tu espacio todavía no la tiene lista. El botón saldrá aquí cuando lo esté.', { version: deviceInfo?.latest ?? '?' })}</p>}
                {ready && !instalando && (
                  <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={deviceBusy} onClick={() => void updateDeviceOnly()}>
                    {unaSola ? t('Actualizar ahora') : t('Actualizar este equipo')}
                  </button>
                )}
              </>
            )}
            {/* Esta es la versión del espacio en la nube, no la de la app del ordenador (1.30.57). */}
            <p className={s.note}>
              {enLaApp() && updatesThisDeviceToo()
                ? t('Esta es la versión de tu espacio en kywai Cloud. «Actualizar ahora» actualiza también esta app: después kywai se reabre sola en tu espacio.')
                : isClient
                ? updatesThisDeviceToo()
                  ? t('Esta es la versión de tu espacio en kywai Cloud. «Actualizar ahora» actualiza también la app de este ordenador si hay una versión nueva (⚙ → Ajustes → Acerca de → «Actualizar este equipo» la busca a mano).')
                  : t('Esta es la versión de tu espacio en kywai Cloud. La app de este ordenador se actualiza aparte: ⚙ → Ajustes → Acerca de → «Actualizar este equipo».')
                : t('Esta es la versión de tu espacio en kywai Cloud. La app de tu ordenador se actualiza aparte, desde ella misma (⚙ → Buscar actualizaciones).')}
            </p>
            {(comprobado || cloudAsked) && cloudPending?.pending && (
              <>
                <p className={s.rowLabel}>{cloudPending.version ? t('Hay una versión nueva de kywai ({version})', { version: cloudPending.version }) : t('Hay una versión nueva de kywai')}</p>
                {cloudAsked ? (
                  <CloudUpdateProgress pending={cloudPending} askedAt={cloudAskedAt} />
                ) : (
                  <p className={s.rowHint}>
                    {ready
                      ? t('Se pone cuando tú quieras: tarda unos 30 s y lo que tengas en marcha sigue solo.') + (oneButtonMode(cloudPending) ? ' ' + t('Se actualizan tu espacio y este equipo a la vez: después kywai se reabre sola.') : '')
                      : t('La versión {version} se está terminando de preparar para este equipo. El botón saldrá aquí en cuanto esté, y actualizará todo de una vez.', { version: cloudPending.version ?? '?' })}
                  </p>
                )}
                {!cloudAsked && ready && (
                  <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => {
                      setCloudAskedAt(Date.now())
                      void cloudUpdateNow().then(
                        (m) => {
                          if (m) {
                            setError(m)
                            setCloudAskedAt(null)
                          }
                        },
                        (e) => {
                          setError(errorText(e))
                          setCloudAskedAt(null)
                        }
                      )
                    }}>
                    {t('Actualizar ahora')}
                  </button>
                )}
              </>
            )}
            {!cloudAsked && !instalando && (
              <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => void check()} disabled={checking || deviceBusy}>
                <RefreshCw size={14} className={cx(checking && u.spin)} aria-hidden="true" />
                {t('Comprobar de nuevo')}
              </button>
            )}
          </> : <>
          {isClient && (
            <p className={s.note}>
              {t('Esto actualiza el')} <strong>{t('servidor')}</strong> {t('al que estás conectado. Para actualizar este equipo (la app instalada aquí) usa «Actualizar este equipo…» en el menú ⚙.')}
            </p>
          )}
          {checking && !status ? (
            <p className={s.rowHint}>
              <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Consultando GitHub…')}
            </p>
          ) : release ? (
            release.state === 'current' ? (
              <p className={cx(s.rowLabel)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CircleCheck size={18} style={{ color: 'var(--live)' }} aria-hidden="true" />
                {status!.reason}
              </p>
            ) : (
              <p className={release.state === 'error' ? s.warn : s.rowLabel}>{status!.reason}</p>
            )
          ) : status?.descarga ? (
            <div className={s.links}>
              <p className={status.descarga.state === 'error' ? s.warn : s.rowLabel}>
                {pedido === 'instalar'
                  ? t('Instalando la versión {latest}. kywai se cierra y se vuelve a abrir sola en unos segundos.', { latest: status.descarga.version })
                  : status.reason}
              </p>
              {(pedido === 'instalar' || ['downloading', 'downloaded', 'installing'].includes(status.descarga.state)) && (
                <DescargaKywai2Progress descarga={pedido === 'instalar' ? { ...status.descarga, state: 'installing' } : status.descarga} />
              )}
              {pedido === 'descargar' && <p className={s.rowHint}>{t('Empezando la descarga…')}</p>}
              {esperando && pedido === null && (
                <p className={s.rowHint} aria-live="polite">
                  {t('Esperando a que terminen los agentes que trabajan ({n}). Se instala sola en cuanto acaben; si no quieres esperar, pulsa «Instalar ya».', { n: ocupados })}
                </p>
              )}
              {!isEscritorio && status.descarga.state !== 'installing' && <p className={s.note}>{t('Se descarga e instala desde la app de kywai de ese ordenador.')}</p>}
            </div>
          ) : status && !status.canUpdate && !n && !blockedLocal ? (
            <p className={s.warn}>{status.reason}</p>
          ) : status && n === 0 && !blockedLocal ? (
            <p className={cx(s.rowLabel)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CircleCheck size={18} style={{ color: 'var(--live)' }} aria-hidden="true" />
              {t('Tienes la última versión.')}
            </p>
          ) : status ? (
            <div className={s.links}>
              <p className={s.rowLabel}>
                {n === 0
                  ? t('No hay cambios nuevos en GitHub')
                  : status?.pendingInstall
                    ? (n === 1 ? t('Hay código descargado sin instalar (1 cambio)') : t('Hay código descargado sin instalar ({n} cambios)', { n }))
                    : n === 1
                      ? t('Hay 1 cambio nuevo')
                      : t('Hay {n} cambios nuevos', { n })}
              </p>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {status!.commits.slice(0, 12).map((c) => (
                  <li key={c.hash} style={{ display: 'flex', gap: 8, fontSize: 12.5, color: 'var(--text-2)' }}>
                    <GitCommitHorizontal size={14} aria-hidden="true" style={{ flex: 'none', marginTop: 2, color: 'var(--text-3)' }} />
                    <span>
                      {c.subject} <span style={{ color: 'var(--text-3)' }}>· {c.date}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {status && !status.canUpdate && <p className={s.warn}>{status.reason}</p>}
              {!!status?.localChanges?.length && (
                <p className={s.note}>
                  {t('Cambiados aquí:')} {status.localChanges.slice(0, 8).join(', ')}
                  {status.localChanges.length > 8 ? t(' y {n} más', { n: status.localChanges.length - 8 }) : ''}{t('. Quedarán guardados en git (')}<code>git stash list</code> {t('en la carpeta del código) por si quieres recuperarlos.')}
                </p>
              )}
              {localCommits.length > 0 && (
                <p className={s.note}>
                  {t('Commits hechos aquí:')} {localCommits.slice(0, 4).map((c) => `«${c.subject}»`).join(', ')}
                  {localCommits.length > 4 ? t(' y {n} más', { n: localCommits.length - 4 }) : ''}{t('. Se guardan en una rama')} <code>apartado/…</code> {t('del código (no se borran) y la app queda como en GitHub.')}
                </p>
              )}
            </div>
          ) : null}

          {(updating || lines.length > 0) && (
            <pre className={s.code} style={{ maxHeight: 200, overflow: 'auto', whiteSpace: 'pre-wrap', margin: 0 }} aria-live="polite">
              {lines.slice(-14).join('\n') || t('Preparando…')}
            </pre>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => void check()} disabled={checking || updating}>
              <RefreshCw size={14} className={cx(checking && u.spin)} aria-hidden="true" />
              {t('Comprobar de nuevo')}
            </button>
            {isEscritorio && status?.descarga && (status.descarga.state === 'available' || status.descarga.state === 'error') && pedido === null && (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => { setPedido('descargar'); pedirAVentana('descargar') }}>
                <Download size={14} aria-hidden="true" />
                {t('Descargar actualización')}
              </button>
            )}
            {isEscritorio && status?.descarga?.state === 'downloaded' && pedido !== 'instalar' && (
              esperando ? (
                <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={instalar}>
                  <Download size={14} aria-hidden="true" />
                  {t('Instalar ya')}
                </button>
              ) : (
                <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => (ocupados > 0 ? setEsperando(true) : instalar())}>
                  <Download size={14} aria-hidden="true" />
                  {t('Instalar y reiniciar')}
                </button>
              )
            )}
            {releaseAction && (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => void update()} disabled={updating}>
                {updating ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                {release.selfInstall ? t('Instalar y reiniciar') : t('Descargar')}
              </button>
            )}
            {n > 0 && status?.canUpdate && (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => void update()} disabled={updating}>
                {updating ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                {updating ? t('Actualizando…') : t('Actualizar y reiniciar')}
              </button>
            )}
            {blockedLocal && (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => void update(true)} disabled={updating}>
                {updating ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                {updating ? t('Actualizando…') : t('Apartar cambios y actualizar')}
              </button>
            )}
          </div>
          {updating && <p className={s.note}>{t('kywai se reiniciará al terminar (unos minutos si hay que compilar). Las tareas en curso se detendrán.')}</p>}
          </>}
        </div>

        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
