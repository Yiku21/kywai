import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-26-cada-agente-su-parte',
  fecha: '2026-12-26',
  tipo: 'arreglo',
  titulo: {
    es: 'Cada agente hace la parte que se le dio',
    en: 'Each agent does the part it was given',
    pt: 'Cada agente faz a parte que recebeu',
    fr: 'Chaque agent fait la partie qui lui a été donnée',
    zh: '每个智能体做分给它的那部分',
    hi: 'हर एजेंट वही हिस्सा करता है जो उसे दिया गया'
  },
  texto: {
    es: 'Cuando quien coordina le daba a un agente «diseñar» una pantalla o un logo, kywai a veces se lo pasaba al agente que montaba todo al final. Ahora el reparto de quien coordina se respeta. Además, lo que un hilo manda a otro para después ya no se pierde si escribes en ese hilo mientras tanto, y si cierras kywai antes, te lo enseña para que lo pidas de nuevo.',
    en: 'When the coordinator gave an agent the job of “designing” a screen or a logo, kywai sometimes handed it to the agent putting everything together at the end. Now the coordinator’s split is kept. Also, what one thread sends another for later is no longer lost if you write in that thread in the meantime, and if you close kywai first, it shows it to you so you can ask again.',
    pt: 'Quando quem coordena dava a um agente «desenhar» uma tela ou um logo, o kywai às vezes passava isso ao agente que montava tudo no final. Agora a divisão de quem coordena é respeitada. Além disso, o que um thread manda a outro para depois já não se perde se você escrever nesse thread enquanto isso, e se fechar o kywai antes, ele mostra para você pedir de novo.',
    fr: 'Quand le coordinateur confiait à un agent le « design » d’un écran ou d’un logo, kywai le passait parfois à l’agent qui assemblait tout à la fin. Désormais, la répartition du coordinateur est respectée. Et ce qu’un fil envoie à un autre pour plus tard ne se perd plus si tu écris dans ce fil entre-temps, et si tu fermes kywai avant, il te le montre pour que tu le redemandes.',
    zh: '当协调者让某个智能体“设计”一个页面或标志时，kywai 有时会把它转给最后负责整合的智能体。现在会保留协调者的分工。另外，一个对话串留给另一个稍后处理的内容，即使你在此期间在那个对话串里写东西也不会再丢失；如果你先关闭了 kywai，它会显示出来，方便你再次提出。',
    hi: 'जब समन्वयक किसी एजेंट को कोई स्क्रीन या लोगो «डिज़ाइन» करने देता था, तो kywai कभी-कभी उसे आख़िर में सब जोड़ने वाले एजेंट को दे देता था। अब समन्वयक का बँटवारा माना जाता है। साथ ही, एक थ्रेड जो दूसरे को बाद के लिए भेजता है, वह अब बीच में उस थ्रेड में लिखने पर नहीं खोता, और अगर आप पहले kywai बंद कर दें, तो वह उसे दिखाता है ताकि आप फिर से माँग सकें।'
  }
} satisfies PatchNote
