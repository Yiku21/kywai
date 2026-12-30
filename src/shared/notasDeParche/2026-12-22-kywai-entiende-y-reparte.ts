import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-22-kywai-entiende-y-reparte',
  fecha: '2026-12-22',
  tipo: 'destacado',
  titulo: {
    es: 'El chat queda libre: cada trabajo va a su hilo',
    en: 'The chat stays clear: each job goes to its own thread',
    pt: 'O chat fica livre: cada trabalho vai para a sua thread',
    fr: 'Le chat reste dégagé : chaque travail va dans son fil',
    zh: '聊天保持清爽：每项工作进入各自的线程',
    hi: 'चैट साफ़ रहती है: हर काम अपने थ्रेड में जाता है'
  },
  texto: {
    es: 'kywai abre solo un hilo para cada trabajo y te avisa en el chat cuando termina o te necesita; ciérralo con «Resolver». Reparte entre más agentes: si uno lleva más de media hora, lo nuevo va a otro que también valga. Y ya puedes contestar sus preguntas con «1 y 4».',
    en: 'kywai opens a thread by itself for each job and tells you in the chat when it finishes or needs you; close it with “Resolve”. It shares work among more agents: if one has worked over half an hour, new tasks go to another that fits too. And you can now answer its questions with “1, 4”.',
    pt: 'O kywai abre sozinho uma thread para cada trabalho e avisa no chat quando termina ou precisa de você; feche-a com «Resolver». Distribui entre mais agentes: se um já passou de meia hora, o que é novo vai para outro que também sirva. E agora você pode responder às perguntas com «1, 4».',
    fr: 'kywai ouvre tout seul un fil pour chaque travail et te prévient dans le chat quand il est terminé ou a besoin de toi ; ferme-le avec « Résoudre ». Il répartit entre plus d’agents : si l’un a dépassé une demi-heure, les nouvelles tâches vont à un autre qui convient aussi. Et tu peux répondre à ses questions avec « 1, 4 ».',
    zh: 'kywai 会自动为每项工作开启线程，完成或需要你时在聊天中通知你；点击“标记已解决”即可关闭。工作会分给更多代理：如果某个代理已工作超过半小时，新任务会交给同样合适的其他代理。现在你还可以用“1, 4”回答它的问题。',
    hi: 'kywai हर काम के लिए खुद थ्रेड खोलता है और पूरा होने या आपकी ज़रूरत पड़ने पर चैट में बताता है; उसे “हल करें” से बंद करें। काम ज़्यादा एजेंटों में बँटता है: कोई आधे घंटे से ज़्यादा काम कर चुका हो तो नया काम दूसरे उपयुक्त एजेंट को जाता है। अब आप उसके सवालों का जवाब “1, 4” से दे सकते हैं।'
  }
} satisfies PatchNote
