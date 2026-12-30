// La página de kywai Colab: una cabecera mínima y la lista de pizarras (que abre el lienzo en vivo de la app).
// Desde el 19 dic 2026 con el estilo de kywai.app y Mi kywai: grafito, cobre y curvas de nivel detrás.
import { useEffect, useRef } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { PizarrasPanel } from '../ui/space/pizarra/PizarrasPanel'
import { t } from '@/lib/i18n'
import { pintarCurvas } from './curvas'
import s from './ColabApp.module.css'

export function ColabApp() {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => (lienzo.current ? pintarCurvas(lienzo.current) : undefined), [])
  return (
    <div className={s.pagina}>
      <div className={s.fondo} aria-hidden="true">
        <canvas ref={lienzo} className={s.curvas} />
        <span className={s.brillo} />
      </div>
      <header className={s.cabecera}>
        <a className={s.marca} href="/cuenta">
          <img src="/static/colab/logo.svg" alt="" width={30} height={30} />
          <strong>
            kywai <span>Colab</span>
          </strong>
        </a>
        <a className={s.enlace} href="/cuenta">
          <UserRound size={15} aria-hidden="true" />
          {t('Mi kywai')}
        </a>
        <form method="post" action="/salir" className={s.salir}>
          <button type="submit" aria-label={t('Cerrar sesión')} title={t('Cerrar sesión')}>
            <LogOut size={16} aria-hidden="true" />
          </button>
        </form>
      </header>
      <main className={s.cuerpo}>
        <PizarrasPanel />
      </main>
    </div>
  )
}
