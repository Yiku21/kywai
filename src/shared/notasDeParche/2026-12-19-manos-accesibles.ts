import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-19-manos-accesibles',
  fecha: '2026-12-19',
  tipo: 'mejora',
  titulo: {
    es: 'Manos libres busca los controles mientras hablas',
    en: 'Hands-free finds controls as you speak',
    pt: 'O Mãos livres encontra os controlos enquanto falas',
    fr: 'Mains libres repère les commandes pendant que tu parles',
    zh: '免手动模式在你说话时查找控件',
    hi: 'हैंड्स-फ़्री आपके बोलते समय कंट्रोल ढूँढ़ता है'
  },
  texto: {
    es: 'Di el nombre del botón o corrige con «el de abajo» si la lista sigue en pantalla. Escape dos veces descarta también las frases pendientes.',
    en: 'Name a button or say “the one below” if the list is still visible. Press Escape twice to discard pending speech too.',
    pt: 'Diz o nome do botão ou «o de baixo» se a lista ainda estiver visível. Premir Escape duas vezes também descarta as frases pendentes.',
    fr: 'Nomme le bouton ou dis « celui du dessous » si la liste est encore visible. Deux appuis sur Échap annulent aussi les phrases en attente.',
    zh: '说出按钮名称，或在列表仍可见时改说“下面那个”。连按两次 Esc 也会丢弃待处理的语音。',
    hi: 'बटन का नाम बोलें या सूची दिख रही हो तो «नीचे वाला» कहें। दो बार Escape दबाने पर लंबित आवाज़ के निर्देश भी हट जाते हैं।'
  }
} satisfies PatchNote
