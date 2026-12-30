import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-ventana-que-no-se-va',
  fecha: '2026-12-24',
  tipo: 'destacado',
  titulo: {
    es: 'Al actualizar, la ventana de kywai ya no desaparece',
    en: 'The kywai window no longer disappears when updating',
    pt: 'Ao atualizar, a janela do kywai não desaparece mais',
    fr: 'La fenêtre de kywai ne disparaît plus pendant une mise à jour',
    zh: '更新时，kywai 窗口不再消失',
    hi: 'अपडेट के दौरान kywai की विंडो अब गायब नहीं होती'
  },
  texto: {
    es: 'Se queda en su sitio, dibuja la vista donde estabas mientras se pone la versión nueva y te devuelve a ella. También hay una animación nueva al abrir kywai, y las ventanas que tardan en cargar se dibujan en vez de quedarse vacías.',
    en: 'It stays in place, draws the view you were in while the new version is put in, and brings you back to it. There is also a new animation when kywai opens, and windows that take a while to load draw themselves instead of staying empty.',
    pt: 'Ela fica no lugar, desenha a tela onde você estava enquanto a nova versão é colocada e leva você de volta a ela. Também há uma nova animação ao abrir o kywai, e as janelas que demoram a carregar se desenham em vez de ficarem vazias.',
    fr: 'Elle reste en place, dessine la vue où vous étiez pendant l’installation de la nouvelle version et vous y ramène. Il y a aussi une nouvelle animation à l’ouverture de kywai, et les fenêtres longues à charger se dessinent au lieu de rester vides.',
    zh: '窗口会留在原处，在安装新版本时绘制你刚才所在的页面，完成后带你回到那里。打开 kywai 时也有新的动画，加载较慢的窗口会逐渐绘制，而不是一片空白。',
    hi: 'वह अपनी जगह पर रहती है, नया संस्करण लगते समय वही स्क्रीन बनाती है जहाँ आप थे और फिर आपको वहीं वापस ले आती है। kywai खुलने पर भी नया एनिमेशन है, और देर से लोड होने वाली विंडो खाली रहने के बजाय बनती हुई दिखती हैं।'
  }
} satisfies PatchNote
