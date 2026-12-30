import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-video-voces-con-scroll',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'En «Video kywai» ya puedes bajar por la lista de voces',
    en: 'In “Video kywai” you can now scroll the voice list',
    pt: 'Em «Video kywai» já dá para rolar a lista de vozes',
    fr: 'Dans « Video kywai », on peut enfin faire défiler la liste des voix',
    zh: '在“Video kywai”中，现在可以滚动语音列表了',
    hi: '«Video kywai» में अब आवाज़ों की सूची स्क्रॉल हो जाती है'
  },
  texto: {
    es: 'En los Ajustes de «Video kywai», el paso de la voz se salía de la pantalla: no se podía bajar y el botón «Siguiente» quedaba escondido. Ahora la lista se desplaza por dentro y los botones de abajo se ven siempre, también en ventanas pequeñas.',
    en: 'In the “Video kywai” settings, the voice step ran off the screen: you could not scroll and the “Next” button was hidden. Now the list scrolls inside and the buttons at the bottom are always visible, even in small windows.',
    pt: 'Nos Ajustes de «Video kywai», o passo da voz saía da tela: não dava para rolar e o botão «Próxima» ficava escondido. Agora a lista rola por dentro e os botões de baixo ficam sempre visíveis, também em janelas pequenas.',
    fr: 'Dans les Réglages de « Video kywai », l’étape de la voix dépassait de l’écran : impossible de défiler et le bouton « Suivant » était caché. Maintenant la liste défile à l’intérieur et les boutons du bas restent toujours visibles, même dans une petite fenêtre.',
    zh: '在“Video kywai”的设置里，语音这一步会超出屏幕：无法滚动，“下一步”按钮也被挡住了。现在列表在内部滚动，底部按钮始终可见，小窗口也一样。',
    hi: '«Video kywai» की सेटिंग्स में आवाज़ वाला चरण स्क्रीन से बाहर निकल जाता था: स्क्रॉल नहीं होता था और «अगला» बटन छिप जाता था। अब सूची अंदर ही स्क्रॉल होती है और नीचे के बटन छोटी विंडो में भी हमेशा दिखते हैं।'
  }
} satisfies PatchNote
