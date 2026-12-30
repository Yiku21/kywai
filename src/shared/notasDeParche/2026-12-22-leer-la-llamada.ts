import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-22-leer-la-llamada',
  fecha: '2026-12-22',
  tipo: 'mejora',
  titulo: {
    es: 'Lee la llamada mientras hablas',
    en: 'Read the call while you talk',
    pt: 'Leia a chamada enquanto fala',
    fr: 'Lisez l’appel pendant que vous parlez',
    zh: '通话时即可阅读内容',
    hi: 'बात करते हुए कॉल पढ़ें'
  },
  texto: {
    es: 'En «Hablar con kywai», la flecha despliega toda la conversación sin colgar, y la llamada va en «Espacio de trabajo» para no tapar el chat. Además, entiende mejor nombres como «API key» o «Claude» y ya no se queda pidiendo que repitas.',
    en: 'In “Talk to kywai”, the arrow opens the whole conversation without hanging up, and the call sits in the workspace panel so it no longer covers the chat. It also understands names like “API key” or “Claude” better and stops asking you to repeat.',
    pt: 'Em «Falar com o kywai», a seta abre toda a conversa sem desligar, e a chamada fica no espaço de trabalho para não cobrir o chat. Também entende melhor nomes como «API key» ou «Claude» e não fica pedindo para repetir.',
    fr: 'Dans « Parler à kywai », la flèche déplie toute la conversation sans raccrocher, et l’appel se place dans l’espace de travail pour ne plus couvrir le chat. Il comprend mieux des noms comme « API key » ou « Claude » et ne vous fait plus répéter sans fin.',
    zh: '在“与 kywai 交流”中，点按箭头即可展开完整对话而无需挂断；通话显示在工作区面板中，不再遮挡聊天。它也能更好地听懂“API key”“Claude”等名称，不再反复让你重说。',
    hi: '«kywai से बात करें» में तीर दबाकर कॉल काटे बिना पूरी बातचीत खोलें; कॉल अब वर्कस्पेस पैनल में रहती है और चैट को नहीं ढकती। यह «API key» या «Claude» जैसे नाम बेहतर समझता है और बार-बार दोहराने को नहीं कहता।'
  }
} satisfies PatchNote
