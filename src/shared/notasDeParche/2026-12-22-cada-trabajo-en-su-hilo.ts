import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-22-cada-trabajo-en-su-hilo',
  fecha: '2026-12-22',
  tipo: 'destacado',
  titulo: {
    es: 'Los cambios van con su tarea y cada trabajo abre su hilo',
    en: 'Changes join their task, and each job opens its own thread',
    pt: 'As mudanças vão com a sua tarefa e cada trabalho abre a sua thread',
    fr: 'Les changements rejoignent leur tâche et chaque travail ouvre son fil',
    zh: '修改会并入原任务，每项工作自动开启自己的线程',
    hi: 'बदलाव अपने काम में जुड़ते हैं और हर काम अपना थ्रेड खोलता है'
  },
  texto: {
    es: 'Pide «hazme una página web» y luego «que sea azul»: kywai lo suma a la misma tarea, aunque aún esté preparando el plan o revisándola. Si pides otra cosa distinta, le abre solo su propio hilo y te avisa en el chat cuando termina o te necesita. También hablando con kywai. Se apaga en Ajustes → Agentes → Hilos.',
    en: 'Ask “make me a website” and then “make it blue”: kywai adds it to the same task, even while it is still planning or reviewing it. Ask for something different and it opens a separate thread by itself, then tells you in the chat when it finishes or needs you. It works by voice too. Turn it off in Settings → Agents → Threads.',
    pt: 'Peça «faça um site» e depois «que seja azul»: o kywai soma à mesma tarefa, mesmo que ainda esteja preparando o plano ou revisando. Se pedir outra coisa, ele abre sozinho uma thread própria e avisa no chat quando terminar ou precisar de você. Também por voz. Desative em Ajustes → Agentes → Threads.',
    fr: 'Demande « fais-moi un site web » puis « en bleu » : kywai l’ajoute à la même tâche, même s’il prépare encore le plan ou la vérifie. Si tu demandes autre chose, il ouvre tout seul un fil à part et te prévient dans le chat quand il a fini ou a besoin de toi. À la voix aussi. Se désactive dans Réglages → Agents → Fils.',
    zh: '先说“帮我做个网页”，再说“要蓝色的”：即使还在制定计划或检查，kywai 也会把它并入同一任务。如果你要的是另一件事，它会自动开启单独的线程，完成或需要你时在聊天中通知你。语音同样适用。可在 设置 → 智能体 → 主题线程 中关闭。',
    hi: '“मेरे लिए वेबसाइट बनाओ” कहें और फिर “नीली हो”: kywai उसे उसी काम में जोड़ देता है, चाहे वह अभी योजना बना रहा हो या जाँच कर रहा हो। कुछ अलग माँगें तो वह खुद अलग थ्रेड खोलता है और पूरा होने पर या आपकी ज़रूरत होने पर चैट में बताता है। आवाज़ से भी। सेटिंग्स → एजेंट → थ्रेड में बंद करें।'
  }
} satisfies PatchNote
