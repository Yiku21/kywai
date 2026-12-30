import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-video-estilos-scroll',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'En «Video kywai» ya puedes bajar por todos los estilos',
    en: 'In “Video kywai” you can now scroll through all the styles',
    pt: 'Em «Video kywai» já dá para rolar por todos os estilos',
    fr: 'Dans « Video kywai », on peut enfin faire défiler tous les styles',
    zh: '在“Video kywai”中，现在可以滚动查看所有风格了',
    hi: '«Video kywai» में अब सभी स्टाइल स्क्रॉल करके देखे जा सकते हैं'
  },
  texto: {
    es: 'La lista de estilos de los tipos «Charla», «Dibujos con presentador» y similares se cortaba y no dejaba ver los de abajo. Ahora se desplaza por dentro. Además, el aviso naranja de «no se puede montar en la nube» ya no se repite abajo: sale una sola vez, con sus botones, junto al estilo. Y los tipos de vídeo salen todos desplegados, sin pulsar «Más tipos». «Escenario 3D» ya enseña a la vista sus opciones (duración, voz, idioma, calidad y dónde se hace).',
    en: 'The style list for “Chat”, “Presenter drawings” and similar types was cut off and hid the ones below. Now it scrolls inside. Also, the orange “can’t be built in the cloud” notice no longer repeats at the bottom: it shows once, with its buttons, next to the style. And all the video types now show open, with no need to press “More types”. “3D scene” now shows its options in view (length, voice, language, quality and where it is made).',
    pt: 'A lista de estilos dos tipos «Conversa», «Desenhos com apresentador» e semelhantes ficava cortada e escondia os de baixo. Agora rola por dentro. Além disso, o aviso laranja de «não dá para montar na nuvem» não se repete mais embaixo: aparece uma só vez, com seus botões, junto ao estilo. E todos os tipos de vídeo aparecem abertos, sem precisar tocar em «Mais tipos». «Cenário 3D» agora mostra suas opções à vista (duração, voz, idioma, qualidade e onde é feito).',
    fr: 'La liste des styles des types « Discussion », « Dessins avec présentateur » et similaires était coupée et cachait ceux du bas. Maintenant elle défile à l’intérieur. De plus, l’avis orange « impossible à monter dans le cloud » ne se répète plus en bas : il s’affiche une seule fois, avec ses boutons, à côté du style. Et tous les types de vidéo s’affichent déjà dépliés, sans appuyer sur « Plus de types ». « Scène 3D » affiche maintenant ses options directement (durée, voix, langue, qualité et où elle est réalisée).',
    zh: '“聊天”“主持人绘画”等类型的风格列表会被截断，看不到下面的风格。现在列表在内部滚动。另外，橙色的“无法在云端制作”提示不再在底部重复出现：只在风格旁边显示一次，并带有按钮。 所有视频类型现在默认全部展开，无需再点“更多类型”。 “3D 场景”现在直接显示它的选项（时长、语音、语言、画质以及在哪里制作）。',
    hi: '«चैट», «प्रस्तुतकर्ता के साथ चित्र» जैसे प्रकारों में स्टाइल की सूची कट जाती थी और नीचे के स्टाइल नहीं दिखते थे। अब वह अंदर ही स्क्रॉल होती है। साथ ही, «क्लाउड में नहीं बन सकता» वाली नारंगी सूचना अब नीचे दोबारा नहीं आती: वह स्टाइल के पास बटनों के साथ एक ही बार दिखती है। और सभी वीडियो प्रकार अब पहले से खुले दिखते हैं, «और प्रकार» दबाने की ज़रूरत नहीं। «3D दृश्य» अब अपने विकल्प सीधे दिखाता है (अवधि, आवाज़, भाषा, गुणवत्ता और कहाँ बनेगा)।'
  }
} satisfies PatchNote
