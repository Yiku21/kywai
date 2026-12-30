import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-colab-ordenar-en-documentos',
  fecha: '2026-12-01',
  tipo: 'mejora',
  titulo: {
    es: 'kywai Colab: al pedirle «Ordenar lo que hay», kywai agrupa por temas y deja un documento grande por tema (mismo ancho, en rejilla) en vez de tarjetitas del tamaño del texto; las tarjetas que haga ahora miden todas lo mismo.',
    en: 'kywai Colab: when you ask it to «Tidy up», kywai groups things by topic and leaves one big document per topic (same width, in a grid) instead of tiny cards sized to their text; any cards it makes now are all the same size.',
    pt: 'kywai Colab: ao pedir «Organizar o que há», o kywai agrupa por temas e deixa um documento grande por tema (mesma largura, em grelha) em vez de cartõezinhos do tamanho do texto; os cartões que faz agora medem todos o mesmo.',
    fr: 'kywai Colab : quand vous demandez « Ranger ce qu’il y a », kywai regroupe par thème et laisse un grand document par thème (même largeur, en grille) au lieu de petites cartes à la taille du texte ; les cartes qu’il crée ont désormais toutes la même taille.',
    zh: 'kywai Colab：让 kywai「整理现有内容」时，它会按主题分组，每个主题放一个大文档（宽度相同、按网格排列），不再是和文字一样大的小卡片；现在生成的卡片大小也一致。',
    hi: 'kywai Colab: «जो है उसे व्यवस्थित करो» कहने पर kywai विषय के हिसाब से समूह बनाकर हर विषय का एक बड़ा दस्तावेज़ रखता है (एक चौड़ाई, ग्रिड में), टेक्स्ट जितने छोटे कार्ड नहीं; अब बनने वाले कार्ड सब एक ही आकार के होते हैं।'
  }
} satisfies PatchNote
