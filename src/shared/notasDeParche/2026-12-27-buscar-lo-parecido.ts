import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-buscar-lo-parecido',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'El buscador acierta más, y tus agentes también buscan en los chats',
    en: 'Search finds more, and your agents can search your chats too',
    pt: 'A busca acerta mais, e seus agentes também procuram nos chats',
    fr: 'La recherche trouve mieux, et tes agents cherchent aussi dans les discussions',
    zh: '搜索更准确，智能体也能搜索聊天记录',
    hi: 'खोज अब ज़्यादा सही है, और आपके एजेंट भी चैट में खोज सकते हैं'
  },
  texto: {
    es: 'Encuentra lo que buscas aunque lo digas con otras palabras, también en mitad de un mensaje largo. Y si te refieres a algo de antes, tus agentes lo buscan en los chats del proyecto.',
    en: 'It finds what you’re looking for even if you use different words, including in the middle of a long message. And when you mention something from before, your agents look for it in the project’s chats.',
    pt: 'Encontra o que você procura mesmo com outras palavras, também no meio de uma mensagem longa. E, se você falar de algo de antes, seus agentes procuram nos chats do projeto.',
    fr: 'Elle trouve ce que tu cherches même avec d’autres mots, y compris au milieu d’un long message. Et si tu parles de quelque chose d’avant, tes agents le cherchent dans les discussions du projet.',
    zh: '即使换一种说法也能找到，长消息中间的内容也不例外。当你提到以前的事时，智能体会在项目的聊天记录里查找。',
    hi: 'दूसरे शब्दों में कहने पर भी यह मिल जाता है, लंबे संदेश के बीच में भी। और जब आप पहले की किसी बात का ज़िक्र करते हैं, तो आपके एजेंट उसे प्रोजेक्ट की चैट में खोजते हैं।'
  }
} satisfies PatchNote
