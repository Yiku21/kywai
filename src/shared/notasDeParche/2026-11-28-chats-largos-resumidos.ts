import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-chats-largos-resumidos',
  fecha: '2026-11-28',
  tipo: 'mejora',
  solo: 'nube',
  titulo: {
    es: 'En los chats largos ya no se pierde lo que acordaste al principio: el Agente kywai lo va resumiendo',
    en: 'Long chats no longer lose what you agreed at the start: the kywai Agent keeps a running summary',
    pt: 'Nos chats longos, o que você combinou no início não se perde mais: o Agente kywai vai resumindo',
    fr: 'Dans les longues conversations, ce qui a été convenu au début ne se perd plus : l’Agent kywai en tient le résumé',
    zh: '长对话不再丢失你一开始定下的内容：kywai 智能体会持续总结',
    hi: 'लंबी चैट में अब शुरुआत में तय की गई बातें नहीं खोतीं: kywai एजेंट उनका सार बनाता रहता है'
  },
  texto: {
    es: 'Cuando una conversación se hace larga, el Agente kywai escribe un resumen de todo lo anterior y lo pone al día cada pocos mensajes, para que el equipo siga teniendo presentes tus decisiones. Cada puesta al día cuenta como una respuesta suya (1 crédito cada 20). Sin él, todo sigue como antes.',
    en: 'When a conversation gets long, the kywai Agent writes a summary of everything before and refreshes it every few messages, so the team keeps your decisions in mind. Each refresh counts as one of its replies (1 credit per 20). Without it, everything works as before.',
    pt: 'Quando uma conversa fica longa, o Agente kywai escreve um resumo de tudo o que veio antes e o atualiza a cada poucas mensagens, para que a equipe continue levando em conta as suas decisões. Cada atualização conta como uma resposta dele (1 crédito a cada 20). Sem ele, tudo segue como antes.',
    fr: 'Quand une conversation devient longue, l’Agent kywai rédige un résumé de tout ce qui précède et le met à jour tous les quelques messages, pour que l’équipe garde vos décisions en tête. Chaque mise à jour compte comme une de ses réponses (1 crédit toutes les 20). Sans lui, tout fonctionne comme avant.',
    zh: '对话变长后，kywai 智能体会把之前的内容写成摘要，并每隔几条消息更新一次，让团队始终记得你的决定。每次更新算作它的一次回答（每 20 次回答 1 积分）。没有它时，一切照旧。',
    hi: 'जब कोई बातचीत लंबी हो जाती है, तो kywai एजेंट पहले की सारी बातों का सार लिखता है और हर कुछ संदेशों पर उसे ताज़ा करता है, ताकि टीम को आपके फ़ैसले याद रहें। हर बार ताज़ा करना उसका एक जवाब गिना जाता है (हर 20 पर 1 क्रेडिट)। उसके बिना सब कुछ पहले जैसा चलता है।'
  }
} satisfies PatchNote
