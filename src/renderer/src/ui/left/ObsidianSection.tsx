import { useCallback, useEffect, useId, useState } from 'react'
import { FolderOpen, NotebookPen, RefreshCw, X } from 'lucide-react'
import type { ObsidianStatus } from '@shared/types'
import { api } from '@/lib/api'
import { requestServerFolder } from '@/lib/serverFiles'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import v from './Views.module.css'
import s from './ProjectMapSection.module.css'
import { locale, t } from '@/lib/i18n'

const when = (ts: number): string => new Date(ts).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const num = (n: number): string => n.toLocaleString(locale())

/**
 * Pestaña Memoria → «Obsidian» (obsidian.ts): elegir la carpeta de Obsidian del proyecto. kywai escribe allí la
 * memoria como notas .md (y la pone al día sola) y los agentes pueden leer las notas del usuario.
 */
export function ObsidianSection({ projectId }: { projectId: string }) {
  const [st, setSt] = useState<ObsidianStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = useId()

  const load = useCallback(async () => {
    if (!api?.obsidianStatus || !projectId) return setSt(null)
    try {
      setSt(await api.obsidianStatus(projectId))
    } catch {
      setSt(null)
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  if (!st || !api?.setObsidianVault) return null

  async function run(fn: () => Promise<ObsidianStatus>): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      setSt(await fn())
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function choose(): Promise<void> {
    const dir = await requestServerFolder()
    if (dir) await run(() => api!.setObsidianVault!(projectId, dir))
  }

  const linked = !!st.vault
  const failed = st.error

  return (
    <section className={v.section} aria-labelledby={id}>
      <h3 className={u.sectionLabel} id={id}>
        {t('Obsidian')}
      </h3>
      <div className={s.card}>
        <span className={s.icon} aria-hidden="true">
          <NotebookPen size={18} />
        </span>
        <div className={s.body}>
          {linked ? (
            <>
              <p className={s.text}>
                {t('La memoria de este proyecto se guarda como notas en {folder} de tu carpeta de Obsidian y se pone al día sola.', { folder: st.folder ?? 'kywai' })}
              </p>
              <p className={s.saved}>
                {st.vault}
                {' · '}
                {t('{n} notas tuyas que los agentes pueden leer', { n: num(st.notes ?? 0) })}
                {st.syncedAt ? ` · ${t('Al día: {when}.', { when: when(st.syncedAt) })}` : ''}
              </p>
              {st.isVault === false && <p className={s.saved}>{t('Esta carpeta no parece una bóveda de Obsidian (no tiene .obsidian). Funciona igual: ábrela en Obsidian con «Abrir carpeta como bóveda».')}</p>}
            </>
          ) : (
            <p className={s.text}>
              {t('¿Llevas tus notas en Obsidian? Elige tu carpeta (bóveda): kywai guardará ahí la memoria del proyecto como notas .md y los agentes podrán leer tus notas.')}
            </p>
          )}
          {(error || failed) && (
            <p className={s.error} role="alert">
              {error ?? failed}
            </p>
          )}
          <div className={s.actions}>
            <button type="button" className={cx(u.btn, u.btnSm, linked ? u.btnGhost : u.btnPrimary)} disabled={busy} onClick={() => void choose()}>
              <FolderOpen size={13} aria-hidden="true" />
              {linked ? t('Cambiar carpeta') : t('Elegir carpeta de Obsidian')}
            </button>
            {linked && api.syncObsidian && (
              <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={busy} onClick={() => void run(() => api!.syncObsidian!(projectId))}>
                <RefreshCw size={13} aria-hidden="true" />
                {t('Guardar ahora')}
              </button>
            )}
            {linked && (
              <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={busy} onClick={() => void run(() => api!.setObsidianVault!(projectId, null))}>
                <X size={13} aria-hidden="true" />
                {t('Desconectar')}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
