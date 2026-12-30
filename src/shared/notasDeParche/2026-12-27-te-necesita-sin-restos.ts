import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-te-necesita-sin-restos',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: '«Te necesita» sin avisos repetidos ni de hace días',
    en: '“Needs you” without repeated or days-old notices',
    pt: '«Precisa de você» sem avisos repetidos nem de dias atrás',
    fr: '« A besoin de vous » sans avis répétés ni vieux de plusieurs jours',
    zh: '“需要你”不再有重复或多天前的通知',
    hi: '“आपकी ज़रूरत” में अब न दोहराई गई, न कई दिन पुरानी सूचनाएँ'
  },
  texto: {
    es: 'El número coincide siempre con la lista y cada tarea o conversación sale una sola vez. Los avisos que solo informan, como «Grabación lista», se van al abrir su sección o a las 48 horas. Las tareas en pausa de más de 7 días pasan a un historial, al pie de la lista, desde donde las puedes recuperar.',
    en: 'The number always matches the list, and each task or conversation shows up only once. Notices that just inform you, like “Recording ready”, go away when you open their section or after 48 hours. Tasks paused for more than 7 days move to a history at the bottom of the list, where you can restore them.',
    pt: 'O número sempre coincide com a lista e cada tarefa ou conversa aparece uma só vez. Os avisos que só informam, como «Gravação pronta», somem ao abrir a seção deles ou após 48 horas. As tarefas em pausa há mais de 7 dias passam para um histórico, no fim da lista, de onde você pode recuperá-las.',
    fr: 'Le nombre correspond toujours à la liste et chaque tâche ou conversation n’apparaît qu’une fois. Les avis purement informatifs, comme « Enregistrement prêt », disparaissent quand tu ouvres leur section ou au bout de 48 heures. Les tâches en pause depuis plus de 7 jours passent dans un historique, en bas de la liste, d’où tu peux les récupérer.',
    zh: '数字始终与列表一致，每个任务或对话只显示一次。仅供了解的通知（如“录音已就绪”）在你打开对应板块时或 48 小时后消失。暂停超过 7 天的任务会移到列表底部的历史记录，你可以从那里恢复。',
    hi: 'संख्या हमेशा सूची से मेल खाती है और हर काम या बातचीत सिर्फ़ एक बार दिखती है। केवल जानकारी देने वाली सूचनाएँ, जैसे “रिकॉर्डिंग तैयार”, उनका सेक्शन खोलने पर या 48 घंटे बाद हट जाती हैं। 7 दिन से ज़्यादा रुके काम सूची के नीचे इतिहास में चले जाते हैं, जहाँ से आप उन्हें वापस ला सकते हैं।'
  }
} satisfies PatchNote
