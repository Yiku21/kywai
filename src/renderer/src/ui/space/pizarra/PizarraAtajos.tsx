// Los atajos de teclado de la pizarra, en una ventana (se abre desde el menú del tablero → Accesibilidad).
import { useEffect } from 'react'
import { X } from 'lucide-react'
import { t } from '@/lib/i18n'
import s from './PizarraPlantillas.module.css'

export function PizarraAtajos({ alCerrar }: { alCerrar: () => void }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        alCerrar()
      }
    }
    window.addEventListener('keydown', fn, true)
    return () => window.removeEventListener('keydown', fn, true)
  }, [alCerrar])
  const grupos: Array<{ titulo: string; filas: Array<[string, string]> }> = [
    {
      titulo: t('Herramientas'),
      filas: [
        [t('Seleccionar'), 'V'], [t('Mover el lienzo'), 'H'], [t('Nota'), 'N'], [t('Texto'), 'T'], [t('Rectángulo'), 'R'], [t('Elipse'), 'E'],
        [t('Rombo'), 'D'], [t('Triángulo'), 'G'], [t('Línea'), 'L'], [t('Flecha'), 'A'], [t('Dibujar a mano'), 'P'], [t('Marco'), 'F'],
        [t('Comentario'), 'C'], [t('Adjuntar un archivo o una imagen'), 'I']
      ]
    },
    {
      titulo: t('Edición'),
      filas: [
        [t('Copiar'), 'Ctrl+C'], [t('Cortar'), 'Ctrl+X'], [t('Pegar'), 'Ctrl+V'], [t('Duplicar'), 'Ctrl+D'], [t('Borrar'), 'Supr'],
        [t('Seleccionar todo'), 'Ctrl+A'], [t('Deshacer'), 'Ctrl+Z'], [t('Rehacer'), 'Ctrl+Mayús+Z'], [t('Bloquear'), 'Ctrl+L'],
        [t('Copiar estilo'), 'Ctrl+Alt+C'], [t('Pegar estilo'), 'Ctrl+Alt+V'], [t('Editar el texto'), 'Intro']
      ]
    },
    {
      titulo: t('Vista'),
      filas: [
        [t('Mover el lienzo'), t('Clic derecho y arrastrar, o con el trackpad')], [t('Zoom'), t('Rueda del ratón, o Ctrl+rueda')], [t('Varios objetos'), t('Arrastrar el fondo, Mayús+clic o Ctrl+A')],
        [t('Presentación'), t('Flechas y Esc')]
      ]
    }
  ]
  return (
    <div className={s.fondo} onPointerDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div className={s.cajaAtajos} role="dialog" aria-modal="true" aria-label={t('Atajos de teclado')} onPointerDown={(e) => e.stopPropagation()}>
        <div className={s.cabecera}>
          <h2 className={s.titulo} style={{ margin: 0, flex: 1 }}>{t('Atajos de teclado')}</h2>
          <button type="button" className={s.cerrar} onClick={alCerrar} aria-label={t('Cerrar')} title={t('Cerrar')}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={s.columnasAtajos}>
          {grupos.map((g) => (
            <section key={g.titulo}>
              <h3 className={s.catTitulo} style={{ margin: '10px 0 6px' }}>{g.titulo}</h3>
              <dl className={s.atajos}>
                {g.filas.map(([nombre, tecla]) => (
                  <div key={nombre + tecla} className={s.atajoFila}>
                    <dt>{nombre}</dt>
                    <dd>{tecla}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
