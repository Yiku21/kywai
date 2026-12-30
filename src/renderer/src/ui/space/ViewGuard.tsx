// Red de seguridad de las vistas del equipo: si el 3D o el 2D fallan al dibujar, el resto de kywai sigue en pie.
// Antes un fallo del 3D (por ejemplo, un equipo que no puede abrir WebGL con el 3D elegido) dejaba la ventana entera
// en blanco, sin chat y sin forma de volver. La lógica y el registro de salud están en lib/viewHealth.ts.
import { Component, type ReactNode } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { setSpaceMode, useSpaceMode } from '@/lib/spaceMode'
import { dismissViewNotice, reportView, useViewNotice, view3dFailed, viewWhy } from '@/lib/viewHealth'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './ViewGuard.module.css'

interface GuardProps {
  /** Qué vista protege: el 3D pasa al 2D al fallar; el 2D enseña un aviso con «Reintentar». */
  view: '3d' | '2d'
  children: ReactNode
}

export class ViewGuard extends Component<GuardProps, { failed: boolean; view: GuardProps['view'] }> {
  state = { failed: false, view: this.props.view }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  /** Si React reutiliza este guardián para la otra vista (mismo sitio en el árbol), empieza de cero. */
  static getDerivedStateFromProps(props: GuardProps, state: { view: GuardProps['view'] }): { failed: boolean; view: GuardProps['view'] } | null {
    return props.view === state.view ? null : { failed: false, view: props.view }
  }

  componentDidCatch(error: unknown): void {
    // El 3D: se apunta, se avisa y la app pasa al 2D (este guardián se desmonta; al volver a pedir el 3D hay otro nuevo).
    if (this.props.view === '3d') view3dFailed(viewWhy(error))
    else reportView('2d', false, viewWhy(error))
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    if (this.props.view === '3d') return null
    return (
      <div className={s.broken} role="alert">
        <TriangleAlert size={22} aria-hidden="true" className={s.brokenIcon} />
        <p className={s.brokenTitle}>{t('El espacio 2D no se pudo dibujar')}</p>
        <p className={s.brokenText}>{t('Tu equipo y tus tareas siguen igual: el chat funciona con normalidad.')}</p>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => this.setState({ failed: false })}>
          {t('Reintentar')}
        </button>
      </div>
    )
  }
}

/** Aviso de que se está viendo el 2D porque el 3D elegido no pudo abrirse o falló. Solo mientras se ve el 2D. */
export function ViewNotice() {
  const notice = useViewNotice((st) => st.notice)
  const mode = useSpaceMode()
  if (!notice || mode !== '2d') return null
  const text =
    notice === 'sin-webgl'
      ? t('Este equipo no puede abrir el espacio 3D ahora mismo, así que lo ves en 2D.')
      : t('El espacio 3D ha fallado y lo ves en 2D. Tu equipo y tus tareas siguen igual.')
  return (
    <div className={s.notice} role="status" data-view-notice={notice}>
      <TriangleAlert size={15} aria-hidden="true" className={s.noticeIcon} />
      <span className={s.noticeText}>{text}</span>
      <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setSpaceMode('3d')}>
        {t('Probar el 3D otra vez')}
      </button>
      <button
        type="button"
        className={cx(u.btn, u.btnSm, u.btnGhost)}
        onClick={() => {
          // Queda elegido el 2D: no se vuelve a intentar el 3D ni a avisar al abrir.
          setSpaceMode('2d')
          dismissViewNotice()
        }}
      >
        {t('Quedarme en 2D')}
      </button>
      <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={dismissViewNotice} aria-label={t('Cerrar el aviso')} title={t('Cerrar el aviso')}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * Red de seguridad de la ventana entera: si algo falla al dibujar fuera de las vistas, en vez de una ventana en blanco
 * sale un aviso con un botón para volver a abrirla. Sin `t()` de por medio en el caso peor: los textos van ya resueltos.
 */
export class AppGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    reportView('app', false, viewWhy(error))
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    let title = 'kywai tuvo un problema al dibujar esta ventana'
    let text = 'Tus proyectos, tu equipo y tus tareas en marcha siguen igual. Vuelve a abrirla para continuar.'
    let again = 'Volver a abrir'
    try {
      title = t('kywai tuvo un problema al dibujar esta ventana')
      text = t('Tus proyectos, tu equipo y tus tareas en marcha siguen igual. Vuelve a abrirla para continuar.')
      again = t('Volver a abrir')
    } catch {
      /* se quedan en español */
    }
    return (
      <div className={s.appBroken} role="alert">
        <TriangleAlert size={28} aria-hidden="true" className={s.brokenIcon} />
        <p className={s.appTitle}>{title}</p>
        <p className={s.brokenText}>{text}</p>
        <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => window.location.reload()}>
          {again}
        </button>
      </div>
    )
  }
}
