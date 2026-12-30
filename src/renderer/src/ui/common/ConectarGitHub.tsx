import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { PrConexion } from '@shared/revisarPr'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from './util'
import u from './ui.module.css'
import s from './ConectarGitHub.module.css'

/**
 * Sin sesión de GitHub en este equipo: kywai instala lo que falte y enseña el código para entrar. La usan «Revisar
 * código» y los repositorios de un proyecto; `children` dice para qué sirve en cada sitio.
 */
export function ConectarGitHub({ alEntrar, className, children }: { alEntrar: () => void; className?: string; children: ReactNode }) {
  const [c, setC] = useState<PrConexion>({ estado: 'nada' })
  const [copiado, setCopiado] = useState(false)
  const entrado = useRef(alEntrar)
  entrado.current = alEntrar
  useEffect(() => {
    const mirar = (): void => void api?.prConexion?.().then((x) => (setC(x), x.estado === 'conectado' && entrado.current()), () => undefined)
    void api?.prConexion?.().then(setC, () => undefined)
    return api?.onEvent((e) => e.kind === 'prs.updated' && mirar())
  }, [])
  const conectar = (): void => void api?.prConectar?.().then(setC, (e) => setC({ estado: 'error', error: errorText(e) }))
  return (
    <section className={cx(s.caja, className)}>
      <h3 className={s.titulo}>{t('Conecta tu cuenta de GitHub')}</h3>
      {c.estado === 'codigo' ? (
        <>
          <p>{t('Abre GitHub, escribe este código y acepta. kywai sigue solo en cuanto lo hagas.')}</p>
          <p className={s.codigo}>
            <output>{c.codigo}</output>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void navigator.clipboard.writeText(c.codigo ?? '').then(() => setCopiado(true), () => undefined)}>
              {copiado ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {copiado ? t('Copiado') : t('Copiar')}
            </button>
          </p>
          <a className={cx(u.btn, u.btnPrimary)} href={c.url} target="_blank" rel="noreferrer">
            {t('Abrir GitHub')}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </>
      ) : (
        <>
          <p>{children}</p>
          {c.estado === 'error' && (
            <p className={s.error} role="alert">
              <TriangleAlert size={16} aria-hidden="true" />
              <span>{c.error}</span>
            </p>
          )}
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={c.estado === 'instalando'} onClick={conectar}>
            {c.estado === 'instalando' && <LoaderCircle size={14} className={u.spin} aria-hidden="true" />}
            {c.estado === 'instalando' ? t('Preparando…') : t('Conectar con GitHub')}
          </button>
        </>
      )}
    </section>
  )
}
