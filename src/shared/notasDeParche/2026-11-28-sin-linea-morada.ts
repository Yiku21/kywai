import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-sin-linea-morada',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Fuera la línea morada de lo alto de la ventana',
    en: 'The purple line at the top of the window is gone',
    pt: 'A linha roxa no topo da janela sumiu',
    fr: 'La ligne violette en haut de la fenêtre a disparu',
    zh: '窗口顶部的紫色细线已去掉',
    hi: 'विंडो के ऊपर की बैंगनी रेखा हटा दी गई है'
  },
  texto: {
    es: 'El cliente de escritorio ya no dibuja una línea morada pegada arriba; sigue diciendo dónde estás en el menú de la rueda, en naranja kywai. El acento de lo local, el icono de código y unos detalles del 2D dejan el morado por los colores de kywai.',
    en: 'The desktop client no longer draws a purple line at the very top; the gear menu still tells you where you are, in kywai orange. The local accent, the code icon and a few 2D details swap purple for kywai colours.',
    pt: 'O cliente de desktop não desenha mais uma linha roxa colada no topo; o menu da engrenagem continua dizendo onde você está, em laranja kywai. O destaque do local, o ícone de código e alguns detalhes do 2D trocam o roxo pelas cores do kywai.',
    fr: 'Le client de bureau ne trace plus de ligne violette tout en haut ; le menu de la roue indique toujours où vous êtes, en orange kywai. L’accent du local, l’icône de code et quelques détails de la 2D abandonnent le violet pour les couleurs de kywai.',
    zh: '桌面客户端不再在最顶部画紫色线条；菜单仍会用 kywai 橙色告诉你当前所在位置。本地强调色、代码图标和一些 2D 细节也由紫色改为 kywai 的颜色。',
    hi: 'डेस्कटॉप क्लाइंट अब सबसे ऊपर बैंगनी रेखा नहीं खींचता; मेनू अब भी kywai के नारंगी रंग में बताता है कि आप कहाँ हैं। लोकल का एक्सेंट, कोड आइकन और 2D के कुछ विवरण बैंगनी की जगह kywai के रंग अपनाते हैं।'
  }
} satisfies PatchNote
