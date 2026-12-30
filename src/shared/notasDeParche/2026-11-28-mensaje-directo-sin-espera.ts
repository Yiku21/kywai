import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-mensaje-directo-sin-espera',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Un mensaje directo a un modelo abierto ya no espera 10 s de más',
    en: 'A direct message to an open model no longer waits 10 s extra',
    pt: 'Uma mensagem direta a um modelo aberto já não espera 10 s a mais',
    fr: 'Un message direct à un modèle ouvert n’attend plus 10 s de trop',
    zh: '给开放模型的直接消息不再多等 10 秒',
    hi: 'खुले मॉडल को सीधा संदेश भेजने पर अब 10 सेकंड अतिरिक्त इंतज़ार नहीं करना पड़ता'
  },
  texto: {
    es: 'Un «hola» al Agente kywai, al Agente sin censura, a LM Studio o a Colibri tardaba unos 10 s en cerrarse aunque el modelo contestara en una fracción de segundo: la app guardaba una instantánea de la carpeta del proyecto antes y después, y buscaba entregables, para una charla que no puede tocar archivos. Ahora esos mensajes directos se saltan ese trámite. Además, el registro de cada tarea anota cuánto tardó la app en prepararla y en cerrarla cuando pasa de un segundo y medio.',
    en: 'A “hello” to the kywai Agent, the Uncensored agent, LM Studio or Colibri took about 10 s to close even though the model answered in a fraction of a second: the app saved a snapshot of the project folder before and after, and looked for deliverables, for a chat that cannot touch files. Now those direct messages skip that step. The log of every task also notes how long the app took to prepare and to close it when that goes over a second and a half.',
    pt: 'Um «olá» ao Agente kywai, ao Agente sem censura, ao LM Studio ou ao Colibri levava uns 10 s para fechar, mesmo com o modelo respondendo em uma fração de segundo: o app guardava um instantâneo da pasta do projeto antes e depois, e procurava entregáveis, para uma conversa que não pode mexer em arquivos. Agora essas mensagens diretas pulam essa etapa. Além disso, o registro de cada tarefa anota quanto o app levou para prepará-la e para fechá-la quando passa de um segundo e meio.',
    fr: 'Un « bonjour » à l’Agent kywai, à l’Agent sans censure, à LM Studio ou à Colibri mettait environ 10 s à se clôturer alors que le modèle répondait en une fraction de seconde : l’app enregistrait un instantané du dossier du projet avant et après, et cherchait des livrables, pour une discussion qui ne peut toucher aucun fichier. Désormais, ces messages directs sautent cette étape. De plus, le journal de chaque tâche note le temps que l’app a mis à la préparer et à la clôturer quand il dépasse une seconde et demie.',
    zh: '给 kywai 智能体、无审查智能体、LM Studio 或 Colibri 发一句“你好”，即使模型零点几秒就回答，任务也要约 10 秒才结束：应用会在前后各保存一次项目文件夹的快照，并查找交付文件，而这只是一次不能碰文件的对话。现在这些直接消息会跳过这一步。此外，当应用准备或收尾某个任务超过一秒半时，该任务的记录会写下所用时间。',
    hi: 'kywai एजेंट, बिना सेंसर वाले एजेंट, LM Studio या Colibri को «नमस्ते» भेजने पर मॉडल एक सेकंड से भी कम में जवाब दे देता था, फिर भी काम बंद होने में करीब 10 सेकंड लगते थे: ऐप प्रोजेक्ट फ़ोल्डर का स्नैपशॉट पहले और बाद में सहेजता था और डिलीवरेबल खोजता था, जबकि यह बातचीत फ़ाइलों को छू ही नहीं सकती। अब ये सीधे संदेश उस चरण को छोड़ देते हैं। साथ ही, जब ऐप किसी काम को तैयार करने या बंद करने में डेढ़ सेकंड से ज़्यादा लगाता है, तो उस काम के रिकॉर्ड में यह समय लिख दिया जाता है।'
  }
} satisfies PatchNote
