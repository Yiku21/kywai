import { isLang } from '@shared/i18n'

type Ventana = Pick<Window, 'location' | 'localStorage' | 'sessionStorage' | 'innerWidth'> & { __KYWAI_VENTANA__?: string }

/** Lo que guarda la app. La web que la enseña usa «kywai-…» (con guion) en el mismo dominio: eso no se toca. */
const DE_LA_APP = /^(aicowork|cowork|kywai)[.:]/

/**
 * Cada visita empieza igual: en el idioma de la web (?lang=), en oscuro, sin sonido y en el chat, que es donde se ve
 * trabajar al equipo.
 */
export function prepararDemoWeb(w: Ventana): void {
  try {
    for (const almacen of [w.localStorage, w.sessionStorage]) {
      for (const clave of Object.keys(almacen)) if (DE_LA_APP.test(clave)) almacen.removeItem(clave)
    }
    const idioma = new URLSearchParams(w.location.search).get('lang')
    if (isLang(idioma)) w.localStorage.setItem('aicowork.lang', idioma)
    w.localStorage.setItem('aicowork.apariencia', 'oscuro')
    w.localStorage.setItem('aicowork.muted', 'true')
    if (w.innerWidth < 950) {
      // En un móvil el Panel taparía el chat, y el 3D se descargaría sin llegar a verse.
      w.localStorage.setItem('kywai.espacioTrabajo.abierto', '0')
      w.localStorage.setItem('aicowork.espacio.modo', '2d')
    }
  } catch {
    // Sin almacenamiento (ventana privada): la demo sale igual, con los ajustes de fábrica.
  }
  // El mismo aviso con el que la app vuelve a su sitio tras actualizarse (lib/dondeEstaba.ts).
  w.__KYWAI_VENTANA__ = 'chats|chat|'
}
