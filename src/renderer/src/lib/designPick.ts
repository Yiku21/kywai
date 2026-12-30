// «Modo diseño» del navegador de kywai: el elemento que pulsaste, escrito para pegarlo en el chat (selector, tamaño,
// estilos principales y su HTML), y que el agente sepa exactamente de qué pieza de la página le hablas.
import type { DesignPick } from '@shared/types'
import { t } from './i18n'

/** El HTML más largo que se pega en el chat (el resto se corta con «…»). */
export const MAX_PICK_HTML = 3000

export function designPickText(p: DesignPick): string {
  const styles = Object.entries(p.styles)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')
  const html = p.html.length > MAX_PICK_HTML ? `${p.html.slice(0, MAX_PICK_HTML)}…` : p.html
  const fence = html.includes('```') ? '````' : '```'
  return [
    t('Elemento de {url}:', { url: p.url }),
    `${t('Selector')}: \`${p.selector.replace(/`/g, '')}\` · ${p.width}×${p.height} px`,
    ...(styles ? [`${t('Estilos')}: ${styles}`] : []),
    `${fence}html`,
    html,
    fence
  ].join('\n')
}

/** Lo añade al final de lo que ya hubiera escrito en el cuadro del chat. */
export function appendToDraft(draft: string, block: string): string {
  const before = draft.trimEnd()
  return before ? `${before}\n\n${block}\n` : `${block}\n`
}
