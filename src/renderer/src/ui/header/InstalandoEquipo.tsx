import type { EquipoInstalando } from '@/lib/instalarEquipo'
import { t } from '@/lib/i18n'
import { DescargaKywai2Progress } from './DescargaKywai2Progress'

/** La barra de la app de este equipo mientras se descarga e instala, o qué hacer si falló. */
export function InstalandoEquipo({ equipo, className }: { equipo: EquipoInstalando; className: string }) {
  if (equipo.fallo) {
    return (
      <span className={className} role="alert">
        {equipo.fallo === 'parada' && equipo.descarga.state === 'installing'
          ? t('La instalación no avanza. Cierra kywai, descarga el instalador en kywai.app y ábrelo: tus proyectos no se tocan.')
          : equipo.fallo === 'parada'
            ? t('La descarga se ha parado. Cierra kywai, vuelve a abrirla y pulsa «Actualizar ahora» otra vez.')
            : t('No se pudo descargar la versión {version}. Comprueba tu conexión y pulsa «Actualizar ahora» otra vez.', { version: equipo.descarga.version })}
      </span>
    )
  }
  return (
    <>
      <DescargaKywai2Progress descarga={equipo.descarga} />
      <span className={className}>
        {equipo.descarga.state === 'installing'
          ? t('Preparando la instalación. Puede tardar unos minutos: no cierres kywai, se cierra y se abre sola.')
          : equipo.quieta
            ? t('Puede estar unos minutos sin moverse. No cierres kywai: se cierra y se abre sola.')
            : t('Al terminar, kywai se cierra y se abre sola. Puedes seguir trabajando mientras baja.')}
      </span>
    </>
  )
}
