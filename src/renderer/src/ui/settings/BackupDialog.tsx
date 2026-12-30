import { useEffect, useRef, useState } from 'react'
import { ArchiveRestore, CircleAlert, CircleCheck, Download, FolderOpen, LoaderCircle, Save, X } from 'lucide-react'
import type { BackupInfo, BackupProgress, MoveCloudScan } from '@shared/types'
import { backupApi, isWeb } from '@/lib/api'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from '../header/RemoteAccess.module.css'
import x from './ExtensionsTab.module.css'
import b from './BackupDialog.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'
import { ReportRow, size } from './moveRows'

/** «Quedan unos 3 min» con la velocidad medida desde que empezó a avanzar (tras unos segundos, para que sea fiable). */
function timeLeft(from: { at: number; done: number } | null, done: number, total: number): string | null {
  if (!from || !total || done >= total) return null
  const secs = (Date.now() - from.at) / 1000
  if (secs < 3 || done <= from.done) return null
  const left = (total - done) / ((done - from.done) / secs)
  if (left < 60) return t('menos de un minuto')
  if (left < 3600) return t('quedan unos {n} min', { n: Math.round(left / 60) })
  return t('quedan unas {h} h {m} min', { h: Math.floor(left / 3600), m: Math.round((left % 3600) / 60) })
}

/** El informe de la última copia cargada: lo que había en la copia y lo que hay ahora. */
export function BackupReport({ last }: { last: NonNullable<BackupProgress['last']> }) {
  return (
    <>
      <p className={s.rowLabel} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {last.ok ? <CircleCheck size={18} style={{ color: 'var(--live)' }} aria-hidden="true" /> : <CircleAlert size={18} style={{ color: 'var(--warn, #e0a030)' }} aria-hidden="true" />}
        {last.ok ? t('La copia se cargó entera.') : (last.error ?? t('El recuento no coincide.'))}
      </p>
      {last.rows.length > 0 && (
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ color: 'var(--text-3)', textAlign: 'left' }}>
              <th />
              <th>{t('En la copia')}</th>
              <th>{t('Ahora en kywai')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {last.rows.map((r) => (
              <ReportRow key={r.what} row={r} />
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

/** «Guardar copia de seguridad» y «Cargar copia de seguridad» (Ajustes → General). */
export function BackupDialog({ mode, onClose }: { mode: 'save' | 'load'; onClose: () => void }) {
  const api = backupApi()
  const [scan, setScan] = useState<MoveCloudScan | null>(null)
  const [skip, setSkip] = useState<string[] | null>(null)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [info, setInfo] = useState<BackupInfo | null>(null)
  const [p, setP] = useState<BackupProgress>({ step: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const working = p.step === 'save' || p.step === 'check' || p.step === 'restart'

  useEffect(() => {
    if (!api) return
    // Lo de una vez anterior no se enseña, salvo si sigue en marcha o el informe de la última copia cargada.
    void api.backupStatus().then((st) => setP(st.step === 'save' || st.step === 'check' || st.step === 'restart' ? st : { step: 'idle', ...(st.last ? { last: st.last } : {}) }))
    if (mode === 'save') void api.backupScan().then(setScan, (e) => setError(errorText(e)))
  }, [])
  useEffect(() => {
    if (!api || !working) return
    const id = setInterval(() => void api.backupStatus().then(setP), 700)
    return () => clearInterval(id)
  }, [working])

  // Desde otro dispositivo, la copia se hace en el servidor: al terminar se descarga sola aquí (y hay un botón por si no).
  const downloaded = useRef(false)
  useEffect(() => {
    if (!api || !isWeb || mode !== 'save' || p.step !== 'saved' || downloaded.current) return
    downloaded.current = true
    void api.backupShow()
  }, [p.step])

  // Para «Quedan unos N min»: desde cuándo y desde cuánto se mide la velocidad de este guardado o comprobación.
  const eta = useRef<{ step: string; at: number; done: number } | null>(null)
  if ((p.step === 'save' || p.step === 'check') && (p.done ?? 0) > 0) {
    if (!eta.current || eta.current.step !== p.step) eta.current = { step: p.step, at: Date.now(), done: p.done ?? 0 }
  } else if (p.step !== 'save' && p.step !== 'check') eta.current = null

  if (!api) return null
  // Las carpetas de trabajo ya están en tu disco: por defecto no van (se pueden marcar).
  const skipped = skip ?? scan?.workDirs.map((w) => w.projectId) ?? []
  const bring = scan ? scan.bytes + scan.workDirs.filter((w) => !w.blocked && !skipped.includes(w.projectId)).reduce((n, w) => n + w.bytes, 0) : 0
  const mismatch = pass.length > 0 && pass !== pass2
  const short = pass.length > 0 && pass.length < 8
  const runSave = (): void => {
    setError(null)
    void api.backupSave({ skip: skipped, ...(pass ? { password: pass } : {}) }).then(
      (started) => {
        if (started) void api.backupStatus().then(setP)
      },
      (e) => setError(errorText(e))
    )
  }
  const choose = (): void => {
    setError(null)
    setPass('')
    // Desde otro dispositivo, elegirla también la sube al servidor (puede tardar si es grande).
    if (isWeb) setUploading(true)
    void api
      .backupPick()
      .then(
        (i) => {
          if (i) {
            setInfo(i)
            setP({ step: 'idle' })
          }
        },
        (e) => setError(errorText(e))
      )
      .finally(() => setUploading(false))
  }
  const runLoad = (): void => {
    if (!info) return
    setError(null)
    void api.backupLoad({ file: info.file, ...(pass ? { password: pass } : {}) }).then(() => api.backupStatus().then(setP), (e) => setError(errorText(e)))
  }
  const cancel = (): void => void api.backupCancel().then(() => setP({ step: 'idle' }))
  const pct = p.total ? Math.min(100, Math.round(((p.done ?? 0) / p.total) * 100)) : 0
  const canPick = scan?.workDirs.filter((w) => !w.blocked) ?? []
  const allPicked = canPick.length > 0 && canPick.every((w) => !skipped.includes(w.projectId))
  const left = timeLeft(eta.current, p.done ?? 0, p.total ?? 0)

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="backup-title" onMouseDown={(e) => e.target === e.currentTarget && !working && onClose()}>
      <div className={s.dialog}>
        <header className={s.head}>
          {mode === 'save' ? <Save size={20} aria-hidden="true" className={s.headIcon} /> : <ArchiveRestore size={20} aria-hidden="true" className={s.headIcon} />}
          <div>
            <h2 id="backup-title" className={s.title}>
              {mode === 'save' ? t('Guardar copia de seguridad') : t('Cargar copia de seguridad')}
            </h2>
            <p className={s.subtitle}>
              {mode === 'save' ? t('Un archivo con tus chats, proyectos, agentes y ajustes, para guardarlo donde quieras.') : t('Vuelve a dejar kywai como estaba en una copia. Lo que se pise se guarda antes, por si acaso.')}
            </p>
          </div>
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose} disabled={working}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {mode === 'save' && p.step !== 'save' && p.step !== 'saved' && (
            <>
              {!scan && !error && (
                <p className={s.rowHint}>
                  <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Mirando qué hay que guardar…')}
                </p>
              )}
              {scan && (
                <>
                  <p className={s.rowLabel}>{t('Van {files} archivos ({size}): chats, proyectos, memoria, habilidades, rutinas, agentes y ajustes.', { files: scan.files, size: size(scan.bytes) })}</p>
                  {scan.workDirs.length > 0 && (
                    <div className={s.links}>
                      <p className={s.rowText}>{t('Carpetas de trabajo de tus proyectos (ya están en tu disco; márcalas si también las quieres en la copia):')}</p>
                      {canPick.length > 1 && (
                        <label className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input
                            type="checkbox"
                            checked={allPicked}
                            ref={(el) => {
                              if (el) el.indeterminate = !allPicked && canPick.some((w) => !skipped.includes(w.projectId))
                            }}
                            onChange={() => setSkip(allPicked ? canPick.map((w) => w.projectId) : [])}
                          />
                          <span>
                            <strong>{t('Seleccionar todo')}</strong> · {size(canPick.reduce((n, w) => n + w.bytes, 0))}
                          </span>
                        </label>
                      )}
                      {scan.workDirs.map((w) => (
                        <label key={w.projectId} className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input type="checkbox" disabled={!!w.blocked} checked={!w.blocked && !skipped.includes(w.projectId)} onChange={(e) => setSkip(e.currentTarget.checked ? skipped.filter((k) => k !== w.projectId) : [...skipped, w.projectId])} />
                          <span>
                            <strong>{w.name}</strong> · {w.blocked ? t(w.blocked) : size(w.bytes)}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  <p className={s.rowText}>{t('Contraseña (para llevar también tus claves de API y secretos):')}</p>
                  <input className={x.input} type="password" autoComplete="new-password" placeholder={t('Contraseña (opcional)')} aria-label={t('Contraseña de la copia')} value={pass} onChange={(e) => setPass(e.target.value)} />
                  {pass && <input className={x.input} type="password" autoComplete="new-password" placeholder={t('Repite la contraseña')} aria-label={t('Repite la contraseña')} value={pass2} onChange={(e) => setPass2(e.target.value)} />}
                  <p className={s.note}>
                    {pass ? t('Con contraseña, la copia va cifrada y lleva tus claves. Si la olvidas, nadie puede abrirla: apúntala en un sitio seguro.') : t('Sin contraseña, tus claves de API y secretos no van en la copia (tendrás que volver a ponerlas al cargarla).')}
                  </p>
                  {short && <p className={s.warn}>{t('Usa al menos 8 caracteres.')}</p>}
                  {mismatch && pass2 && <p className={s.warn}>{t('Las dos contraseñas no coinciden.')}</p>}
                  <p className={s.rowText}>{t('Total: {size}', { size: size(bring) })}</p>
                </>
              )}
            </>
          )}

          {mode === 'load' && p.step !== 'check' && p.step !== 'restart' && (
            <>
              {p.last && !info && <BackupReport last={p.last} />}
              {info ? (
                <>
                  <p className={s.rowLabel}>
                    {t('Copia del {date} en {host}: {files} archivos ({size}).', { date: new Date(info.created).toLocaleString(), host: info.host || '—', files: info.files, size: size(info.bytes) })}
                  </p>
                  <p className={s.rowHint}>
                    {info.needsPassword
                      ? t('Al guardar esta copia le pusiste una contraseña para proteger tus claves. Escribe esa misma para cargarla.')
                      : info.secrets
                        ? t('Lleva tus claves y secretos.')
                        : t('No lleva claves ni secretos: los que tengas ahora se quedan.')}
                  </p>
                  {info.needsPassword && <input className={x.input} type="password" autoComplete="off" placeholder={t('La contraseña que pusiste al guardarla')} aria-label={t('Contraseña de la copia')} value={pass} onChange={(e) => setPass(e.target.value)} />}
                  <p className={s.note}>{t('Se comprueba entera antes de tocar nada. Después kywai se reinicia y la coloca: lo que tengas ahora en las mismas rutas se guarda antes en una copia previa, y lo que no esté en la copia se queda.')}</p>
                </>
              ) : (
                <p className={s.rowHint}>{t('Elige un archivo .kywai que hayas guardado con «Guardar copia de seguridad».')}</p>
              )}
            </>
          )}

          {(p.step === 'save' || p.step === 'check') && (
            <>
              {!p.total ? (
                <p className={s.rowLabel}>
                  {p.step === 'save'
                    ? p.preparing?.files
                      ? t('Preparando: {files} archivos mirados ({size})…', { files: p.preparing.files.toLocaleString(), size: size(p.preparing.bytes) })
                      : t('Preparando la copia…')
                    : t('Abriendo la copia…')}
                </p>
              ) : (
                <p className={s.rowLabel}>
                  {p.step === 'save' ? t('Guardando: {done} de {total}', { done: size(p.done ?? 0), total: size(p.total) }) : t('Comprobando cada archivo: {done} de {total}', { done: size(p.done ?? 0), total: size(p.total) })}
                  {' · '}
                  {pct} %{left ? ` · ${left}` : ''}
                </p>
              )}
              <div className={u.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} {...(p.total ? { 'aria-valuenow': pct } : {})} aria-label={t('Progreso de la copia')}>
                {p.total ? <div className={u.fill} style={{ width: `${pct}%` }} /> : <div className={cx(u.fill, b.busy)} />}
              </div>
            </>
          )}
          {p.step === 'restart' && (
            <p className={s.rowHint}>
              <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Todo bien. kywai se reinicia para colocar la copia…')}
            </p>
          )}
          {p.step === 'saved' && (
            <>
              <p className={s.rowLabel} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CircleCheck size={18} style={{ color: 'var(--live)' }} aria-hidden="true" /> {t('Copia guardada ({size}).', { size: size(p.total ?? 0) })}
              </p>
              {isWeb ? (
                <p className={s.rowHint}>{t('Se ha descargado en este dispositivo. Si no la ves en Descargas, pulsa «Descargar la copia».')}</p>
              ) : (
                <p className={s.rowHint}>{p.file}</p>
              )}
              <p className={s.note}>{t('Guárdala también fuera de este equipo (un disco externo o tu nube) por si el equipo falla.')}</p>
            </>
          )}
          {p.step === 'error' && (
            <>
              <p className={s.warn}>{p.error}</p>
              {!!p.missing?.length && <p className={s.rowHint}>{p.missing.join(', ')}</p>}
              <p className={s.note}>{t('kywai no ha cambiado. Puedes volver a intentarlo.')}</p>
            </>
          )}
          {uploading && (
            <p className={s.rowHint}>
              <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Subiendo la copia al servidor…')}
            </p>
          )}
          {error && <p className={s.warn}>{error}</p>}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            {working ? (
              p.step !== 'restart' && (
                <button type="button" className={cx(u.btn, u.btnGhost)} onClick={cancel}>
                  {t('Cancelar')}
                </button>
              )
            ) : mode === 'save' ? (
              p.step === 'saved' ? (
                <>
                  <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => void api.backupShow()}>
                    {isWeb ? <Download size={14} aria-hidden="true" /> : <FolderOpen size={14} aria-hidden="true" />} {isWeb ? t('Descargar la copia') : t('Mostrar en la carpeta')}
                  </button>
                  <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={onClose}>
                    {t('Hecho')}
                  </button>
                </>
              ) : (
                <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={runSave} disabled={!scan || short || mismatch}>
                  <Save size={14} aria-hidden="true" /> {t('Guardar copia…')}
                </button>
              )
            ) : (
              <>
                <button type="button" className={cx(u.btn, info ? u.btnGhost : u.btnPrimary)} onClick={choose} disabled={uploading}>
                  <FolderOpen size={14} aria-hidden="true" /> {info ? t('Elegir otra…') : t('Elegir copia…')}
                </button>
                {info && (
                  <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={runLoad} disabled={info.needsPassword && !pass}>
                    <ArchiveRestore size={14} aria-hidden="true" /> {t('Cargar copia')}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
