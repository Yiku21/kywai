import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-mac-semaforo-sin-solapar',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'Mac: los botones de la ventana ya no tapan el logo',
    en: 'Mac: the window buttons no longer cover the logo',
    pt: 'Mac: os botões da janela não cobrem mais o logo',
    fr: 'Mac : les boutons de la fenêtre ne recouvrent plus le logo',
    zh: 'Mac：窗口按钮不再遮住 logo',
    hi: 'Mac: विंडो के बटन अब लोगो को नहीं ढकते'
  },
  texto: {
    es: 'En macOS, con la barra lateral plegada, el logo de kywai subía a la esquina y quedaba debajo de los tres botones de color de la ventana (cerrar, minimizar y ampliar). Ahora, en el Mac, el logo se queda a la derecha de esos botones y la barra plegada empieza debajo; en pantalla completa, que no tiene botones, sigue uniéndose como antes. Windows y Linux no cambian.',
    en: 'On macOS, with the sidebar folded, the kywai logo moved up into the corner and sat under the three colored window buttons (close, minimize and zoom). Now, on the Mac, the logo stays to the right of those buttons and the folded bar starts below; in full screen, which has no buttons, it joins as before. Windows and Linux are unchanged.',
    pt: 'No macOS, com a barra lateral recolhida, o logo do kywai subia para o canto e ficava sob os três botões coloridos da janela (fechar, minimizar e ampliar). Agora, no Mac, o logo fica à direita desses botões e a barra recolhida começa abaixo; em tela cheia, que não tem botões, continua se unindo como antes. Windows e Linux não mudam.',
    fr: 'Sur macOS, avec la barre latérale repliée, le logo de kywai montait dans le coin et se retrouvait sous les trois boutons colorés de la fenêtre (fermer, réduire, agrandir). Désormais, sur Mac, le logo reste à droite de ces boutons et la barre repliée commence en dessous ; en plein écran, sans boutons, il se joint comme avant. Windows et Linux ne changent pas.',
    zh: '在 macOS 上，侧边栏折叠时，kywai 的 logo 会移到角落，被窗口的三个彩色按钮（关闭、最小化、放大）盖住。现在在 Mac 上，logo 留在这些按钮右侧，折叠的侧边栏从下方开始；没有按钮的全屏模式仍和以前一样相连。Windows 和 Linux 不受影响。',
    hi: 'macOS पर साइडबार मोड़ने पर kywai का लोगो कोने में चला जाता था और विंडो के तीन रंगीन बटनों (बंद, छोटा, बड़ा) के नीचे दब जाता था। अब Mac पर लोगो उन बटनों के दाईं ओर रहता है और मुड़ी हुई बार नीचे से शुरू होती है; फ़ुल स्क्रीन में, जहाँ बटन नहीं होते, यह पहले की तरह जुड़ता है। Windows और Linux में कोई बदलाव नहीं।'
  }
} satisfies PatchNote
