import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-aviso-solape-equipo',
  fecha: '2026-12-02',
  tipo: 'mejora',
  solo: 'nube',
  titulo: {
    es: 'Aviso cuando tu agente y el de otra persona tocan el mismo archivo',
    en: 'Heads-up when your agent and someone else’s touch the same file',
    pt: 'Aviso quando seu agente e o de outra pessoa mexem no mesmo arquivo',
    fr: 'Alerte quand votre agent et celui d’une autre personne touchent le même fichier',
    zh: '你的智能体和他人的智能体修改同一文件时提醒',
    hi: 'जब आपका और किसी और का एजेंट एक ही फ़ाइल छूएँ तो सूचना'
  },
  texto: {
    es: 'En un proyecto compartido, cada tarea sabe antes de empezar qué archivos están tocando los agentes de las otras personas y los evita si puede. Si aun así tu agente cambia un archivo que otra persona tiene en marcha, sale un aviso en el chat, una nota en la pizarra del equipo y una tarjeta en «Te necesita» para que decidas si paras la tarea. No se pisa nada: si los dos guardan, cada uno conserva el suyo y recibe el otro como copia.',
    en: 'In a shared project, each task knows before it starts which files the other people’s agents are touching and avoids them when it can. If your agent still changes a file someone else is working on, you get a heads-up in the chat, a note on the team board and a card in “Needs you” so you can decide whether to stop the task. Nothing is overwritten: if both save, each keeps their own and gets the other as a copy.',
    pt: 'Em um projeto compartilhado, cada tarefa sabe antes de começar quais arquivos os agentes das outras pessoas estão mexendo e os evita se puder. Se mesmo assim seu agente mudar um arquivo que outra pessoa está mexendo, aparece um aviso no chat, uma nota na lousa da equipe e um cartão em “Precisa de você” para você decidir se para a tarefa. Nada se perde: se os dois salvarem, cada um fica com o seu e recebe o outro como cópia.',
    fr: 'Dans un projet partagé, chaque tâche sait avant de commencer quels fichiers touchent les agents des autres personnes et les évite si possible. Si votre agent modifie quand même un fichier sur lequel quelqu’un travaille, une alerte apparaît dans le chat, une note sur le tableau de l’équipe et une carte dans « Besoin de vous » pour décider d’arrêter ou non la tâche. Rien n’est écrasé : si les deux enregistrent, chacun garde le sien et reçoit l’autre en copie.',
    zh: '在共享项目中，每个任务开始前都会知道其他人的智能体正在修改哪些文件，并尽量避开。如果你的智能体仍然修改了别人正在处理的文件，聊天中会出现提醒，团队白板上会有一条记录，“需要你”里会出现一张卡片，让你决定是否停止任务。不会互相覆盖：如果双方都保存，各自保留自己的版本，并收到对方的副本。',
    hi: 'साझा प्रोजेक्ट में हर कार्य शुरू होने से पहले जानता है कि दूसरे लोगों के एजेंट कौन-सी फ़ाइलें छू रहे हैं और हो सके तो उनसे बचता है। अगर फिर भी आपका एजेंट किसी और की चल रही फ़ाइल बदले, तो चैट में सूचना, टीम बोर्ड पर नोट और “आपकी ज़रूरत” में एक कार्ड आता है ताकि आप तय कर सकें कि कार्य रोकना है या नहीं। कुछ नहीं मिटता: अगर दोनों सहेजें, तो हर कोई अपना रखता है और दूसरे का कॉपी के रूप में पाता है।'
  }
} satisfies PatchNote
