import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-menu-detener-no-se-corta',
  fecha: '2026-11-26',
  tipo: 'arreglo',
  titulo: {
    es: 'El menú de «Detener» con varias peticiones ya no se corta: se abre hacia arriba y se puede pulsar; el resto de menús flotantes también se abren por el lado donde caben',
    en: 'The “Stop” menu with several requests no longer gets cut off: it opens upwards and can be clicked; other floating menus also open on the side where they fit',
    pt: 'O menu «Parar» com várias solicitações já não é cortado: abre para cima e dá para clicar; os demais menus flutuantes também abrem do lado onde cabem',
    fr: 'Le menu « Arrêter » avec plusieurs demandes n’est plus coupé : il s’ouvre vers le haut et on peut cliquer ; les autres menus flottants s’ouvrent aussi du côté où ils tiennent',
    zh: '多个请求时的“停止”菜单不再被截断：它会向上展开并且可以点击；其他浮动菜单也会在放得下的一侧展开',
    hi: 'कई अनुरोध होने पर “रोकें” मेनू अब कटता नहीं: वह ऊपर की ओर खुलता है और दबाया जा सकता है; बाकी फ़्लोटिंग मेनू भी उसी तरफ़ खुलते हैं जहाँ वे समा सकें'
  }
} satisfies PatchNote
