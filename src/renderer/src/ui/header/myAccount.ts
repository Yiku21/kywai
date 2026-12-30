/** Portal Mi cuenta de kywai Cloud, donde se elige plan, se abre el espacio y se gestiona todo lo de la cuenta. */
export const MY_ACCOUNT_URL = 'https://cuenta.kywai.app/cuenta'

/**
 * La dirección de Mi cuenta si esta página es un espacio de kywai Cloud (<espacio>.nube.kywai.app, en el navegador o en
 * la ventana de la app enlazada); fuera de la nube no hay portal al que volver y da null.
 */
export function myAccountUrl(host: string = typeof location !== 'undefined' ? location.hostname : ''): string | null {
  return /(^|\.)nube\.kywai\.app$/i.test(host) ? MY_ACCOUNT_URL : null
}
