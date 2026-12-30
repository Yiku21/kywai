import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-barra-superior-ventana-estrecha',
  fecha: '2026-11-29',
  tipo: 'mejora',
  titulo: {
    es: 'En ventana pequeña, la barra lateral pasa arriba y el chat gana ancho',
    en: 'In a small window, the sidebar moves to the top and the chat gets more width',
    pt: 'Em janela pequena, a barra lateral vai para cima e o chat ganha largura',
    fr: 'Dans une petite fenêtre, la barre latérale passe en haut et le chat gagne en largeur',
    zh: '窗口较小时，侧边栏移到顶部，聊天区域更宽',
    hi: 'छोटी विंडो में साइडबार ऊपर आ जाता है और चैट को ज़्यादा चौड़ाई मिलती है'
  },
  texto: {
    es: 'Con la ventana estrecha (o en el móvil) los accesos y tus proyectos van en una barra horizontal bajo la cabecera, que se desliza de lado si no caben. Ajustes queda a la derecha.',
    en: 'In a narrow window (or on a phone) the shortcuts and your projects sit in a horizontal bar under the header that scrolls sideways if they do not fit. Settings stays on the right.',
    pt: 'Com a janela estreita (ou no celular), os atalhos e seus projetos ficam numa barra horizontal sob o cabeçalho, que desliza para o lado se não couberem. Ajustes fica à direita.',
    fr: 'Dans une fenêtre étroite (ou sur mobile), les accès et vos projets se placent dans une barre horizontale sous l’en-tête, qui défile sur le côté s’ils ne tiennent pas. Réglages reste à droite.',
    zh: '窗口较窄（或在手机上）时，快捷入口和你的项目会放在标题栏下方的横向栏中，放不下时可左右滑动。设置固定在右侧。',
    hi: 'संकरी विंडो में (या फ़ोन पर) शॉर्टकट और आपके प्रोजेक्ट हेडर के नीचे एक आड़ी पट्टी में रहते हैं, जो जगह कम पड़ने पर बगल में खिसकती है। सेटिंग्स दाईं ओर रहती है।'
  }
} satisfies PatchNote
