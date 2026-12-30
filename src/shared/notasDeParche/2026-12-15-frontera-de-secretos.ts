import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-frontera-de-secretos',
  fecha: '2026-12-15',
  tipo: 'destacado',
  titulo: {
    es: 'Tus claves, más lejos de los agentes',
    en: 'Your keys, further from the agents',
    pt: 'Suas chaves, mais longe dos agentes',
    fr: 'Tes clés, plus loin des agents',
    zh: '你的密钥离智能体更远了',
    hi: 'आपकी कुंजियाँ, एजेंटों से और दूर'
  },
  texto: {
    es: 'Cada tarea recibe solo los secretos del proyecto que necesita (o los marcados «Todas las tareas»), Claude ya no puede leer la carpeta de datos de kywai y «Aislar los comandos» viene encendido. Ajustes → Agentes dice qué protege cada agente.',
    en: 'Each task gets only the project secrets it needs (or the ones marked “All tasks”), Claude can no longer read kywai’s data folder and “Isolate agents’ commands” is now on. Settings → Agents says what each agent is protected from.',
    pt: 'Cada tarefa recebe só os segredos do projeto de que precisa (ou os marcados «Todas as tarefas»), o Claude já não pode ler a pasta de dados do kywai e «Isolar os comandos» vem ligado. Ajustes → Agentes diz o que protege cada agente.',
    fr: 'Chaque tâche ne reçoit que les secrets du projet dont elle a besoin (ou ceux marqués « Toutes les tâches »), Claude ne peut plus lire le dossier de données de kywai et « Isoler les commandes » est activé. Réglages → Agents indique ce qui protège chaque agent.',
    zh: '每个任务只获得它需要的项目密钥（或标记为“所有任务”的密钥），Claude 不再能读取 kywai 的数据文件夹，“隔离智能体的命令”默认开启。设置 → 智能体 会说明每个智能体受到哪些保护。',
    hi: 'हर टास्क को सिर्फ़ वही प्रोजेक्ट सीक्रेट मिलते हैं जिनकी उसे ज़रूरत है (या जिन पर «सभी टास्क» लगा है), Claude अब kywai का डेटा फ़ोल्डर नहीं पढ़ सकता और «एजेंटों की कमांड अलग रखें» चालू रहता है। सेटिंग्स → एजेंट बताता है कि हर एजेंट की सुरक्षा क्या है।'
  },
  abrir: 'ajustes:agents'
} satisfies PatchNote
