import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-asistente-de-video-responsive',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'El asistente de «/video» se adapta a cualquier ancho',
    en: 'The “/video” wizard adapts to any width',
    pt: 'O assistente do «/video» se adapta a qualquer largura',
    fr: 'L’assistant « /video » s’adapte à toutes les largeurs',
    zh: '“/video”向导可适配任意宽度',
    hi: '“/video” असिस्टेंट हर चौड़ाई के अनुसार ढल जाता है'
  },
  texto: {
    es: 'En una pantalla ancha, el asistente de /video ya no se estira de lado a lado: se queda en un ancho cómodo y centrado. Las tarjetas se ordenan según el ancho del propio asistente (más columnas si cabe, una o dos si es estrecho) y los tipos de vídeo enseñan mejor su descripción.',
    en: 'On a wide screen, the /video wizard no longer stretches edge to edge: it keeps a comfortable, centered width. Cards are laid out by the wizard’s own width (more columns when there is room, one or two when narrow) and the video types show their description better.',
    pt: 'Em uma tela larga, o assistente do /video não se estica mais de ponta a ponta: fica em uma largura confortável e centralizada. Os cartões se organizam conforme a largura do próprio assistente (mais colunas se couber, uma ou duas se for estreito) e os tipos de vídeo mostram melhor a descrição.',
    fr: 'Sur un grand écran, l’assistant /video ne s’étire plus d’un bord à l’autre : il garde une largeur confortable et centrée. Les cartes s’organisent selon la largeur de l’assistant lui-même (plus de colonnes s’il y a de la place, une ou deux s’il est étroit) et les types de vidéo montrent mieux leur description.',
    zh: '在宽屏上，/video 向导不再横向拉满：它保持舒适的居中宽度。卡片按向导自身的宽度排列（空间够就多列，窄时一到两列），视频类型的说明也显示得更完整。',
    hi: 'चौड़ी स्क्रीन पर /video असिस्टेंट अब किनारे से किनारे तक नहीं फैलता: वह आरामदायक, बीच में रखी चौड़ाई में रहता है। कार्ड असिस्टेंट की अपनी चौड़ाई के हिसाब से लगते हैं (जगह हो तो ज़्यादा कॉलम, संकरा हो तो एक या दो) और वीडियो प्रकारों का विवरण बेहतर दिखता है।'
  }
} satisfies PatchNote
