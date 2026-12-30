import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-chat-principal-como-claude',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'En el chat principal solo habla quien coordina, y el trabajo va a sus hilos',
    en: 'Only the coordinator talks in the main chat, and the work goes to its threads',
    pt: 'No chat principal só fala quem coordena, e o trabalho vai para os threads',
    fr: 'Dans le chat principal, seul le coordinateur parle, et le travail va dans ses fils',
    zh: '主聊天里只有协调者发言，工作都放进线程',
    hi: 'मुख्य चैट में सिर्फ़ समन्वयक बोलता है, और काम उसके थ्रेड में जाता है'
  },
  texto: {
    es: 'Lo que hay que hacer, aunque sea corto, se hace en un hilo y quien coordina te deja una línea con su enlace; en el chat principal se quedan sus respuestas. Si vuelves tras un rato, empieza contándote lo que pasó en los hilos mientras no estabas. Cuando un hilo te pregunta algo, la tarjeta sale también en el chat principal y contestas ahí mismo. Los botones de debajo de cada mensaje aparecen al pasar el ratón, y el panel de los hilos se ensancha o estrecha arrastrando su borde.',
    en: 'Anything that needs doing, however short, happens in a thread and the coordinator leaves you a line with its link; the main chat keeps its answers. If you come back after a while, it starts by telling you what happened in the threads while you were away. When a thread asks you something, the card also shows up in the main chat and you answer right there. The buttons under each message appear on hover, and the threads panel gets wider or narrower by dragging its edge.',
    pt: 'O que precisa ser feito, mesmo que seja curto, é feito em um thread e quem coordena deixa uma linha com o link; no chat principal ficam as respostas. Se você volta depois de um tempo, ele começa contando o que aconteceu nos threads enquanto você não estava. Quando um thread pergunta algo, o cartão aparece também no chat principal e você responde ali mesmo. Os botões embaixo de cada mensagem aparecem ao passar o mouse, e o painel dos threads fica mais largo ou mais estreito arrastando a borda.',
    fr: 'Ce qu’il faut faire, même court, se fait dans un fil et le coordinateur te laisse une ligne avec son lien ; le chat principal garde ses réponses. Si tu reviens après un moment, il commence par te raconter ce qui s’est passé dans les fils pendant ton absence. Quand un fil te pose une question, la carte apparaît aussi dans le chat principal et tu réponds directement. Les boutons sous chaque message apparaissent au survol, et le panneau des fils s’élargit ou se rétrécit en faisant glisser son bord.',
    zh: '需要做的事，再短也会放进线程里完成，协调者会给你留一行带链接的说明；主聊天只保留它的回答。离开一段时间后回来，它会先告诉你这期间线程里发生了什么。线程向你提问时，卡片也会出现在主聊天里，可以直接回答。每条消息下方的按钮在鼠标悬停时出现，拖动线程面板的边缘即可调宽或调窄。',
    hi: 'जो भी करना हो, चाहे छोटा हो, वह एक थ्रेड में होता है और समन्वयक आपके लिए उसके लिंक के साथ एक पंक्ति छोड़ता है; मुख्य चैट में उसके जवाब रहते हैं। कुछ देर बाद लौटने पर वह पहले बताता है कि आपकी ग़ैरमौजूदगी में थ्रेड में क्या हुआ। जब कोई थ्रेड आपसे कुछ पूछता है, तो उसका कार्ड मुख्य चैट में भी दिखता है और आप वहीं जवाब देते हैं। हर संदेश के नीचे के बटन माउस ले जाने पर दिखते हैं, और थ्रेड वाला पैनल किनारा खींचकर चौड़ा या पतला होता है।'
  }
} satisfies PatchNote
