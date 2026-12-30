// Red de seguridad para una pieza que se carga aparte (React.lazy): si su archivo no llega (sobre todo en el navegador,
// el móvil o el modo cliente, con mala conexión o con el servidor recién actualizado), se avisa a quien la abrió y no se
// dibuja nada, en vez de dejar la ventana entera en blanco. Chromium recuerda el fallo de un módulo hasta volver a
// cargar la ventana: por eso el aviso ofrece «Reintentar», que la vuelve a cargar.
import { Component, type ReactNode } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { cx } from './util'
import u from './ui.module.css'
import s from './ChunkGuard.module.css'

export class ChunkGuard extends Component<{ onFail: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    this.props.onFail(error)
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}

/** El aviso: qué no se pudo cargar, «Reintentar» (vuelve a cargar la ventana) y cerrar. */
export function ChunkFailedNotice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className={s.notice} role="alert">
      <TriangleAlert size={15} aria-hidden="true" className={s.icon} />
      <span className={s.text}>{text}</span>
      <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => window.location.reload()}>
        {t('Reintentar')}
      </button>
      <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={onClose} aria-label={t('Cerrar el aviso')} title={t('Cerrar el aviso')}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  )
}
