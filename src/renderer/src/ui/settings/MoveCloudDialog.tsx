import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck, CloudUpload, ExternalLink, LoaderCircle, Save, X } from 'lucide-react'
import type { MoveCloudProgress, MoveCloudScan, ReleaseUpdate } from '@shared/types'
import { api as engine, backupApi, moveCloudApi } from '@/lib/api'
import { BackupDialog } from './BackupDialog'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from '../header/RemoteAccess.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'
import { ReportRow, size } from './moveRows'

/**
 * «Pasar a kywai cloud» (Ajustes → General): lleva todo lo de esta self host a tu espacio en la nube. `onUseHere` (app
 * de escritorio): al terminar, el botón abre el espacio en esta misma ventana en vez de en el navegador.
 */
export function MoveCloudDialog({ onClose, onUseHere }: { onClose: () => void; onUseHere?: (origin: string) => void }) {
  const api = moveCloudApi()
  const [scan, setScan] = useState<MoveCloudScan | null>(null)
  const [skip, setSkip] = useState<string[]>([])
  const [p, setP] = useState<MoveCloudProgress>({ step: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [backup, setBackup] = useState(false)
  /** Qué hacer con lo que ya hay en tu espacio (1.30.64): fusionar (lo de siempre) o reemplazar, que pide confirmar. */
  const [mode, setMode] = useState<'fusionar' | 'reemplazar'>('fusionar')
  const [sure, setSure] = useState(false)
  /** Versión nueva de ESTA app (1.30.57): mejor ponerla antes de mudarse, que la mudanza va más segura con la última. */
  const [newer, setNewer] = useState<ReleaseUpdate | null>(null)
  const [updating, setUpdating] = useState(false)
  const working = p.step !== 'idle' && p.step !== 'done' && p.step !== 'error'

  useEffect(() => {
    if (!api) return
    void api.moveCloudStatus().then(setP)
    void api.moveCloudScan().then(setScan, (e) => setError(errorText(e)))
    void engine?.checkForUpdates().then(
      (st) => {
        const r = st.release
        if (r && (r.state === 'available' || r.state === 'downloading' || r.state === 'downloaded')) setNewer(r)
      },
      () => undefined
    )
  }, [])
  useEffect(() => {
    if (!api || !working) return
    const id = setInterval(() => void api.moveCloudStatus().then(setP), 1000)
    return () => clearInterval(id)
  }, [working])

  if (!api) return null
  const bring = scan ? scan.bytes + scan.workDirs.filter((w) => !w.blocked && !skip.includes(w.projectId)).reduce((n, w) => n + w.bytes, 0) : 0
  const start = (): void => {
    setError(null)
    setP({ step: 'scan' })
    void api.moveCloudStart(skip, mode).then(() => api.moveCloudStatus().then(setP))
  }
  const cancel = (): void => void api.moveCloudCancel().then(() => setP({ step: 'idle' }))

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="move-cloud-title" onMouseDown={(e) => e.target === e.currentTarget && !working && onClose()}>
      <div className={s.dialog}>
        <header className={s.head}>
          <CloudUpload size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="move-cloud-title" className={s.title}>
              {t('Pasar a kywai cloud')}
            </h2>
            <p className={s.subtitle}>{t('Lleva tus chats, proyectos, agentes y ajustes a tu espacio en la nube. Esta instalación no se toca.')}</p>
          </div>
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose} disabled={working}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {p.step === 'idle' && (
            <>
              {!scan && !error && (
                <p className={s.rowHint}>
                  <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Mirando qué hay que llevar…')}
                </p>
              )}
              {newer && (
                <p className={s.note} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {newer.latest ? t('Hay una versión nueva de esta app ({version}). Ponla antes de pasar a la nube: la mudanza va más segura con la última.', { version: newer.latest }) : t('Hay una versión nueva de esta app. Ponla antes de pasar a la nube: la mudanza va más segura con la última.')}
                  <button
                    type="button"
                    className={cx(u.btn, u.btnPrimary, u.btnSm)}
                    disabled={updating || !engine}
                    onClick={() => {
                      setUpdating(true)
                      void engine!.applyUpdate().then(
                        (m) => {
                          if (m) setError(m)
                          setUpdating(false)
                        },
                        (e) => {
                          setError(errorText(e))
                          setUpdating(false)
                        }
                      )
                    }}
                  >
                    {updating ? t('Un momento…') : newer.selfInstall ? t('Actualizar ahora') : t('Descargar')}
                  </button>
                </p>
              )}
              {scan && (
                <>
                  <p className={s.rowLabel}>{t('Se llevan {files} archivos ({size}): chats, proyectos, memoria, habilidades, rutinas, agentes, ajustes y claves (cifradas).', { files: scan.files, size: size(scan.bytes) })}</p>
                  {scan.workDirs.length > 0 && (
                    <div className={s.links}>
                      <p className={s.rowText}>{t('Carpetas de trabajo de tus proyectos:')}</p>
                      {scan.workDirs.map((w) => (
                        <label key={w.projectId} className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input type="checkbox" disabled={!!w.blocked} checked={!w.blocked && !skip.includes(w.projectId)} onChange={(e) => setSkip((k) => (e.currentTarget.checked ? k.filter((x) => x !== w.projectId) : [...k, w.projectId]))} />
                          <span>
                            <strong>{w.name}</strong> · {w.blocked ? t(w.blocked) : size(w.bytes)}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  <fieldset className={s.links} style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className={s.rowText}>{t('¿Qué hacemos con lo que ya hay en tu espacio de kywai cloud?')}</legend>
                    <label className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <input type="radio" name="move-cloud-mode" checked={mode === 'fusionar'} onChange={() => setMode('fusionar')} />
                      <span>
                        <strong>{t('Fusionar (recomendado)')}</strong> · {t('Llevas todo lo de aquí y se queda lo que ya tenías en la nube. Si un archivo está en los dos sitios, gana el de aquí y el de la nube se guarda en la copia previa.')}
                      </span>
                    </label>
                    <label className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <input
                        type="radio"
                        name="move-cloud-mode"
                        checked={mode === 'reemplazar'}
                        onChange={() => {
                          setMode('reemplazar')
                          setSure(false)
                        }}
                      />
                      <span>
                        <strong>{t('Reemplazar')}</strong> · {t('Se vacía tu espacio de la nube (chats, proyectos, agentes, ajustes y archivos) y queda solo lo que llevas de aquí. Tu cuenta, tus créditos y tu plan no se tocan.')}
                      </span>
                    </label>
                  </fieldset>
                  {mode === 'reemplazar' && (
                    <div className={s.warn} role="alert">
                      <p style={{ margin: 0 }}>{t('Se borrará lo que hay ahora en tu espacio de kywai cloud. Antes se guarda todo en la copia previa del espacio, por si quieres recuperarlo. No se vacía nada hasta que la subida llega entera.')}</p>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.currentTarget.checked)} />
                        <span>{t('Entiendo que lo de la nube se sustituye por lo de aquí')}</span>
                      </label>
                    </div>
                  )}
                  <p className={s.note}>{t('Tendrás que volver a iniciar sesión en Claude, Codex y Gemini dentro de kywai cloud. Tus apps conectadas ya están en tu cuenta.')}</p>
                  <p className={s.rowText}>{t('Total: {size}', { size: size(bring) })}</p>
                  {backupApi() && (
                    <p className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {t('Por si acaso, puedes guardar antes una copia de seguridad en este equipo.')}
                      <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => setBackup(true)}>
                        <Save size={14} aria-hidden="true" /> {t('Guardar copia…')}
                      </button>
                    </p>
                  )}
                </>
              )}
            </>
          )}

          {p.step === 'scan' && (
            <p className={s.rowHint}>
              <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Preparando…')}
            </p>
          )}
          {p.step === 'link' && (
            <>
              <p className={s.rowLabel}>{t('Se abrió Mi cuenta en tu navegador. Inicia sesión y comprueba que muestra este mismo código:')}</p>
              <p className={s.pinCode}>{p.code}</p>
              <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => void api.moveCloudOpen()}>
                <ExternalLink size={14} aria-hidden="true" /> {t('Volver a abrir Mi cuenta')}
              </button>
            </>
          )}
          {p.step === 'upload' && (
            <>
              <p className={s.rowLabel}>{t('Subiendo cifrado: {sent} de {total}', { sent: size(p.sent ?? 0), total: size(p.total ?? 0) })}</p>
              <div className={u.track} aria-hidden="true">
                <div className={u.fill} style={{ width: `${p.total ? Math.round(((p.sent ?? 0) / p.total) * 100) : 0}%` }} />
              </div>
              <p className={s.note}>
                {p.updating !== undefined
                  ? p.updating
                    ? t('Tu espacio se está poniendo al día con kywai {version}. Empieza a subir solo en cuanto acabe (un par de minutos).', { version: p.updating })
                    : t('Tu espacio se está poniendo al día con la versión nueva de kywai. Empieza a subir solo en cuanto acabe (un par de minutos).')
                  : p.waiting
                  ? t('Se cortó la conexión con tu espacio. Esperando a que vuelva para seguir desde donde iba…')
                  : t('Si se corta, sigue sola desde donde iba. Deja kywai abierto: el equipo no se dormirá mientras sube.')}
              </p>
            </>
          )}
          {(p.step === 'check' || p.step === 'place') && (
            <p className={s.rowHint}>
              <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {p.step === 'check' ? t('Tu espacio comprueba cada archivo…') : t('Tu espacio lo coloca todo y se reinicia…')}
            </p>
          )}

          {(p.step === 'done' || (p.step === 'error' && p.report)) && p.report && (
            <>
              <p className={cx(s.rowLabel)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {p.step === 'done' ? <CircleCheck size={18} style={{ color: 'var(--live)' }} aria-hidden="true" /> : <CircleAlert size={18} style={{ color: 'var(--warn, #e0a030)' }} aria-hidden="true" />}
                {p.step === 'done' ? t('Todo llegó a kywai cloud.') : t('El recuento no coincide.')}
              </p>
              <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ color: 'var(--text-3)', textAlign: 'left' }}>
                    <th />
                    <th>{t('En tu self host')}</th>
                    <th>{t('En kywai cloud')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {p.report.rows.map((r) => (
                    <ReportRow key={r.what} row={r} />
                  ))}
                </tbody>
              </table>
              {p.step === 'done' && <p className={s.note}>{t('Ahora entra en kywai cloud y vuelve a iniciar sesión en Claude, Codex y Gemini (Mis agentes). Esta instalación sigue igual: apágala cuando quieras.')}</p>}
              {!!p.skipped && <p className={s.note}>{t('{n} archivos cambiaron o no se dejaron leer mientras se subían (por ejemplo, se borraron): no se llevaron enteros.', { n: p.skipped })}</p>}
              {!!p.lost && <p className={s.warn}>{t('{n} claves de este equipo no se pudieron leer y no se llevaron: vuelve a ponerlas en kywai cloud.', { n: p.lost })}</p>}
            </>
          )}
          {p.step === 'error' && (
            <>
              <p className={s.warn}>{p.error}</p>
              {p.need !== undefined && <p className={s.rowHint}>{t('Hace falta {need} y quedan {free}. Amplía tu espacio en Mi cuenta o quita alguna carpeta de trabajo.', { need: size(p.need), free: size(p.free ?? 0) })}</p>}
              {!!p.missing?.length && <p className={s.rowHint}>{p.missing.join(', ')}</p>}
              <p className={s.note}>{t('Esta instalación no ha cambiado. Puedes volver a intentarlo.')}</p>
            </>
          )}
          {error && <p className={s.warn}>{error}</p>}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            {working ? (
              <button type="button" className={cx(u.btn, u.btnGhost)} onClick={cancel}>
                {t('Cancelar')}
              </button>
            ) : p.step === 'done' && onUseHere && p.origin ? (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => onUseHere(p.origin!)}>
                <CloudUpload size={14} aria-hidden="true" /> {t('Usar mi espacio en esta app')}
              </button>
            ) : p.step === 'done' ? (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => void api.moveCloudOpen()}>
                <ExternalLink size={14} aria-hidden="true" /> {t('Abrir kywai cloud')}
              </button>
            ) : (
              <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={start} disabled={!scan || (mode === 'reemplazar' && !sure)}>
                <CloudUpload size={14} aria-hidden="true" /> {p.step === 'error' ? t('Volver a intentarlo') : mode === 'reemplazar' ? t('Reemplazar con lo de aquí') : t('Pasar a kywai cloud')}
              </button>
            )}
          </div>
        </div>
      </div>
      {backup && <BackupDialog mode="save" onClose={() => setBackup(false)} />}
    </div>
  )
}
