import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-imagen-musica-kywai',
  fecha: '2026-11-28',
  tipo: 'mejora',
  titulo: {
    es: 'Imagen kywai y Música kywai, con estilos y géneros con su imagen',
    en: 'Image kywai and Music kywai, with styles and genres shown as pictures',
    pt: 'Imagem kywai e Música kywai, com estilos e géneros com a sua imagem',
    fr: 'Image kywai et Musique kywai, avec styles et genres en images',
    zh: 'Image kywai 和 Music kywai：风格和曲风都配有示例图',
    hi: 'Image kywai और Music kywai: स्टाइल और शैलियाँ तस्वीरों के साथ'
  },
  texto: {
    es: 'Las pantallas de Imagen y Música se ven ahora como la de Video. En Imagen eliges la forma y uno de los 15 estilos viendo cómo queda cada uno (o dejas la imagen libre), y /imagen entiende «aspecto:» para aplicarlo. En Música eliges el género entre 8 con su imagen, la duración y si quieres solo instrumental.',
    en: 'The Image and Music screens now look like Video’s. In Image you pick the shape and one of 15 styles seeing how each looks (or leave it free), and /imagen understands “aspecto:” to apply it. In Music you pick the genre from 8 with their picture, the length and whether you want instrumental only.',
    pt: 'As telas de Imagem e Música ficam agora como a de Vídeo. Em Imagem escolhes a forma e um dos 15 estilos vendo como fica cada um (ou deixas livre), e o /imagem entende «aspecto:» para o aplicar. Em Música escolhes o género entre 8 com a sua imagem, a duração e se queres só instrumental.',
    fr: 'Les écrans Image et Musique ressemblent maintenant à celui de Vidéo. Dans Image, tu choisis le format et l’un des 15 styles en voyant le rendu de chacun (ou tu laisses libre), et /imagen comprend « aspecto: » pour l’appliquer. Dans Musique, tu choisis le genre parmi 8 avec leur image, la durée et si tu veux seulement de l’instrumental.',
    zh: '图片和音乐的界面现在和视频一样。在图片里选形状，并看着效果挑选 15 种风格之一（或保持自由），/imagen 也认得“aspecto:”来应用风格。在音乐里，从 8 种带图的曲风中选择，再选时长，以及是否只要纯器乐。',
    hi: 'इमेज और म्यूज़िक की स्क्रीन अब वीडियो जैसी दिखती हैं। इमेज में आकार चुनें और 15 स्टाइल में से एक, हर एक का नमूना देखकर (या खुला छोड़ें); /imagen अब «aspecto:» समझता है। म्यूज़िक में 8 शैलियों में से तस्वीर देखकर चुनें, अवधि चुनें और बताएँ कि सिर्फ़ वाद्य चाहिए या नहीं।'
  }
} satisfies PatchNote
