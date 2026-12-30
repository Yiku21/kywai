import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-03-guia-paso-a-paso-sin-cortes',
  fecha: '2026-12-03',
  tipo: 'destacado',
  titulo: {
    es: 'Guía paso a paso: se pide con palabras y no se para si un agente llega a su límite',
    en: 'Step-by-step guide: ask for it in your own words, and it keeps going if an agent hits its limit',
    pt: 'Guia passo a passo: peça com suas palavras, e ele não para se um agente chegar ao limite',
    fr: 'Guide pas à pas : demandez-le avec vos mots, et il continue si un agent atteint sa limite',
    zh: '分步指南：用自己的话就能发起，某个智能体用完额度也不会中断',
    hi: 'चरण-दर-चरण गाइड: अपने शब्दों में माँगें, और किसी एजेंट की सीमा पूरी होने पर भी यह रुकती नहीं'
  },
  texto: {
    es: 'Escribe «guía paso a paso de cómo…» o «graba un tutorial de…» y kywai empieza a grabarla, sin órdenes. Si el agente que hace un paso se queda sin uso, otro agente que maneje el navegador de kywai sigue con ese mismo paso sin que lo repitas. Además se acuerda de qué agentes fallaron y no los vuelve a elegir mientras haya otro, y si el navegador de kywai no está en el equipo de tus agentes lo dice antes de empezar. Para acabar, escribe «termina el manual».',
    en: 'Type “step-by-step guide on how to…” or “record a tutorial on…” in Spanish and kywai starts recording it, no commands needed. If the agent doing a step runs out of usage, another agent that can use kywai’s browser carries on with that same step without you repeating it. It also remembers which agents failed and doesn’t pick them again while another one is available, and if kywai’s browser isn’t on your agents’ computer it says so before starting. To finish, type “finish the manual”.',
    pt: 'Escreva «guía paso a paso de cómo…» ou «graba un tutorial de…» e o kywai começa a gravar, sem comandos. Se o agente que faz um passo ficar sem uso, outro agente que use o navegador do kywai continua o mesmo passo sem que você o repita. Também lembra quais agentes falharam e não os escolhe de novo enquanto houver outro, e se o navegador do kywai não estiver no computador dos seus agentes avisa antes de começar. Para terminar, escreva «termina o manual».',
    fr: 'Écrivez « guía paso a paso de cómo… » ou « graba un tutorial de… » et kywai commence l’enregistrement, sans commande. Si l’agent qui fait une étape n’a plus d’utilisation, un autre agent qui utilise le navigateur de kywai reprend la même étape sans que vous la répétiez. Il se souvient aussi des agents qui ont échoué et ne les reprend pas tant qu’un autre est disponible, et si le navigateur de kywai n’est pas sur l’ordinateur de vos agents, il le dit avant de commencer. Pour finir, écrivez « termine le manuel ».',
    zh: '输入“guía paso a paso de cómo…”或“graba un tutorial de…”，kywai 就会开始录制，无需命令。如果做某一步的智能体用完了额度，另一个能用 kywai 浏览器的智能体会接着做同一步，你不用再说一遍。它还会记住哪些智能体失败过，只要有别的可用就不再选它们；如果你的智能体所在电脑上没有 kywai 浏览器，会在开始前告诉你。完成时输入“结束手册”。',
    hi: '“guía paso a paso de cómo…” या “graba un tutorial de…” लिखें और kywai बिना किसी कमांड के रिकॉर्डिंग शुरू कर देता है। अगर कोई चरण करने वाले एजेंट का उपयोग खत्म हो जाए, तो kywai का ब्राउज़र चलाने वाला दूसरा एजेंट वही चरण आगे करता है, आपको दोहराना नहीं पड़ता। यह यह भी याद रखता है कि कौन-से एजेंट फेल हुए और जब तक कोई दूसरा उपलब्ध है उन्हें फिर नहीं चुनता; और अगर आपके एजेंटों के कंप्यूटर पर kywai का ब्राउज़र नहीं है तो शुरू करने से पहले बता देता है। खत्म करने के लिए “मैनुअल खत्म करो” लिखें।'
  }
} satisfies PatchNote
