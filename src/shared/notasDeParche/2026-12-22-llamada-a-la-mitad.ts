import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-22-llamada-a-la-mitad',
  fecha: '2026-12-22',
  tipo: 'mejora',
  titulo: {
    es: 'La llamada y el equipo en vivo, a la vez',
    en: 'The call and the live team, side by side',
    pt: 'A chamada e a equipe ao vivo, ao mesmo tempo',
    fr: 'L’appel et l’équipe en direct, en même temps',
    zh: '通话与团队实时画面同时可见',
    hi: 'कॉल और लाइव टीम, एक साथ'
  },
  texto: {
    es: 'Al hablar con kywai, la columna de la derecha se reparte: arriba, el equipo en vivo con sus ventanas y botones; abajo, la llamada con la conversación. Ya no se tapan.',
    en: 'When you talk to kywai, the right column is shared: the live team with its windows and buttons on top, the call and its conversation below. They no longer cover each other.',
    pt: 'Ao falar com o kywai, a coluna da direita se divide: em cima, a equipe ao vivo com suas janelas e botões; embaixo, a chamada com a conversa. Uma não cobre mais a outra.',
    fr: 'Quand vous parlez à kywai, la colonne de droite se partage : en haut, l’équipe en direct avec ses fenêtres et ses boutons ; en bas, l’appel et la conversation. Plus rien n’est masqué.',
    zh: '与 kywai 通话时，右侧栏一分为二：上方是团队实时画面及其窗口和按钮，下方是通话与对话内容，互不遮挡。',
    hi: 'kywai से बात करते समय दायाँ कॉलम बँट जाता है: ऊपर लाइव टीम अपनी विंडो और बटनों के साथ, नीचे कॉल और बातचीत। अब कोई किसी को नहीं ढकता।'
  }
} satisfies PatchNote
