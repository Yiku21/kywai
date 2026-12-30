import { useEffect, useRef, useState } from 'react'
import type { DescargaKywai2 } from '@shared/types'
import { t } from '@/lib/i18n'
import { pedirOrdenNativa } from '@/lib/ordenNativa'
import { cx } from '../common/util'
import s from '../quota/CloudUpdateProgress.module.css'

const MB = 1024 * 1024
/** Con menos rato o menos velocidad, lo que falta sale disparatado («Unos 119 min más») y no se dice. */
const MUESTRA_MS = 4000
const VELOCIDAD_MINIMA = 0.1 * MB

/**
 * Le dice a la ventana de kywai 2.0 que descargue o instale ya. La ventana intercepta estas direcciones, que nunca
 * existen, y la página se queda donde está (src-tauri/src/actualizar.rs, HOST_DESCARGAR y HOST_INSTALAR).
 */
export function pedirAVentana(que: 'descargar' | 'instalar'): void {
  pedirOrdenNativa(que === 'descargar' ? 'https://descargar-actualizacion.invalid/' : 'https://instalar-actualizacion.invalid/')
}

function mb(bytes: number): string {
  return (bytes / MB).toFixed(bytes >= 100 * MB ? 0 : 1)
}

/**
 * kywai 2.0 (Tauri): la barra de la versión nueva que la ventana descarga sola (⚙ → Buscar actualizaciones). Dice el
 * porcentaje, los MB y, con la velocidad de los últimos segundos, cuánto falta. Pidió el equipo (14 dic 2026): «que salga
 * una barra o algo para que se vea la descarga y cómo va».
 */
export function DescargaKywai2Progress({ descarga }: { descarga: DescargaKywai2 }) {
  // Velocidad: bytes por segundo entre la primera lectura que se vio y la última (ventana de unos 10 s).
  const muestras = useRef<{ en: number; bytes: number }[]>([])
  const [velocidad, setVelocidad] = useState<number | null>(null)
  useEffect(() => {
    if (descarga.state !== 'downloading') return
    const ahora = Date.now()
    const m = muestras.current.filter((x) => ahora - x.en < 10_000 && x.bytes <= descarga.received)
    m.push({ en: ahora, bytes: descarga.received })
    muestras.current = m
    const a = m[0]
    const b = m[m.length - 1]
    const v = b.en - a.en >= MUESTRA_MS ? ((b.bytes - a.bytes) * 1000) / (b.en - a.en) : 0
    setVelocidad(v >= VELOCIDAD_MINIMA ? v : null)
  }, [descarga.received, descarga.state])

  const lista = descarga.state === 'downloaded'
  const instalando = descarga.state === 'installing'
  const pct = lista ? 100 : instalando ? undefined : descarga.progress
  const tamano = !descarga.received
    ? null
    : descarga.total
    ? t('{done} de {total} MB', { done: mb(descarga.received), total: mb(descarga.total) })
    : t('{done} MB descargados', { done: mb(descarga.received) })
  const falta =
    !lista && descarga.state === 'downloading' && descarga.total && velocidad && velocidad > 0
      ? Math.max(1, Math.round((descarga.total - descarga.received) / velocidad))
      : null

  return (
    <div className={s.wrap}>
      <div
        className={s.track}
        role="progressbar"
        aria-label={instalando ? t('Instalando…') : t('Descargando la versión {version}', { version: descarga.version })}
        aria-valuemin={0}
        aria-valuemax={100}
        {...(pct !== undefined ? { 'aria-valuenow': pct } : {})}
      >
        <div className={cx(s.fill, pct === undefined && s.indeterminada)} style={{ width: (pct ?? 30) + '%' }} />
      </div>
      <span className={s.left}>
        {instalando
          ? t('Instalando…')
          : lista
          ? t('Descargada ({total} MB)', { total: mb(descarga.total ?? descarga.received) })
          : [
              pct !== undefined ? `${pct} %` : null,
              tamano,
              velocidad ? t('{n} MB/s', { n: (velocidad / MB).toFixed(1) }) : null,
              falta ? (falta >= 60 ? t('Unos {n} min más', { n: Math.round(falta / 60) }) : t('Unos {n} s más', { n: falta })) : null
            ]
              .filter(Boolean)
              .join(' · ') || t('Empezando la descarga…')}
      </span>
    </div>
  )
}
