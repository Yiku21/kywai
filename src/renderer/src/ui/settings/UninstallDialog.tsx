import { useEffect, useState } from 'react'
import { LoaderCircle, Save, Trash2, X } from 'lucide-react'
import type { UninstallInfo } from '@shared/types'
import { backupApi, isClient, uninstallApi } from '@/lib/api'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from '../header/RemoteAccess.module.css'
import { BackupDialog } from './BackupDialog'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'

type Choice = 'program' | 'all'

/**
 * «Desinstalar kywai» (Ajustes → Avanzado): elegir entre quitar solo el programa (los datos se quedan por si se vuelve
 * a instalar) o quitarlo y borrar todos los datos de kywai de este equipo. Lo hace src/main/uninstall.ts.
 */
export function UninstallDialog({ onClose }: { onClose: () => void }) {
  const api = uninstallApi()
  const [info, setInfo] = useState<UninstallInfo | null>(null)
  const [choice, setChoice] = useState<Choice>('program')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [backup, setBackup] = useState(false)
  const mac = info?.platform === 'darwin'

  useEffect(() => {
    if (!api) return
    void api.info().then(setInfo).catch((e) => setError(errorText(e)))
  }, [])

  async function run(): Promise<void> {
    if (!api) return
    setBusy(true)
    setError(null)
    try {
      const err = await api.run(choice === 'all')
      // Si empieza, kywai se cierra sola; si vuelve, es que no pudo.
      if (err) {
        setError(err)
        setBusy(false)
      }
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  const option = (id: Choice, title: string, text: string) => (
    <label className={s.links} style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'flex-start', cursor: 'pointer', outline: choice === id ? '2px solid var(--accent)' : undefined }}>
      <input type="radio" name="uninstall" checked={choice === id} onChange={() => {
          setChoice(id)
          setSure(false)
        }} disabled={busy} style={{ marginTop: 3, flex: 'none' }} />
      <span>
        <span className={s.rowLabel}>{title}</span>
        <span className={s.rowHint} style={{ display: 'block' }}>
          {text}
        </span>
      </span>
    </label>
  )

  return toBody(
    <>
      <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="uninstall-title" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
        <div className={s.dialog}>
          <header className={s.head}>
            <Trash2 size={20} aria-hidden="true" className={s.headIcon} />
            <div>
              <h2 id="uninstall-title" className={s.title}>
                {t('Desinstalar kywai')}
              </h2>
              <p className={s.subtitle}>{t('Quita la app de este equipo. Elige qué hacer con tus datos.')}</p>
            </div>
            <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose} disabled={busy}>
              <X size={18} />
            </button>
          </header>
          <div className={s.body}>
            {!info && !error && (
              <p className={s.rowHint}>
                <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Mirando cómo se instaló kywai…')}
              </p>
            )}
            {info && !info.can && <p className={s.warn}>{info.reason}</p>}
            {info?.can && (
              <>
                {option('program', t('Solo el programa'), t('Tus chats, proyectos, agentes, ajustes y claves se quedan en este equipo. Si vuelves a instalar kywai, todo sigue ahí.'))}
                {option(
                  'all',
                  t('El programa y todos mis datos'),
                  isClient
                    ? t('Borra también la conexión y lo que kywai guarda en este equipo. Lo que hay en tu servidor o en kywai cloud no se toca.')
                    : t('Borra también tus chats, proyectos guardados dentro de kywai, agentes, ajustes, claves guardadas y la caché de actualizaciones de este equipo. Como en una instalación nueva.')
                )}
                {choice === 'all' && (
                  <>
                    {!isClient && backupApi() && (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <p className={s.rowText} style={{ flex: 1, minWidth: 200 }}>
                          {t('¿Quieres guardar antes una copia de seguridad?')}
                        </p>
                        <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => setBackup(true)} disabled={busy}>
                          <Save size={14} aria-hidden="true" /> {t('Guardar copia…')}
                        </button>
                      </div>
                    )}
                    <label className={s.rowText} style={{ display: 'flex', flexDirection: 'row', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" checked={sure} onChange={(e) => setSure(e.currentTarget.checked)} disabled={busy} style={{ flex: 'none', margin: 0 }} />
                      {mac ? t('Entiendo que mis datos de kywai van a la Papelera.') : t('Entiendo que mis datos de kywai se borran y no se pueden recuperar.')}
                    </label>
                  </>
                )}
                <p className={s.note}>
                  {t('No se tocan las carpetas de proyectos que elegiste fuera de kywai ni los programas de los agentes (Claude, Codex, Gemini…).')}
                  {mac ? ` ${t('kywai va a la Papelera.')}` : ''}
                </p>
              </>
            )}
            {error && <p className={s.warn}>{error}</p>}
            {busy && (
              <p className={s.rowHint}>
                <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Desinstalando… kywai se cerrará en unos segundos.')}
              </p>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className={cx(u.btn, u.btnGhost)} onClick={onClose} disabled={busy}>
                {t('Cancelar')}
              </button>
              {info?.can && (
                <button type="button" className={cx(u.btn, u.btnDanger)} onClick={() => void run()} disabled={busy || (choice === 'all' && !sure)}>
                  <Trash2 size={14} aria-hidden="true" /> {choice === 'all' ? t('Desinstalar y borrar todo') : t('Desinstalar')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {backup && <BackupDialog mode="save" onClose={() => setBackup(false)} />}
    </>
  )
}
