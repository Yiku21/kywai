import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-cabecera-como-barra-de-titulo',
  fecha: '2026-11-29',
  tipo: 'destacado',
  titulo: {
    es: 'Sin franja arriba: los botones de ventana van en la cabecera',
    en: 'No extra bar on top: the window buttons live in the header',
    pt: 'Sem faixa no topo: os botões da janela ficam no cabeçalho',
    fr: 'Plus de bandeau en haut : les boutons de fenêtre sont dans l’en-tête',
    zh: '顶部不再多出一条栏：窗口按钮直接放进顶栏',
    hi: 'ऊपर अलग पट्टी नहीं: विंडो के बटन हैडर में ही हैं'
  },
  texto: {
    es: 'En la app de escritorio ya no hay una barra aparte con el título «kywai» encima de la aplicación. Minimizar, maximizar y cerrar quedan en la propia cabecera, todo seguido, como en Teams, y puedes mover la ventana arrastrando cualquier hueco de la cabecera. Los botones siguen el color de tu tema.',
    en: 'The desktop app no longer has a separate bar with the “kywai” title above the app. Minimize, maximize and close now sit in the header itself, all in one piece like Teams, and you can move the window by dragging any empty spot in the header. The buttons follow your theme’s color.',
    pt: 'No app de desktop já não há uma barra separada com o título “kywai” acima do aplicativo. Minimizar, maximizar e fechar ficam no próprio cabeçalho, tudo seguido, como no Teams, e você move a janela arrastando qualquer espaço vazio do cabeçalho. Os botões seguem a cor do seu tema.',
    fr: 'Dans l’application de bureau, il n’y a plus de barre séparée avec le titre « kywai » au-dessus de l’application. Réduire, agrandir et fermer se trouvent dans l’en-tête lui-même, d’un seul tenant comme dans Teams, et vous déplacez la fenêtre en faisant glisser n’importe quel espace vide de l’en-tête. Les boutons suivent la couleur de votre thème.',
    zh: '桌面版不再在应用上方多出一条显示“kywai”标题的独立栏。最小化、最大化和关闭按钮直接放在顶栏里，浑然一体，就像 Teams 一样；拖动顶栏的任意空白处即可移动窗口。按钮会跟随你主题的颜色。',
    hi: 'डेस्कटॉप ऐप में अब ऐप के ऊपर “kywai” शीर्षक वाली अलग पट्टी नहीं है। छोटा करना, बड़ा करना और बंद करना सीधे हैडर में हैं, Teams की तरह सब एक साथ, और हैडर की किसी भी खाली जगह को खींचकर आप विंडो हिला सकते हैं। बटन आपकी थीम के रंग के अनुसार बदलते हैं।'
  }
} satisfies PatchNote
