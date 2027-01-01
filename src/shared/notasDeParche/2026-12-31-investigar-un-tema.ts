import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-31-investigar-un-tema',
  fecha: '2026-12-31',
  tipo: 'destacado',
  dibujo: 'ramas',
  titulo: {
    es: 'Pregunta algo e Investigación lo busca en internet',
    en: 'Ask something and Deep dive researches it online',
    pt: 'Pergunte algo e A fundo pesquisa na internet',
    fr: 'Posez une question, En profondeur la recherche sur Internet',
    zh: '提出问题，“深入解读”会上网研究',
    hi: 'कुछ पूछें और “गहराई से” इंटरनेट पर खोजेगा'
  },
  texto: {
    es: 'Escribe una pregunta, como «qué apps compiten con la mía y cuánto cuestan». Varias partes se investigan a la vez, otro agente comprueba cada una con sus fuentes y delante tienes una respuesta corta. Cada dato lleva a la web de donde sale.',
    en: 'Type a question, such as “which apps compete with mine and what do they cost”. Several parts are researched at once, another agent checks each one against its sources, and a short answer comes first. Every fact links to the website it comes from.',
    pt: 'Escreva uma pergunta, como “que apps competem com o meu e quanto custam”. Várias partes são pesquisadas ao mesmo tempo, outro agente confere cada uma com as fontes e na frente fica uma resposta curta. Cada dado leva ao site de onde saiu.',
    fr: 'Écrivez une question, par exemple « quelles applications concurrencent la mienne et combien coûtent-elles ». Plusieurs parties sont traitées en même temps, un autre agent vérifie chacune avec ses sources, et une réponse courte vient en premier. Chaque information renvoie à son site d’origine.',
    zh: '输入一个问题，例如“哪些应用与我的竞争，价格是多少”。多个部分会同时研究，另一个智能体对照来源逐一核查，最前面是简短回答。每条信息都链接到来源网站。',
    hi: 'कोई सवाल लिखें, जैसे “कौन-से ऐप मेरे ऐप से मुकाबला करते हैं और उनकी कीमत क्या है”। कई भागों पर एक साथ खोज होती है, दूसरा एजेंट हर भाग को उसके स्रोतों से जाँचता है और सबसे पहले छोटा जवाब मिलता है। हर जानकारी अपनी मूल वेबसाइट से जुड़ी है।'
  }
} satisfies PatchNote
