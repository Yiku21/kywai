// Equipos listos para instalar (v1.27.2, idea de las «Ready-Made Teams» de Paperclip): un objetivo del equipo ya
// escrito, con el reparto de papeles y la habilidad de serie que usa cada uno (src/main/specialistSkills.ts). Al
// elegir uno, el formulario de «Objetivo del equipo» sale relleno; el usuario cambia «[escríbelo aquí]» por lo suyo.
import { tr } from './i18n'
import { GOAL_EVERY_HOURS } from './routines'

export interface ReadyTeam {
  id: string
  icon: string
  name: string
  /** Una línea: para qué sirve. */
  about: string
  /** El objetivo con el reparto de papeles (lo que se guarda en la rutina). */
  goal: string
  everyHours: number
}

/** El hueco que el usuario tiene que cambiar antes de guardar. */
export const fillHere = (): string => tr('[escríbelo aquí]')

export function readyTeams(): ReadyTeam[] {
  const here = fillHere()
  return [
    {
      id: 'prevender',
      icon: '🤝',
      name: tr('Prevender antes de construir'),
      about: tr('Busca problemas por los que ya se paga, hace una demo y consigue clientes que paguen antes de construir.'),
      goal: tr(
        'Prevender antes de construir. Mi campo o idea: {here}. Reparto (todos con la habilidad prevender-antes-de-construir): un agente busca problemas por los que las empresas ya pagan; otro hace una demo pequeña que se pueda enseñar; otro prepara la propuesta y los mensajes para clientes en borrador, que envío yo; y otro monta la página de preventa con devolución si no se entrega. Objetivo: 3 clientes que paguen por adelantado antes de construir el producto entero.',
        { here }
      ),
      everyHours: GOAL_EVERY_HOURS
    },
    {
      id: 'tienda',
      icon: '🛍️',
      name: tr('Tienda online'),
      about: tr('Elige qué vender, escribe la ficha y el anuncio y mira las ventas cada semana.'),
      goal: tr(
        'Tienda online. Mi tienda o producto: {here}. Reparto: uno elige qué producto probar (habilidad tienda-elegir-producto), otro escribe la ficha y el anuncio (tienda-textos-de-producto), otro lee las reseñas de la competencia (tienda-resenas-clientes) y otro analiza las ventas cada semana (tienda-analizar-ventas). Cambios de precio, stock o pedidos, solo con mi visto bueno. Objetivo: la tienda publicada con su primer producto y las primeras 10 ventas.',
        { here }
      ),
      everyHours: GOAL_EVERY_HOURS
    },
    {
      id: 'negocio',
      icon: '📈',
      name: tr('Más clientes para mi negocio'),
      about: tr('Arregla por qué no te encuentran en Google ni en ChatGPT, prepara anuncios con tope y te da el informe de cada lunes.'),
      goal: tr(
        'Más clientes para mi negocio. Mi negocio: {here}. Reparto: uno revisa por qué la web no sale en Google ni la citan ChatGPT o Perplexity y la arregla (habilidad web-auditoria-seo-geo), otro prepara una campaña de anuncios en borrador con tope (anuncios-campana; activarla lo decido yo) y otro hace cada lunes el informe con las 3 cosas que hacer (negocio-informe-semanal). Objetivo: más clientes este mes que el anterior.',
        { here }
      ),
      everyHours: 24
    },
    {
      id: 'agencia',
      icon: '📣',
      name: tr('Agencia de redes'),
      about: tr('Para quien lleva las redes de varios clientes: la voz de cada marca, el calendario, los vídeos, la competencia y los mensajes, y nada se publica ni se envía sin el visto bueno del cliente.'),
      goal: tr(
        'Agencia de redes. Mis clientes: {here}. Reparto: uno conoce a cada cliente nuevo y deja su manual de marca (habilidad marca-descubrir-cliente) y su voz (redes-voz-de-marca) en su carpeta; otro hace el calendario de la semana con un texto nativo por red (redes-contenido-por-red); otro deja cada vídeo listo para Reels, TikTok y Shorts (redes-publicar-video-corto), otro hace el informe de competencia de cada cliente (competencia-informe-cliente) y otro repasa cada día los mensajes y comentarios de cada cliente y deja las respuestas en borrador (redes-bandeja-de-mensajes). Nada se publica ni se envía sin el visto bueno. Objetivo: cada cliente con su semana de publicaciones aprobada y programada.',
        { here }
      ),
      everyHours: 24
    }
  ]
}
